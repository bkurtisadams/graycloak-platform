import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canPlaySingleClass,
  getRaceLevelCap,
  getSingleClassEligibility,
  getValidMulticlassCombinations,
  isValidMulticlassCombination,
} from '../dist/index.js';

const strong = { str: 18, int: 18, wis: 18, dex: 18, con: 18, cha: 18 };

test('OSRIC 3.0 has no NPC-only classes: demi-human clerics are playable with a level limit', () => {
  assert.equal(canPlaySingleClass('dwarf', 'cleric', strong), true);
  assert.equal(canPlaySingleClass('gnome', 'cleric', strong), true);
  assert.equal(canPlaySingleClass('half-orc', 'cleric', strong), true);
  assert.equal(getRaceLevelCap('dwarf', 'cleric', strong), 8);
  assert.equal(getRaceLevelCap('elf', 'cleric', strong), 7);
  assert.equal(getRaceLevelCap('half-orc', 'cleric', strong), 4);
  assert.equal(canPlaySingleClass('halfling', 'druid', { ...strong, str: 17, wis: 17 }), true);
  assert.equal(canPlaySingleClass('halfling', 'cleric', strong), false);
});

test('level limits follow the ancestry entries', () => {
  assert.equal(getRaceLevelCap('half-orc', 'assassin', strong), 15);
  assert.equal(getRaceLevelCap('half-orc', 'thief', { ...strong, dex: 16 }), 6);
  assert.equal(getRaceLevelCap('half-orc', 'thief', { ...strong, dex: 17 }), 7);
  assert.equal(getRaceLevelCap('halfling', 'fighter', strong), 4);
  assert.equal(getRaceLevelCap('halfling', 'druid', strong), 6);
  assert.equal(getRaceLevelCap('half-elf', 'ranger', { ...strong, str: 16 }), 6);
  assert.equal(getRaceLevelCap('gnome', 'illusionist', { ...strong, int: 18, dex: 17 }), 7);
  assert.equal(getRaceLevelCap('gnome', 'illusionist', { ...strong, int: 17, dex: 17 }), 6);
  assert.equal(getRaceLevelCap('gnome', 'illusionist', { ...strong, int: 18, dex: 16 }), 5);
  assert.equal(getRaceLevelCap('human', 'monk', strong), 17);
});

test('monks need only Str 10, Wis 10, Dex 15', () => {
  const scores = { str: 10, int: 3, wis: 10, dex: 15, con: 3, cha: 3 };
  assert.equal(canPlaySingleClass('human', 'monk', scores), true);
  assert.equal(canPlaySingleClass('human', 'monk', { ...scores, dex: 14 }), false);
});

test('unlimited and stat-dependent level caps are represented explicitly', () => {
  assert.equal(getRaceLevelCap('human', 'fighter', strong), null);
  assert.equal(getRaceLevelCap('dwarf', 'fighter', strong), 9);
  assert.equal(getRaceLevelCap('dwarf', 'fighter', { ...strong, str: 17 }), 8);
  assert.equal(getRaceLevelCap('dwarf', 'fighter', { ...strong, str: 16 }), 7);
});

test('class minimums are checked before race eligibility', () => {
  const result = getSingleClassEligibility('human', 'paladin', {
    str: 18,
    int: 18,
    wis: 18,
    dex: 18,
    con: 18,
    cha: 16,
  });

  assert.equal(result.allowed, false);
  assert.equal(result.reason, 'below-minimums');
  assert.deepEqual(result.missingMinimums.cha, { required: 17, actual: 16 });
});

test('listed multiclass combinations are offered', () => {
  assert.equal(isValidMulticlassCombination('half-orc', ['cleric', 'fighter'], strong), true);
  assert.equal(isValidMulticlassCombination('half-elf', ['magic-user', 'thief'], strong), false);

  const combinations = getValidMulticlassCombinations('half-orc', strong);
  assert.ok(combinations.some((entry) => entry.join('|') === 'cleric|fighter'));
});

test('unlisted multiclass combinations are rejected', () => {
  assert.equal(isValidMulticlassCombination('elf', ['cleric', 'fighter'], strong), false);
  assert.equal(isValidMulticlassCombination('human', ['fighter', 'magic-user'], strong), false);
});
