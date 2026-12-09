import type { RuleAuditStatus, RuleSource } from './types.js';

export type RuleSourceId =
  | 'ability-display'
  | 'attack-matrix'
  | 'thief-skills'
  | 'turn-undead'
  | 'advancement'
  | 'class-eligibility'
  | 'encumbrance'
  | 'legacy-character-xp'
  | 'multiclass-advancement'
  | 'prime-requisite-xp'
  | 'saving-throws'
  | 'spell-progression'
  | 'starting-character';

export interface RuleSourceRecord extends RuleSource {
  readonly id: RuleSourceId;
  readonly module: string;
}

function source(record: RuleSourceRecord): RuleSourceRecord {
  if (record.auditStatus === 'verified-osric3' && (!record.book || !record.page)) {
    throw new Error(`Verified OSRIC 3 source ${record.id} requires book and page metadata.`);
  }
  return Object.freeze(record);
}

export const RULE_SOURCE_CATALOG: Readonly<Record<RuleSourceId, RuleSourceRecord>> = Object.freeze({
  'ability-display': source({ id: 'ability-display', module: 'ability-tables', ruleset: 'legacy-adnd-1e', section: 'Character-sheet ability display tables', auditStatus: 'legacy-import' }),
  'attack-matrix': source({ id: 'attack-matrix', module: 'combat', ruleset: 'osric-3.0', section: 'Class and monster attack matrices, repeating-20 rule, weapon-vs-AC adjustments', book: 'OSRIC 3.0 Player Guide (2026-01-22 rev), Tables 1.3.1.4d-1.3.10.4f; Gamemaster Guide Table 2.1.2a', page: 43, auditStatus: 'verified-osric3', note: 'All ten class tables verified cell-by-cell against print (227 cells) and the monster matrix against Table 2.1.2a (16 rows). OSRIC 3.0 adopted as the ruling document: fighter family improves one point per level (floor 1 at 20+), cleric 19+ is 9, magic-user/illusionist 16-20 is 14, monster 2-3+ is 16 and 6-7+ is 13. Not printed in the Player Guide and retained from 1e: magic-user 21+ (11) and thief 21+ (10).' }),
  'thief-skills': source({ id: 'thief-skills', module: 'thief-skills', ruleset: 'osric-3.0', section: 'Thief skills: base percentages, backstab, Dexterity and ancestry adjustments', book: 'OSRIC 3.0 Player Guide, Tables 1.3.10.4B-D', page: 68, auditStatus: 'verified-osric3', note: 'Transcribed from the printed tables; first verified module in the package.' }),
  'turn-undead': source({ id: 'turn-undead', module: 'turn-undead', ruleset: 'osric-3.0', section: 'Turning the undead: matrix, affected counts, duration, control, and paladin turning level', book: 'OSRIC 3.0 Player Guide (2026-01-22 rev), §1.6.5, Table 1.6.5a', page: 98, auditStatus: 'verified-osric3', note: 'Single d20 resolution confirmed in print. Legacy matrix was one column too strict from level 4 up, lacked the D* tier and the 9-13/14-18/19+ bands; corrected to the printed table.' }),
  advancement: source({ id: 'advancement', module: 'advancement', ruleset: 'legacy-adnd-1e', section: 'Class XP, level titles, and hit dice', auditStatus: 'legacy-import' }),
  'class-eligibility': source({ id: 'class-eligibility', module: 'classes', ruleset: 'osric-3.0', section: 'Classes by ancestry, class minimum scores, level limits, and multiclass combinations', book: 'OSRIC 3.0 Player Guide, sections 1.2.1-1.2.7 and 1.3.1-1.3.10', page: 19, auditStatus: 'verified-osric3', note: 'No NPC-only classes; half-elf magic-user/thief is not a listed combination; monk minimums are Str 10, Wis 10, Dex 15.' }),
  encumbrance: source({ id: 'encumbrance', module: 'encumbrance', ruleset: 'legacy-adnd-1e', section: 'Weight allowance, encumbrance, and movement', auditStatus: 'legacy-import' }),
  'legacy-character-xp': source({ id: 'legacy-character-xp', module: 'legacy-character-xp', ruleset: 'legacy-adnd-1e', section: 'GCC character XP field adapter', auditStatus: 'legacy-import' }),
  'multiclass-advancement': source({ id: 'multiclass-advancement', module: 'multiclass-advancement', ruleset: 'osric-3.0', section: 'Multiclass experience division and advancement', book: 'OSRIC 3.0 Player Guide (2026-01-22 rev), §1.3.11', page: 69, auditStatus: 'verified-osric3', note: 'Equal division with fractions dropped; capped classes still allocate XP.' }),
  'prime-requisite-xp': source({ id: 'prime-requisite-xp', module: 'starting-character', ruleset: 'osric-3.0', section: 'Prime-requisite experience bonuses', book: 'OSRIC 3.0 Player Guide (2026-01-22 rev), class description blocks §1.3 (fighter p.41)', page: 41, auditStatus: 'verified-osric3', note: '10% XP bonus at stat 16+ per class block: fighter STR; paladin STR+WIS; ranger STR+INT+WIS; cleric WIS; druid WIS+CHA; magic-user INT; thief DEX; none for assassin, illusionist, monk. Kernel thresholds match all ten.' }),
  'saving-throws': source({ id: 'saving-throws', module: 'saving-throws', ruleset: 'osric-3.0', section: 'Class saving throws', book: 'OSRIC 3.0 Player Guide (2026-01-22 rev), Tables 1.3.1.4c-1.3.10.4b', page: 41, auditStatus: 'verified-osric3', note: 'All ten class tables verified cell-by-cell against print (325 cells). Corrections: paladins and monks now read their own printed tables rather than the fighter table less two and the thief table; the fighter family gains its 19+ band and a corrected level-0 row; thief rod/staff/wand and spell columns corrected from level 5 up. Not printed and therefore dropped: magic-user 21+ and thief 21+ rows, which now hold the highest printed band.' }),
  'spell-progression': source({ id: 'spell-progression', module: 'spells', ruleset: 'legacy-adnd-1e', section: 'Class spell progression and Wisdom bonus spells', auditStatus: 'legacy-import' }),
  'starting-character': source({ id: 'starting-character', module: 'starting-character', ruleset: 'legacy-adnd-1e', section: 'Starting age, gold, hit points, and exceptional Strength', auditStatus: 'legacy-import' }),
});

export function getRuleSourceRecord(id: RuleSourceId): RuleSourceRecord {
  return RULE_SOURCE_CATALOG[id];
}

export function listRuleSourceRecords(auditStatus?: RuleAuditStatus): readonly RuleSourceRecord[] {
  const records = Object.values(RULE_SOURCE_CATALOG);
  return Object.freeze(auditStatus ? records.filter((record) => record.auditStatus === auditStatus) : records);
}
