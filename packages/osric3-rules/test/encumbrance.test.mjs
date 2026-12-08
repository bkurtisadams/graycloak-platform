import assert from 'node:assert/strict';
import test from 'node:test';

import {
  coinsToPounds,
  evaluateEncumbrance,
  getAdjustedMovementRate,
  getEncumbranceCategory,
  getEncumbranceThresholds,
  getRacialMovementRate,
  getStrengthEncumbrancePounds,
  poundsToCoins,
} from '../dist/index.js';

// OSRIC 3.0 PG Table 1.1.2a (Encumbrance column)
test('Strength sets the pounds carried before encumbrance', () => {
  const rows = [[3, 0, 0], [4, 0, 10], [5, 0, 10], [6, 0, 20], [7, 0, 20], [8, 0, 35], [11, 0, 35], [12, 0, 45], [13, 0, 45],
    [14, 0, 55], [15, 0, 55], [16, 0, 70], [17, 0, 85], [18, 0, 110], [18, 1, 135], [18, 50, 135], [18, 51, 160], [18, 75, 160],
    [18, 76, 185], [18, 90, 185], [18, 91, 235], [18, 99, 235], [18, 100, 300], [19, 0, 300]];
  for (const [s, p, lb] of rows) assert.equal(getStrengthEncumbrancePounds(s, p), lb, `Str ${s}/${p}`);
});

// OSRIC 3.0 PG Table 1.5.3.3a: 1-40 lb over is 3/4, 41-80 1/2, 81-120 1/4, 121+ cannot move (coins, 10 to the lb)
test('bands are 40 lb wide above the Strength figure', () => {
  assert.deepEqual(getEncumbranceThresholds(10), { normal: 350, heavy: 750, loaded: 1150, maximum: 1550 });
  assert.deepEqual(getEncumbranceThresholds(18, 100), { normal: 3000, heavy: 3400, loaded: 3800, maximum: 4200 });
  assert.equal(getEncumbranceCategory(350, 10), 'normal');
  assert.equal(getEncumbranceCategory(351, 10), 'heavy');
  assert.equal(getEncumbranceCategory(750, 10), 'heavy');
  assert.equal(getEncumbranceCategory(751, 10), 'loaded');
  assert.equal(getEncumbranceCategory(1150, 10), 'loaded');
  assert.equal(getEncumbranceCategory(1151, 10), 'maximum');
  assert.equal(getEncumbranceCategory(1550, 10), 'maximum');
  assert.equal(getEncumbranceCategory(1551, 10), 'overloaded');
  assert.equal(getEncumbranceCategory(0, 3), 'normal');
  assert.equal(getEncumbranceCategory(1, 3), 'heavy');
});

test('movement helpers expose both racial rates and load multipliers', () => {
  assert.equal(getRacialMovementRate('human'), 12);
  assert.equal(getRacialMovementRate('dwarf', 'loaded'), 4.5);
  assert.equal(getAdjustedMovementRate(12, 'heavy'), 9);
  assert.equal(getAdjustedMovementRate(12, 'maximum'), 3);
});

test('encumbrance evaluation returns a stable summary and weight conversions', () => {
  assert.deepEqual(evaluateEncumbrance(751, 10), {
    totalCoinWeight: 751,
    thresholds: { normal: 350, heavy: 750, loaded: 1150, maximum: 1550 },
    category: 'loaded',
    movementMultiplier: 0.5,
  });
  assert.equal(coinsToPounds(120), 12);
  assert.equal(poundsToCoins(12), 120);
});
