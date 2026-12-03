import test from 'node:test';
import assert from 'node:assert/strict';
import { addCondition, removeCondition, conditionOf, conditionChange, conditionMods, conditionEnded, conditionText, helplessOf, poisonOf, willForceOf, helplessCondition, poisonCondition, willForceCondition, migrateConditions } from '../conditions.js';

test('conditions: one of a kind, changes add up, and each ends on its own clock', () => {
    const a = { name: 'Quill', effects: { hitModifier: 0 } }, s = { round: 3, seconds: 20 };
    addCondition(a, willForceCondition(8, 'hit'));
    addCondition(a, helplessCondition('paralysed', 140));
    addCondition(a, poisonCondition(12, 5));
    assert.equal(conditionChange(a, 'hitModifier'), 1);
    assert.deepEqual(conditionMods(a), [['Will Force', 1]]);
    addCondition(a, willForceCondition(10, 'double'));
    assert.equal(a.conditions.filter(c => c.kind === 'willForce').length, 1, 'a new one replaces the old');
    assert.equal(conditionChange(a, 'hitModifier'), 0, 'doubling carries no to-hit');
    assert.equal(willForceOf(a).until, 10);
    assert.equal(conditionText(conditionOf(a, 'poisoned'), s), 'Poisoned: 2 rounds more to take an antidote');
    assert.equal(conditionText(conditionOf(a, 'helpless'), s), 'Paralysed: 2 minutes left');
    assert.equal(conditionEnded(conditionOf(a, 'poisoned'), { round: 5 }), true);
    assert.equal(conditionEnded(conditionOf(a, 'willForce'), { round: 10 }), false, 'Will Force runs through its last round');
    assert.equal(conditionEnded(conditionOf(a, 'willForce'), { round: 11 }), true);
    assert.equal(conditionEnded(conditionOf(a, 'helpless'), { seconds: 140 }), true);
    removeCondition(a, 'poisoned');
    assert.equal(poisonOf(a), null);
    assert.deepEqual(JSON.parse(JSON.stringify(a)), a, 'plain data: saves and syncs as it is');
});

test('a fight saved before v0.6.75 is read the same, and its single fields become conditions', () => {
    const old = { round: 4, seconds: 30, actors: [{ id: 'player', effects: { hitModifier: 3 }, willForce: { until: 9, mode: 'hit', bonus: 1 }, poisoned: { intensity: 8, deadline: 6, stone: false }, helpless: { why: 'unconscious', until: 90 } }] };
    const a = old.actors[0];
    assert.equal(helplessOf(a).why, 'unconscious', 'read before migration');
    assert.equal(poisonOf(a).deadline, 6);
    migrateConditions(old);
    assert.equal(a.helpless, undefined); assert.equal(a.poisoned, undefined); assert.equal(a.willForce, undefined);
    assert.equal(a.effects.hitModifier, 2, 'Will Force\'s +1 leaves the character\'s own effects');
    assert.equal(conditionChange(a, 'hitModifier'), 1, 'and is carried by the condition');
    assert.deepEqual(helplessOf(a), { why: 'unconscious', until: 90 });
    assert.deepEqual(poisonOf(a), { intensity: 8, deadline: 6, stone: false });
    assert.equal(willForceOf(a).until, 9);
});
