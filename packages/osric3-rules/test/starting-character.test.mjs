import assert from 'node:assert/strict';
import test from 'node:test';

import {
  applyAgeAdjustments,
  buildStartingCharacter,
  constitutionHitPointBonus,
  getAgeCategory,
  getClassExperienceBonus,
  rollMaximumAge,
  rollPercentileStrength,
  rollStartingAge,
  rollStartingGold,
  rollHeightWeight,
  rollStartingHitPoints,
} from '../dist/index.js';

function sequenceRandom(values) {
  let index = 0;
  return () => {
    const value = values[index % values.length];
    index += 1;
    return value;
  };
}

const all18 = { str: 18, int: 18, wis: 18, dex: 18, con: 18, cha: 18 };

test('starting age, age category, and age adjustments are deterministic with injected randomness', () => {
  assert.equal(rollStartingAge('human', 'fighter', () => 0), 16);
  assert.equal(getAgeCategory('human', 16), 0);
  assert.equal(getAgeCategory('human', 40), 2);
  assert.equal(getAgeCategory('human', 20), 1);
  assert.equal(getAgeCategory('dwarf', 49), 0);
  assert.equal(getAgeCategory('dwarf', 50), 1);
  assert.deepEqual(
    applyAgeAdjustments({ str: 10, int: 10, wis: 10, dex: 10, con: 10, cha: 10 }, 'human', 1),
    { str: 11, int: 10, wis: 10, dex: 10, con: 11, cha: 10 },
  );
  assert.deepEqual(
    applyAgeAdjustments({ str: 18, int: 10, wis: 18, dex: 10, con: 18, cha: 10 }, 'human', 2),
    { str: 17, int: 11, wis: 19, dex: 10, con: 17, cha: 10 },
  );
  assert.equal(rollStartingAge('human', 'paladin', () => 0), 16);
  assert.equal(rollStartingAge('dwarf', 'cleric', () => 0), 252);
  assert.equal(rollStartingAge('halfling', 'druid', () => 0), 43);
});

test('starting gold and hit points preserve current legacy calculations', () => {
  assert.equal(rollStartingGold('fighter', () => 0), 50);
  assert.equal(rollStartingGold('monk', () => 0), 5);
  assert.equal(constitutionHitPointBonus(18), 4);
  assert.equal(rollStartingHitPoints('magic-user', 18, () => 0), 3);
  assert.equal(rollStartingHitPoints('fighter', 18, () => 0), 5);
  assert.equal(rollStartingHitPoints('ranger', 18, () => 0), 10);
  assert.equal(rollStartingHitPoints('monk', 10, () => 0), 2);
  assert.equal(rollStartingHitPoints('thief', 19, () => 0), 4);
});

test('exceptional strength and class experience bonuses are class-aware', () => {
  assert.equal(rollPercentileStrength('fighter', 18, () => 0.49), 50);
  assert.equal(rollPercentileStrength('cleric', 18, () => 0.49), 0);
  assert.equal(getClassExperienceBonus('fighter', all18, 101), 11);
  assert.equal(getClassExperienceBonus('illusionist', all18, 101), 0);
});

test('single-class builder rejects a forbidden class before rolling', () => {
  const result = buildStartingCharacter({
    raceId: 'halfling',
    classId: 'magic-user',
    baseScores: { ...all18, str: 17, wis: 17 },
    random: () => {
      throw new Error('random should not be used for an illegal character');
    },
  });

  assert.equal(result.valid, false);
  assert.match(result.error, /cannot be a magic-user/i);
});

test('an ancestry is refused when a score is under its minimum, never raised', () => {
  const result = buildStartingCharacter({
    raceId: 'dwarf',
    classId: 'fighter',
    baseScores: { str: 16, int: 10, wis: 10, dex: 10, con: 8, cha: 10 },
  });
  assert.equal(result.valid, false);
  assert.match(result.error, /needs CON 12, you have 9/);
});

test('class minimums are checked after age adjustments', () => {
  const scores = { str: 12, int: 9, wis: 13, dex: 6, con: 9, cha: 17 };
  const youth = buildStartingCharacter({ raceId: 'human', classId: 'paladin', baseScores: scores, age: 17 });
  assert.equal(youth.valid, false);
  assert.match(youth.error, /requires WIS 13, you have 12 at age 17 \(Youth\)/);
  const ok = buildStartingCharacter({ raceId: 'human', classId: 'paladin', baseScores: { ...scores, wis: 14 }, age: 17 });
  assert.equal(ok.valid, true);
  assert.equal(ok.finalScores.wis, 13);
});

test('half-orc clerics are playable', () => {
  const result = buildStartingCharacter({ raceId: 'half-orc', classId: 'cleric', baseScores: { str: 12, int: 10, wis: 12, dex: 10, con: 14, cha: 10 } });
  assert.equal(result.valid, true);
});

test('single-class builder returns a complete starting profile', () => {
  const result = buildStartingCharacter({
    raceId: 'human',
    classId: 'fighter',
    baseScores: { str: 16, int: 12, wis: 11, dex: 15, con: 15, cha: 10 },
    genderId: 'male',
    preRolledSecondarySkills: ['Armorer'],
    random: sequenceRandom([0.2, 0.4, 0.6, 0.8, 0.1, 0.3, 0.5, 0.7, 0.9]),
  });

  assert.equal(result.valid, true);
  assert.equal(result.genderId, 'male');
  assert.deepEqual(result.secondarySkills, ['Armorer']);
  assert.ok(result.height > 0);
  assert.ok(result.weight > 0);
  assert.ok(result.maximumAge >= result.age);
});

test('maximum age remains inside a plausible bracket', () => {
  const age = rollMaximumAge('human', sequenceRandom([0.5, 0.5]));
  assert.ok(age >= 91);
  assert.ok(age <= 120);
});

test('height/weight table ranges are rolled as dice, not as dice of that many sides', () => {
  const maxed = rollHeightWeight('human', 'male', () => 0.9999);
  assert.equal(maxed.height, 72 + 12);
  assert.equal(maxed.weight, 175 + 60);
  const low = rollHeightWeight('human', 'male', () => 0);
  assert.equal(low.height, 72 - 1);
  assert.equal(low.weight, 175 - 3);
  for (let i = 0; i < 2000; i += 1) {
    const { weight } = rollHeightWeight('dwarf', 'male');
    assert.ok(weight >= 150 - 16 && weight <= 150 + 24, `dwarf weight ${weight}`);
  }
});
