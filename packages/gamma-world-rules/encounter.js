import { MOVEMENT_PACES, movementMeters, baseMovement } from './movement.js';
// Gamma World 1e (1981), pp.17–21. Local tactical simulation; explicit referee policies in README.
import { activationQueue, freshTurn, activeCombatant, eligibleCombatant } from './combat-sequence.js';
import { COVER, flood, deploy } from './battlefield.js';
import { addCondition, removeCondition, conditionOf, conditionEnded, conditionChange, conditionMods, helplessOf, poisonOf, willForceOf, helplessCondition, poisonCondition, willForceCondition, exposedCondition, migrateConditions } from './conditions.js';
import { weaponDamageProfile } from './equipment.js';
import { TYPE_MODIFIERS } from './companions.js';
import { attributeCheck, mentalAttack, dexterityHitModifier, antidoteChance, die, dice, charisma, initiative, physicalAttack, integer, naturalTarget, mentalBlast, characterMovement, receiveDamage, bleedingRound, bindWounds, totalHealing, radiation, characterHazard, physicalPower, PHYSICAL_POWER_RULES, getWeapon, getArmor, equipmentAttack, deriveCharacter, generateCharacter, mutationDraft, laserAttack } from './index.js';
export const GRID_METERS = 3;
export const CREATURES = Object.freeze({
    badder: { name: 'Badder', meeting: 'roll', speaks: true, ac: 4, hd: 6, move: 12, ms: 16, dx: 18, intelligent: true, weapon: 'club', large: false, notes: 'Empathic and keen-nosed, but hard of hearing. They fight with clubs.' },
    ark: { name: 'Ark', ac: 4, hd: 8, move: 15, ms: 10, dx: 10, intelligent: true, weapon: 'club', large: true, notes: 'Armed with club and shield. Left to the referee: telekinesis, weather manipulation, life leech.' },
    podog: { name: 'Podog', meeting: 'roll', ac: 5, hd: 4, move: 15, ms: null, dx: 10, intelligent: false, natural: [2, 6], large: true, notes: 'A wild podog: bites and slashes for 2d6, opens with a mimicked cry, and is immune to poison. Left to the referee: mounted armour class, pack tactics, dual brains.' },
    brutorz: { name: 'Brutorz', meeting: 'roll', speaks: true, ac: 7, hd: 14, move: 18, ms: 12, dx: 10, intelligent: true, natural: [3, 6], large: true, notes: 'Bites for 3d6. Left to the referee: kicks, precognition.' },
    // Iron Society stragglers (v0.6.82): mutated humanoids with scavenged spears who were away when Ironhold fell (Kurt's
    // campaign); a 1e mutated humanoid band played by the automated referee.
    straggler: { name: 'Iron Society straggler', meeting: 'roll', speaks: true, people: 'humanoid', hostileTo: ['psh'], hostileWhy: 'the Iron Society is bent on destroying Pure Strain Humans', ac: 6, hd: 6, move: 12, ms: 12, dx: 12, intelligent: true, weapon: 'spear', large: false, notes: 'Iron Society mutants who were away from Ironhold when it fell. Spears and scrap armour; their mutations are left to the referee.' },
    arn: { name: 'Arn', meeting: 'roll', ac: 9, hd: 8, move: 3, ms: null, dx: 10, intelligent: false, natural: [2, 6], large: false, notes: 'Fights on the ground when provoked. Left to the referee: flight.' },
});
const weaponStart = { 'battle-axe': 14, 'hand-axe': 14, arrow: 15, crossbow: 15, club: 15, dagger: 18, flail: 12, javelin: 16, lance: 14, mace: 14, 'morning-star': 13, polearm: 12, 'sling-bullet': 18, 'sling-stone': 18, spear: 16, 'long-sword': 14, 'short-sword': 14, 'two-handed-sword': 11 };
export function fatigueFactor({ weaponId, armorAC = 10, rounds = 0, rest = 0, PS = 10, synthetic = false }) { integer(rounds, 0, 100000); integer(rest, 0, 100000); if (synthetic)
    return 0; const armorStart = armorAC === 10 ? Infinity : armorAC === 9 ? 18 : armorAC === 8 ? 17 : armorAC >= 6 ? 16 : armorAC >= 2 ? 15 : Infinity; return Math.max(0, Math.max(0, rounds - (weaponStart[weaponId] ?? Infinity) + 1) + Math.max(0, rounds - armorStart + 1) - rest - Math.max(0, PS - 15)); }
export function moraleCheck({ intelligent = false, lair = false, young = false, rng = Math.random } = {}) { const roll = die(10, rng), bonus = lair ? (intelligent ? 1 : 3) * (young ? 2 : 1) : 0; return { roll, bonus, holds: roll + bonus >= (intelligent ? 3 : 5) }; }
export function firstStrike({ leftImmune = false, rightImmune = false, possible = true, leftOn = 2, rng = Math.random } = {}) { let left = die(6, rng), right = die(6, rng); const surpriseRolls = { left, right }, ls = possible && !leftImmune && left <= leftOn, rs = possible && !rightImmune && right <= 2; if (ls !== rs)
    return { left, right, surpriseRolls, leftSurprised: ls, rightSurprised: rs, first: ls ? 'right' : 'left' }; for (let n = 0; n < 100; n++) {
    if (left !== right)
        return { left, right, surpriseRolls, leftSurprised: ls, rightSurprised: rs, first: left > right ? 'left' : 'right' };
    left = die(6, rng);
    right = die(6, rng);
} throw Error('First strike tie reroll limit reached'); }
const clone = x => structuredClone(x), active = a => a.hp > 0 && !a.fled && !a.captive && !a.standby && !helplessOf(a), down = a => a.hp <= 0 || !!a.captive || !!helplessOf(a), dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * GRID_METERS, adjacent = (a, b) => dist(a, b) <= GRID_METERS * Math.SQRT2 + 1e-8;
export const distance = dist;
// A helpless foe that can be bound or finished: unconscious, stunned, paralysed or in a seizure (v0.6.91).
export const canBeBound = t => /^(unconscious|stunned|paralysed|in a seizure)/.test(helplessOf(t)?.why ?? '');
// TIMED CONDITIONS BETWEEN FIGHTS (v0.6.91). A condition's end is counted in the fight's own seconds, and every fight
// starts at 0. Each one is also stamped with the campaign clock at which it ends (data.untilClock); a creature that
// keeps its place on a map between fights is read back against the new fight's clock. One whose time has passed, or
// that was saved before the stamp existed, or that counted rounds of the old fight, is dropped.
function stampClock(s) { for (const a of s.actors ?? []) for (const c of a.conditions ?? []) if (c.ends?.seconds != null && c.data && c.data.untilClock == null) c.data = { ...c.data, untilClock: (s.clock ?? 0) + c.ends.seconds }; return s; }
function rebaseConditions(a, clock) {
    if (!a.conditions?.length) return a;
    const keep = [];
    for (const c of a.conditions) {
        if (c.ends?.round != null) continue;
        if (c.ends?.seconds == null) { keep.push(c); continue; }
        const left = c.data?.untilClock != null ? c.data.untilClock - clock : 0;
        if (left <= 0) { if (c.kind === 'density' && c.data?.speed) a.effects = { ...a.effects, movementMultiplier: (a.effects?.movementMultiplier ?? 1) / c.data.speed }; if (c.kind === 'helpless') a.stun = 0; continue; }
        keep.push({ ...c, ends: { seconds: left }, data: { ...c.data, ...(c.data?.until != null ? { until: left } : {}) } });
    }
    a.conditions = keep;
    return a;
}
const emptyEffects = () => ({ movementMultiplier: 1, attacksPerRound: 1, mentalResistance: 10 });
function unit(c, id, x, y, side, extra = {}) { return { ...clone(c), id, x, y, side, hd: c.attributes.CN, large: false, intelligent: true, normalMove: c.normalMove ?? 12, fled: false, dying: false, rest: 0, fightRounds: 0, uses: {}, mentalSuccesses: 0, mentalDefenses: 0, plantCharge: 4, ...extra }; }
function enemy(key, i, rng, definition, count = 1) { const d = definition ?? CREATURES[key]; if (!d)
    throw Error('Unknown creature'); const hp = d.hp ?? dice(d.hd, 6, rng), ms = d.ms ?? dice(3, 6, rng); return unit({ name: `${d.name} ${i + 1}`, species: d.species === 'robot' ? 'robot' : 'creature', ...(d.species==='robot'&&d.robotKph!=null?{robotKph:d.robotKph}:{}), attributes: { MS: ms, IN: 10, DX: d.dx, CH: 10, CN: 10, PS: 10, ...(d.attributes ?? {}) }, hp, maxHp: hp, armorClass: d.ac, mutations: [], equipment: { weaponId: d.weapon ?? null, armorId: 'none' }, effects: { ...emptyEffects(), mentalResistance: ms, poisonResistance: 10, poisonImmune: key === 'podog', radiationResistance: 10 }, reviewRequired: [], experience: 0 }, `npc-${i + 1}`, count > 3 ? 11 + Math.floor(i / 5) * 2 : 11, count > 3 ? 1 + (i % 5) * 2 : 2 + i * 3, 'right', { hd: d.hd, large: d.large, intelligent: d.intelligent, normalMove: d.move ?? 12, natural: d.natural ?? null, poison: d.poison ?? null, radiate: d.radiate ?? null, drain: d.drain ?? null, creatureKey: key, ...(d.fearless ? { fearless: true } : {}), ...(d.kit ? { kit: clone(d.kit) } : {}), ...(d.xp != null ? { xpValue: d.xp } : {}) }); }
// A local scene owns these actors before the encounter starts. Their HP and identity are rolled once.
export function createSceneEnemy(creature, id, x, y, {rng=Math.random, definition=null, index=0}={}) {
    const a=enemy(creature,index,rng,definition); return {...a,id,x,y};
}
export function createEncounter(character, { creature = 'badder', definition = null, allies = [], unwary = false, count = 1, rng = Math.random, surprisePossible = true, blocked = [], field = null, meeting = false, intelligentMorale = false, clock = 0 } = {}) { if (!character?.selectionComplete || !character.effects || character.hp <= 0)
    throw Error('Complete a living character first'); integer(count, 1, 8, 'opponents'); const kind = definition ?? CREATURES[creature]; if (!kind) throw Error('Unknown creature'); const onSight = (kind.hostileTo ?? []).includes(character.species); if(field?.sceneActors&&(!field.player||field.sceneActors.length!==count||new Set(field.sceneActors.map(a=>a.id)).size!==count||field.sceneActors.some(a=>a.hp<=0||a.fled||a.captive||a.side!=='right'||a.creatureKey!==creature||a.id==='player'||a.id.startsWith('ally-'))))throw Error('Invalid persistent scene actors'); const places = [[1, 3], [1, 7], [2, 2], [2, 8], [0, 5], [0, 3], [0, 7], [1, 1], [1, 9], [0, 1], [0, 9], [3, 1], [3, 9], [0, 2], [0, 8]]; integer(allies.length, 0, places.length, 'companions'); const player = unit(character, 'player', 2, 5, 'left'), actors = [player, ...allies.map((c, i) => unit(c, `ally-${i + 1}`, places[i][0], places[i][1], 'left', { ally: true, companionId: c.companionId ?? null, moraleAdjust: c.moraleAdjust ?? 0 })), ...(field?.sceneActors ? clone(field.sceneActors).map(a => rebaseConditions(a, clock)) : Array.from({ length: count }, (_, i) => enemy(creature, i, rng, definition, count))), ...clone(field?.bystanders ?? []).map(b => ({ ...rebaseConditions(b, clock), side: 'right', standby: true, guard: true }))]; /* On a map the survivor is already standing on, everyone is placed on that map; otherwise the two ends of a generated field. */ if (field?.player) { const at = deploy(field, { allies: allies.length, enemies: count, rng }), put = (a, p) => { a.x = p.x; a.y = p.y; }; put(player, at.player); actors.slice(1, 1 + allies.length).forEach((a, i) => put(a, at.allies[i])); actors.slice(1 + allies.length, 1 + allies.length + count).forEach((a, i) => put(a, at.enemies[i])); } /* Travelling fast, a party walks into things "with little or no warning": surprised on 1-3 (policy). */ const order = firstStrike({ leftImmune: !!player.effects.surpriseImmune, possible: surprisePossible, leftOn: unwary ? 3 : 2, rng }); if (creature === 'podog') {
    order.first = 'right';
    order.mimickedCry = true;
} return { creatureName: kind.name, ...(kind.plural ? { creaturePlural: kind.plural } : {}), intelligentMorale: !!intelligentMorale, meeting: meeting && kind.meeting === 'programmed' ? { open: true, speaks: false, programmed: true, talked: true, gifted: false, result: null } : meeting && kind.meeting === 'roll' && !onSight ? { open: true, people: kind.people ?? 'animal', speaks: !!kind.speaks, talked: false, gifted: false, result: null, ...(kind.reaction ? { bonus: kind.reaction, why: kind.reactionWhy ?? '' } : {}) } : null, version: 1, round: 1, seconds: 0, clock, width: field?.width ?? 15, height: field?.height ?? 11, blocked: structuredClone(field?.blocked ?? blocked), cover: structuredClone(field?.cover ?? []), field: field ? { ground: field.ground, terrain: field.terrain ?? null, sceneId: field.sceneId ?? null, livingScene: field.livingScene ?? null, labels: structuredClone(field.labels ?? []) } : null, actors, order, status: 'active', log: [`Round 1: first strike ${order.first === 'left' ? 'player' : 'creatures'} (${order.left}/${order.right}); ${order.leftSurprised && order.rightSurprised ? 'Both sides surprised' : order.leftSurprised ? 'Your side surprised' : order.rightSurprised ? 'Creatures surprised' : 'Neither side surprised'}.${order.mimickedCry ? ' Podog mimics the prey’s cry and takes first strike.' : ''}`, ...(onSight && meeting ? [`The ${kind.plural ?? kind.name + 's'} attack on sight: ${kind.hostileWhy ?? 'they are sworn enemies of your kind'}.`] : [])], pendingRulings: [], xpAwarded: 0 }; }
export const blockedCell = (s, x, y) => (s.blocked ?? []).some(p => p.x === x && p.y === y);
export function lineOfSight(s, a, b) { const dx = b.x - a.x, dy = b.y - a.y, n = Math.max(Math.abs(dx), Math.abs(dy)) * 2; for (let i = 1; i < n; i++) {
    const x = Math.round(a.x + dx * i / n), y = Math.round(a.y + dy * i / n);
    if (blockedCell(s, x, y))
        return false;
} return true; }
const occupant = (s, x, y, except) => blockedCell(s, x, y) || s.actors.some(a => a.id !== except && active(a) && a.x === x && a.y === y);
export function movementLimit(a, pace = 'normal') {
    if (!Object.hasOwn(MOVEMENT_PACES, pace)) throw Error('Unknown pace');
    const speed = a.species === 'robot' && a.robotKph != null ? 'normal' : pace;
    return characterMovement(a, movementMeters(baseMovement(a), speed, a.movementModifier ?? 1));
}
export function pathDistance(start, path) { let total = 0, prev = start; for (const next of path) {
    total += dist(prev, next);
    prev = next;
} return total; }
// The same bounded shortest-path search supplies movement commands and reachability previews.
function movementTree(s, a, max, goal = null) {
    const start=`${a.x},${a.y}`, queue=[{x:a.x,y:a.y,cost:0}], best=new Map([[start,0]]), previous=new Map();
    const blocked=new Set((s.blocked??[]).map(p=>`${p.x},${p.y}`));
    for(const other of s.actors)if(other.id!==a.id&&active(other))blocked.add(`${other.x},${other.y}`);
    const occupied=(x,y)=>blocked.has(`${x},${y}`);
    while(queue.length){
        queue.sort((u,v)=>u.cost-v.cost);
        const cur=queue.shift(), key=`${cur.x},${cur.y}`;
        if(cur.cost>best.get(key)+1e-8)continue;
        if(key===goal)break;
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
            const x=cur.x+dx,y=cur.y+dy,k=`${x},${y}`,cost=cur.cost+Math.hypot(dx,dy)*GRID_METERS;
            if(x<0||y<0||x>=s.width||y>=s.height||cost>max+1e-8||cost>=(best.get(k)??Infinity)-1e-8||occupied(x,y))continue;
            if(dx&&dy&&(occupied(cur.x+dx,cur.y)||occupied(cur.x,cur.y+dy)))continue;
            best.set(k,cost);previous.set(k,key);queue.push({x,y,cost});
        }
    }
    return {best,previous,start};
}
export function findPath(s, actorId, x, y, pace = 'normal') {
    const a=s.actors.find(t=>t.id===actorId);if(!a||!active(a))return null;
    integer(x,0,s.width-1,'x');integer(y,0,s.height-1,'y');
    if(occupant(s,x,y,a.id))return null;
    const goal=`${x},${y}`,tree=movementTree(s,a,movementLimit(a,pace),goal);
    if(!tree.best.has(goal))return null;
    const path=[];for(let key=goal;key!==tree.start;key=tree.previous.get(key)){const [px,py]=key.split(',').map(Number);path.unshift({x:px,y:py});}
    return path;
}
// Will Force (mental 49): +1 to hit for 1d10 rounds, once in 24 hours by the campaign clock (v0.6.69). It is not the
// round's action: the book lets it go with any other power. Doubling an ability is the referee's.
const doubled = a => willForceOf(a)?.mode === 'double' ? 2 : 1;
function fadeBoosts(s) { for (const a of s.actors) { const c = conditionOf(a, 'willForce'); if (c && conditionEnded(c, s)) { removeCondition(a, 'willForce'); note(s, `${a.name}'s Will Force fades.`); }
    for (const k of ['exposed', 'reflecting', 'forceField', 'trapped', 'density']) { const x = conditionOf(a, k); if (!x || !conditionEnded(x, s)) continue; removeCondition(a, k); if (k === 'density') a.effects = { ...a.effects, movementMultiplier: (a.effects?.movementMultiplier ?? 1) / x.data.speed }; if (!['exposed', 'reflecting'].includes(k)) note(s, `${a.name}: ${x.label.toLowerCase()} ends.`); } } }
export function willForceState(a, s) { if (!a?.effects?.willForce) return null; if (willForceOf(a)) return { ready: false, reason: `Will Force is on until the end of round ${willForceOf(a).until}` }; const now = fightClock(s), last = (a.willForceUses ?? []).filter(t => t <= now).at(-1); return last != null && now - last < 86400 ? { ready: false, reason: 'Will Force is used once in 24 hours' } : a.hp > 0 ? { ready: true, reason: '' } : { ready: false, reason: 'Not while down' }; }
const poweredIds = ['physical-7', 'physical-10', 'physical-36', 'physical-37', 'physical-42', 'plant-8', 'plant-14', 'plant-16', 'plant-33'];
export function availableActions(a) { const out = [{ id: 'weapon', label: a.equipment?.weaponId ? getWeapon(a.equipment.weaponId).name : 'Weapon' }]; if (a.artifact?.identified && a.artifact.definition.name === 'Laser pistol')
    out.push({ id: 'laser', label: `Laser pistol (${a.artifact.charges} shots)` }); if (a.radiate) out.push({id:'radiate', label:'Radiation'}); if (a.natural)
    out.push({ id: 'natural', label: 'Natural attack' }); if (a.effects.mentalBlast)
    out.push({ id: 'mental-24', label: 'Mental Blast' }); if (a.effects.totalHealing)
    out.push({ id: 'heal', label: 'Total Healing' }); for (const id of poweredIds)
    if (a.mutations.includes(id))
        out.push({ id, label: ({ 'physical-7': 'Electrical contact', 'physical-10': 'Heat Generation', 'physical-36': a.effects?.quills === 'spines' ? 'Spines' : 'Quills', 'physical-37': 'Radiated Eyes', 'physical-42': 'Sonic Attack', 'plant-8': 'Carnivorous Jaws', 'plant-14': 'Plant electrical charge', 'plant-16': 'Plant Heat Generation', 'plant-33': 'Plant Sonic Attack' })[id] }); if (a.species !== 'robot') for (const [id, label] of Object.entries(MIND_POWERS)) if (a.mutations?.includes(POWER_OF[id] ?? id)) out.push({ id, label }); if (a.controlledBy) out.push({ id: 'release', label: 'Release control' }); if (a.side === 'left' && !a.kit && a.species !== 'robot') out.push({ id: 'knockout', label: 'Knock out' }, { id: 'rouse', label: 'Rouse' }, { id: 'tieUp', label: 'Tie up' }, { id: 'finish', label: 'Killing blow' }); out.push({ id: 'advance', label: 'Move only' }, { id: 'bind', label: 'Bind wounds' }, { id: 'rest', label: 'Rest / wait' }, { id: 'flee', label: 'Withdraw' }); return out.filter(o => o.id !== 'weapon' || a.equipment?.weaponId); }
// A character who has not taken the day's rest suffers "a double fatigue loss during combat" (ROUTE MOVEMENT).
function weaponFatigue(a) { return fatigueFactor({ weaponId: a.equipment?.weaponId, armorAC: getArmor(a.equipment?.armorId ?? 'none').ac, rounds: a.fightRounds + 1, rest: a.rest, PS: a.attributes.PS, synthetic: a.species === 'robot' }) * (a.exhausted ? 2 : 1); }
// The one fatigue reading for every display: the factor the attack matrix uses, and what it means for the weapon in hand.
export function combatFatigue(a) { const weaponId = a?.equipment?.weaponId; if (!weaponId || a.hp <= 0) return { factor: 0, wc: 0, blocked: false, restNeeded: 0 }; const wc = getWeapon(weaponId).wc, factor = weaponFatigue(a); return { factor, wc, blocked: factor >= wc, restNeeded: Math.max(0, factor - wc + 1) }; }
// Fatigue builds with rounds fought. `ahead` is how many more rounds the weapon can be used before the penalty begins (0 once it has);
// `fill` runs from 0 (fresh) to 1 (the penalty has begun), for a bar that fills as the fighter tires. `tires` is false for those who never do.
export function fatigueOutlook(a) { const now = combatFatigue(a); if (!a?.equipment?.weaponId || a.hp <= 0) return { ...now, tires: false, ahead: null, fill: 0 }; const until = x => { let n = 0; while (n < 200 && weaponFatigue({ ...x, fightRounds: x.fightRounds + n }) === 0) n++; return n; }; const ahead = until(a), fresh = until({ ...a, fightRounds: 0, rest: 0 }); if (fresh >= 200) return { ...now, tires: false, ahead: null, fill: 0 }; return { ...now, tires: true, ahead, fill: now.factor ? 1 : Math.max(0, Math.min(1, 1 - ahead / Math.max(1, fresh))) }; }
// Molecular Understanding's extra die on damage that is not a weapon blow (weapons add it in equipmentAttack).
const moreDice = (a, rng) => dice(a.effects?.combatExtraDice ?? 0, 6, rng);
// Total Healing is limited by the campaign clock, not by the fight's own seconds.
const fightClock = s => (s.clock ?? 0) + s.seconds;
// Cover (2e UNDER COVER, ruling 1 Dec 2026): a fighter in solid cover is harder to hit from a distance (battlefield.js).
export function coverOf(s, a) { const c = (s.cover ?? []).find(c => c.x === a.x && c.y === a.y); return c ? COVER[c.kind] ?? null : null; }
// What the survivor has seen a creature do in this fight; the creature frame shows no more than this unless statistics are open.
function observe(a, what) { if (a.side !== 'right') return; a.seen ??= []; if (!a.seen.includes(what)) a.seen.push(what); }
function modeFor(a) { return ['arrow', 'crossbow', 'sling-bullet', 'sling-stone'].includes(a.equipment?.weaponId) ? 'missile' : 'melee'; }
function validatePlan(s, a, p) { if (!p || !availableActions(a).some(o => o.id === p.action))
    throw Error('Action unavailable'); const pace = p.pace ?? 'normal'; if (!Object.hasOwn(MOVEMENT_PACES, pace))
    throw Error('Unknown pace'); const to = conditionOf(a, 'trapped') ? { x: a.x, y: a.y } : p.move ?? { x: a.x, y: a.y }; const path = findPath(s, a.id, to.x, to.y, pace); if (path === null)
    throw Error('Destination unreachable'); if (path.length && ['rest', 'bind', 'heal'].includes(p.action))
    throw Error('Rest, binding or healing cannot be combined with movement (sandbox policy)'); if (p.action === 'mental-37' && path.length) throw Error('Reflection needs you to stand still'); const attacks = !['rest', 'bind', 'heal', 'flee', 'advance', 'rouse', 'tieUp', 'finish', 'mental-7', ...MIND_AREA].includes(p.action); if (MIND_AREA.includes(p.action) && powerBlock(s, a, p.action)) throw Error(powerBlock(s, a, p.action)); const mode = p.mode ?? modeFor(a); if (p.action === 'weapon' && (!['melee', 'missile'].includes(mode) || mode === 'missile' && getWeapon(a.equipment.weaponId).range === null || mode === 'melee' && modeFor(a) === 'missile'))
    throw Error('Invalid weapon attack mode'); if (p.action === 'weapon' && getWeapon(a.equipment.weaponId).wc <= weaponFatigue(a))
    throw Error('Too fatigued to attack with this weapon; rest first'); if (path.length && pace !== 'normal' && a.species !== 'robot' && (p.action === 'weapon' && mode === 'missile' || ['laser', 'physical-10', 'physical-37', 'physical-42', 'plant-16', 'plant-33'].includes(p.action)))
    throw Error('Cannot use that ranged attack while trotting or charging (or moving at maximum speed)'); if (attacks) {
    const t = s.actors.find(t => t.id === p.targetId);
    if (!t || !active(t) || t.side === a.side)
        throw Error('Select a living opponent');
    const projected = { ...a, ...to };
    if (p.action === 'mental-24' && t.species === 'robot')
        throw Error('Ordinary mental attacks do not affect robots in this sandbox');
    if (!attackInRange(projected, t, p.action, mode))
        throw Error('Target out of range');
    if (p.action === 'knockout' && knockoutBlock(a, t))
        throw Error(knockoutBlock(a, t));
    if (MIND_RANGE[p.action] && powerBlock(s, a, p.action, t))
        throw Error(powerBlock(s, a, p.action, t));
    if (!lineOfSight(s, projected, t))
        throw Error('Line of sight blocked');
    if (p.action === 'laser' && a.artifact.functioning === false)
        throw Error('Laser pistol is nonfunctional');
    if (p.action === 'laser' && !a.artifact.charges)
        throw Error('Laser pistol has no energy');
    const rule = PHYSICAL_POWER_RULES[p.action] ?? PHYSICAL_POWER_RULES[{ 'plant-16': 'physical-10', 'plant-33': 'physical-42' }[p.action]];
    if (rule && a.uses[p.action] != null && s.round - a.uses[p.action] < rule.interval)
        throw Error('Mutation is recovering');
    if (p.action === 'mental-24' && a.uses[p.action] != null && s.round - a.uses[p.action] < 2)
        throw Error('Mental Blast is recovering');
    if (p.action === 'plant-14' && a.plantCharge < 1)
        throw Error('Plant charge depleted');
} if (p.action === 'mental-7') {
    const t = s.actors.find(t => t.id === p.targetId), projected = { ...a, ...to };
    if (!t || t.hp <= 0 || t.fled) throw Error('Select someone to change');
    if (powerBlock(s, a, 'mental-7', t)) throw Error(powerBlock(s, a, 'mental-7', t));
    if (dist(projected, t) > 30) throw Error('Target out of range');
    if (t.id !== a.id && !lineOfSight(s, projected, t)) throw Error('Line of sight blocked');
} if (p.action === 'rouse' || p.action === 'tieUp') {
    const t = s.actors.find(t => t.id === p.targetId), rouse = p.action === 'rouse';
    if (!t || t.hp <= 0 || t.captive || !(rouse ? helplessOf(t)?.why === 'unconscious' : canBeBound(t)) || (t.side === a.side) !== rouse)
        throw Error(rouse ? 'Only an unconscious companion can be roused' : 'Only a helpless opponent can be tied up');
    if (!rouse && !sideHasRope(s, a.side))
        throw Error('No rope to tie them up with');
    if (!adjacent({ ...a, ...to }, t))
        throw Error('Move next to them first');
} if (p.action === 'finish') {
    // KILLING BLOW (Kurt, 17 Dec 2026): allowed on a helpless or bound foe lying next to the fighter. No roll, no rope.
    const t = s.actors.find(t => t.id === p.targetId);
    if (!t || t.hp <= 0 || t.fled || t.side === a.side || !(t.captive || canBeBound(t)))
        throw Error('A killing blow needs a helpless or bound opponent');
    if (!adjacent({ ...a, ...to }, t))
        throw Error('Move next to them first');
} if (p.action === 'heal')
    totalHealing(a, fightClock(s)); return { ...p, move: to, pace, mode, path }; }
// TAKING PRISONERS and CHARACTER UNCONSCIOUSNESS (GW 2e; Kurt, 3 Dec 2026). A declared knock-out blow does no damage,
// hit or miss. Any weapon with something blunt on it will do in melee (pommel, butt, shaft, stave) and fists without
// one; at range only a sling or a thrown club. It rolls as a club (weapon class 1), fists on column 1 of Matrix II.
// Not against a target of more than 3 times the attacker's hit point score, robots, plants or powered armour (only a
// mutation knocks its wearer out). The attacker is exposed (+3 to hit them) until their next turn. A hit: the target
// checks d% against 5 x CN (creatures without a CN have 10) or falls unconscious for 1d10 minutes. An unconscious
// companion can be roused by one beside them (water, a slap; ruling: it always works and takes the action); an
// unconscious opponent can be tied up, a prisoner (out of the fight, worth its experience as if defeated).
const KO_MISSILES = ['sling-stone', 'sling-bullet', 'club'], POWERED = ['plate-plastic', 'powered-defense', 'powered-assault'];
export function knockoutBlock(a, t) {
    if (t.species === 'robot' || t.species === 'plant' || t.kit) return `${t.name} cannot be knocked out (robots and plants)`;
    if (POWERED.includes(t.equipment?.armorId)) return `${t.name} wears powered armour: only a mutation can knock the wearer out`;
    if (t.maxHp > 3 * a.maxHp) return `${t.name} is too tough to knock out (more than 3 times your hit point score)`;
    return '';
}
// A guard standing by (the annex's security robotoid, Kurt 3 Dec 2026): it waits beside the fight and steps in
// against whoever strikes first, subduing that side. Turned on the survivor's side, it stays hostile to them
// afterwards (provoked), the way old MMOs made a player kill-on-sight for attacking a neutral.
function guardsStepIn(s, a) {
    if (s.struckFirst) return;
    s.struckFirst = a.side;
    for (const b of s.actors.filter(b => b.standby && b.hp > 0)) {
        b.standby = false;
        b.side = a.side === 'left' ? 'right' : 'left';
        if (b.side === 'left') b.ally = true; else b.provoked = true;
        note(s, `${b.name} steps in to subdue ${a.side === 'left' ? `${a.name} and companions` : `the ${a.name.replace(/ \d+$/, '')}s`}, who struck first.`);
    }
}
// MIND POWERS (1e mutations, 2e where 1e is silent; Kurt's rulings 3 Dec 2026). None works on robots except
// Molecular Disruption. Daily uses are kept in a.powerUses (fight-clock seconds), carried between fights.
const MIND_POWERS = { 'mental-5': 'Death Field', 'mental-20': 'Life Leech', 'mental-35': 'Pyrokinesis', 'mental-4': 'Cryokinesis', 'mental-29': 'Molecular Disruption', 'mental-25': 'Mental Control', 'mental-13': 'Force Field', 'mental-38-self': 'Repulsion Field (self)', 'mental-38': 'Repulsion Field (trap)', 'mental-37': 'Reflection', 'physical-4': 'Density Control', 'mental-7': 'Density Control (others)' };
const POWER_OF = { 'mental-38-self': 'mental-38' };
const MIND_RANGE = { 'mental-35': 25, 'mental-4': 25, 'mental-29': 30, 'mental-25': 15, 'mental-38': 15 }, MIND_AREA = ['mental-5', 'mental-20', 'release', 'mental-13', 'mental-38-self', 'mental-37', 'physical-4'];
// Uses a day; Force Field and Repulsion Field share one field a day (ruling).
const DAILY = { 'mental-5': 2, 'mental-25': 1, field: 1, 'physical-4': 2, 'mental-7': 2 }, DAILY_KEY = { 'mental-13': 'field', 'mental-38': 'field', 'mental-38-self': 'field' };
const usedToday = (a, id, now) => (a.powerUses?.[id] ?? []).filter(t => t <= now && now - t < 86400).length;
function useDaily(a, id, now) { a.powerUses = { ...a.powerUses, [id]: [...(a.powerUses?.[id] ?? []).filter(t => now - t < 7 * 86400), now] }; }
const leechedToday = (a, now) => (a.leechLog ?? []).filter(x => now - x.t < 86400).reduce((n, x) => n + x.n, 0);
export const lifeLeechRange = a => 10 + 3 * Math.floor((a.attributes?.MS ?? 10) / 4);
const living = t => t.hp > 0 && !t.fled && !t.captive && t.species !== 'robot' && !t.kit;
export function powerBlock(s, a, id, t = null) {
    const now = fightClock(s);
    const k = DAILY_KEY[id] ?? id;
    if (DAILY[k] && usedToday(a, k, now) >= DAILY[k]) return k === 'field' ? 'A force or repulsion field is raised once a day' : `${MIND_POWERS[id]} is used ${DAILY[k] === 1 ? 'once' : 'twice'} a day`;
    if (id === 'mental-37' && (s.turn?.moved ?? 0) > 0 && a.id === s.sequence?.activeId) return 'Reflection needs you to stand still this turn';
    if (t && id === 'mental-7' && (t.species === 'robot' || t.kit)) return 'Density Control changes only living bodies';
    if (id === 'mental-20' && leechedToday(a, now) >= 300) return 'Life Leech has drained 300 points today';
    if (id === 'mental-25' && conditionOf(a, 'controlling')) return 'Already controlling another body';
    if (id === 'mental-25' && !s.sequence) return 'Mental Control needs turn-by-turn combat';
    if (id === 'release' && !a.controlledBy) return 'Not under mental control';
    if (t && id !== 'mental-29' && (t.species === 'robot' || t.kit)) return `${MIND_POWERS[id]} has no effect on robots`;
    if (t && id === 'mental-29' && t.large) return `${t.name} is too massive to disrupt (over 50 kg)`;
    return '';
}
// Death Field: everyone within 20 m, friend and foe, drained to 1 hit point; the user lies drained d20 rounds (1e),
// twice a day (2e). Life Leech: an action each round (2e), 6 points from every intelligent being within 10 m + 3 m
// per 4 MS (1e), friend and foe; it heals the user's damage first, the rest is leeched life that soaks damage first
// and fades after 24 hours; 300 points a day at most (2e).
function mindArea(s, a, p, rng) {
    const now = fightClock(s);
    if (p.action === 'release') { const holder = s.actors.find(x => x.id === a.controlledBy); releaseControl(s, a, holder, `${holder?.name ?? 'The controller'} lets ${a.name} go.`); return; }
    if (p.action === 'mental-13' || p.action === 'mental-38-self') {
        useDaily(a, 'field', now);
        const pts = dice(5, 6, rng), label = p.action === 'mental-13' ? 'Force field' : 'Repulsion field';
        addCondition(a, { kind: 'forceField', label, source: POWER_OF[p.action] ?? p.action, ends: { seconds: s.seconds + 3600 }, data: { points: pts, max: pts } });
        note(s, `${a.name} raises a ${label.toLowerCase()}: it will take ${pts} damage (5d6) and lasts an hour.`);
        return;
    }
    if (p.action === 'mental-37') {
        addCondition(a, { kind: 'reflecting', label: 'Reflecting', source: 'mental-37', ends: { round: s.round + 2 }, data: {} }); // held until this actor's next action (act clears it), so foes acting first next round are reflected
        note(s, `${a.name} stands still and concentrates, ready to turn attacks back.`);
        return;
    }
    if (p.action === 'physical-4') { useDaily(a, 'physical-4', now); setDensity(s, a, 2, a); return; }
    guardsStepIn(s, a);
    if (p.action === 'mental-5') {
        useDaily(a, 'mental-5', now);
        note(s, `${a.name} unleashes a Death Field: everyone within 20 m is drained.`);
        for (const t of s.actors.filter(t => t.id !== a.id && living(t) && t.hp > 1 && dist(a, t) <= 20)) { t.hp = 1; t.hurtAt = s.seconds; note(s, `${t.name} is drained to 1 hit point.`); }
        const r = die(20, rng);
        addCondition(a, helplessCondition('drained', s.seconds + r * 10, 'mental-5'));
        note(s, `${a.name} lies on the ground, nearly unconscious, for ${r} round${r === 1 ? '' : 's'}.`);
        return;
    }
    const range = lifeLeechRange(a);
    let room = 300 - leechedToday(a, now), total = 0;
    note(s, `${a.name} leeches life from everyone within ${range} m.`);
    for (const t of s.actors.filter(t => t.id !== a.id && living(t) && (t.intelligent || !t.creatureKey) && !t.mutations?.includes('mental-37') && dist(a, t) <= range)) {
        if (room <= 0) break;
        const n = hurt(s, t, Math.min(6, room), a, { damageType: 'leech' });
        total += n; room -= n;
    }
    const heal = Math.min(total, a.maxHp - a.hp), extra = total - heal;
    a.hp += heal;
    if (extra) a.leech = { points: (fightClock(s) < (a.leech?.until ?? 0) ? a.leech.points : 0) + extra, until: now + 86400 };
    a.leechLog = [...(a.leechLog ?? []).filter(x => now - x.t < 86400), { t: now, n: total }];
    note(s, total ? `${a.name} drains ${total} points: ${heal} heal${heal === 1 ? 's' : ''} ${a.name}${extra ? `, ${extra} held as leeched life (24 hours)` : ''}.` : 'No one in range to drain.');
}
// Pyrokinesis / Cryokinesis (1e, 25 m): 1d6 the first round, a die more each round the mutant keeps on the same target,
// 10d6 from the 10th round on (2e). Anything else, moving or being hurt breaks the concentration. No effect on robots.
// Molecular Disruption (1e): living 5% per point of MS, robots 3%; nothing over 50 kg (large). Whether it works or
// not the user drops to 1 hit point and half movement for a day, and it cannot work again for a hidden d6 days.
// Mental Control (1e; once a day): a mental attack within 15 m. The host fights on the user's side, played by the
// user, while the user's own body lies motionless; the user shares the host's knock-out or death, and may let go.
function mindAttack(s, a, t, p, rng) {
    const action = p.action, now = fightClock(s);
    guardsStepIn(s, a);
    if (action === 'mental-35' || action === 'mental-4') {
        const f = a.focus, moved = (p.path?.length ?? 0) > 0 || (s.turn?.moved ?? 0) > 0 && a.id === s.sequence?.activeId;
        const keep = !!f && f.id === action && f.targetId === t.id && f.round === s.round - 1 && !moved && (a.hurtAt ?? -1) <= f.at;
        const n = keep ? Math.min(10, f.dice + 1) : 1, k = n * doubled(a), heat = action === 'mental-35';
        a.focus = { id: action, targetId: t.id, round: s.round, at: s.seconds, dice: n };
        const card = openCard(s, a, t, { kind: 'mental', via: heat ? 'Pyrokinesis' : 'Cryokinesis', hit: true, mods: [], basis: `round ${n} of concentration on ${t.name}${n === 10 ? ' (full)' : ''}` });
        const broke = keep || !f || f.round !== s.round - 1 ? '' : f.id !== action || f.targetId !== t.id ? ' (a new target: back to 1d6)' : moved ? ' (you moved: back to 1d6)' : (a.hurtAt ?? -1) > f.at ? ' (hurt since last round: back to 1d6)' : '';
        note(s, `${a.name} ${keep ? 'keeps concentrating' : 'concentrates'} on ${t.name}: ${k}d6 ${heat ? 'heat' : 'cold'}${broke}.`);
        hurt(s, t, dice(k, 6, rng), a, { damageType: heat ? 'heat' : 'cold', damageDice: k });
        card.damage = { dice: `${k}d6${doubled(a) === 2 ? ' (Will Force)' : ''}`, total: t.lastDamage };
        closeCard(s, card, t);
        return;
    }
    if (action === 'mental-38') {
        useDaily(a, 'field', now);
        const pts = dice(5, 6, rng);
        addCondition(t, { kind: 'trapped', label: 'Trapped in a repulsion field', source: 'mental-38', ends: { seconds: s.seconds + 3600 }, data: { points: pts, max: pts, by: a.id } });
        note(s, `${a.name} closes a repulsion field around ${t.name} (${pts} to batter down, 5d6): it cannot leave, strike out, or be struck.`);
        return;
    }
    if (action === 'mental-29') {
        const ms = a.attributes?.MS ?? 10, robot = t.species === 'robot' || !!t.kit, chance = (robot ? 3 : 5) * ms, ready = (a.disruptReadyAt ?? 0) <= now, roll = die(100, rng), works = ready && roll <= chance;
        const card = openCard(s, a, t, { kind: 'mental', via: 'Molecular Disruption', hit: works, mods: [], basis: `${robot ? 'metal' : 'living being'}: ${robot ? 3 : 5} x MS ${ms} = ${chance}%` });
        if (works) { t.hp = 0; t.dying = false; t.disintegrated = true; note(s, `${a.name} disrupts ${t.name}: nothing remains.`); card.effect = 'disrupted: nothing remains'; }
        else { note(s, `${a.name}'s Molecular Disruption on ${t.name} fails.`); card.effect = 'fails'; }
        closeCard(s, card, t);
        a.disruptReadyAt = now + die(6, rng) * 86400;
        if (a.hp > 1) a.hp = 1;
        a.weakUntil = now + 86400;
        weaken(s);
        note(s, `${a.name} is spent: 1 hit point and half movement for a day.`);
        return;
    }
    useDaily(a, 'mental-25', now);
    const r = mentalAttack({ attackerMS: a.attributes?.MS ?? 10, defenderMS: t.effects?.mentalResistance ?? t.attributes?.MS ?? 10, rng });
    const card = openCard(s, a, t, { kind: 'mental', via: 'Mental Control', roll: r.roll ?? null, need: r.target ?? null, hit: !!r.hit, mods: [], basis: `MS ${a.attributes?.MS ?? '?'} vs MS ${t.effects?.mentalResistance ?? t.attributes?.MS ?? '?'} (mental attack matrix)` });
    if (r.hit) {
        Object.assign(t, { controlledBy: a.id, trueSide: t.side, side: a.side, ally: true, acted: true });
        addCondition(a, { kind: 'controlling', label: `Controlling ${t.name}`, source: 'mental-25', ends: {}, data: { targetId: t.id } });
        addCondition(a, helplessCondition('in another body', s.seconds + 7 * 86400, 'mental-25'));
        note(s, `${a.name} takes over ${t.name}'s body; ${a.name}'s own body lies motionless.`);
        card.effect = `${t.name} is controlled`;
    } else note(s, `${t.name} resists ${a.name}'s Mental Control.`);
    closeCard(s, card, t);
}
// Spent by Molecular Disruption: half movement until weakUntil (campaign clock), in this and later fights that day.
// Fields and density changes raised in an earlier fight within the hour (a.lasting, campaign seconds) come back.
function restoreLasting(s) { for (const a of s.actors) { if (!a.lasting?.length) continue; for (const c of a.lasting) { const left = c.untilClock - fightClock(s); if (left <= 0 || conditionOf(a, c.kind)) continue; const { untilClock, ...rest } = c; addCondition(a, { ...rest, ends: { seconds: s.seconds + left } }); if (c.kind === 'density') a.effects = { ...a.effects, movementMultiplier: (a.effects?.movementMultiplier ?? 1) * c.data.speed }; } delete a.lasting; } }
function weaken(s) { restoreLasting(s); for (const a of s.actors) if (!a.weakApplied && (a.weakUntil ?? 0) > fightClock(s)) { a.weakApplied = true; a.effects = { ...a.effects, movementMultiplier: (a.effects?.movementMultiplier ?? 1) / 2 }; } }
// DENSITY CONTROL (2e numbers; Kurt 3 Dec 2026). Steps of 10%: each step denser takes 10% off size and speed and 1
// off the to-hit roll of anyone attacking; lighter the reverse. Two steps denser also takes 3 more off puncturing and
// slug-throwing attacks. 60 minutes. On the bar: yourself or a companion two steps denser, a foe two steps lighter.
function setDensity(s, t, steps, by) {
    if (t.species === 'robot' || t.kit) { note(s, `${t.name} is no living body: no change.`); return; }
    const old = conditionOf(t, 'density');
    if (old) t.effects = { ...t.effects, movementMultiplier: (t.effects?.movementMultiplier ?? 1) / old.data.speed };
    const speed = 1 - steps / 10;
    t.effects = { ...t.effects, movementMultiplier: (t.effects?.movementMultiplier ?? 1) * speed };
    addCondition(t, { kind: 'density', label: steps > 0 ? `Denser (${steps * 10}% smaller)` : `Lighter (${-steps * 10}% larger)`, source: by.id === t.id ? 'physical-4' : 'mental-7', ends: { seconds: s.seconds + 3600 }, changes: { hitAgainst: -steps }, data: { steps, speed } });
    note(s, `${by.name} makes ${by.id === t.id ? 'their own body' : t.name} ${steps > 0 ? 'denser' : 'lighter'}: ${steps > 0 ? 'smaller' : 'larger'} by ${Math.abs(steps) * 10}%, ${steps > 0 ? 'harder' : 'easier'} to hit (${steps > 0 ? '-' : '+'}${Math.abs(steps)}), speed ${Math.round(speed * 100)}%, for an hour.`);
}
const PUNCTURING = ['arrow', 'crossbow', 'spear', 'javelin', 'lance', 'polearm'];
export const densityShield = (t, weaponId) => (conditionOf(t, 'density')?.data.steps ?? 0) >= 2 && PUNCTURING.includes(weaponId) ? -3 : 0;
// A field's points soak what it can; spent, it collapses. Mental attacks, leeching and poison pass through.
const THROUGH = ['mental', 'leech', 'poison'];
function fieldSoak(s, holder, kind, amount, verb) {
    const f = conditionOf(holder, kind); if (!f || amount <= 0) return amount;
    const soak = Math.min(f.data.points, amount);
    f.data = { ...f.data, points: f.data.points - soak };
    note(s, `${verb}: ${soak} damage spent on the field (${f.data.points} left).`);
    if (f.data.points <= 0) { removeCondition(holder, kind); note(s, `${holder.name}'s ${kind === 'trapped' ? 'prison of force' : f.label.toLowerCase()} collapses.`); }
    return amount - soak;
}
// ABSORPTION (1e types, rolled at creation; lasers are heat, Kurt 3 Dec 2026): an extra store of damage of one type,
// as large as the hit point score, kept apart from ordinary damage; it clears as ordinary damage heals (2e).
const ABSORB_TYPES = { cold: ['cold'], heat: ['heat', 'energy', 'fire'], light: ['light'], paralysis: ['paralysis-ray'], radiation: ['radiation'], mental: ['mental'] };
function absorb(s, t, amount, type) {
    const k = t.effects?.absorbs; if (!k || amount <= 0 || !ABSORB_TYPES[k]?.includes(type)) return amount;
    const room = Math.max(0, t.maxHp - (t.absorbed ?? 0)), take = Math.min(room, amount);
    if (!take) return amount;
    t.absorbed = (t.absorbed ?? 0) + take;
    note(s, `${t.name} absorbs ${take} ${k} damage (${t.absorbed} of ${t.maxHp} absorbed).`);
    return amount - take;
}
// REFLECTION (2e; Kurt 3 Dec 2026): standing still and concentrating, all of the damage of the first turn in which the
// mutant is attacked goes back to the attacker, half in the second, a quarter after; a turn without attacks starts over.
function reflect(s, t, a, amount, ctx) {
    if (!a || a.id === t.id || amount <= 0 || ctx.reflected || !conditionOf(t, 'reflecting')) return amount;
    const r = t.reflectStreak, n = r?.round === s.round ? r.n : r?.round === s.round - 1 ? r.n + 1 : 1;
    t.reflectStreak = { round: s.round, n };
    const back = Math.floor(amount * (n === 1 ? 1 : n === 2 ? .5 : .25));
    if (!back) return amount;
    note(s, `${t.name} reflects ${back} damage back at ${a.name}.`);
    hurt(s, a, back, t, { ...ctx, reflected: true });
    return amount - back;
}
function releaseControl(s, host, holder, text) {
    if (!host) return;
    Object.assign(host, { side: host.trueSide ?? 'right' }); delete host.controlledBy; delete host.trueSide; delete host.ally;
    if (holder) { removeCondition(holder, 'controlling'); if (helplessOf(holder)?.why === 'in another body') removeCondition(holder, 'helpless'); }
    if (text) note(s, text);
}
// The controller shares the host's fate (1e): knocked out with it, or dead with it.
function controlLink(s, host, fate, seconds = 0) {
    if (!host.controlledBy) return;
    const holder = s.actors.find(x => x.id === host.controlledBy);
    releaseControl(s, host, holder, null);
    if (!holder) return;
    if (fate === 'dies') { holder.hp = 0; holder.dying = false; note(s, `${holder.name} dies with the body ${holder.name} held.`); }
    else { addCondition(holder, helplessCondition('unconscious', s.seconds + seconds, 'mental-25')); note(s, `${holder.name} is knocked out with ${host.name}.`); }
}
function releaseAll(s) { for (const h of s.actors.filter(x => x.controlledBy)) { const holder = s.actors.find(x => x.id === h.controlledBy); releaseControl(s, h, holder, `${holder?.name ?? 'The controller'} returns to ${holder ? 'their own' : 'its'} body; ${h.name} is free.`); } }
function attackInRange(a, t, action, mode) { const d = dist(a, t); if (action === 'knockout')
    return mode === 'missile' ? KO_MISSILES.includes(a.equipment?.weaponId) && d <= 2 * (getWeapon(a.equipment.weaponId).range ?? 0) : adjacent(a, t); if (action === 'rouse' || action === 'tieUp')
    return adjacent(a, t); if (MIND_RANGE[action])
    return d <= MIND_RANGE[action]; if (action === 'laser')
    return d <= 200; if (action === 'weapon') {
    const w = getWeapon(a.equipment.weaponId);
    return mode === 'missile' ? d <= 2 * (w.range ?? 0) : adjacent(a, t);
} if (action === 'radiate')
    return !!a.radiate && d <= a.radiate.range; if (action === 'natural' || action === 'plant-8' || action === 'plant-14' || action === 'physical-7')
    return adjacent(a, t); if (action === 'mental-24' || action === 'physical-10' || action === 'plant-16')
    return d <= 15; if (action === 'physical-37' || action === 'physical-42' || action === 'plant-33')
    return d <= 10; if (action === 'paralysis')
    return adjacent(a, t); if (action === 'slug')
    return !!a.kit?.slug && d <= a.kit.slug.range; if (action === 'gas')
    return !!a.kit?.gas && d <= a.kit.gas.range; return false; }
export function planPlayer(s, plan) { if (s.status !== 'active')
    throw Error('Encounter ended'); return validatePlan(s, s.actors.find(a => a.id === 'player'), plan); }
// How a creature or companion fights without orders (automated-referee policy; the book gives none):
// 1. Sonic Attack when it is ready, a foe is inside it and no friend is.
// 2. Hand to hand with anyone adjacent. A fighter whose only weapon is a missile weapon keeps shooting.
// 3. A ranged attack (missile weapon, Heat Generation, Radiated Eyes, Mental Blast, a creature's radiation) at the
//    nearest foe in range with a clear line of sight.
// 4. With a ranged attack but no shot: walk, at normal pace, to the nearest square that gives one, and shoot from it.
// 5. Otherwise close in by the way round walls.
const AI_POWERS = [['physical-10', 15], ['plant-16', 15], ['physical-37', 10], ['mental-24', 15]], AI_SONIC = ['physical-42', 'plant-33'];
function powerReady(s, a, id) { const last = a.uses?.[id]; if (last == null) return true; return s.round - last >= (id === 'mental-24' ? 2 : PHYSICAL_POWER_RULES[{ 'plant-16': 'physical-10', 'plant-33': 'physical-42' }[id] ?? id].interval); }
function aiPlan(s, a) {
    const foes = s.actors.filter(x => x.side !== a.side && active(x)).sort((p, q) => dist(a, p) - dist(a, q)), t = foes[0] ?? s.actors.find(x => x.side !== a.side);
    const here = { x: a.x, y: a.y }, stay = { move: here, pace: 'normal' }, has = id => !!a.mutations?.includes(id), weaponId = a.equipment?.weaponId ?? null;
    const tired = !!weaponId && getWeapon(weaponId).wc <= weaponFatigue(a), bow = !!weaponId && modeFor(a) === 'missile';
    if (!active(t))
        return { action: 'rest', ...stay };
    if (a.kit) return robotPlan(s, a, foes, t);
    const sonic = AI_SONIC.find(id => has(id) && powerReady(s, a, id));
    if (sonic && foes.some(f => dist(a, f) <= 10) && !s.actors.some(x => x.id !== a.id && x.side === a.side && active(x) && dist(a, x) <= 10))
        return { action: sonic, targetId: t.id, ...stay };
    const hand = a.natural ? 'natural' : has('physical-7') ? 'physical-7' : weaponId && !bow && !tired ? 'weapon' : null, beside = foes.find(f => adjacent(a, f));
    if (beside && hand)
        return { action: hand, targetId: beside.id, mode: 'melee', ...stay };
    const ranged = [];
    if (bow && !tired) ranged.push({ action: 'weapon', mode: 'missile', range: 2 * getWeapon(weaponId).range });
    for (const [id, range] of AI_POWERS) if (has(id) && powerReady(s, a, id)) ranged.push({ action: id, range, skip: id === 'mental-24' ? 'robot' : null });
    if (!a.natural && a.radiate) ranged.push({ action: 'radiate', range: a.radiate.range });
    const shot = from => { for (const o of ranged) { const f = foes.find(f => f.species !== o.skip && dist(from, f) <= o.range && lineOfSight(s, from, f)); if (f) return { action: o.action, targetId: f.id, mode: o.mode ?? 'melee' }; } return null; };
    const now = shot(here);
    if (now)
        return { ...now, ...stay };
    const span = Math.ceil(movementLimit(a) / GRID_METERS);
    if (ranged.length) {
        let best = null;
        for (let y = Math.max(0, a.y - span); y <= Math.min(s.height - 1, a.y + span); y++)
            for (let x = Math.max(0, a.x - span); x <= Math.min(s.width - 1, a.x + span); x++) {
                const path = findPath(s, a.id, x, y), plan = path?.length ? shot({ x, y }) : null, cost = plan ? pathDistance(a, path) : 0;
                if (plan && (!best || cost < best.cost)) best = { ...plan, move: { x, y }, pace: 'normal', cost };
            }
        if (best) { const { cost, ...plan } = best; return plan; }
    }
    if (!hand && !ranged.length && tired)
        return { action: 'rest', ...stay };
    /* Close by the way round: squares are ranked by steps to the target around walls, then by distance. */
    const reach = GRID_METERS * Math.SQRT2 + 1e-8, steps = flood(s, t), rank = p => (steps.get(`${p.x},${p.y}`) ?? 1e6) + dist(p, t) / 1e4;
    let best = here, d = rank(a);
    for (let y = Math.max(0, a.y - span); y <= Math.min(s.height - 1, a.y + span); y++)
        for (let x = Math.max(0, a.x - span); x <= Math.min(s.width - 1, a.x + span); x++) {
            const nd = rank({ x, y });
            if (nd < d && findPath(s, a.id, x, y) !== null) { best = { x, y }; d = nd; }
        }
    return { action: hand && dist(best, t) <= reach ? hand : 'advance', targetId: t.id, mode: 'melee', move: best, pace: 'normal' };
}
// A robot with devices (automated-referee policy; it may move and fire in the same round, one type of device a round):
// a gas grenade when two or more foes stand within its cloud; the paralysis tentacles on anyone adjacent or reachable
// this round; otherwise the slug thrower, moving first if it must; else close in.
function robotPlan(s, a, foes, t) {
    const k = a.kit, here = { x: a.x, y: a.y }, stay = { move: here, pace: 'normal' };
    const cloud = k.gas?.count > 0 ? foes.find(f => dist(a, f) <= k.gas.range && lineOfSight(s, a, f) && foes.filter(o => dist(f, o) <= k.gas.radius).length >= 2) : null;
    if (cloud) return { action: 'gas', targetId: cloud.id, mode: 'missile', ...stay };
    const touchable = foes.filter(f => !rodBlocked(f)), beside = touchable.find(f => adjacent(a, f));
    if (beside && k.paralysis) return { action: 'paralysis', targetId: beside.id, mode: 'melee', ...stay };
    const span = Math.ceil(movementLimit(a) / GRID_METERS);
    let best = null, mark = touchable[0];
    if (k.paralysis && mark)
        for (let y = Math.max(0, a.y - span); y <= Math.min(s.height - 1, a.y + span); y++)
            for (let x = Math.max(0, a.x - span); x <= Math.min(s.width - 1, a.x + span); x++) {
                if (!adjacent({ x, y }, mark)) continue;
                const path = findPath(s, a.id, x, y);
                if (path === null) continue;
                const cost = pathDistance(a, path);
                if (!best || cost < best.cost) best = { p: { x, y }, cost };
            }
    if (best) return { action: 'paralysis', targetId: mark.id, mode: 'melee', move: best.p, pace: 'normal' };
    const shoot = from => k.slug ? foes.find(f => dist(from, f) <= k.slug.range && lineOfSight(s, from, f)) : null, now = shoot(here);
    if (now) return { action: 'slug', targetId: now.id, mode: 'missile', ...stay };
    const steps = flood(s, t), rank = p => (steps.get(`${p.x},${p.y}`) ?? 1e6) + dist(p, t) / 1e4;
    let to = here, d = rank(a);
    for (let y = Math.max(0, a.y - span); y <= Math.min(s.height - 1, a.y + span); y++)
        for (let x = Math.max(0, a.x - span); x <= Math.min(s.width - 1, a.x + span); x++) {
            const nd = rank({ x, y });
            if (nd < d && findPath(s, a.id, x, y) !== null) { to = { x, y }; d = nd; }
        }
    const then = shoot(to);
    return then ? { action: 'slug', targetId: then.id, mode: 'missile', move: to, pace: 'normal' } : { action: 'advance', targetId: t.id, mode: 'melee', move: to, pace: 'normal' };
}
function note(s, msg) { s.log.push(msg); }
function moveActor(s, a, p) { if (!active(a))
    return false; if (conditionOf(a, 'trapped')) return true; const to = p.move; if (!to)
    return true; const path = findPath(s, a.id, to.x, to.y, p.pace ?? 'normal'); if (!path) {
    note(s, `${a.name}: planned destination blocked; remains in place.`);
    return false;
} if (path.length) {
    const meters = pathDistance(a, path);
    a.x = to.x;
    a.y = to.y;
    note(s, `${a.name} moves ${+meters.toFixed(1)} m.`);
} return true; }
function hurt(s, t, amount, a, ctx = {}) { const before = t.hp; if (before <= 0)
    return 0; const type = ctx.damageType ?? 'ordinary';
    if (!THROUGH.includes(type)) { if (a && a.id !== t.id && conditionOf(a, 'trapped')) { fieldSoak(s, a, 'trapped', amount, `${a.name} batters the repulsion field`); return 0; } amount = fieldSoak(s, t, 'trapped', amount, `The repulsion field around ${t.name} takes the blow`); amount = fieldSoak(s, t, 'forceField', amount, `${t.name}'s field takes the blow`); if (!amount) return 0; }
    amount = reflect(s, t, a, amount, ctx); amount = absorb(s, t, amount, type); if (!amount) return 0;
    if (amount > 0 && t.leech?.points > 0 && fightClock(s) < t.leech.until) { const soak = Math.min(t.leech.points, amount); t.leech = { ...t.leech, points: t.leech.points - soak }; amount -= soak; note(s, `${t.name}'s leeched life soaks ${soak} damage.`); if (!amount) return 0; } if (amount > 0) t.hurtAt = s.seconds; const updated = receiveDamage(t, amount, ctx); Object.assign(t, updated); note(s, `${t.name} takes ${t.lastDamage} damage${t.side === 'left' ? ` (${before} → ${t.hp} HP)` : ''}.`); if (t.hp === 0) {
    // A robot fighting with its devices is destroyed outright: no dying stroke (ruling).
    t.dying = !t.kit && !t.acted && !t.fled && a && adjacent(a, t) && t.lastDamage - before < before / 2 && t.lastDamage >= before;
    t.dyingTarget = t.dying ? a.id : null;
    note(s, `${t.name} falls${t.dying ? ' (close-range dying stroke eligible)' : ''}.`);
    controlLink(s, t, 'dies');
} return before - t.hp; }
function advanceMS(s, a, key) { if (a.species === 'robot' || a.mutations.includes('mental-27'))
    return; a[key] = (a[key] ?? 0) + 1; if (a[key] % (a.effects.mentalGainEvery ?? 5) === 0 && a.attributes.MS < 18) {
    a.attributes.MS++;
    a.effects.mentalResistance = Math.min(18, (a.effects.mentalResistance ?? a.attributes.MS - 1) + 1);
    note(s, `${a.name} gains 1 Mental Strength after ${a.effects.mentalGainEvery === 10 ? 'ten' : 'five'} ${key === 'mentalSuccesses' ? 'damaging attacks' : 'successful defenses'}.`);
} }
// ATTACK CARDS: the facts behind an attack's log lines (what was used, the roll and each modifier, the matrix it was
// read on, the damage dice, the target's hit points after), for the chat card (gamma-world/game-log.js). The text
// lines stay in s.log as before; a card covers log lines at..end-1 and is drawn in their place.
function openCard(s, a, t, data) { const c = { at: s.log.length, end: null, round: s.round, attacker: a.name, attackerSide: a.side, target: t?.name ?? null, targetId: t?.id ?? null, ...data }; (s.cards ??= []).push(c); return c; }
function closeCard(s, c, t) { c.end = s.log.length; if (t) c.hp = { now: Math.max(0, t.hp), max: t.maxHp, side: t.side, helpless: helplessOf(t)?.why ?? null, robot: t.species === 'robot' }; }
const mods = list => list.filter(([, v]) => v).map(([label, value]) => ({ label, value }));
const diceText = (n, sides, extra = 0, flat = 0) => `${n > 1 ? n : ''}d${sides}${extra ? ` + ${extra}d6` : ''}${flat ? ` ${flat > 0 ? '+' : '−'} ${Math.abs(flat)}` : ''}`;
function resultRoll(s, a, t, r) { note(s, `${a.name} → ${t.name}: ${r.reason ?? (r.roll === null ? String(r.target) : `d20 ${r.roll} vs ${r.target}`)}${r.reason ? '' : r.hit ? ' HIT' : ' MISS'}.`); }
// Poison and radiation delivered by a creature (pp.28-29 matrices through characterHazard). A number is dice of
// damage, D on the poison matrix kills unless the poison is paralytic, and the radiation matrix can kill or mutate.
// POISON MATRIX text: the matching antidote within 2 melee rounds of a D saves the victim, who takes 2d6; another
// antidote works 50% of the time, 10% more or less per level of difference. A victim carrying no antidote dies at once.
// Policy while there are no companions: a paralysed lone survivor cannot take an antidote and is killed.
function exposure(s, a, victim, kind, intensity, rng, { paralytic = false, stone = false } = {}) {
    if (!active(victim)) return;
    if (kind === 'radiation' && victim.species === 'robot') { s.pendingRulings.push(`${victim.name}: radiation vs robot requires referee ruling`); note(s, 'Robot radiation result not automated.'); return; }
    const o = characterHazard(victim, kind, intensity, rng), resisted = kind === 'poison' ? victim.effects.poisonResistance : victim.effects.radiationResistance;
    const label = `${kind === 'poison' ? (paralytic ? 'Paralytic poison' : 'Poison') : 'Radiation'} intensity ${intensity} vs ${resisted}`;
    const kill = why => { note(s, `${label}: ${why}`); victim.hp = 0; victim.dying = false; note(s, `${victim.name} falls.`); };
    if (o.outcome === 'immune') note(s, `${label}: ${victim.name} is immune.`);
    else if (o.outcome === 'damage') { if (o.damage > 0) { note(s, `${label}: ${o.cell}d6.`); hurt(s, victim, o.damage, null, { damageType: kind, damageDice: o.cell }); } else note(s, `${label}: no effect.`); }
    else if (o.outcome === 'fatal-poison' && paralytic) { note(s, `${label}: D. The poison is paralytic.`); makeHelpless(s, victim, 'paralysed', 20 - (victim.attributes?.CN ?? 10)); if (a?.drain) victim.drainedBy = a.id; }
    else if (o.outcome === 'fatal-poison' && victim.antidotes?.length) { addCondition(victim, poisonCondition(intensity, s.round + 2, stone, a.name ?? null)); note(s, `${label}: D. ${victim.name} will ${stone ? 'turn to stone' : 'die'} unless an antidote works within 2 melee rounds.`); }
    else if (o.outcome === 'fatal-poison') kill(stone ? `${victim.name} turns to stone.` : `fatal, and there is no antidote. ${victim.name} dies.`);
    else if (o.outcome === 'death') kill(`fatal. ${victim.name} dies.`);
    else { note(s, `${label}: ${o.outcome === 'defect' ? 'D, survived (20%) with a mutational defect' : 'M, a new mutation'}, to appear in one week.`); s.pendingRulings.push(`${victim.name}: ${o.outcome} manifests in 7 days`); if (victim.id === 'player' || victim.pc) (s.pendingEffects ??= []).push({ kind: o.outcome, actorId: victim.id }); }
}
// HELPLESS: paralysed, stunned or knocked out. Out of the fight (no actions, not a target) until the time runs out.
// Robots are not affected. Minutes run on the fight clock (10 seconds a melee round).
function makeHelpless(s, t, why, minutes) {
    if (!active(t)) return;
    if (t.species === 'robot') { note(s, `${t.name} is a robot: no effect.`); return; }
    const m = Math.max(1, minutes);
    addCondition(t, helplessCondition(why, s.seconds + m * 60));
    note(s, `${t.name} is ${why} for ${spanText(m)}.`);
    if (why.includes('unconscious')) controlLink(s, t, 'unconscious', m * 60);
}
export function spanText(minutes) { const h = Math.floor(minutes / 60), m = minutes % 60, part = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`; return h ? (m ? `${part(h, 'hour')} ${part(m, 'minute')}` : part(h, 'hour')) : part(m, 'minute'); }
// A paralysis rod needs bare skin: armour or a force field keeps it off (ordinary clothing is ignored; ruling).
export const rodBlocked = t => (t.equipment?.armorId ?? 'none') !== 'none' || !!t.forceField || !!conditionOf(t, 'forceField');
// The fight won, the unconscious foes are tied up at leisure: prisoners, worth their experience as if defeated.
// Rope (Kurt, 16 Dec 2026): an unconscious enemy can be tied up if the party has rope. A fighter carries rope: true or
// false (fight-rules.js: rope or travel supplies in the survivor's or a companion's pack); a side where no one says
// either way (the lab, creatures) is not held to it.
export function sideHasRope(s, side) { const mine = s.actors.filter(a => a.side === side && a.hp > 0); return mine.some(a => a.rope === true) || !mine.some(a => a.rope === false); }
function takePrisoners(s) { releaseAll(s); const rope = sideHasRope(s, 'left'); for (const a of s.actors) if (a.side === 'right' && a.hp > 0 && !a.fled && !a.captive && canBeBound(a)) { if (rope) { a.captive = true; note(s, `${a.name} is tied up: a prisoner.`); } else note(s, `${a.name} lies ${helplessOf(a).why}. With no rope, it is left where it fell.`); } }
function wake(s) {
    for (const a of s.actors) { const c = conditionOf(a, 'helpless'); if (c && a.hp > 0 && conditionEnded(c, s)) { note(s, `${a.name} ${c.data.why === 'unconscious' ? 'comes round' : 'can move again'}.`); removeCondition(a, 'helpless'); a.stun = 0; } }
}
// A robot's devices (ROBOTIC UNITS: robots are treated like creatures, to hit by hit dice; one type of weapon a round).
// paralysis: the paralysis rods, carried at 3 m on the padded tentacles, which do no damage themselves (ruling, 1 Dec
//   2026). Two touches a round. 2e PARALYSIS ROD: a touch on bare skin causes unconsciousness and paralysis for 4d4
//   hours, and the victim can't be woken early. Armour or a force field keeps it off.
// slug: slug thrower, "stunning damage"; when it reaches half the target's hit points the target falls unconscious for
//   1-6 minutes and wakes with the stunning damage gone. Kept apart from hit points (ruling).
// gas: a stun gas grenade (the book's "sleep" grenade read as STUN GRENADE): 10 m radius, each being in it makes a
//   poison save against a random intensity (3d6, ruling); a D result stuns for 20 minutes less one per point of CN.
function robotDevice(s, a, t, action, rng) {
    const k = a.kit, cn = x => x.attributes?.CN ?? 10;
    if (action === 'paralysis') {
        if (rodBlocked(t)) { note(s, `${a.name}: the ${k.paralysis.name} cannot reach bare skin on ${t.name}.`); return; }
        for (let n = 0; n < (k.paralysis.attacks ?? 1) && active(t); n++) {
            const r = physicalAttack({ ac: t.armorClass, hd: a.hd, damageDice: 1, damageSides: 6, hitModifier: conditionChange(t, 'hitAgainst'), rng });
            const card = openCard(s, a, t, { kind: 'attack', via: k.paralysis.name.replace(/s$/, ''), roll: r.roll, need: r.target, hit: r.hit, mods: [], basis: `${a.hd} HD vs AC ${t.armorClass}, bare skin` });
            note(s, `${a.name} → ${t.name}: ${k.paralysis.name} d20 ${r.roll} vs ${r.target} ${r.hit ? 'HIT' : 'MISS'}.`);
            if (r.hit) { const h = dice(4, 4, rng); makeHelpless(s, t, 'unconscious and paralysed', h * 60); card.effect = `Unconscious and paralysed 4d4 = ${h} hours`; }
            closeCard(s, card, t);
        }
        return;
    }
    if (action === 'slug') {
        const r = physicalAttack({ ac: t.armorClass, hd: a.hd, damageDice: k.slug.dice, damageSides: 6, hitModifier: conditionChange(t, 'hitAgainst') + ((conditionOf(t, 'density')?.data.steps ?? 0) >= 2 ? -3 : 0), rng });
        const card = openCard(s, a, t, { kind: 'attack', via: k.slug.name, roll: r.roll, need: r.target, hit: r.hit, mods: [], basis: `${a.hd} HD vs AC ${t.armorClass}, ${Math.round(dist(a, t))} m` });
        note(s, `${a.name} → ${t.name}: ${k.slug.name} d20 ${r.roll} vs ${r.target} ${r.hit ? 'HIT' : 'MISS'}.`);
        if (!r.hit) { closeCard(s, card, t); return; }
        if (t.species === 'robot') { note(s, `Rubber slugs do nothing to ${t.name}.`); card.effect = 'Rubber slugs: no effect on a robot'; closeCard(s, card, t); return; }
        t.stun = (t.stun ?? 0) + r.damage;
        note(s, `${t.name} takes ${r.damage} stunning damage (${t.stun} of ${Math.ceil(t.maxHp / 2)}).`);
        card.effect = `${k.slug.dice}d6 = ${r.damage} stunning damage (${t.stun} of ${Math.ceil(t.maxHp / 2)})`;
        if (t.stun >= Math.ceil(t.maxHp / 2)) makeHelpless(s, t, 'unconscious', die(6, rng));
        closeCard(s, card, t);
        return;
    }
    k.gas.count--;
    note(s, `${a.name} fires a ${k.gas.name} at ${t.name} (${k.gas.count} left): a ${k.gas.radius} m cloud.`);
    for (const v of s.actors.filter(x => x.id !== a.id && active(x) && dist(t, x) <= k.gas.radius)) {
        if (v.species === 'robot') continue;
        const intensity = dice(3, 6, rng), o = characterHazard(v, 'poison', intensity, rng);
        if (o.outcome === 'immune') note(s, `${v.name} is immune to the gas.`);
        else if (o.outcome === 'fatal-poison') { note(s, `Gas intensity ${intensity} vs ${v.effects.poisonResistance}: D.`); makeHelpless(s, v, 'stunned', 20 - cn(v)); }
        else note(s, `Gas intensity ${intensity} vs ${v.effects.poisonResistance}: ${v.name} keeps standing.`);
    }
}
// The 2 melee rounds allowed for an antidote have passed.
function poisonTick(s) {
    for (const a of s.actors) { const c = conditionOf(a, 'poisoned'); if (active(a) && c && conditionEnded(c, s)) { note(s, `No antidote in time: ${a.name} ${c.data.stone ? 'turns to stone' : 'dies of poison'}.`); a.hp = 0; a.dying = false; removeCondition(a, 'poisoned'); } }
}
function attack(s, a, t, p, rng) {
    if (!t || !active(t))
        return;
    const action = p.action;
    if (!lineOfSight(s, a, t)) {
        note(s, `${a.name}: line of sight blocked.`);
        return;
    }
    if (!attackInRange(a, t, action, p.mode)) {
        note(s, `${a.name}: target moved out of range.`);
        return;
    }
    const d = dist(a, t);
    observe(a, action);
    // Cover counts for blows that roll against armour class: weapons, natural attacks, the laser and directed physical mutation attacks (referee's ruling). Not mental attacks or area powers.
    const directed = PHYSICAL_POWER_RULES[{ 'plant-16': 'physical-10', 'plant-33': 'physical-42' }[action] ?? action], rolled = ['laser', 'weapon', 'natural', 'plant-8', 'knockout'].includes(action) || !!directed && !directed.area, behind = rolled && !adjacent(a, t) ? coverOf(s, t) : null, shelter = behind?.solid ? behind : null, own = shelter ? { hit: shelter.hit } : null, ac = t.armorClass;
    if (shelter)
        note(s, `${t.name} is in solid cover: ${shelter.hit} to hit from a distance.`);
    if (MIND_RANGE[action]) {
        mindAttack(s, a, t, p, rng);
        return;
    }
    if (action === 'knockout') {
        const why = knockoutBlock(a, t);
        if (why) { note(s, `${a.name}: ${why}.`); return; }
        addCondition(a, exposedCondition(s.round));
        const w = a.equipment?.weaponId ? getWeapon(a.equipment.weaponId) : null, far = p.mode === 'missile' && d > (w?.range ?? 0) ? -5 : 0;
        const bonus = (own?.hit ?? 0) + conditionChange(a, 'hitModifier') + conditionChange(t, 'hitAgainst') + far;
        let r;
        if (w) r = equipmentAttack({ character: a, weaponId: 'club', targetAC: ac, large: t.large, distance: 0, mode: 'melee', fatigue: 0, situation: bonus, rng });
        else { const roll = die(20, rng), need = naturalTarget(ac, 1); r = { roll, target: need, hit: roll + bonus + (a.effects?.hitModifier ?? 0) >= need }; }
        const card = openCard(s, a, t, { kind: 'attack', via: `${w ? w.name : 'Fists'}: knock out`, mode: p.mode, roll: r.roll, need: r.target ?? null, hit: !!r.hit,
            mods: mods([['DX', w ? dexterityHitModifier(a.attributes?.DX ?? 10) : 0], ['mutation', a.effects?.hitModifier], ...conditionMods(a), ['target exposed', conditionChange(t, 'hitAgainst')], ['cover', own?.hit], ['long range', far]]),
            basis: `${w ? 'as a club, WC 1' : 'natural, Matrix II column 1'} vs AC ${ac}; no damage` });
        note(s, `${a.name} tries to knock ${t.name} out (no damage): d20 ${r.roll} vs ${r.target} ${r.hit ? 'HIT' : 'MISS'}. ${a.name} is exposed: +3 to hit them until their next turn.`);
        if (r.hit) {
            const cn = t.attributes?.CN ?? 10, c = attributeCheck(cn, 5, rng);
            if (c.success) { note(s, `${t.name} checks CN ${cn} x 5: d100 ${c.roll} vs ${c.target}, and shrugs it off.`); card.effect = `CN x 5: d100 ${c.roll} vs ${c.target}, shrugged off`; }
            else { const m = die(10, rng); card.effect = `CN x 5: d100 ${c.roll} vs ${c.target}, unconscious ${m} minute${m === 1 ? '' : 's'}`; makeHelpless(s, t, 'unconscious', m); }
        }
        closeCard(s, card, t);
        return;
    }
    if (action === 'laser') {
        const r = laserAttack(a.artifact, { ac: t.armorClass, coverAC: 0, hitModifier: (own?.hit ?? 0) + conditionChange(a, 'hitModifier') + conditionChange(t, 'hitAgainst') + (a.effects?.hitModifier ?? 0) + (a.effects?.weaponHitModifier ?? 0) + (a.effects?.intuitionHit ?? 0), distance: d, deflections: t.laserDeflections ?? 0, rng });
        const card = openCard(s, a, t, { kind: 'attack', via: a.artifact.definition?.name ?? 'Laser', roll: r.roll ?? null, need: r.target ?? null, hit: !!r.hit && !r.deflected, mods: mods([['mutation', a.effects?.hitModifier], ...conditionMods(a), ['target exposed', conditionChange(t, 'hitAgainst')], ['military genius', a.effects?.weaponHitModifier], ['intuition', a.effects?.intuitionHit], ['cover', own?.hit]]), basis: `vs AC ${ac}, ${Math.round(d)} m`, reason: !r.works ? 'fails to operate' : r.deflected ? 'deflected' : null, note: `${r.artifact.charges} shots left` });
        a.artifact = r.artifact;
        t.laserDeflections = r.deflections;
        note(s, `${a.name}: laser ${!r.works ? 'fails to operate' : r.deflected ? 'deflected' : r.hit ? 'hits' : 'misses'}; ${a.artifact.charges} shots left.`);
        if (r.hit && !r.deflected) {
            const more = (a.effects?.combatExtraDice ?? 0) + (a.effects?.weaponExtraDice ?? 0);
            hurt(s, t, r.damage + dice(more, 6, rng) + (a.effects?.intuition ? 3 * 5 : 0), a, { damageType: 'energy', damageDice: 5 });
            card.damage = { dice: `5d6${more ? ` + ${more}d6` : ''}${a.effects?.intuition ? ' + 15' : ''}`, total: t.lastDamage };
        }
        closeCard(s, card, t);
        return;
    }
    if (action === 'weapon') {
        const f = weaponFatigue(a), w = getWeapon(a.equipment.weaponId), card = openCard(s, a, t, { kind: 'attack', via: w.name, mode: p.mode, note: p.secondBlow ?? null });
        const r = equipmentAttack({ character: a, weaponId: a.equipment.weaponId, targetAC: ac, large: t.large, distance: d, mode: p.mode, fatigue: f, situation: (own?.hit ?? 0) + conditionChange(a, 'hitModifier') + conditionChange(t, 'hitAgainst') + densityShield(t, a.equipment?.weaponId), rng });
        resultRoll(s, a, t, r);
        if (f)
            note(s, `Fatigue reduces weapon class by ${f}.`);
        if (r.hit)
            hurt(s, t, r.damage, a, { damageDice: r.damageDice });
        const prof = weaponDamageProfile(a, w.id, t.large);
        Object.assign(card, { roll: r.roll, need: r.target ?? null, hit: !!r.hit, reason: r.reason ?? null,
            mods: mods([['DX', dexterityHitModifier(a.attributes?.DX ?? 10)], ['mutation', a.effects?.hitModifier], ...conditionMods(a), ['target exposed', conditionChange(t, 'hitAgainst')], ['military genius', a.effects?.weaponHitModifier], ['intuition', a.effects?.intuitionHit], ['cover', own?.hit], ['long range', r.rangePenalty]]),
            basis: `WC ${r.effectiveWC ?? w.wc}${f ? ` (${w.wc} − ${f} tired)` : ''} vs AC ${ac}${p.mode === 'missile' ? `, ${Math.round(d)} m` : ''}${t.large ? ', large target' : ''}`,
            ...(r.hit ? { damage: { dice: diceText(prof.count, prof.sides, prof.extra, prof.flat), total: t.lastDamage } } : {}) });
        closeCard(s, card, t);
        return;
    }
    if (action === 'mental-24') {
        if (t.species === 'robot') {
            note(s, 'Ordinary mental blast has no effect on a robot (sandbox policy).');
            return;
        }
        const r = mentalBlast({ attacker: a, defender: t, distance: d, round: s.round, lastUsedRound: a.uses[action] ?? null, rng });
        a.uses[action] = s.round;
        const card = openCard(s, a, t, { kind: 'mental', via: 'Mental blast', roll: r.roll ?? null, need: r.target ?? null, hit: !!r.hit, reason: r.reason ?? null, mods: [], basis: `MS ${a.attributes?.MS ?? '?'} vs MS ${t.effects?.mentalResistance ?? t.attributes?.MS ?? '?'} (mental attack matrix)` });
        resultRoll(s, a, t, r);
        const twice = doubled(a) === 2, damage = r.hit ? hurt(s, t, r.damage + (twice ? dice(3, 6, rng) : 0), a, { damageType: 'mental', damageDice: twice ? 6 : 3 }) : 0;
        if (r.hit) card.damage = { dice: twice ? '6d6 (Will Force)' : '3d6', total: t.lastDamage };
        closeCard(s, card, t);
        if (damage > 0)
            advanceMS(s, a, 'mentalSuccesses');
        else
            advanceMS(s, t, 'mentalDefenses');
        return;
    }
    if (action === 'natural' || action === 'plant-8') {
        const [n, sides] = action === 'plant-8' ? [1, 8] : a.natural;
        const card = openCard(s, a, t, { kind: 'attack', via: action === 'plant-8' ? 'Carnivorous jaws' : a.naturalName ?? 'Natural attack', note: p.secondBlow ?? null });
        const r = physicalAttack({ ac, hd: a.hd, damageDice: Math.max(1, n), damageSides: sides, hitModifier: (own?.hit ?? 0) + conditionChange(a, 'hitModifier') + conditionChange(t, 'hitAgainst') + (a.effects?.hitModifier ?? 0), rng });
        resultRoll(s, a, t, r);
        if (r.hit && n > 0)
            hurt(s, t, r.damage + moreDice(a, rng), a, { damageDice: n });
        Object.assign(card, { roll: r.roll, need: r.target ?? null, hit: !!r.hit, reason: r.reason ?? null, mods: mods([['mutation', a.effects?.hitModifier], ...conditionMods(a), ['target exposed', conditionChange(t, 'hitAgainst')], ['cover', own?.hit]]), basis: `${a.hd} HD vs AC ${ac}`, ...(r.hit && n > 0 ? { damage: { dice: diceText(n, sides), total: t.lastDamage } } : {}) });
        if (r.hit && action === 'natural' && a.poison) {
            observe(a, 'poison');
            exposure(s, a, t, 'poison', a.poison.intensity, rng, a.poison);
        }
        closeCard(s, card, t);
        return;
    }
    if (action === 'paralysis' || action === 'slug' || action === 'gas') { robotDevice(s, a, t, action, rng); return; }
    if (action === 'radiate') {
        note(s, `${a.name} gives off radiation, ${a.radiate.range} m radius.`);
        for (const victim of s.actors.filter(x => x.side !== a.side && active(x) && dist(a, x) <= a.radiate.range))
            exposure(s, a, victim, 'radiation', a.radiate.intensity, rng);
        return;
    }
    if (action === 'plant-14') {
        const n = a.plantCharge;
        if (!n)
            return;
        a.plantCharge = 0;
        a.uses[action] = s.round;
        hurt(s, t, dice(n * doubled(a), 6, rng) + moreDice(a, rng), a, { damageType: 'electrical', damageDice: n * doubled(a) });
        return;
    }
    const alias = { 'plant-16': 'physical-10', 'plant-33': 'physical-42' }[action] ?? action, rule = PHYSICAL_POWER_RULES[alias];
    if (!rule)
        throw Error('Power not implemented');
    if (a.uses[action] != null && s.round - a.uses[action] < rule.interval) {
        note(s, `${a.name}: power recovering.`);
        return;
    }
    a.uses[action] = s.round;
    const targets = rule.area ? s.actors.filter(x => x.id !== a.id && active(x)).filter(x => dist(a, x) <= rule.range) : [t];
    if (!rule.area) {
        const raw = die(20, rng), hit = raw + (own?.hit ?? 0) + conditionChange(a, 'hitModifier') + conditionChange(t, 'hitAgainst') + (a.effects?.hitModifier ?? 0), threshold = naturalTarget(ac, a.hd);
        const card = openCard(s, a, t, { kind: 'attack', via: rule.name ?? alias, roll: raw, need: threshold, hit: hit >= threshold, mods: mods([['mutation', a.effects?.hitModifier], ...conditionMods(a), ['target exposed', conditionChange(t, 'hitAgainst')], ['cover', own?.hit]]), basis: `${a.hd} HD vs AC ${ac}` });
        note(s, `${a.name}: power attack d20 ${hit} vs ${threshold}.`);
        closeCard(s, card, t);
        if (hit < threshold)
            return;
    }
    const power = physicalPower({ attacker: { ...a, mutations: [...a.mutations, alias], hp: Math.max(1, a.hp) }, mutationId: alias, targets: targets.map(x => ({ id: x.id, distance: rule.contact ? 0 : dist(a, x), touching: adjacent(a, x) })), round: s.round, multiplier: doubled(a), rng });
    if (doubled(a) === 2) note(s, `Will Force doubles ${a.name}'s ${rule.name ?? 'power'}.`);
    const more = moreDice(a, rng);
    for (const r of power.results) {
        const victim = s.actors.find(x => x.id === r.id);
        if (r.type === 'radiation') {
            if (victim.species === 'robot') {
                s.pendingRulings.push(`${victim.name}: radiation vs robot requires referee ruling`);
                note(s, 'Robot radiation result not automated.');
                continue;
            }
            const outcome = characterHazard(victim, 'radiation', r.intensity, rng);
            note(s, `Radiation intensity ${r.intensity}: ${outcome.outcome}.`);
            if (outcome.outcome === 'damage')
                hurt(s, victim, outcome.damage, a, { damageType: 'radiation' });
            else if (outcome.outcome === 'death') {
                victim.hp = 0;
                victim.dying = false;
            }
            else
                s.pendingRulings.push(`${victim.name}: ${outcome.outcome} manifests in 7 days`);
        }
        else
            hurt(s, victim, r.damage + more, a, { damageType: r.type, damageDice: r.damageDice });
    }
}
function act(s, a, p, rng, simultaneous = false) { if (!p || a.acted || a.fled || helplessOf(a) || !active(a) && !(a.dying || simultaneous))
    return; a.acted = true; if (conditionOf(a, 'reflecting')) removeCondition(a, 'reflecting'); if (!active(a) && !simultaneous) {
    if (p.action === 'advance' && a.side === 'right' && a.dyingTarget === p.targetId)
        p = { ...p, action: a.natural ? 'natural' : 'weapon', mode: 'melee' };
    if (!['weapon', 'natural', 'plant-8', 'physical-7', 'plant-14'].includes(p.action) || p.targetId !== a.dyingTarget || p.mode === 'missile') {
        note(s, `${a.name}: no legal dying stroke.`);
        return;
    }
    note(s, `${a.name} makes a dying stroke.`);
} if (p.action === 'flee') {
    a.fled = true;
    note(s, `${a.name} withdraws from the fight.`);
    return;
} if (p.action === 'rest') {
    if (a.equipment?.weaponId && weaponFatigue(a) > 0)
        a.rest++;
    note(s, `${a.name} rests (no attack this round).`);
    return;
} if (p.action === 'advance') {
    if (a.side === 'right') {
        const t = s.actors.find(x => x.id === p.targetId);
        if (t && active(t) && !a.natural && a.radiate && dist(a, t) <= a.radiate.range)
            attack(s, a, t, { ...p, action: 'radiate' }, rng);
        else if (t && active(t) && adjacent(a, t) && a.kit)
            { if (a.kit.paralysis && !rodBlocked(t)) attack(s, a, t, { ...p, action: 'paralysis', mode: 'melee' }, rng); }
        else if (t && active(t) && adjacent(a, t))
            attack(s, a, t, { ...p, action: a.natural ? 'natural' : 'weapon', mode: a.natural ? 'melee' : modeFor(a) }, rng);
    }
    a.fightRounds++;
    return;
} if (p.action === 'bind') {
    Object.assign(a, bindWounds(a));
    note(s, `${a.name} binds wounds.`);
    return;
} if (p.action === 'heal') {
    if (a.hp > 0) {
        const before = a.hp;
        Object.assign(a, totalHealing(a, fightClock(s)));
        note(s, `${a.name} uses Total Healing: ${before} to ${a.hp} HP.`);
    }
    return;
} if (MIND_AREA.includes(p.action)) {
    mindArea(s, a, p, rng);
    return;
} if (p.action === 'mental-7') {
    const t = s.actors.find(x => x.id === p.targetId);
    if (!t || t.hp <= 0) { note(s, `${a.name}: no one to change there.`); return; }
    useDaily(a, 'mental-7', fightClock(s));
    if (t.side !== a.side) guardsStepIn(s, a);
    setDensity(s, t, t.side === a.side ? 2 : -2, a);
    return;
} if (p.action === 'finish') {
    const t = s.actors.find(x => x.id === p.targetId);
    if (!t || t.hp <= 0 || t.side === a.side || !adjacent(a, t) || !(t.captive || canBeBound(t))) { note(s, `${a.name}: no helpless foe to finish there.`); return; }
    note(s, `${a.name} deals ${t.name} a killing blow. ${t.name} is dead.`);
    removeCondition(t, 'helpless'); delete t.captive; t.hp = 0; t.dying = false; t.dyingTarget = null;
    controlLink(s, t, 'dies');
    return;
} if (p.action === 'rouse' || p.action === 'tieUp') {
    const t = s.actors.find(x => x.id === p.targetId);
    if (!t || t.hp <= 0 || t.captive || !adjacent(a, t) || !(p.action === 'rouse' ? helplessOf(t)?.why === 'unconscious' : canBeBound(t))) { note(s, `${a.name}: no one to ${p.action === 'rouse' ? 'rouse' : 'tie up'} there.`); return; }
    if (p.action === 'rouse') { removeCondition(t, 'helpless'); t.stun = 0; note(s, `${a.name} rouses ${t.name} with water, a slap and a shake. ${t.name} comes round.`); }
    else if (!sideHasRope(s, a.side)) note(s, `${a.name} has no rope to tie ${t.name} up with.`);
    else { t.captive = true; note(s, `${a.name} ties up ${t.name}: a prisoner.`); }
    return;
} const t = s.actors.find(x => x.id === p.targetId); if (t && t.side !== a.side) guardsStepIn(s, a); try {
    attack(s, a, t, p, rng);
    if (a.effects.attacksPerRound > 1 && ['weapon', 'natural', 'plant-8'].includes(p.action) && t && active(t))
        attack(s, a, t, { ...p, secondBlow: 'Second blow (Increased Speed)' }, rng);
}
catch (err) {
    note(s, `${a.name}: ${err.message}`);
} a.fightRounds++; }
export function resolveRound(state, plan, opts = {}) { const s = roundStep(state, plan, opts); if (s !== state && s.status !== 'active') releaseAll(s); return stampClock(s); }
function roundStep(state, plan, { rng = Math.random } = {}) {
    const playerPlan = planPlayer(state, plan), s = migrateConditions(clone(state)), p = s.actors.find(a => a.id === 'player');
    const starting = s.actors.filter(active).map(a => a.id);
    for (const a of s.actors) {
        a.acted = false;
        a.dying = false;
        if (moraleDue(s, a)) {
            const m = moraleCheck({ intelligent: a.intelligent, rng });
            note(s, `${a.name} morale d10 ${m.roll}: ${m.holds ? 'holds' : 'flees'}.`);
            if (!m.holds)
                a.fled = true;
        }
    }
    const plans = new Map([[p.id, playerPlan]]);
    for (const a of s.actors.filter(a => a.side === 'right' && active(a)))
        plans.set(a.id, aiPlan(s, a));
    const side = which => { for (const a of s.actors.filter(a => a.side === which && active(a)))
        moveActor(s, a, plans.get(a.id) ?? {}); for (const a of s.actors.filter(a => a.side === which))
        act(s, a, plans.get(a.id), rng); };
    if (s.order.first === 'simultaneous') {
        for (const a of s.actors.filter(active))
            moveActor(s, a, plans.get(a.id) ?? {}); // simultaneous attacks use pre-attack targets; allow a killed combatant its declared counterattack
        for (const a of s.actors.filter(a => starting.includes(a.id) && !a.fled))
            act(s, a, plans.get(a.id), rng, true);
    }
    else {
        side(s.order.first);
        side(s.order.first === 'left' ? 'right' : 'left');
    }
    for (const a of s.actors) {
        if (active(a) && a.bleeding) {
            const old = a.hp;
            Object.assign(a, bleedingRound(a));
            note(s, `${a.name} bleeds ${old - a.hp} HP.`);
        }
        if (a.uses['plant-14'] !== s.round)
            a.plantCharge = Math.min(4, a.plantCharge + 1);
        a.dying = false;
    }
    poisonTick(s);
    s.seconds += 10;
    wake(s);
    const enemies = s.actors.filter(a => a.side === 'right');
    if (down(p))
        endDown(s, p);
    else if (p.fled)
        s.status = 'withdrawn';
    else if (enemies.every(a => !active(a))) {
        s.status = 'victory';
        takePrisoners(s);
        s.xpAwarded = enemies.filter(a => a.hp === 0 || a.captive).reduce((n, a) => n + (a.xpValue ?? a.maxHp), 0);
        p.experience += s.xpAwarded;
    }
    if (s.status === 'active') {
        s.round++;
        fadeBoosts(s);
        s.order = initiative({ leftHighDX: active(p) && p.attributes.DX >= 17, rightHighDX: enemies.some(a => active(a) && a.attributes.DX >= 17), rng });
        note(s, `Round ${s.round}: ${s.order.first === 'left' ? 'Your side acts first' : s.order.first === 'right' ? 'Creatures act first' : 'Simultaneous attacks'} (initiative ${s.order.left}–${s.order.right}).`);
    }
    else
        note(s, `Encounter ended: ${s.status}${s.xpAwarded ? `, ${s.xpAwarded} XP for defeated foes` : ''}.`);
    return s;
}
// No one on the survivor's side stands. Alive but helpless: subdued; the party lies helpless as long as the longest of
// them (s.subdued.minutes). Dead: defeat.
function endDown(s, p) {
    const drainer = p.hp > 0 && p.drainedBy && helplessOf(p)?.why === 'paralysed' ? s.actors.find(a => a.id === p.drainedBy && active(a)) : null;
    if (drainer) { note(s, `With no one left standing, ${drainer.name} drains ${p.name}'s blood (${drainer.drain} hit points a turn). ${p.name} dies.`); p.hp = 0; }
    if (p.hp <= 0) { s.status = 'defeat'; return; }
    s.status = 'subdued';
    const left = s.actors.filter(a => a.side === 'left' && a.hp > 0 && helplessOf(a));
    s.subdued = { minutes: Math.max(1, ...left.map(a => Math.ceil((helplessOf(a).until - s.seconds) / 60))) };
    note(s, `${p.name}'s side is subdued and lies helpless for ${spanText(s.subdued.minutes)}.`);
}
// Interactive half-round API. Existing resolveRound remains for legacy callers/tests.
// Only committed states are saved; every command increments revision, including movement.
const pc = s => s.actors.find(a => a.id === 'player');
const enemies = s => s.actors.filter(a => a.side === 'right');
// Companions fight beside the player and act on the player's half of the round, after the player.
const allies = s => s.actors.filter(a => a.side === 'left' && a.id !== 'player');
// No foe stands, but one lies helpless and the party has no rope to bind it (Kurt, 17 Dec 2026): the fight stays open
// for a killing blow while someone on the survivor's side can still act. Withdrawing then counts as the fight won.
const lingering = s => !sideHasRope(s, 'left') && enemies(s).some(a => a.hp > 0 && !a.fled && !a.captive && canBeBound(a)) && s.actors.some(a => a.side === 'left' && active(a));
const fieldWon = s => enemies(s).every(a => !active(a)) && !lingering(s);
function allyHalf(s, rng) { for (const a of allies(s)) {
    if (a.fled || a.acted || !active(a))
        continue;
    const p = aiPlan(s, a);
    moveActor(s, a, p);
    act(s, a, p, rng);
} }
function enemyHalf(s, rng) { for (const a of enemies(s)) {
    if (a.fled || a.acted || (!active(a) && !a.dying))
        continue;
    const p = active(a) ? aiPlan(s, a) : { action: a.natural ? 'natural' : 'weapon', mode: 'melee', targetId: a.dyingTarget };
    if (active(a))
        moveActor(s, a, p);
    act(s, a, p, rng);
} }
// MORALE: a d10; animals and non-intelligent creatures need 5 or more to continue, intelligent beings 3 or more; a
// failure flees at once; once checked, it is checked every melee turn until the situation changes; player characters
// never check; followers and hirelings must. When a check is called for is left to the referee:
// p.21: unintelligent creatures below half their hit points must check morale. Intelligent beings check only
// in special circumstances; with intelligentMorale on, the automated referee treats being below half hit points,
// or half their side being down, as such a circumstance. Fearless beings never check.
function moraleDue(s, a) {
    if (!active(a) || a.id === 'player' || a.fearless) return false;
    const hurt = a.hp < a.maxHp / 2;
    // Followers and hirelings check like other intelligent beings in a fight going badly, with the leader's morale adjustment.
    if (a.side === 'left') return hurt;
    if (!a.intelligent) return hurt;
    if (!s.intelligentMorale || a.fearless) return false;
    const side = s.actors.filter(x => x.side === 'right'), down = side.filter(x => !active(x)).length;
    return hurt || (side.length > 1 && down * 2 >= side.length);
}
// p.7 reaction table with the Charisma and character-type adjustments. Who may be met, when the roll is made
// and what each result leads to are automated-referee policies recorded in the README.
export const REACTIONS = Object.freeze([[2, 'extremely hostile'], [5, 'hostile'], [8, 'uncertain'], [11, 'friendly'], [12, 'enthusiastic']]);
export function reactionLabel(score) { return REACTIONS.find(([max]) => score <= max)[1]; }
// The Charisma and character-type adjustments assume the two sides can communicate (p.8); without that the roll is unadjusted.
function reactionRoll(s, bonus, rng) {
    const p = pc(s), hostile = p.mutations?.includes('mental-17'), rolled = dice(2, 6, rng), modifier = (s.meeting?.speaks === false ? 0 : charisma(Math.min(18, Math.max(3, p.attributes.CH))).reaction + (TYPE_MODIFIERS[p.species]?.[s.meeting?.people ?? 'animal']?.[2] ?? (s.meeting?.people && s.meeting.people !== 'animal' ? 0 : p.species === 'animal' ? 0 : -1))) + bonus + (s.meeting?.bonus ?? 0) + (hostile ? -3 : 0);
    let score = Math.min(12, Math.max(2, rolled + modifier));
    // HOSTILITY FIELD (defect; 2e): -3 to reactions, and anyone within 30 m failing a check against 2 x IN picks a fight.
    if (hostile) for (const a of s.actors.filter(a => a.side === 'right' && active(a) && dist(p, a) <= 30)) { const c = attributeCheck(a.attributes?.IN ?? 10, 2, rng); if (!c.success) { note(s, `${a.name} grows quarrelsome in ${p.name}'s hostility field (2 x IN: d100 ${c.roll} vs ${c.target}) and picks a fight.`); score = 2; break; } }
    return { rolled, modifier, score, label: reactionLabel(score) };
}
function them(s) { const list = s.actors.filter(a => a.side === 'right' && active(a)), name = s.creatureName ?? CREATURES[list[0]?.creatureKey]?.name ?? 'creature', many = list.length > 1; return { who: many ? `The ${s.creaturePlural ?? name + 's'}` : `The ${name}`, many }; }
function settleMeeting(s, r, spoke) {
    const m = s.meeting, { who, many } = them(s);
    m.result = r;
    note(s, `Reaction: 2d6 ${r.rolled}${r.modifier ? ` ${r.modifier > 0 ? '+' : '−'} ${Math.abs(r.modifier)}` : ''} = ${r.score}, ${r.label}.`);
    if (r.score >= 9) { m.open = false; s.status = 'peaceful'; note(s, m.speaks ? `${who} ${r.score >= 12 ? (many ? 'greet' : 'greets') + ' you warmly' : (many ? 'mean' : 'means') + ' no harm'}. You part in peace.` : `${who} ${many ? 'show' : 'shows'} no interest in you and ${many ? 'move' : 'moves'} off.`); return; }
    if (r.score <= 5) { m.open = false; note(s, m.speaks ? `${who} will not talk and ${many ? 'attack' : 'attacks'}.` : `${who} ${many ? 'attack' : 'attacks'}.`); if (spoke) { s.turn.action = 'parley'; pc(s).acted = true; } return; }
    note(s, `${who} ${many ? 'hold their ground and watch' : 'holds its ground and watches'} you. ${m.speaks ? 'An offer might help, or you can attack or back away.' : 'Attack or back away.'}`);
}
export function meetingOptions(s) {
    const m = s?.meeting;
    if (!m?.open || s.status !== 'active') return null;
    return { talk: m.speaks && !m.talked, gift: m.speaks, attack: true, leave: true, result: m.result };
}
function openHalf(s, rng, sequence = false) { weaken(s); for (const a of s.actors) {
    a.acted = false;
    a.dying = false;
    if (moraleDue(s, a)) {
        const m = moraleCheck({ intelligent: a.intelligent, rng }), adj = a.moraleAdjust ?? 0, holds = adj ? m.roll + m.bonus + adj >= (a.intelligent ? 3 : 5) : m.holds;
        note(s, `${a.name} morale check (d10 ${m.roll}${adj ? `, leader's Charisma ${adj > 0 ? '+' : ''}${adj}` : ''}, needs ${a.intelligent ? 3 : 5}): ${holds ? 'holds' : 'breaks and flees'}.`);
        if (!holds)
            a.fled = true;
    }
} s.turn = { moved: 0, action: null, queued: null, origin: { x: pc(s).x, y: pc(s).y }, pace: 'normal' };
    if (s.meeting?.open && s.meeting.programmed && s.round === 1 && !s.meeting.result) {
        // A programmed robot keeps to its programming (ROBOTIC UNITS): no reaction roll. A security robotoid subdues
        // those who turn to violence; until then it watches.
        s.meeting.result = { programmed: true };
        s.order = { ...s.order, first: 'left' };
        note(s, `${them(s).who} ${them(s).many ? 'turn their sensors on you and wait' : 'turns its sensors on you and waits'}. It will act only if you turn to violence. Attack or back away.`);
    }
    else if (s.meeting?.open && s.round === 1 && !s.meeting.result && (s.order.first !== 'left' || !s.meeting.speaks)) {
        // The creatures hold the first-strike option, or cannot be spoken with: the referee rolls their reaction at once.
        s.meeting.talked = true;
        settleMeeting(s, reactionRoll(s, 0, rng), false);
        if (s.status !== 'active') { s.turn.action = 'parley'; return; }
        if (s.meeting.open) { if (s.order.first === 'right') note(s, `${them(s).who} had the first strike but ${them(s).many ? 'hold' : 'holds'} back: you have the first move.`); s.order = { ...s.order, first: 'left' }; }
    }
    if (sequence) { openSequence(s); if (!s.turn) finishHalf(s,rng,true); return; }
    if (s.meeting?.open) return;
    if (down(pc(s)) && !pc(s).dying && allies(s).some(active) && s.round < 200) {
        // The survivor is down: the round plays out between companions and creatures with no one to wait for.
        if (s.order.first === 'left') { allyHalf(s, rng); enemyHalf(s, rng); }
        else { enemyHalf(s, rng); allyHalf(s, rng); }
        finishHalf(s, rng);
        return;
    }
    if (s.order.first === 'right')
        enemyHalf(s, rng); if (down(pc(s)) && !pc(s).dying)
    finishHalf(s, rng);
else if (fieldWon(s))
    finishHalf(s, rng); }
function finishHalf(s, rng, sequence = false) { const p = pc(s); for (const a of s.actors) {
    if (active(a) && a.bleeding) {
        const old = a.hp;
        Object.assign(a, bleedingRound(a));
        note(s, `${a.name} bleeds ${old - a.hp} HP.`);
    }
    if (a.uses['plant-14'] !== s.round)
        a.plantCharge = Math.min(4, a.plantCharge + 1);
    a.dying = false;
} poisonTick(s); s.seconds += 10; wake(s); /* Referee ruling: when the survivor falls the companions fight on. The fight is lost only when no one on the survivor's side stands. */ const stand = allies(s).some(active), foes = enemies(s).some(active); if (down(p) && !(stand && foes)) {
    if (stand) {
        // The companions won it (v0.6.92): prisoners are taken as in any won fight. Experience goes to a survivor who is
        // down but alive, who took part ("divided equally among all participants"; companions take none, ruling 28 Nov
        // 2026); a survivor who died gains nothing.
        s.status = 'victory'; note(s, p.hp > 0 ? `The companions hold the field while ${p.name} lies ${helplessOf(p).why}.` : `The companions hold the field, but ${p.name} has fallen.`);
        takePrisoners(s);
        if (p.hp > 0) { s.xpAwarded = enemies(s).filter(a => a.hp === 0 || a.captive).reduce((n, a) => n + (a.xpValue ?? a.maxHp), 0); p.experience += s.xpAwarded; }
    }
    else endDown(s, p);
}
else if (down(p)) {
    if (!s.leaderFell && helplessOf(p)?.why !== 'in another body') { s.leaderFell = true; note(s, p.hp > 0 ? `${p.name} is ${helplessOf(p).why}. The companions fight on.` : `${p.name} has fallen. The companions fight on.`); }
}
else if (p.fled && !enemies(s).every(a => !active(a)))
    s.status = 'withdrawn';
else if (!p.fled && fieldWon(s) === false && enemies(s).every(a => !active(a))) {
    if (!s.lingerTold) { s.lingerTold = true; const lie = enemies(s).filter(a => a.hp > 0 && !a.fled && !a.captive && canBeBound(a)); note(s, `No foe stands, but ${lie.map(a => a.name).join(' and ')} ${lie.length > 1 ? 'lie' : 'lies'} helpless and there is no rope to bind ${lie.length > 1 ? 'them' : 'it'}. Move next to ${lie.length > 1 ? 'one' : 'it'} for a killing blow, or Withdraw to leave ${lie.length > 1 ? 'them' : 'it'} where ${lie.length > 1 ? 'they lie' : 'it lies'}.`); }
}
else if (enemies(s).every(a => !active(a))) {
    s.status = 'victory';
    takePrisoners(s);
    s.xpAwarded = enemies(s).filter(a => a.hp === 0 || a.captive).reduce((n, a) => n + (a.xpValue ?? a.maxHp), 0);
    p.experience += s.xpAwarded;
} if (s.status === 'active') {
    s.round++;
    fadeBoosts(s);
    s.order = initiative({ leftHighDX: sequence ? s.actors.some(a => a.side === 'left' && active(a) && a.attributes.DX >= 17) : p.attributes.DX >= 17, rightHighDX: enemies(s).some(a => active(a) && a.attributes.DX >= 17), rng });
    note(s, `Round ${s.round}: ${s.order.first === 'left' ? 'Your side acts first' : s.order.first === 'right' ? 'Creatures act first' : 'Simultaneous attacks'} (initiative ${s.order.left}–${s.order.right}).`);
    openHalf(s, rng, sequence);
}
else
    note(s, `Encounter ended: ${s.status}${s.xpAwarded ? `, ${s.xpAwarded} XP` : ''}.`); }
export function beginInteractive(state, { rng = Math.random } = {}) { if (state.turn || state.status !== 'active')
    return clone(state); const s = migrateConditions(clone(state)); s.revision = (s.revision ?? 0) + 1; startDefects(s, rng); if (s.status === 'active') openHalf(s, rng); return stampClock(s); }
// Defects that strike as a fight opens. FEAR IMPULSE (2e numbers): meeting the object of the fear, the survivor flees
// for 1d20 minutes (the side withdraws), or, surprised and unable to get away, falls unconscious for 1d8 minutes.
// EPILEPSY (1e, with 2e's Seizures numbers; ruled on surprise): 2% when surprised, 1d10 minutes unable to act.
function startDefects(s, rng) {
    if (s.defectsChecked) return; s.defectsChecked = true;
    const p = pc(s); if (!p || !active(p)) return;
    const fear = p.effects?.fearOf;
    const feared = fear && s.actors.find(a => a.side === 'right' && a.hp > 0 && (a.creatureKey === fear.key || fear.key === 'robot' && (a.species === 'robot' || a.kit)));
    if (feared) {
        if (s.order?.leftSurprised) { const m = die(8, rng); note(s, `${p.name} is gripped by terror at the sight of ${feared.name} and, caught unawares, cannot flee.`); makeHelpless(s, p, 'unconscious', m); }
        else { const m = die(20, rng); s.status = 'withdrawn'; s.feared = { minutes: m }; note(s, `${p.name} is gripped by terror at the sight of ${feared.name} and flees for ${m} minute${m === 1 ? '' : 's'}.`); return; }
    }
    if (p.mutations?.includes('mental-11') && s.order?.leftSurprised && die(100, rng) <= 2) { const m = die(10, rng); note(s, `Surprised, ${p.name} suffers an epileptic seizure.`); makeHelpless(s, p, 'in a seizure', m); }
}
const paceRank = { normal: 0, trot: 1, charge: 2, maximum: 3 };
export function effectivePace(s, requested = 'normal') { if (!Object.hasOwn(paceRank, requested))
    throw Error('Unknown pace'); const old = s.turn?.pace ?? 'normal'; return paceRank[requested] > paceRank[old] ? requested : old; }
function movingActor(s) {const a=activeCombatant(s);return s.status==='active'&&s.turn&&!s.turn.action&&a&&active(a)&&!s.meeting?.open?a:null;}
export function interactivePath(s, x, y, pace = 'normal') {
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=s.width||y>=s.height)return null;
    const a=movingActor(s);if(!a)return null;
    const selected=effectivePace(s,pace),path=findPath(s,a.id,x,y,selected);
    return path&&pathDistance(a,path)+s.turn.moved<=movementLimit(a,selected)+1e-8?path:null;
}
export function interactiveReachable(s,pace='normal') {
    const a=movingActor(s);if(!a)return new Set();
    const remaining=movementLimit(a,effectivePace(s,pace))-(s.turn.moved??0);
    const tree=movementTree(s,a,Math.max(0,remaining));const result=new Set(tree.best.keys());result.delete(tree.start);return result;
}
// Optional first-strike negotiation for the limited Badder sandbox. Reaction table p.7;
// eligibility and consequences are explicit automated-referee policies, not RAW diplomacy combat.
export function canParley(s) { const p = pc(s); return (!s.sequence || s.sequence.activeId === 'player') && !s.meeting && s.status === 'active' && s.round === 1 && s.order.first === 'left' && s.turn && !s.turn.action && !s.turn.moved && active(p) && ['psh', 'humanoid', 'animal'].includes(p.species) && enemies(s).some(active) && enemies(s).filter(active).every(a => a.creatureKey === 'badder'); }
export function interactivePlan(s, action, targetId, mode) { if (s.status !== 'active' || !s.turn || s.turn.action)
    throw Error('Your action has already been used or encounter ended'); const p = activeCombatant(s); if (!p) throw Error('No active combatant'); if (!active(p)) {
    if (!p.dying || targetId !== p.dyingTarget || !['weapon', 'natural', 'plant-8', 'physical-7', 'plant-14'].includes(action) || mode === 'missile')
        throw Error('Only a close-range dying stroke is possible');
    const temp = clone(s);
    const actor = activeCombatant(temp); actor.hp = 1;
    return validatePlan(temp, actor, { action, targetId, mode });
} if (s.turn.moved && ['rest', 'bind', 'heal'].includes(action))
    throw Error('Cannot combine this action with movement'); if (s.turn.moved && s.turn.pace !== 'normal' && s.turn.pace && p.species !== 'robot' && (action === 'weapon' && (mode ?? modeFor(p)) === 'missile' || ['laser', 'physical-10', 'physical-37', 'physical-42', 'plant-16', 'plant-33'].includes(action)))
    throw Error('Cannot use that attack after trotting or charging (or moving at maximum speed)'); return validatePlan(s, p, { action, targetId, mode }); }
// A fight that ends with a body under Mental Control gives it back first.
export function interactiveCommand(state, command, opts = {}) { const s = commandStep(state, command, opts); if (s !== state && s.status !== 'active') releaseAll(s); return stampClock(s); }
function commandStep(state, command, { rng = Math.random } = {}) { if (state.status !== 'active' || !state.turn)
    throw Error('No active player turn'); if (command.expectedRevision !== state.revision)
    throw Error('Stale combat action'); const s = migrateConditions(clone(state)), p = activeCombatant(s); if (!p) throw Error('No active combatant'); if (s.meeting?.open && command.type !== 'meet') throw Error('Decide how to meet them first: talk, attack or back away'); if (command.type === 'move') {
    if (conditionOf(p, 'trapped')) throw Error('Held in a repulsion field: you cannot leave it');
    const pace = effectivePace(s, command.pace), path = interactivePath(s, command.x, command.y, pace);
    if (!path?.length)
        throw Error('Destination unreachable or movement already finished');
    const meters = pathDistance(p, path);
    p.x = command.x;
    p.y = command.y;
    s.turn.moved += meters;
    s.turn.pace = pace;
    note(s, `${p.name} moves ${+meters.toFixed(1)} m (${pace}).`);
}
else if (command.type === 'meet') {
    const m = s.meeting;
    if (!m?.open) throw Error('There is no one to meet here');
    if (command.choice === 'attack') { m.open = false; note(s, `${p.name} chooses to fight.`); }
    else if (command.choice === 'leave') { m.open = false; s.status = 'withdrawn'; note(s, `${p.name} backs away. ${them(s).who} ${them(s).many ? 'let' : 'lets'} you go.`); }
    else if (command.choice === 'talk' || command.choice === 'gift') {
        const gift = command.choice === 'gift';
        if (!m.speaks) throw Error('They cannot be spoken with');
        if (!gift && m.talked) throw Error('You have already spoken; make an offer to try again');
        if (gift) m.gifted = true;
        m.talked = true;
        note(s, gift ? `${p.name} offers a gift and speaks.` : `${p.name} speaks.`);
        settleMeeting(s, reactionRoll(s, gift ? 1 : 0, rng), true);
    }
    else throw Error('Unknown meeting choice');
}
else if (command.type === 'willForce') {
    const w = willForceState(p, s);
    if (!w) throw Error('No Will Force');
    if (!w.ready) throw Error(w.reason);
    // GW 2e (ruling 3 Dec 2026): 1d4 minutes (6 rounds a minute), once a day; either +1 to hit, or the effect of every
    // mutation used meanwhile doubled.
    const mode = command.mode === 'double' ? 'double' : 'hit', minutes = die(4, rng), rounds = minutes * 6;
    addCondition(p, willForceCondition(s.round + rounds - 1, mode));
    p.willForceUses = [...(p.willForceUses ?? []).filter(t => fightClock(s) - t < 7 * 86400), fightClock(s)];
    note(s, `${p.name} uses Will Force: ${mode === 'hit' ? '+1 to hit' : 'mutations doubled'} for d4 ${minutes} minute${minutes === 1 ? '' : 's'} (${rounds} rounds).`);
}
else if (command.type === 'antidote') {
    if (!active(p) || !poisonOf(p)) throw Error('No poison to treat');
    if (s.turn.action) throw Error('Your action has already been used');
    const i = (p.antidotes ?? []).indexOf(command.intensity);
    if (i < 0) throw Error('You do not carry that antidote');
    p.antidotes.splice(i, 1);
    const chance = antidoteChance(poisonOf(p).intensity, command.intensity), roll = chance >= 100 ? null : die(100, rng);
    s.turn.action = 'antidote';
    p.acted = true;
    if (roll === null || roll <= chance) {
        note(s, `${p.name} takes the intensity ${command.intensity} antidote against intensity ${poisonOf(p).intensity} poison: ${roll === null ? 'the specific antidote, certain' : `${chance}% chance, d100 ${roll}`}. It works; 2d6 damage.`);
        removeCondition(p, 'poisoned');
        hurt(s, p, dice(2, 6, rng), null, { damageType: 'poison', damageDice: 2 });
    }
    else note(s, `${p.name} takes the intensity ${command.intensity} antidote against intensity ${poisonOf(p).intensity} poison: ${chance}% chance, d100 ${roll}. It fails.`);
}
else if (command.type === 'parley') {
    if (!canParley(s))
        throw Error('Parley not available in this encounter');
    const rolled = dice(2, 6, rng), modifier = charisma(Math.min(18, Math.max(3, p.attributes.CH))).reaction + (p.species === 'animal' ? 0 : -1), score = Math.min(12, Math.max(2, rolled + modifier));
    s.turn.action = 'parley';
    p.acted = true;
    note(s, `${p.name} attempts negotiation: 2d6 ${rolled}, reaction modifier ${modifier}, result ${score}.`);
    if (score >= 9) {
        s.status = 'peaceful';
        note(s, 'The Badders allow the party to depart. Encounter ended without combat.');
    }
    else
        note(s, score <= 5 ? 'The Badders reject the overture.' : 'The Badders hesitate but do not agree to safe passage.');
}
else if (command.type === 'ai') {
    if (!s.sequence || s.turn.action || s.turn.moved) throw Error('AI requires an unused combatant turn');
    const plan = active(p) ? aiPlan(s,p) : {action:p.natural?'natural':'weapon',mode:'melee',targetId:p.dyingTarget};
    if (active(p)) moveActor(s,p,plan);
    s.turn.action = plan.action;
    if (s.order.first === 'simultaneous') s.turn.queued = plan; else act(s,p,plan,rng);
    note(s, `${p.name} (AI) ${s.order.first === 'simultaneous' ? 'declares' : 'chooses'} ${plan.action}${plan.targetId ? ' → '+(s.actors.find(a=>a.id===plan.targetId)?.name??plan.targetId) : ''}.`);
}
else if (command.type === 'attack') {
    const plan = interactivePlan(s, command.action, command.targetId, command.mode);
    s.turn.action = plan.action;
    if (s.order.first === 'simultaneous') {
        s.turn.queued = plan;
        note(s, `${p.name} declares ${availableActions(p).find(a => a.id === plan.action)?.label ?? plan.action}; both sides resolve together.`);
    }
    else
        act(s, p, plan, rng);
}
else if (command.type === 'end' && s.sequence) {
    if (!s.turn.action && active(p)) {
        const plan = {action:s.turn.moved?'advance':'rest'}; s.turn.action=plan.action;
        if (s.order.first === 'simultaneous') s.turn.queued=plan; else act(s,p,plan,rng);
    }
    advanceSequence(s,rng);
}
else if (command.type === 'end') {
    if (!s.turn.action && active(p)) {
        const action = s.turn.moved ? 'advance' : 'rest';
        s.turn.action = action;
        act(s, p, { action }, rng);
    }
    if (s.order.first === 'simultaneous') {
        const others = [...allies(s), ...enemies(s)], plans = new Map(others.filter(active).map(a => [a.id, aiPlan(s, a)]));
        for (const a of others.filter(active))
            moveActor(s, a, plans.get(a.id));
        if (s.turn.queued)
            act(s, p, s.turn.queued, rng, true);
        for (const a of others)
            if (plans.has(a.id))
                act(s, a, plans.get(a.id), rng, true);
    }
    else {
        allyHalf(s, rng);
        if (s.order.first === 'left')
            enemyHalf(s, rng);
    }
    finishHalf(s, rng);
}
else
    throw Error('Unknown combat command'); s.revision++; return s; }

// Explicit individual activation API. The older survivor/half-round API remains supported for saved campaigns.
function openSequence(s) {
    const queue = activationQueue(s.actors, s.order.first, !!s.meeting?.open);
    s.sequence = {queue, index:0, activeId:queue[0] ?? null, completed:[], declarations:[]};
    const a = activeCombatant(s);
    s.turn = a ? freshTurn(a) : null;
    if (a) note(s, `${a.name} is acting.`);
}
export function beginSequenced(state, {rng=Math.random}={}) {
    if (state.turn || state.status !== 'active') return clone(state);
    const s = migrateConditions(clone(state)); s.revision=(s.revision??0)+1; startDefects(s, rng); if (s.status === 'active') openHalf(s,rng,true); return stampClock(s);
}
function advanceSequence(s,rng) {
    const q=s.sequence, a=activeCombatant(s);
    if (s.turn.queued) q.declarations.push({id:a.id, plan:s.turn.queued});
    q.completed.push(a.id);
    // A declaration consumes this activation, but act() must still be able to resolve it on a tie.
    if (!s.turn.queued) a.acted=true;
    note(s, `${a.name} ends turn.`);
    while (++q.index < q.queue.length) {
        const next=s.actors.find(x=>x.id===q.queue[q.index]);
        if (!eligibleCombatant(next)) { q.completed.push(next.id); continue; }
        q.activeId=next.id; s.turn=freshTurn(next); note(s, `${next.name} is acting.`); return;
    }
    if (s.order.first === 'simultaneous') {
        note(s,'Simultaneous declarations resolve together.');
        for (const d of q.declarations) { const actor=s.actors.find(x=>x.id===d.id); act(s,actor,d.plan,rng,true); }
    }
    q.activeId=null; s.turn=null;
    finishHalf(s,rng,true);
}
