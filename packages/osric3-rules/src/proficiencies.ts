import type { ClassId, RuleSource } from './types.js';

export interface WeaponProficiencyProgression {
  readonly initialSlots: number;
  readonly nonproficiencyPenalty: number;
  /** Levels at which one more proficiency is gained (OSRIC 3.0 class entries). */
  readonly additionalSlotLevels: readonly number[];
}

export const WEAPON_PROFICIENCY_RULE_SOURCE: RuleSource = Object.freeze({
  ruleset: 'osric-3.0',
  section: 'Weapon proficiencies and non-proficiency penalty, each class entry (Player Guide ch. 3)',
  auditStatus: 'verified-osric3',
  note: 'From the OSRIC 3.0 Player Guide class entries (Dec 2026); matches gcc/adnd-chargen.js WEAPON_PROFICIENCY.',
});

export const WEAPON_PROFICIENCY_PROGRESSION: Readonly<Record<ClassId, Readonly<WeaponProficiencyProgression>>> = Object.freeze({
  fighter: { initialSlots: 4, nonproficiencyPenalty: -2, additionalSlotLevels: [3, 5, 7, 9, 11, 13, 15, 17, 19] },
  paladin: { initialSlots: 3, nonproficiencyPenalty: -2, additionalSlotLevels: [5, 8, 11, 14, 17] },
  ranger: { initialSlots: 3, nonproficiencyPenalty: -2, additionalSlotLevels: [5, 8, 11, 14, 17] },
  cleric: { initialSlots: 2, nonproficiencyPenalty: -3, additionalSlotLevels: [4, 7, 10, 13] },
  druid: { initialSlots: 2, nonproficiencyPenalty: -4, additionalSlotLevels: [4, 7, 10, 13] },
  'magic-user': { initialSlots: 1, nonproficiencyPenalty: -5, additionalSlotLevels: [6, 11, 16] },
  illusionist: { initialSlots: 1, nonproficiencyPenalty: -5, additionalSlotLevels: [6, 11, 16] },
  thief: { initialSlots: 2, nonproficiencyPenalty: -3, additionalSlotLevels: [6, 10, 14, 18] },
  assassin: { initialSlots: 3, nonproficiencyPenalty: -3, additionalSlotLevels: [4, 8, 12] },
  monk: { initialSlots: 1, nonproficiencyPenalty: -3, additionalSlotLevels: [3, 5, 7, 9, 11, 13] },
});

export function getWeaponProficiencySlots(classId: ClassId, level: number): number {
  if (!Number.isFinite(level)) throw new RangeError('Level must be a finite number.');
  const progression = WEAPON_PROFICIENCY_PROGRESSION[classId];
  return progression.initialSlots + progression.additionalSlotLevels.filter((at) => at <= Math.floor(level)).length;
}

export function getNonproficiencyPenalty(classId: ClassId): number {
  return WEAPON_PROFICIENCY_PROGRESSION[classId].nonproficiencyPenalty;
}
