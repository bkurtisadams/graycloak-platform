import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getCharismaDisplayProfile,
  getConstitutionDisplayProfile,
  getDexterityDisplayProfile,
  getIntelligenceDisplayProfile,
  getStrengthCombatProfile,
  getWisdomDisplayProfile,
} from '../dist/index.js';

test('exceptional Strength combat bands are centralized', () => {
  assert.deepEqual(getStrengthCombatProfile(18), { hitAdjustment: 1, damageAdjustment: 2, exceptionalBand: 'none' });
  assert.deepEqual(getStrengthCombatProfile(18, 1), { hitAdjustment: 1, damageAdjustment: 3, exceptionalBand: '01-50' });
  assert.deepEqual(getStrengthCombatProfile(18, 100), { hitAdjustment: 3, damageAdjustment: 6, exceptionalBand: '00' });
  assert.deepEqual(getStrengthCombatProfile(19), { hitAdjustment: 3, damageAdjustment: 6, exceptionalBand: 'none' });
});

test('Intelligence and Wisdom profiles expose safe audited fields', () => {
  assert.deepEqual(getIntelligenceDisplayProfile(18), {
    additionalLanguages: 7,
    learnSpellChance: null,
    minimumSpellsPerLevel: null,
    maximumSpellsPerLevel: null,
  });
  assert.deepEqual(getWisdomDisplayProfile(18), {
    magicalAttackAdjustment: 4,
    bonusSpells: [2, 2, 1, 1],
    spellFailureChance: 0,
  });
});

test('Dexterity, Constitution, and Charisma display profiles cover sheet fields', () => {
  assert.deepEqual(getDexterityDisplayProfile(18), {
    reactionAdjustment: 3,
    missileAdjustment: 3,
    defenseAdjustment: -4,
    agilitySaveAdjustment: 4,
  });
  assert.deepEqual(getConstitutionDisplayProfile(17), {
    hitPointAdjustment: 2,
    fighterHitPointAdjustment: 3,
    systemShockChance: 97,
    resurrectionSurvivalChance: 98,
  });
  assert.deepEqual(getCharismaDisplayProfile(16), {
    maximumHenchmen: 8,
    loyaltyAdjustment: 20,
    reactionAdjustment: 25,
  });
});

test('Dexterity agility saving throw modifier follows OSRIC Table 1.1.3a', () => {
  const ag = { 3: -4, 4: -3, 5: -2, 6: -1, 7: 0, 10: 0, 14: 0, 15: 1, 16: 2, 17: 3, 18: 4, 19: 4 };
  for (const [score, want] of Object.entries(ag)) assert.equal(getDexterityDisplayProfile(+score).agilitySaveAdjustment, want, 'Dex ' + score);
  // the surprise, missile and AC columns of the same table
  assert.deepEqual([3, 15, 16, 17, 18, 19].map((s) => getDexterityDisplayProfile(s).reactionAdjustment), [-3, 0, 1, 2, 3, 3]);
  assert.deepEqual([3, 15, 16, 17, 18, 19].map((s) => getDexterityDisplayProfile(s).missileAdjustment), [-3, 0, 1, 2, 3, 3]);
  assert.deepEqual([3, 6, 14, 15, 18, 19].map((s) => getDexterityDisplayProfile(s).defenseAdjustment), [4, 1, 0, -1, -4, -4]);
});
