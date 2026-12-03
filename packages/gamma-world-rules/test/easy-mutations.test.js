import test from 'node:test';
import { conditionChange, willForceOf } from '../conditions.js';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

// One humanoid with the given mutations and creation rolls (v0.6.69 mutations); fillers keep each count at 1-4.
const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
function mutant(ids, rolls = {}) {
    const kinds = ids.map(id => id.split('-')[0]), picks = [...ids];
    for (const [k, fill] of [['physical', 'physical-15'], ['mental', 'mental-16']]) if (!kinds.includes(k)) picks.push(fill);
    picks.sort((a, b) => (a.startsWith('physical') ? 0 : 1) - (b.startsWith('physical') ? 0 : 1));
    const counts = { physical: picks.filter(i => i.startsWith('physical')).length, mental: picks.filter(i => i.startsWith('mental')).length };
    const base = { ...gw.generateCharacter({ species: 'humanoid', name: 'Easy', rng: seq(.6) }), mutationCounts: counts };
    const slots = picks.map(id => ({ kind: id.split('-')[0], type: 'choice', goodOnly: false }));
    return gw.deriveCharacter(base, { method: 'random', slots, defects: { physical: 0, mental: 0, refereeChoice: 0 }, ...rolls }, picks, { armorId: 'none', weaponId: 'long-sword' });
}

test('Radar/Sonar: +2 on every roll to hit', () => {
    assert.equal(mutant(['mental-36']).effects.hitModifier - mutant([]).effects.hitModifier, 2);
});

test('Weight Decrease: Physical Strength and movement cut by a quarter', () => {
    const plain = mutant([]), weak = mutant(['physical-48']);
    assert.equal(weak.attributes.PS, Math.max(3, Math.floor(plain.attributes.PS * .75)));
    assert.equal(weak.effects.movementMultiplier, .75);
});

test('Taller: d6 metres over 2 give +1 per die with non-powered weapons and -1 to hit per 2 m', () => {
    const c = mutant(['physical-44'], { tallerRoll: 5 });
    assert.equal(c.effects.heightM, 7);
    assert.equal(c.effects.damagePerDie, 5);
    assert.equal(c.effects.hitModifier, -2);
    const p = gw.weaponDamageProfile(c, 'long-sword');
    assert.equal(p.flat - gw.weaponDamageProfile(mutant([]), 'long-sword').flat, 5 * p.damageDice);
    const old = mutant(['physical-44']);
    assert.equal(old.effects.damagePerDie, 0);
    assert.ok(old.reviewRequired.some(r => /height not rolled/.test(r)));
});

test('Intuition: +1 to hit and +3 per die with any weapon', () => {
    const c = mutant(['mental-19']);
    assert.equal(c.effects.intuitionHit, 1);
    assert.equal(c.effects.damagePerDie, 3);
    const r = gw.equipmentAttack({ character: c, weaponId: 'long-sword', targetAC: 10, rng: () => .5 }), plain = gw.equipmentAttack({ character: mutant([]), weaponId: 'long-sword', targetAC: 10, rng: () => .5 });
    assert.equal(r.hitModifier - plain.hitModifier, 1);
});

test('Skin Structure Change: thin skin takes 1 more per die; the other kinds have no coded effect', () => {
    const thin = mutant(['physical-41'], { skinRoll: 1 }), glow = mutant(['physical-41'], { skinRoll: 3 });
    assert.equal(thin.effects.skin, 'thin');
    assert.equal(gw.receiveDamage(thin, 7, { damageDice: 2 }).lastDamage, 9);
    assert.equal(gw.receiveDamage(glow, 7, { damageDice: 2 }).lastDamage, 7);
});

test('Quills/Spines: a power attack of 1d4 (quills) or 1d12 (spines) at up to 3 m', () => {
    const quills = mutant(['physical-36'], { quillRoll: 1 }), spines = mutant(['physical-36'], { quillRoll: 2 });
    const hit = c => gw.physicalPower({ attacker: c, mutationId: 'physical-36', targets: [{ id: 'x', distance: 3 }], round: 1, rng: () => .999 }).results[0].damage;
    assert.equal(hit(quills), 4);
    assert.equal(hit(spines), 12);
    assert.throws(() => gw.physicalPower({ attacker: quills, mutationId: 'physical-36', targets: [{ id: 'x', distance: 6 }], round: 1 }), /range/);
    assert.ok(gw.availableActions(quills).some(a => a.id === 'physical-36' && a.label === 'Quills'));
});

test('Will Force (2e): +1 to hit for d4 minutes without using the action, once a day, and it fades', () => {
    const c = mutant(['mental-49']);
    let i = 0;
    let s = gw.beginInteractive(gw.createEncounter({ ...c, selectionComplete: true }, { creature: 'brutorz', rng: () => [.2, .8][i++ % 2] }), { rng: () => .5 });
    const bar = (s, id = 'mental-49') => gw.combatActions(s, 'npc-1').find(a => a.id === id);
    assert.equal(bar(s).enabled, true);
    assert.equal(bar(s, 'mental-49-double'), undefined, 'no doubling offered without an attack mutation');
    const before = conditionChange(s.actors[0], 'hitModifier');
    s = gw.interactiveCommand(s, { ...bar(s).command, expectedRevision: s.revision }, { rng: () => 0 });
    assert.equal(conditionChange(s.actors[0], 'hitModifier'), before + 1, 'the +1 is the Will Force condition');
    assert.equal(s.turn.action ?? null, null, 'not the round\'s action');
    assert.equal(bar(s).enabled, false);
    assert.equal(willForceOf(s.actors[0]).until, s.round + 5, 'd4 1 minute = 6 rounds');
    for (let n = 0; n < 6 && s.status === 'active'; n++) { s = structuredClone(s); s.actors[0].hp = s.actors[0].maxHp; s = gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: () => .5 }); }
    assert.equal(s.status, 'active');
    assert.equal(willForceOf(s.actors[0]), null);
    assert.equal(conditionChange(s.actors[0], 'hitModifier'), before);
    assert.match(s.log.join(' '), /Will Force fades/);
    assert.match(bar(s).reason, /once in 24 hours/);
});

test('Will Force (2e) doubling: attack mutations roll twice the dice; radiation intensity at most 18', () => {
    const heat = mutant(['physical-10']), eyes = mutant(['physical-37']);
    const once = gw.physicalPower({ attacker: heat, mutationId: 'physical-10', targets: [{ id: 'x', distance: 5 }], round: 1, rng: () => .999 }).results[0];
    const twice = gw.physicalPower({ attacker: heat, mutationId: 'physical-10', targets: [{ id: 'x', distance: 5 }], round: 1, multiplier: 2, rng: () => .999 }).results[0];
    assert.deepEqual([once.damage, once.damageDice, twice.damage, twice.damageDice], [24, 4, 48, 8]);
    assert.equal(gw.physicalPower({ attacker: eyes, mutationId: 'physical-37', targets: [{ id: 'x', distance: 5 }], round: 1, multiplier: 2, rng: () => .999 }).results[0].intensity, 18);
    const both = mutant(['physical-10', 'mental-49']);
    let i = 0;
    const s = gw.beginInteractive(gw.createEncounter({ ...both, selectionComplete: true }, { rng: () => [.2, .8][i++ % 2] }), { rng: () => .5 });
    const d = gw.combatActions(s, 'npc-1').find(a => a.id === 'mental-49-double');
    const after = gw.interactiveCommand(s, { ...d.command, expectedRevision: s.revision }, { rng: () => .99 });
    assert.equal(willForceOf(after.actors[0]).mode, 'double');
    assert.equal(conditionChange(after.actors[0], 'hitModifier'), 0, 'doubling gives no to-hit');
    assert.equal(willForceOf(after.actors[0]).until, s.round + 23, 'd4 4 minutes = 24 rounds');
});
