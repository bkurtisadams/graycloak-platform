import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const seq = values => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };
const base = (species, counts) => ({ ...gw.generateCharacter({ species, name: 'T', rng: () => .5, ...(species === 'animal' ? { animalStock: 'dog' } : {}) }), mutationCounts: counts });
const ids = draft => draft.slots.filter(s => s.entry).map(s => s.entry.id);

test('a repeated roll is discarded and rolled again (ruling, 1 Dec 2026)', () => {
    // The same d100 twice for the two physical slots, then a different one.
    const b = base('humanoid', { physical: 2, mental: 1 }), d = gw.mutationDraft(b, 'random', seq([.30, .30, .70, .50]));
    const physical = d.slots.filter(s => s.kind === 'physical');
    assert.equal(physical.length, 2);
    assert.notEqual(physical[0].entry?.id, physical[1].entry?.id);
    assert.equal(physical[1].roll, 71, 'the repeat was rerolled');
});

test('no character rolls the same mutation twice: humanoids, animals and plants, 4 slots each, many rolls', () => {
    for (let n = 1; n <= 300; n++) {
        for (const [species, counts] of [['humanoid', { physical: 4, mental: 4 }], ['animal', { physical: 4, mental: 4 }], ['plant', { plant: 4 }]]) {
            const b = base(species, counts), d = gw.assignWorkshopDefects(b, gw.mutationDraft(b, 'random', seeded(n * 7919)), seeded(n));
            const all = [...ids(d), ...(d.refereeDefects ?? [])];
            assert.equal(new Set(all).size, all.length, `${species} seed ${n}: ${all.join(', ')}`);
        }
    }
});

test('a new character cannot pick a mutation it already has; an old save with a repeat still loads', () => {
    const b = base('humanoid', { physical: 2, mental: 1 });
    const g = gw.assignWorkshopDefects(b, { method: 'random', slots: [{ kind: 'physical', type: 'choice', goodOnly: true }, { kind: 'physical', type: 'choice', goodOnly: true }, { kind: 'mental', type: 'choice', goodOnly: true }], defects: null }, () => .1);
    const good = gw.PHYSICAL.find(m => !m.defect), other = gw.PHYSICAL.filter(m => !m.defect)[1], mind = gw.MENTAL.find(m => !m.defect);
    assert.equal(g.uniqueMutations, true);
    assert.throws(() => gw.deriveCharacter(b, g, [good.id, good.id, mind.id]), /Duplicate mutation selection/);
    assert.doesNotThrow(() => gw.deriveCharacter(b, g, [good.id, other.id, mind.id]));
    const old = { ...g }; delete old.uniqueMutations; old.strictSelections = false;
    assert.doesNotThrow(() => gw.deriveCharacter(b, old, [good.id, good.id, mind.id]), 'saved before the ruling');
});
