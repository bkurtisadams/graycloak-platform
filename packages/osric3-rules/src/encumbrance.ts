import type { RaceId, RuleSource } from './types.js';

export const ENCUMBRANCE_CATEGORIES = ['normal', 'heavy', 'loaded', 'maximum', 'overloaded'] as const;
export type EncumbranceCategory = (typeof ENCUMBRANCE_CATEGORIES)[number];

export interface EncumbranceThresholds {
  readonly normal: number;
  readonly heavy: number;
  readonly loaded: number;
  readonly maximum: number;
}

export interface EncumbranceResult {
  readonly totalCoinWeight: number;
  readonly thresholds: EncumbranceThresholds;
  readonly category: EncumbranceCategory;
  readonly movementMultiplier: number;
}

export const ENCUMBRANCE_RULE_SOURCE: RuleSource = Object.freeze({
  ruleset: 'osric-3.0',
  section: 'Table 1.1.2a Strength (Encumbrance) and Table 1.5.3.3a Encumbrance',
  book: "OSRIC 3.0 Player's Guide",
  auditStatus: 'verified-osric3',
  note: 'Unencumbered up to the Strength Encumbrance figure; 1-40 lb over is 3/4 move, 41-80 lb 1/2, 81-120 lb 1/4, '
    + '121 lb or more over cannot move. Weights are kept in coins (10 to the pound). 18/00 uses the 19 row (300 lb), '
    + 'as the combat bands already do. Armour movement caps (Table 1.4.2.3G) are applied by the caller.',
});

// Pounds a character carries before being encumbered (Table 1.1.2a). 18/00 is read as 19, like the combat bands.
export function getStrengthEncumbrancePounds(strength: number, exceptionalStrength = 0): number {
  if (!Number.isFinite(strength) || !Number.isFinite(exceptionalStrength)) {
    throw new RangeError('Strength values must be finite numbers.');
  }
  const score = Math.floor(strength);
  const percentile = Math.max(0, Math.min(100, Math.floor(exceptionalStrength)));
  if (score <= 3) return 0;
  if (score <= 5) return 10;
  if (score <= 7) return 20;
  if (score <= 11) return 35;
  if (score <= 13) return 45;
  if (score <= 15) return 55;
  if (score === 16) return 70;
  if (score === 17) return 85;
  if (score === 18) {
    if (percentile === 0) return 110;
    if (percentile <= 50) return 135;
    if (percentile <= 75) return 160;
    if (percentile <= 90) return 185;
    if (percentile <= 99) return 235;
    return 300;
  }
  return 300;
}

// Table 1.5.3.3a: each band is 40 lb (400 coins) wide above the Strength figure.
export const ENCUMBRANCE_BAND_COINS = 400;

// Kept for older callers: the Strength figure in coins less the old 350-coin base. Prefer getEncumbranceThresholds.
export const BASE_ENCUMBRANCE_THRESHOLDS: EncumbranceThresholds = Object.freeze({
  normal: 350,
  heavy: 750,
  loaded: 1150,
  maximum: 1550,
});

export const MOVEMENT_MULTIPLIERS: Readonly<Record<EncumbranceCategory, number>> = Object.freeze({
  normal: 1,
  heavy: 0.75,
  loaded: 0.5,
  maximum: 0.25,
  overloaded: 0,
});

export const BASE_MOVEMENT_RATES: Readonly<Record<RaceId, number>> = Object.freeze({
  human: 12,
  dwarf: 9,
  elf: 12,
  gnome: 9,
  'half-elf': 12,
  halfling: 9,
  'half-orc': 12,
});

export function getStrengthWeightAllowance(strength: number, exceptionalStrength = 0): number {
  return getStrengthEncumbrancePounds(strength, exceptionalStrength) * 10 - BASE_ENCUMBRANCE_THRESHOLDS.normal;
}

// Upper bounds (inclusive, in coins) of each band: unencumbered, 3/4, 1/2 and 1/4 move.
export function getEncumbranceThresholds(
  strength: number,
  exceptionalStrength = 0,
): EncumbranceThresholds {
  const free = getStrengthEncumbrancePounds(strength, exceptionalStrength) * 10;
  return Object.freeze({
    normal: free,
    heavy: free + ENCUMBRANCE_BAND_COINS,
    loaded: free + 2 * ENCUMBRANCE_BAND_COINS,
    maximum: free + 3 * ENCUMBRANCE_BAND_COINS,
  });
}

export function getEncumbranceCategory(
  totalCoinWeight: number,
  strength: number,
  exceptionalStrength = 0,
): EncumbranceCategory {
  if (!Number.isFinite(totalCoinWeight)) throw new RangeError('Coin weight must be a finite number.');
  const weight = Math.max(0, totalCoinWeight);
  const thresholds = getEncumbranceThresholds(strength, exceptionalStrength);
  if (weight <= thresholds.normal) return 'normal';
  if (weight <= thresholds.heavy) return 'heavy';
  if (weight <= thresholds.loaded) return 'loaded';
  if (weight <= thresholds.maximum) return 'maximum';
  return 'overloaded';
}

export function getMovementMultiplier(category: EncumbranceCategory): number {
  return MOVEMENT_MULTIPLIERS[category];
}

export function getAdjustedMovementRate(baseMovementRate: number, category: EncumbranceCategory): number {
  if (!Number.isFinite(baseMovementRate) || baseMovementRate < 0) {
    throw new RangeError('Base movement rate must be a nonnegative finite number.');
  }
  return baseMovementRate * getMovementMultiplier(category);
}

export function getRacialMovementRate(raceId: RaceId, category: EncumbranceCategory = 'normal'): number {
  return getAdjustedMovementRate(BASE_MOVEMENT_RATES[raceId], category);
}

export function evaluateEncumbrance(
  totalCoinWeight: number,
  strength: number,
  exceptionalStrength = 0,
): EncumbranceResult {
  const category = getEncumbranceCategory(totalCoinWeight, strength, exceptionalStrength);
  return Object.freeze({
    totalCoinWeight: Math.max(0, totalCoinWeight),
    thresholds: getEncumbranceThresholds(strength, exceptionalStrength),
    category,
    movementMultiplier: getMovementMultiplier(category),
  });
}

export function coinsToPounds(coinWeight: number): number {
  if (!Number.isFinite(coinWeight)) throw new RangeError('Coin weight must be a finite number.');
  return coinWeight / 10;
}

export function poundsToCoins(pounds: number): number {
  if (!Number.isFinite(pounds)) throw new RangeError('Pounds must be a finite number.');
  return pounds * 10;
}
