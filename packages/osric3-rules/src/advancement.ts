import type { ClassId, RuleSource } from './types.js';

export interface HitDieProgression {
  readonly dieSize: number;
  readonly maximumDice: number;
  readonly hitPointsPerLevelAfterMaximum: number;
  readonly diceAtFirstLevel: number;
}

export interface HitDiceAtLevel {
  readonly dice: number;
  readonly dieSize: number;
  readonly flatBonus: number;
}

export interface AdvancementSnapshot {
  readonly classId: ClassId;
  readonly level: number;
  readonly title: string;
  readonly experienceThreshold: number | null;
  readonly nextLevelThreshold: number | null;
  readonly hitDice: HitDiceAtLevel;
}

export const ADVANCEMENT_RULE_SOURCE: RuleSource = Object.freeze({
  ruleset: 'legacy-adnd-1e',
  section: 'Class experience, level titles, and hit-die progression',
  auditStatus: 'legacy-import',
  note: 'Experience tables from the OSRIC 3.0 Player Guide class tables (Dec 2026); titles and hit dice imported from gcc/adnd-class-data.js.',
});

export const EXPERIENCE_TABLES: Readonly<Record<ClassId, readonly number[]>> = Object.freeze({
  fighter: [0, 2000, 4000, 8000, 17000, 35000, 70000, 125000, 250000, 500000, 750000],
  paladin: [0, 2550, 5500, 12500, 25000, 45000, 95000, 175000, 325000, 600000, 1000000, 1350000, 1700000, 2050000, 2400000, 2750000, 3100000, 3450000, 3800000, 4150000],
  ranger: [0, 2250, 4500, 9500, 20000, 40000, 90000, 150000, 225000, 325000, 650000, 975000, 1300000, 1625000, 1950000, 2275000, 2600000, 2925000, 3250000, 3575000],
  cleric: [0, 1500, 3000, 6000, 13000, 27000, 55000, 110000, 220000, 450000, 675000, 900000, 1125000, 1350000, 1575000, 1800000, 2050000, 2300000, 2550000, 2700000],
  druid: [0, 2000, 4000, 8000, 12000, 20000, 35000, 60000, 90000, 125000, 200000, 300000, 750000, 1500000],
  'magic-user': [0, 2400, 4800, 10250, 22000, 40000, 60000, 80000, 140000, 250000, 375000, 750000, 1125000, 1500000, 1875000, 2250000, 2625000, 3000000, 3375000, 3750000],
  illusionist: [0, 2500, 4750, 9000, 18000, 35000, 60000, 95000, 145000, 220000, 440000, 660000, 880000, 1100000, 1320000, 1540000, 1760000, 1980000, 2200000, 2420000],
  thief: [0, 1250, 2500, 5000, 10000, 20000, 40000, 70000, 110000, 160000, 220000, 440000],
  assassin: [0, 1500, 3000, 6000, 12000, 25000, 50000, 100000, 200000, 300000, 450000, 600000, 750000, 1000000, 1500000],
  monk: [0, 2000, 5000, 10000, 21250, 45000, 100000, 200000, 350000, 500000, 700000, 950000, 1250000, 1750000, 2250000, 2750000, 3250000],
});

export const EXPERIENCE_PER_LEVEL_AFTER_TABLE: Readonly<Record<ClassId, number | null>> = Object.freeze({
  fighter: 250000,
  paladin: 350000,
  ranger: 325000,
  cleric: 225000,
  druid: null,
  'magic-user': 375000,
  illusionist: 220000,
  thief: 220000,
  assassin: null,
  monk: null,
});

export const LEVEL_TITLES: Readonly<Record<ClassId, readonly string[]>> = Object.freeze({
  fighter: ['Veteran', 'Warrior', 'Swordsman', 'Hero', 'Swashbuckler', 'Myrmidon', 'Champion', 'Superhero', 'Lord'],
  paladin: ['Gallant', 'Keeper', 'Protector', 'Defender', 'Warder', 'Guardian', 'Chevalier', 'Justiciar', 'Paladin'],
  ranger: ['Runner', 'Strider', 'Scout', 'Courser', 'Tracker', 'Guide', 'Pathfinder', 'Ranger', 'Ranger Knight', 'Ranger Lord'],
  cleric: ['Acolyte', 'Adept', 'Priest', 'Curate', '', 'Canon', 'Lama', 'Patriarch', 'High Priest'],
  druid: ['Aspirant', 'Ovate', 'Initiate 1st Circle', 'Initiate 2nd Circle', 'Initiate 3rd Circle', 'Initiate 4th Circle', 'Initiate 5th Circle', 'Initiate 6th Circle', 'Initiate 7th Circle', 'Initiate 8th Circle', 'Initiate 9th Circle', 'Druid', 'Archdruid', 'The Great Druid'],
  'magic-user': ['Prestidigitator', 'Evoker', 'Conjurer', 'Theurgist', 'Thaumaturgist', 'Magician', 'Enchanter', 'Warlock', 'Sorcerer', 'Necromancer', 'Wizard'],
  illusionist: ['Prestidigitator', 'Minor Trickster', 'Trickster', 'Master Trickster', 'Cabalist', 'Visionist', 'Phantasmist', 'Apparitionist', 'Spellbinder', 'Illusionist'],
  thief: ['Rogue', 'Footpad', 'Cutpurse', 'Robber', 'Burglar', 'Filcher', 'Sharper', 'Magsman', 'Thief', 'Master Thief'],
  assassin: ['Bravo', 'Rutterkin', 'Waghalter', 'Murderer', 'Thug', 'Killer', 'Cutthroat', 'Executioner', 'Assassin', 'Expert Assassin', 'Senior Assassin', 'Chief Assassin', 'Prime Assassin', 'Guildmaster Assassin', 'Grandfather of Assassins'],
  monk: ['Novice', 'Initiate', 'Brother', 'Disciple', 'Immaculate', 'Master', 'Superior Master', 'Master of Dragons', 'Master of the North Wind', 'Master of the West Wind', 'Master of the South Wind', 'Master of the East Wind', 'Master of Winter', 'Master of Autumn', 'Master of Summer', 'Master of Spring', 'Grand Master of Flowers'],
});

export const HIT_DIE_PROGRESSION: Readonly<Record<ClassId, Readonly<HitDieProgression>>> = Object.freeze({
  fighter: { dieSize: 10, maximumDice: 9, hitPointsPerLevelAfterMaximum: 3, diceAtFirstLevel: 1 },
  paladin: { dieSize: 10, maximumDice: 9, hitPointsPerLevelAfterMaximum: 3, diceAtFirstLevel: 1 },
  ranger: { dieSize: 8, maximumDice: 11, hitPointsPerLevelAfterMaximum: 2, diceAtFirstLevel: 2 },
  cleric: { dieSize: 8, maximumDice: 9, hitPointsPerLevelAfterMaximum: 2, diceAtFirstLevel: 1 },
  druid: { dieSize: 8, maximumDice: 14, hitPointsPerLevelAfterMaximum: 0, diceAtFirstLevel: 1 },
  'magic-user': { dieSize: 4, maximumDice: 11, hitPointsPerLevelAfterMaximum: 1, diceAtFirstLevel: 1 },
  illusionist: { dieSize: 4, maximumDice: 10, hitPointsPerLevelAfterMaximum: 1, diceAtFirstLevel: 1 },
  thief: { dieSize: 6, maximumDice: 10, hitPointsPerLevelAfterMaximum: 2, diceAtFirstLevel: 1 },
  assassin: { dieSize: 6, maximumDice: 15, hitPointsPerLevelAfterMaximum: 0, diceAtFirstLevel: 1 },
  monk: { dieSize: 4, maximumDice: 17, hitPointsPerLevelAfterMaximum: 0, diceAtFirstLevel: 2 },
});

function normalizeLevel(level: number): number {
  if (!Number.isFinite(level)) throw new RangeError('Level must be a finite number.');
  return Math.max(1, Math.floor(level));
}

function normalizeExperience(experience: number): number {
  if (!Number.isFinite(experience)) throw new RangeError('Experience must be a finite number.');
  return Math.max(0, Math.floor(experience));
}

function ordinal(value: number): string {
  const remainder100 = value % 100;
  if (remainder100 >= 11 && remainder100 <= 13) return `${value}th`;
  switch (value % 10) {
    case 1: return `${value}st`;
    case 2: return `${value}nd`;
    case 3: return `${value}rd`;
    default: return `${value}th`;
  }
}

export function getExperienceThreshold(classId: ClassId, level: number): number | null {
  const normalizedLevel = normalizeLevel(level);
  const table = EXPERIENCE_TABLES[classId];
  if (normalizedLevel <= table.length) return table[normalizedLevel - 1] ?? null;

  const increment = EXPERIENCE_PER_LEVEL_AFTER_TABLE[classId];
  if (increment === null) return null;
  const lastThreshold = table[table.length - 1];
  if (lastThreshold === undefined) return null;
  return lastThreshold + increment * (normalizedLevel - table.length);
}

export function getLevelForExperience(classId: ClassId, experience: number): number {
  const xp = normalizeExperience(experience);
  let level = 1;

  while (true) {
    const nextThreshold = getExperienceThreshold(classId, level + 1);
    if (nextThreshold === null || xp < nextThreshold) return level;
    level += 1;
  }
}

export function getExperienceToNextLevel(
  classId: ClassId,
  level: number,
  currentExperience: number,
): number | null {
  const nextThreshold = getExperienceThreshold(classId, normalizeLevel(level) + 1);
  if (nextThreshold === null) return null;
  return Math.max(0, nextThreshold - normalizeExperience(currentExperience));
}

export function getLevelTitle(classId: ClassId, level: number): string {
  const normalizedLevel = normalizeLevel(level);
  const titles = LEVEL_TITLES[classId];
  const title = titles[Math.min(normalizedLevel, titles.length) - 1] ?? '';
  if (normalizedLevel <= titles.length) return title;
  return `${titles[titles.length - 1] ?? ''} (${ordinal(normalizedLevel)} level)`;
}

export function getHitDiceAtLevel(classId: ClassId, level: number): HitDiceAtLevel {
  const normalizedLevel = normalizeLevel(level);
  const progression = HIT_DIE_PROGRESSION[classId];
  const uncappedDice = progression.diceAtFirstLevel + normalizedLevel - 1;
  const dice = Math.min(progression.maximumDice, uncappedDice);
  const levelsAfterMaximum = Math.max(0, uncappedDice - progression.maximumDice);
  return {
    dice,
    dieSize: progression.dieSize,
    flatBonus: levelsAfterMaximum * progression.hitPointsPerLevelAfterMaximum,
  };
}

export function getAdvancementSnapshot(classId: ClassId, level: number): AdvancementSnapshot {
  const normalizedLevel = normalizeLevel(level);
  return {
    classId,
    level: normalizedLevel,
    title: getLevelTitle(classId, normalizedLevel),
    experienceThreshold: getExperienceThreshold(classId, normalizedLevel),
    nextLevelThreshold: getExperienceThreshold(classId, normalizedLevel + 1),
    hitDice: getHitDiceAtLevel(classId, normalizedLevel),
  };
}
