import {loadMultiplier} from './encumbrance.js';
import { ATTRIBUTES, SPECIES, integer, dice, radiation, poison, mentalAttack } from './index.js';
import { PHYSICAL, MENTAL, PLANT, mutationSlots } from './mutations.js';
import { getArmor, getWeapon } from './equipment.js';
import { artifactModifier } from './technology.js';
import { MUTATION_RULES, mutationRule, coverageStatus } from './mutation-rules.js';
// Absorption's damage types (1e, by d6) and Fear Impulse's objects (2e, by d6; "one type of ... of the GM's choice"
// is a d100 over the kinds the game has; kinds the game does not have yet are feared but never met).
export const ABSORPTION_TYPES = Object.freeze(['cold', 'heat', 'light', 'paralysis', 'radiation', 'mental']);
const FEAR_KINDS = [['mutated animal', ['badder', 'ark', 'podog', 'brutorz']], ['mutated insect', ['arn']], ['non-mutated creature', []], ['verbalizing computer', []], ['robot', ['robot']], ['verbalizing plant', []]];
export function fearObject(roll, pick = 1) { const [kind, keys] = FEAR_KINDS[roll - 1]; const key = keys.length ? keys[(pick - 1) % keys.length] : null; return { roll, kind, key, name: key === 'robot' ? 'robots' : key ? `${key[0].toUpperCase()}${key.slice(1)}s` : `a ${kind}` }; }
const entries = [...PHYSICAL, ...MENTAL, ...PLANT];
// Coverage comes from the structured definitions. `status` is the old three-word summary; `level` says how far the
// mutation really reaches play, `basis` what it rests on, `gaps` what is missing.
export const EFFECT_COVERAGE = Object.freeze(Object.fromEntries(Object.entries(MUTATION_RULES).map(([id, r]) => [id, [coverageStatus(r.level), r.summary]])));
export function mutationCoverage(id) { if (!entries.some(e => e.id === id))
    throw Error('Unknown mutation'); const r = mutationRule(id); return { status: coverageStatus(r.level), detail: r.summary, level: r.level, use: r.use, basis: r.basis, gaps: r.gaps, ruling: r.ruling }; }
export function validateBase(c) { if (!c || !SPECIES.includes(c.species) || typeof c.name !== 'string' || c.name.length > 80)
    throw Error('Invalid character'); for (const a of ATTRIBUTES)
    integer(c.attributes?.[a], 3, 18, a); integer(c.maxHp, c.attributes.CN, c.attributes.CN * 6, 'base HP'); integer(c.hp, 0, c.maxHp, 'current base HP'); integer(c.armorClass, 1, 10, 'base armor class'); integer(c.experience, 0, Number.MAX_SAFE_INTEGER, 'experience'); if (c.reviewRequired !== undefined && (!Array.isArray(c.reviewRequired) || c.reviewRequired.some(x => typeof x !== 'string')))
    throw Error('Invalid review flags'); if (c.species === 'animal' && !(typeof c.animalStock === 'string' && c.animalStock.trim()))
    throw Error('Animal stock required'); return c; }
// Recompute from immutable draft, never from derived values. Selections must match original slots.
export function validateSelections(base, generation, ids, { preview = false } = {}) { validateBase(base); if (!Array.isArray(ids))
    throw Error('Invalid mutation selections'); const slots = mutationSlots(base, generation); if (ids.length > slots.length || !preview && (ids.length !== slots.length || ids.some(id => !id)))
    throw Error('Complete all mutation selections'); const selected = []; for (let i = 0; i < slots.length; i++) {
    const id = ids[i], s = slots[i];
    if (!id) {
        if (preview)
            continue;
        throw Error('Complete all mutation selections');
    }
    const e = entries.find(x => x.id === id);
    if (!e || (s.kind === 'either' ? !['physical', 'mental'].includes(e.kind) : s.kind !== e.kind) || s.defectOnly && !e.defect || !s.defectOnly && (s.goodOnly || generation.method === 'selected') && e.defect || s.entry && s.entry.id !== id)
        throw Error('Invalid mutation selection in slot ' + (i + 1));
    if ((generation.uniqueMutations || generation.strictSelections && generation.method === 'selected') && selected.some(m => m.id === e.id))
        throw Error('Duplicate mutation selection: ' + e.name);
    selected.push(e);
} return selected; }
export function previewCharacter(base, generation, ids, options = {}) { return derive(base, generation, ids, options, true); }
export function deriveCharacter(base, generation, ids, options = {}) { return derive(base, generation, ids, options, false); }
function derive(base, generation, ids, { armorId = 'none', weaponId = 'club', weightKg = 70, acquired = [] } = {}, preview = false) { const selected = validateSelections(base, generation, ids, { preview }); const missing = mutationSlots(base, generation).length - selected.length; /* Mutations gained in play (radiation) sit outside the creation slots. */ for (const id of acquired) { const e = entries.find(x => x.id === id); if (e && !selected.includes(e)) selected.push(e); } /* Referee ruling: a Pure Strain Human who gains a mutation is a mutated humanoid from then on. */ if (base.species === 'psh' && selected.length) base = { ...base, species: 'humanoid' }; ids = selected.map(e => e.id); if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 100000)
    throw Error('Invalid body weight'); const armor = getArmor(armorId); if (armor.advanced)
    throw Error('Powered armor requires artifact implementation'); getWeapon(weaponId); const has = id => ids.includes(id), a = { ...base.attributes }; if (has('mental-27'))
    a.MS = 3; /* Weight Decrease (physical 48): Physical Strength cut by a quarter (rounded down, never below 3). */ if (has('physical-48'))
    a.PS = Math.max(3, Math.floor(a.PS * .75)); /* Taller (physical 44): 2 m + d6; +1 per damage die with non-powered weapons for each metre over 2, -1 to hit for each 2 metres over 2. */ const taller = has('physical-44') && Number.isInteger(generation.tallerRoll) ? generation.tallerRoll : 0; /* Skin Structure Change (physical 41): d4 over the book's suggestions; only thin skin has a coded effect. */ const skin = has('physical-41') && Number.isInteger(generation.skinRoll) ? ['thin', 'water-soluble', 'phosphorescent', 'light-sensitive'][generation.skinRoll - 1] ?? null : null; /* Quills/Spines (physical 36): d2, 1 quills (dagger damage), 2 spines (d12). */ const quills = has('physical-36') && Number.isInteger(generation.quillRoll) ? (generation.quillRoll === 2 ? 'spines' : 'quills') : null; /* Absorption (mental 1, 1e): d6 for the damage type absorbed; Fear Impulse (mental 12, 2e): d6 for the kind feared and a d100 for which one (v0.6.79). */ const absorbs = has('mental-1') && Number.isInteger(generation.absorbRoll) ? ABSORPTION_TYPES[generation.absorbRoll - 1] : null, fearOf = has('mental-12') && Number.isInteger(generation.fearRoll) ? fearObject(generation.fearRoll, generation.fearPick ?? 1) : null; /* Genius Capability (mental 14): d6 at creation. 1-2 military: +4 to hit with any weapon and one extra die. 3-4 scientific. 5-6 economic: the +3 Charisma of a Pure Strain Human. */ const genius = has('mental-14') ? ([1, 2].includes(generation.geniusRoll) ? 'military' : [3, 4].includes(generation.geniusRoll) ? 'scientific' : [5, 6].includes(generation.geniusRoll) ? 'economic' : null) : null; if (genius === 'economic')
    a.CH = Math.min(18, a.CH + 3); const e = { hitModifier: (has('physical-47') ? -4 : 0) + (has('mental-36') ? 2 : 0) - Math.floor(taller / 2), weaponHitModifier: genius === 'military' ? 4 : 0, genius, /* Intuition (mental 19): +1 to hit and +3 per damage die with any weapon. */ intuition: has('mental-19'), intuitionHit: has('mental-19') ? 1 : 0, damagePerDie: taller + (has('mental-19') ? 3 : 0), heightM: has('physical-44') ? (taller ? 2 + taller : null) : null, skin, thinSkin: skin === 'thin', quills, absorbs, fearOf, quillSides: quills === 'spines' ? 12 : quills ? 4 : null, willForce: has('mental-49'), /* Molecular Understanding (mental 30): one extra die on any damage inflicted in combat. */ combatExtraDice: has('mental-30') ? 1 : 0, /* Dual Brain (mental 9) and Heightened Brain Talent (mental 15): two saving throws against a mental attack, never four. */ mentalSaves: has('mental-9') || has('mental-15') ? 2 : 1, /* Dual Brain: Mental Strength gained from mental combat at half the normal rate. */ mentalGainEvery: has('mental-9') ? 10 : 5, weaponExtraDice: (has('physical-15') ? 2 : 0) + (genius === 'military' ? 1 : 0), nonPoweredExtraDice: has('physical-17') ? 3 : 0, poisonResistance: has('physical-12') ? 18 : a.CN, radiationResistance: Math.min(18, a.CN + (has('physical-12') ? 3 : 0)), mentalResistance: Math.min(18, a.MS + (has('mental-16') ? 4 : 0) + (has('mental-28') ? 4 : 0)), mentalDetectionRange: has('mental-28') ? 30 : null, artifactModifier: artifactModifier({ IN: a.IN, mutations: ids, scientificGenius: genius === 'scientific' }), scientificGenius: genius === 'scientific', movementMultiplier: (has('physical-23') ? 2 : 1) * (has('physical-45') ? .75 : 1) * (has('physical-48') ? .75 : 1), attacksPerRound: has('physical-23') ? 2 : 1, hearingRange: has('physical-14') ? 60 : null, surpriseImmune: has('physical-14'), visionLimit: has('physical-47') ? 15 : null, partialCarapace: has('physical-32'), totalCarapace: has('physical-45'), doublePain: has('physical-6'), multipleDamage: has('mental-31'), hemophilia: has('physical-21'), poisonDefect: has('physical-29'), photosynthesis: has('physical-33'), regenerationPerDay: has('physical-38') ? Math.floor(weightKg / 5) : 0, mentalBlast: has('mental-24'), totalHealing: has('mental-47'), plantTemperature: has('plant-38'), synthetic: base.species === 'robot', plant: base.species === 'plant' }; const bonus = has('physical-12') ? 2 * a.CN : 0; const naturalAC = Math.min(base.armorClass, has('physical-13') || has('physical-45') ? 4 : has('physical-32') ? 6 : 10); const review = [...(base.reviewRequired ?? [])]; if (missing)
    review.unshift(`${missing} mutation/defect selection(s) still required; preview only`); if (base.species === 'plant')
    review.push('Experimental playable plant; daylight, ecology and plant physiology incomplete'); if (base.species === 'robot')
    review.push('Experimental robot PC; power and repair systems incomplete'); if (has('mental-46') && (a.IN !== 18 || !has('mental-16')))
    review.push('Time Field Manipulation requires IN 18 and Heightened Intelligence; reroll required'); if (new Set(ids).size !== ids.length)
    review.push('Duplicate mutation ruling'); for (const m of selected)
    if (mutationCoverage(m.id).status !== 'implemented')
        review.push(`${m.name}: ${mutationCoverage(m.id).status}`); if (has('physical-29') && has('physical-12'))
    review.push('Conflicting poison mutations'); for (const [id, roll, what] of [['physical-44', 'tallerRoll', 'height'], ['physical-41', 'skinRoll', 'kind of skin change'], ['physical-36', 'quillRoll', 'quills or spines'], ['mental-1', 'absorbRoll', 'type of damage absorbed'], ['mental-12', 'fearRoll', 'object of the fear']]) if (has(id) && !Number.isInteger(generation[roll])) review.push(`${entries.find(x => x.id === id).name}: ${what} not rolled (character made before the roll was added); referee to set`); if (has('mental-27') && (has('mental-16') || has('mental-28')))
    review.push('Conflicting mental resistance mutations'); return { ...base, schemaVersion: 2, attributes: { ...a }, hp: base.hp === 0 ? 0 : base.hp + bonus, maxHp: base.maxHp + bonus, armorClass: Math.min(naturalAC, armor.ac), naturalArmorClass: naturalAC, mutations: [...ids], equipment: { armorId, weaponId }, weightKg, effects: e, reviewRequired: review, selectionComplete: missing === 0, status: review.length ? 'draft' : 'local-ready', mutationEffectsApplied: 'partial', bleeding: false, totalHealingUses: [] }; }
export function characterMovement(c, meters, { dark = false } = {}) { if (!Number.isFinite(meters) || meters < 0)
    throw Error('Invalid distance'); return meters * loadMultiplier(c) * c.effects.movementMultiplier * (dark && c.effects.photosynthesis ? .5 : 1); }
// Explicit damage context; no duplicate carapace reductions. Multipliers combine (prototype ruling).
export function receiveDamage(c, amount, { location = 'body', damageType = 'ordinary', damageDice = 0 } = {}) { integer(amount, 0, 100000, 'damage'); integer(damageDice, 0, 100000, 'damage dice'); const e = c.effects; let n = amount; if (n && e.plantTemperature && ['heat', 'cold', 'energy'].includes(damageType))
    n += 2 * damageDice; if (n && e.photosynthesis && ['heat', 'cold'].includes(damageType))
    n += damageDice; /* Thin skin (Skin Structure Change): 1 extra point per die of damage taken. */ if (n && e.thinSkin)
    n += damageDice; if ((e.totalCarapace || e.partialCarapace && ['back', 'head'].includes(location)))
    n = Math.floor(n / 2); if (e.doublePain)
    n *= 2; if (e.multipleDamage)
    n *= 2; return { ...c, hp: Math.max(0, c.hp - n), bleeding: c.bleeding || Boolean(n && e.hemophilia), lastDamage: n }; }
export function bleedingRound(c) { return c.hp > 0 && c.bleeding ? { ...c, hp: Math.max(0, c.hp - 2) } : { ...c }; }
export function bindWounds(c) { return { ...c, bleeding: false }; }
export function characterRest(c, days, { basking = false } = {}) { integer(days, 0, 100000); if (c.hp <= 0 || c.bleeding || c.species === 'robot')
    return { ...c }; const daily = (basking && c.effects.photosynthesis ? 4 : 1) + c.effects.regenerationPerDay; return { ...c, hp: Math.min(c.maxHp, c.hp + days * daily) }; }
export function characterHazard(c, kind, intensity, rng = Math.random) { if (kind === 'poison') {
    if (c.species === 'robot' || c.effects.poisonImmune)
        return { outcome: 'immune' };
    if (c.effects.poisonDefect)
        return { outcome: 'fatal-poison', antidoteWindowRounds: 2, requiresRuling: c.effects.poisonResistance === 18 && c.mutations.includes('physical-12') };
    return poison({ cn: c.effects.poisonResistance, intensity, rng });
} if (kind === 'radiation') {
    if (c.species === 'robot')
        return { outcome: 'referee-required', reason: 'Robot radiation tolerance depends on chassis; no biological mutation roll' };
    return radiation({ cn: c.effects.radiationResistance, intensity, rng });
} throw Error('Unknown hazard'); }
export function mentalBlast({ attacker, defender, distance, round, lastUsedRound = null, rng = Math.random }) { if (attacker.species === 'robot' || defender.species === 'robot')
    throw Error('Robots cannot participate in ordinary biological mental combat (prototype policy)'); if (!attacker.effects.mentalBlast)
    throw Error('Mental Blast not available'); integer(round, 1, 1000000); if (lastUsedRound !== null) {
    integer(lastUsedRound, 1, round);
    if (round - lastUsedRound < 2)
        throw Error('Mental Blast requires an intervening round');
} if (!Number.isFinite(distance) || distance < 0 || distance > 15)
    throw Error('Mental Blast out of range'); const roll = () => mentalAttack({ attackerMS: attacker.attributes.MS, defenderMS: defender.effects?.mentalResistance ?? defender.attributes.MS, rng }); /* A defender with two saving throws is struck only if the attack succeeds against both. */ const first = roll(), second = first.hit && defender.effects?.mentalSaves === 2 ? roll() : null, result = second ? { ...first, hit: second.hit, secondRoll: second.roll } : first; return { ...result, damage: result.hit ? dice(3, 6, rng) + dice(attacker.effects.combatExtraDice ?? 0, 6, rng) : 0, lastUsedRound: round }; }
// Rolling seven-day window is an explicit interpretation of the weekly limit.
export function totalHealing(c, gameSeconds) { integer(gameSeconds, 0, Number.MAX_SAFE_INTEGER, 'game time'); if (!c.effects.totalHealing || c.hp <= 0)
    throw Error('Total Healing unavailable'); const uses = c.totalHealingUses ?? []; if (uses.some(t => t > gameSeconds))
    throw Error('Game time cannot go backwards'); if (uses.length && gameSeconds - uses.at(-1) < 86400)
    throw Error('Total Healing requires 24 hours'); const recent = uses.filter(t => gameSeconds - t < 604800); if (recent.length >= 4)
    throw Error('Total Healing weekly limit reached'); return { ...c, hp: c.maxHp, totalHealingUses: [...recent, gameSeconds] }; }
// pp.9–11. Isolated effect resolution after target acquisition/hit adjudication.
// Contact/range and interval are enforced; caller owns encounter scheduling and hit rolls.
export const PHYSICAL_POWER_RULES = Object.freeze({
    'physical-7': Object.freeze({ interval: 1, contact: true, range: 0, dice: 3, type: 'electrical' }),
    'physical-10': Object.freeze({ interval: 3, range: 15, dice: 4, type: 'heat' }),
    'physical-37': Object.freeze({ interval: 4, range: 10, dice: 3, type: 'radiation' }),
    'physical-42': Object.freeze({ interval: 4, range: 10, dice: 3, type: 'sonic', area: true }),
    // Quills/Spines: a touch, or a throw of up to 3 m; quills as a dagger (d4), spines d12 (the user's effects.quillSides).
    'physical-36': Object.freeze({ interval: 1, range: 3, dice: 1, sides: 'quills', type: 'ordinary' })
});
export function physicalPower({ attacker, mutationId, targets, round, lastUsedRound = null, multiplier = 1, rng = Math.random }) { const rule = PHYSICAL_POWER_RULES[mutationId]; if (!rule || !attacker.mutations.includes(mutationId) || attacker.hp <= 0)
    throw Error('Physical mutation unavailable'); integer(round, 1, 1000000, 'round'); if (lastUsedRound !== null) {
    integer(lastUsedRound, 1, round, 'last used');
    if (round - lastUsedRound < rule.interval)
        throw Error('Mutation requires more recovery time');
} if (!Array.isArray(targets) || (!rule.area && targets.length !== 1))
    throw Error('Invalid targets'); const seen = new Set(); for (const t of targets) {
    if (typeof t.id !== 'string' || !t.id || seen.has(t.id) || !Number.isFinite(t.distance) || t.distance < 0)
        throw Error('Invalid target');
    seen.add(t.id);
} const eligible = targets.filter(t => !t.self && t.distance <= rule.range && (!rule.contact || t.touching === true)); if (!rule.area && eligible.length !== 1)
    throw Error('Target out of range or contact'); /* Will Force (2e): the effect doubled, as twice the dice; a radiation intensity is capped at 18. */ const n = rule.dice * (multiplier === 2 ? 2 : 1), sides = rule.sides === 'quills' ? attacker.effects?.quillSides ?? 4 : rule.sides ?? 6, roll = dice(n, sides, rng); return { mutationId, lastUsedRound: round, rolled: roll, results: eligible.map(t => ({ id: t.id, type: rule.type, ...(rule.type === 'radiation' ? { intensity: Math.min(18, roll) } : { damage: roll, damageDice: n }) })) }; }
