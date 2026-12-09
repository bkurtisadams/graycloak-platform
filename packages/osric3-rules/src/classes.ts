import type {
  AbilityId,
  AbilityScores,
  ClassEligibility,
  ClassId,
  LevelCap,
  LevelCapRule,
  RaceId,
  RuleSource,
} from './types.js';

export const CLASS_RULE_SOURCE: RuleSource = Object.freeze({
  ruleset: 'osric-3.0',
  section: 'Classes by ancestry, class minimum scores, and level limits',
  book: 'OSRIC 3.0 Player Guide, sections 1.2.1-1.2.7 and 1.3.1-1.3.10',
  page: 19,
  auditStatus: 'verified-osric3',
  note: 'Transcribed from the ancestry and class entries. Kept in step with gcc/adnd-chargen.js by the parity test.',
});

export const CLASS_MINIMUMS: Readonly<Record<ClassId, Readonly<Partial<Record<AbilityId, number>>>>> =
  Object.freeze({
    fighter: { str: 9, dex: 6, con: 7, int: 3, wis: 6, cha: 6 },
    paladin: { str: 12, dex: 6, con: 9, int: 9, wis: 13, cha: 17 },
    ranger: { str: 13, dex: 6, con: 14, int: 13, wis: 14, cha: 6 },
    cleric: { str: 6, con: 6, int: 6, wis: 9, cha: 6 },
    druid: { str: 6, con: 6, int: 6, wis: 12, cha: 15 },
    'magic-user': { dex: 6, con: 6, int: 9, wis: 6, cha: 6 },
    illusionist: { str: 6, dex: 16, int: 15, wis: 6, cha: 6 },
    thief: { str: 6, dex: 9, con: 6, int: 6, cha: 6 },
    assassin: { str: 12, dex: 12, con: 6, int: 11, wis: 6 },
    monk: { str: 10, wis: 10, dex: 15 },
  });

export const SINGLE_CLASS_OPTIONS: Readonly<Record<RaceId, readonly ClassId[]>> = Object.freeze({
  human: ['fighter', 'paladin', 'ranger', 'cleric', 'druid', 'magic-user', 'illusionist', 'thief', 'assassin', 'monk'],
  dwarf: ['cleric', 'fighter', 'thief', 'assassin'],
  elf: ['cleric', 'fighter', 'magic-user', 'thief', 'assassin'],
  gnome: ['cleric', 'fighter', 'illusionist', 'thief', 'assassin'],
  'half-elf': ['cleric', 'druid', 'fighter', 'ranger', 'magic-user', 'thief', 'assassin'],
  halfling: ['druid', 'fighter', 'thief'],
  'half-orc': ['cleric', 'fighter', 'thief', 'assassin'],
});

export const MULTICLASS_COMBINATIONS: Readonly<Record<RaceId, readonly (readonly ClassId[])[]>> =
  Object.freeze({
    human: [],
    dwarf: [
      ['fighter', 'thief'],
    ],
    elf: [
      ['fighter', 'magic-user'],
      ['fighter', 'thief'],
      ['magic-user', 'thief'],
      ['fighter', 'magic-user', 'thief'],
    ],
    gnome: [
      ['fighter', 'illusionist'],
      ['fighter', 'thief'],
      ['illusionist', 'thief'],
    ],
    'half-elf': [
      ['cleric', 'fighter'],
      ['cleric', 'ranger'],
      ['cleric', 'magic-user'],
      ['fighter', 'magic-user'],
      ['fighter', 'thief'],
      ['cleric', 'fighter', 'magic-user'],
      ['fighter', 'magic-user', 'thief'],
    ],
    halfling: [['fighter', 'thief']],
    'half-orc': [
      ['cleric', 'fighter'],
      ['cleric', 'thief'],
      ['cleric', 'assassin'],
      ['fighter', 'thief'],
      ['fighter', 'assassin'],
    ],
  });

const dwarfFighterCap = (scores: AbilityScores): LevelCap =>
  scores.str >= 18 ? 9 : scores.str === 17 ? 8 : 7;
const elfFighterCap = (scores: AbilityScores): LevelCap =>
  scores.str >= 18 ? 7 : scores.str === 17 ? 6 : 5;
const elfMagicUserCap = (scores: AbilityScores): LevelCap =>
  scores.int >= 18 ? 11 : scores.int === 17 ? 10 : 9;
const gnomeFighterCap = (scores: AbilityScores): LevelCap => (scores.str >= 18 ? 6 : 5);
const gnomeIllusionistCap = (scores: AbilityScores): LevelCap =>
  scores.int + scores.dex >= 35 ? 7 : scores.int >= 17 && scores.dex >= 17 ? 6 : 5;
const halfElfFighterCap = (scores: AbilityScores): LevelCap =>
  scores.str >= 18 ? 8 : scores.str === 17 ? 7 : 6;
const halfElfMagicUserCap = (scores: AbilityScores): LevelCap =>
  scores.int >= 18 ? 8 : scores.int === 17 ? 7 : 6;
const halfElfRangerCap = (scores: AbilityScores): LevelCap =>
  scores.str >= 18 ? 8 : scores.str === 17 ? 7 : 6;
const halfOrcThiefCap = (scores: AbilityScores): LevelCap => (scores.dex >= 17 ? 7 : 6);

export const RACE_LEVEL_CAPS: Readonly<Record<RaceId, Readonly<Record<ClassId, LevelCapRule>>>> =
  Object.freeze({
    dwarf: {
      cleric: 8,
      druid: 0,
      fighter: dwarfFighterCap,
      paladin: 0,
      ranger: 0,
      'magic-user': 0,
      illusionist: 0,
      thief: null,
      assassin: 9,
      monk: 0,
    },
    elf: {
      cleric: 7,
      druid: 0,
      fighter: elfFighterCap,
      paladin: 0,
      ranger: 0,
      'magic-user': elfMagicUserCap,
      illusionist: 0,
      thief: null,
      assassin: 10,
      monk: 0,
    },
    gnome: {
      cleric: 7,
      druid: 0,
      fighter: gnomeFighterCap,
      paladin: 0,
      ranger: 0,
      'magic-user': 0,
      illusionist: gnomeIllusionistCap,
      thief: null,
      assassin: 8,
      monk: 0,
    },
    'half-elf': {
      cleric: 5,
      druid: 14,
      fighter: halfElfFighterCap,
      paladin: 0,
      ranger: halfElfRangerCap,
      'magic-user': halfElfMagicUserCap,
      illusionist: 0,
      thief: null,
      assassin: 11,
      monk: 0,
    },
    halfling: {
      cleric: 0,
      druid: 6,
      fighter: 4,
      paladin: 0,
      ranger: 0,
      'magic-user': 0,
      illusionist: 0,
      thief: null,
      assassin: 0,
      monk: 0,
    },
    'half-orc': {
      cleric: 4,
      druid: 0,
      fighter: 10,
      paladin: 0,
      ranger: 0,
      'magic-user': 0,
      illusionist: 0,
      thief: halfOrcThiefCap,
      assassin: 15,
      monk: 0,
    },
    human: {
      fighter: null,
      paladin: null,
      ranger: null,
      cleric: null,
      druid: 14,
      'magic-user': null,
      illusionist: null,
      thief: null,
      assassin: 15,
      monk: 17,
    },
  });

export function getMissingClassMinimums(
  classId: ClassId,
  scores: AbilityScores,
): ClassEligibility['missingMinimums'] {
  const result: ClassEligibility['missingMinimums'] = {};
  const minimums = CLASS_MINIMUMS[classId];

  for (const [ability, required] of Object.entries(minimums) as [AbilityId, number][]) {
    const actual = scores[ability];
    if (actual < required) result[ability] = { required, actual };
  }

  return result;
}

export function meetsClassMinimums(classId: ClassId, scores: AbilityScores): boolean {
  return Object.keys(getMissingClassMinimums(classId, scores)).length === 0;
}

export function getRaceLevelCap(raceId: RaceId, classId: ClassId, scores: AbilityScores): LevelCap {
  const rule = RACE_LEVEL_CAPS[raceId][classId];
  return typeof rule === 'function' ? rule(scores) : rule;
}

export function getSingleClassEligibility(
  raceId: RaceId,
  classId: ClassId,
  scores: AbilityScores,
): ClassEligibility {
  const missingMinimums = getMissingClassMinimums(classId, scores);
  const levelCap = getRaceLevelCap(raceId, classId, scores);

  if (Object.keys(missingMinimums).length > 0) {
    return { allowed: false, reason: 'below-minimums', levelCap, missingMinimums };
  }

  if (!SINGLE_CLASS_OPTIONS[raceId].includes(classId) || levelCap === 0) {
    return { allowed: false, reason: 'forbidden', levelCap, missingMinimums };
  }

  return {
    allowed: true,
    reason: levelCap === null ? 'unlimited' : 'allowed',
    levelCap,
    missingMinimums,
  };
}

export function canPlaySingleClass(
  raceId: RaceId,
  classId: ClassId,
  scores: AbilityScores,
): boolean {
  return getSingleClassEligibility(raceId, classId, scores).allowed;
}

export function getValidMulticlassCombinations(
  raceId: RaceId,
  scores: AbilityScores,
): readonly (readonly ClassId[])[] {
  return MULTICLASS_COMBINATIONS[raceId].filter((combination) =>
    combination.every((classId) => {
      if (!meetsClassMinimums(classId, scores)) return false;
      return getRaceLevelCap(raceId, classId, scores) !== 0;
    }),
  );
}

export function isValidMulticlassCombination(
  raceId: RaceId,
  classIds: readonly ClassId[],
  scores: AbilityScores,
): boolean {
  const wanted = [...classIds].sort().join('|');
  return getValidMulticlassCombinations(raceId, scores).some(
    (combination) => [...combination].sort().join('|') === wanted,
  );
}
