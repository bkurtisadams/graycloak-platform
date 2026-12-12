import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyWisdomBonusSpells,
  getBaseSpellSlots,
  getSpellSlots,
  getWisdomBonusSpells,
} from '../dist/index.js';

test('Wisdom bonus tables clamp scores and return copies', () => {
  assert.deepEqual(getWisdomBonusSpells(12), [0, 0, 0, 0]);
  assert.deepEqual(getWisdomBonusSpells(18), [2, 2, 1, 1]);
  assert.deepEqual(getWisdomBonusSpells(19), [2, 2, 1, 1]);
  assert.deepEqual(getWisdomBonusSpells(99), [2, 2, 1, 1]);
});

test('corrected Wisdom bonuses do not unlock unavailable spell levels', () => {
  assert.deepEqual(applyWisdomBonusSpells([1, 0, 0, 0], 18), [3, 0, 0, 0]);
  assert.deepEqual(
    applyWisdomBonusSpells([1, 0, 0, 0], 18, 'legacy-parity'),
    [3, 0, 0, 0],
  );
});

test('full casters receive the expected base progressions', () => {
  assert.deepEqual(getBaseSpellSlots('cleric', 1), { type: 'Cleric', levels: [1, 0, 0, 0, 0, 0, 0] });
  assert.deepEqual(getBaseSpellSlots('druid', 3), { type: 'Druid', levels: [3, 2, 1, 0, 0, 0, 0] });
  assert.deepEqual(getBaseSpellSlots('magic-user', 5), { type: 'Magic-User', levels: [4, 2, 1, 0, 0, 0, 0, 0, 0] });
  assert.deepEqual(getBaseSpellSlots('illusionist', 8), { type: 'Illusionist', levels: [4, 3, 2, 2, 0, 0, 0] });
  // OSRIC 3.0 PG p. 50 and p. 47
  assert.deepEqual(getBaseSpellSlots('magic-user', 6), { type: 'Magic-User', levels: [4, 3, 2, 0, 0, 0, 0, 0, 0] });
  assert.deepEqual(getBaseSpellSlots('magic-user', 20), { type: 'Magic-User', levels: [5, 5, 5, 5, 5, 5, 4, 3, 2] });
  assert.deepEqual(getBaseSpellSlots('illusionist', 20), { type: 'Illusionist', levels: [6, 6, 6, 5, 5, 4, 2] });
});

test('paladin and ranger progressions begin at their class thresholds', () => {
  assert.equal(getBaseSpellSlots('paladin', 8), null);
  assert.deepEqual(getBaseSpellSlots('paladin', 9), { type: 'Cleric', levels: [1, 0, 0, 0] });
  assert.equal(getBaseSpellSlots('ranger', 7), null);
  assert.deepEqual(getBaseSpellSlots('ranger', 13), {
    type: 'Ranger',
    druid: [2, 1, 0],
    mu: [2, 1],
  });
  // OSRIC 3.0 PG p. 63
  assert.deepEqual(getBaseSpellSlots('ranger', 14), { type: 'Ranger', druid: [2, 2, 0], mu: [2, 1] });
  assert.deepEqual(getBaseSpellSlots('ranger', 20), { type: 'Ranger', druid: [3, 3, 2], mu: [3, 2] });
});

test('only clerics and druids get Wisdom bonus spells', () => {
  assert.deepEqual(getSpellSlots('paladin', 12, 18), { type: 'Cleric', levels: [2, 2, 0, 0] });
  assert.deepEqual(getSpellSlots('druid', 3, 18).levels, [5, 4, 2, 0, 0, 0, 0]);
});

test('non-spellcasting classes return no spell slots', () => {
  for (const classId of ['fighter', 'thief', 'assassin', 'monk']) {
    assert.equal(getSpellSlots(classId, 20, 18), null);
  }
});

test('spell rows cap at the final imported class table row', () => {
  assert.deepEqual(getBaseSpellSlots('druid', 99), getBaseSpellSlots('druid', 14));
  assert.deepEqual(getBaseSpellSlots('ranger', 99), getBaseSpellSlots('ranger', 20));
  assert.deepEqual(getBaseSpellSlots('magic-user', 29), getBaseSpellSlots('magic-user', 20));
});
