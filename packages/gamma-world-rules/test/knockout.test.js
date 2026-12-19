import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const fighter = (name, weaponId = 'long-sword', armorId = 'hide') => { const base = gw.generateCharacter({ species: 'psh', name, rng: () => .5 }); return gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId, weaponId }); };
const fight = (ch, opts = {}) => { const s = gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', count: 1, meeting: false, surprisePossible: false, ...opts }), { rng: () => .5 }); const p = s.actors[0], b = s.actors.find(a => a.side === 'right'); Object.assign(b, { x: p.x + 1, y: p.y }); return s; };
const cmd = (s, c, r = () => .99) => gw.interactiveCommand(s, { ...c, expectedRevision: s.revision }, { rng: r });
const seq = list => { let i = 0; return () => list[Math.min(i++, list.length - 1)]; };

test('attribute checks: d% at or under the attribute times the multiple', () => {
    assert.deepEqual(gw.attributeCheck(12, 5, () => .59), { roll: 60, target: 60, success: true });
    assert.deepEqual(gw.attributeCheck(12, 5, () => .6), { roll: 61, target: 60, success: false });
});

test('a knock-out blow does no damage; a hit and a failed CN x 5 check is 1d10 minutes unconscious; the attacker is exposed', () => {
    let s = fight(fighter('Knocker'));
    const b = s.actors.find(a => a.side === 'right'), hp = b.hp;
    b.attributes.CN = 10;
    s = cmd(s, { type: 'attack', action: 'knockout', targetId: b.id, mode: 'melee' }, () => .99);
    const t = s.actors.find(a => a.id === b.id), me = s.actors[0];
    assert.equal(t.hp, hp, 'no damage');
    assert.equal(gw.helplessOf(t).why, 'unconscious');
    assert.equal(gw.helplessOf(t).until - s.seconds, 10 * 60, 'd10 10 minutes');
    assert.equal(gw.conditionChange(me, 'hitAgainst'), 3, 'exposed: +3 to hit the attacker');
    const card = s.cards.at(-1);
    assert.match(card.via, /knock out/); assert.match(card.basis, /as a club, WC 1/); assert.match(card.effect, /CN x 5: d100 100 vs 50, unconscious 10 minutes/);
    assert.match(s.log.join(' '), /tries to knock Badder 1 out/);
});

test('the CN check can shrug it off; a miss does nothing but still exposes', () => {
    let s = fight(fighter('Knocker'));
    const b = s.actors.find(a => a.side === 'right');
    b.attributes.CN = 18;
    const shrug = cmd(s, { type: 'attack', action: 'knockout', targetId: b.id, mode: 'melee' }, seq([.99, .5]));
    assert.equal(gw.helplessOf(shrug.actors.find(a => a.id === b.id)), null);
    assert.match(shrug.cards.at(-1).effect, /shrugged off/);
    const miss = cmd(s, { type: 'attack', action: 'knockout', targetId: b.id, mode: 'melee' }, () => 0);
    assert.equal(miss.cards.at(-1).hit, false);
    assert.equal(gw.conditionChange(miss.actors[0], 'hitAgainst'), 3);
});

test('who cannot be knocked out: more than 3 times your hit points, robots, powered armour', () => {
    const s = fight(fighter('Knocker')), p = s.actors[0], b = s.actors.find(a => a.side === 'right');
    assert.equal(gw.knockoutBlock(p, { ...b, maxHp: p.maxHp * 3 }), '');
    assert.match(gw.knockoutBlock(p, { ...b, maxHp: p.maxHp * 3 + 1 }), /too tough to knock out/);
    assert.match(gw.knockoutBlock(p, { ...b, species: 'robot' }), /robots and plants/);
    assert.match(gw.knockoutBlock(p, { ...b, equipment: { armorId: 'powered-assault' } }), /powered armour/);
    const big = structuredClone(s); big.actors.find(a => a.side === 'right').maxHp = p.maxHp * 4;
    assert.throws(() => cmd(big, { type: 'attack', action: 'knockout', targetId: b.id, mode: 'melee' }), /too tough/);
});

test('an unconscious foe can be tied up mid-fight: a prisoner, out of the fight and worth its experience', () => {
    let s = fight(fighter('Captor'), { count: 2 });
    const [b, c] = s.actors.filter(a => a.side === 'right'), p = s.actors[0];
    Object.assign(c, { x: p.x - 1, y: p.y });
    s = cmd(s, { type: 'attack', action: 'knockout', targetId: b.id, mode: 'melee' }, () => .99);
    assert.equal(gw.combatActions(s, b.id).find(a => a.id === 'tieUp')?.enabled, false, 'the action is used this turn');
    s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: () => .5 });
    assert.equal(s.status, 'active');
    const tie = gw.combatActions(s, null).find(a => a.id === 'tieUp');
    assert.equal(tie?.label, 'Tie up Badder 1');
    s = cmd(s, tie.command);
    assert.equal(s.actors.find(a => a.id === b.id).captive, true);
    assert.match(s.log.join(' '), /Captor ties up Badder 1: a prisoner/);
    const out = s.actors.find(a => a.id === c.id); out.hp = 0;
    s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: () => .5 });
    assert.equal(s.status, 'victory');
    const t = s.actors.find(a => a.id === b.id), d = s.actors.find(a => a.id === c.id);
    assert.equal(s.xpAwarded, (t.xpValue ?? t.maxHp) + (d.xpValue ?? d.maxHp), 'the prisoner is worth its experience');
});

test('the fight won with a foe unconscious: it is tied up at leisure', () => {
    let s = fight(fighter('Captor'));
    const b = s.actors.find(a => a.side === 'right');
    s = cmd(s, { type: 'attack', action: 'knockout', targetId: b.id, mode: 'melee' }, seq([.99, .99, .99]));
    s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: () => .5 });
    assert.equal(s.status, 'victory');
    assert.equal(s.actors.find(a => a.id === b.id).captive, true);
    assert.match(s.log.join(' '), /Badder 1 is tied up: a prisoner/);
});

test('an unconscious companion can be roused by the one beside them; paralysis cannot be woken early', () => {
    let s = fight(fighter('Leader'), { allies: [{ ...fighter('Pal'), companionId: 'pal' }] });
    const p = s.actors[0], pal = s.actors.find(a => a.ally);
    Object.assign(pal, { x: p.x, y: p.y + 1 });
    gw.addCondition(pal, gw.helplessCondition('unconscious', s.seconds + 300));
    const rouse = gw.combatActions(s, null).find(a => a.id === 'rouse');
    assert.equal(rouse?.label, 'Rouse Pal');
    const after = cmd(s, rouse.command);
    assert.equal(gw.helplessOf(after.actors.find(a => a.id === pal.id)), null);
    assert.match(after.log.join(' '), /Leader rouses Pal/);
    const rod = structuredClone(s), held = rod.actors.find(a => a.id === pal.id);
    gw.addCondition(held, gw.helplessCondition('unconscious and paralysed', s.seconds + 3600));
    assert.equal(gw.combatActions(rod, null).find(a => a.id === 'rouse'), undefined, 'a paralysis rod victim cannot be roused');
});

// Playthrough of 15 Dec 2026: the annex robotoid's paralysis rod left a straggler unconscious and paralysed. It could
// not be tied up or taken prisoner, so the stragglers quest could never be finished.
test('a foe unconscious and paralysed (a paralysis rod) can be tied up, and is taken prisoner when the fight is won; it cannot be roused', async () => {
    const { addCondition, helplessCondition } = await import('../conditions.js');
    let s = fight(fighter('Captor'), { count: 2 });
    const [b, c] = s.actors.filter(a => a.side === 'right'), p = s.actors[0];
    addCondition(b, helplessCondition('unconscious and paralysed', s.seconds + 4 * 3600));
    Object.assign(c, { x: p.x - 5, y: p.y });
    const tie = gw.combatActions(s, null).find(a => a.id === 'tieUp');
    assert.equal(tie?.label, 'Tie up Badder 1');
    const tied = cmd(s, tie.command);
    assert.equal(tied.actors.find(a => a.id === b.id).captive, true);
    s.actors.find(a => a.id === c.id).hp = 0;
    s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: () => .5 });
    assert.equal(s.status, 'victory');
    assert.equal(s.actors.find(a => a.id === b.id).captive, true);
    b.side = 'left';
    assert.equal(gw.combatActions({ ...fight(fighter('Rouser')), actors: [p, { ...b, captive: false, side: 'left', x: p.x + 1, y: p.y }] }, null).find(a => a.id === 'rouse'), undefined);
});

test('a fight can open with a scene foe who lies helpless (it was subdued in an earlier fight)', async () => {
    const { addCondition, helplessCondition } = await import('../conditions.js');
    const ch = fighter('Returner');
    const foes = [0, 1].map(i => gw.createSceneEnemy('badder', `scene-badder-${i + 1}`, 5 + i, 5, { rng: () => .5, index: i }));
    { const c = helplessCondition('unconscious and paralysed', 3600); c.data.untilClock = 3600; addCondition(foes[1], c); }
    const s = gw.createEncounter(ch, { creature: 'badder', count: 2, meeting: false, surprisePossible: false, field: { width: 12, height: 12, blocked: [], player: { x: 2, y: 5 }, sceneActors: foes } });
    assert.equal(s.actors.filter(a => a.side === 'right').length, 2);
    assert.ok(gw.helplessOf(s.actors.find(a => a.id === 'scene-badder-2')));
});

// Ruling, 16 Dec 2026: "if the PCs have rope then sure they could tie up an unconscious enemy."
test('tying up needs rope: without it the action is refused and the unconscious foe is left where it fell', async () => {
    const { addCondition, helplessCondition } = await import('../conditions.js');
    const make = rope => { const s = fight(fighter('Captor'), { count: 2 }); const [b, c] = s.actors.filter(a => a.side === 'right'), p = s.actors[0]; p.rope = rope; addCondition(b, helplessCondition('unconscious', s.seconds + 600)); Object.assign(c, { x: p.x - 5, y: p.y }); return { s, b, c }; };
    const none = make(false);
    assert.equal(none.s.actors[0].rope, false, 'the fighter carries the flag into the fight');
    const tie = gw.combatActions(none.s, null).find(a => a.id === 'tieUp');
    assert.equal(tie.enabled, false); assert.match(tie.reason, /No rope/);
    assert.throws(() => cmd(none.s, tie.command), /No rope/);
    none.c.hp = 0;
    // v0.6.91: with no rope the fight stays open for a killing blow; withdrawing then counts as the fight won.
    const open = gw.interactiveCommand(none.s, { type: 'end', expectedRevision: none.s.revision }, { rng: () => .5 });
    assert.equal(open.status, 'active');
    assert.match(open.log.join(' '), /lies helpless and there is no rope/);
    const flee = gw.combatActions(open, null).find(a => a.id === 'flee');
    const won = gw.interactiveCommand(gw.interactiveCommand(open, { ...flee.command, expectedRevision: open.revision }, { rng: () => .5 }), { type: 'end', expectedRevision: open.revision + 1 }, { rng: () => .5 });
    assert.equal(won.status, 'victory');
    assert.ok(!won.actors.find(a => a.id === none.b.id).captive);
    assert.match(won.log.join(' '), /Badder 1 lies unconscious\. With no rope/);
    const some = make(true), ok = gw.combatActions(some.s, null).find(a => a.id === 'tieUp');
    assert.equal(ok.enabled, true);
    assert.equal(cmd(some.s, ok.command).actors.find(a => a.id === some.b.id).captive, true);
    // A companion's rope will do.
    const lent = make(false); lent.s.actors.push({ ...structuredClone(lent.s.actors[0]), id: 'pal', ally: true, rope: true, x: 0, y: 0 });
    assert.equal(gw.combatActions(lent.s, null).find(a => a.id === 'tieUp').enabled, true);
});

test('rope is a rope or travel supplies in the survivor\'s or a companion\'s pack', async () => {
    const { hasRope } = await import('../../../gamma-world/fight-rules.js');
    assert.equal(hasRope({ inventory: [] }), false);
    assert.equal(hasRope({ inventory: [{ id: 'rope', qty: 1 }] }), true);
    assert.equal(hasRope({ inventory: [{ id: 'supplies', name: 'Travel supplies', qty: 2 }] }), true);
    assert.equal(hasRope({ inventory: [{ id: 'dried-rations' }], party: [{ inventory: [{ id: 'rope' }] }] }), true);
});
