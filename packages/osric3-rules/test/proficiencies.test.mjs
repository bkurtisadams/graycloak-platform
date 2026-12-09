import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getNonproficiencyPenalty,
  getWeaponProficiencySlots,
} from '../dist/index.js';

test('weapon proficiency slots increase on class schedules', () => {
  assert.equal(getWeaponProficiencySlots('fighter', 1), 4);
  assert.equal(getWeaponProficiencySlots('fighter', 2), 4);
  assert.equal(getWeaponProficiencySlots('fighter', 3), 5);
  assert.equal(getWeaponProficiencySlots('assassin', 4), 4);
  assert.equal(getWeaponProficiencySlots('magic-user', 7), 2);
  assert.equal(getWeaponProficiencySlots('monk', 5), 3);
});

test('nonproficiency penalties remain class-specific', () => {
  assert.equal(getNonproficiencyPenalty('fighter'), -2);
  assert.equal(getNonproficiencyPenalty('druid'), -4);
  assert.equal(getNonproficiencyPenalty('magic-user'), -5);
  assert.equal(getNonproficiencyPenalty('assassin'), -3);
});
