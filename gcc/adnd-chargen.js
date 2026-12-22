// adnd-chargen.js v1.5.0 - 2026-12-11 - weapon specialisation (PG 1.3.13): who may specialise, what it costs, double specialisation
// adnd-chargen.js v1.4.0 - 2026-12-09 - weapon proficiencies by OSRIC 3.0 (slots, the levels that add one, penalties)
// adnd-chargen.js v1.3.0 - 2026-12-08 - OSRIC 3.0 PG ch. 1-3: ancestry minimums refuse (never raise), classes and level
//   limits by ancestry, class minimums checked after age, starting ages and age thresholds, the four rolling modes,
//   multi-class builds (oldest class's age, hit points per class with fractions dropped), monk 2d4, Con 19 hit dice
// AD&D 1e Character Generation Rules (PHB/DMG)
// Ported from AMMOG chargen.js (C:\ammog_2) - browser global, no logic changes

// --- Racial Stat Adjustments (PHB p14) ---
// --- Racial Vision (PHB p16-17, MM entries) ---
// infravision: range in tiles (1 tile = 10' dungeon scale), 0 = none
const RACIAL_VISION = {
  human:     { infravision: 0 },
  dwarf:     { infravision: 6 },    // 60'
  elf:       { infravision: 6 },    // 60'
  gnome:     { infravision: 6 },    // 60'
  'half-elf':{ infravision: 6 },    // 60' (normal infravision per PHB)
  halfling:  { infravision: 6 },    // OSRIC PG 1.2.5
  'half-orc':{ infravision: 6 },    // 60'
};

// --- Racial Combat Abilities (PHB p15-18) ---
// weaponBonus: { weaponId: +N } — to-hit bonus with specific weapons
// monsterBonus: { templateKey: +N } — to-hit bonus vs specific monster types
// defenseBonus: { templateKey: -N } — AC bonus vs specific monster types (negative = better AC)
// surprise: { threshold: N } — monsters surprised on d6 <= N (normal is 2)
//           condition: 'alone_no_metal' — only when solo and not in metal armor
// sleepCharmResist: N — percentage resistance to sleep/charm (roll d100 > N to affect)
// saveBonus: { type: bonus } — save throw bonuses
const RACIAL_ABILITIES = {
  human: {},
  dwarf: {
    // +1 to hit vs orcs, half-orcs, goblins, hobgoblins
    monsterBonus: { half_orc: 1, orc: 1, goblin: 1, hobgoblin: 1 },
    // Ogres, trolls, ogre magi, giants, titans: -4 AC bonus (they have trouble hitting small targets)
    defenseBonus: { giant: 4, ogre: 4, ogre_mage: 4, troll: 4, hill_giant: 4, stone_giant: 4,
                    frost_giant: 4, fire_giant: 4, cloud_giant: 4, storm_giant: 4, titan: 4 },
    // Save bonus: +1 per 3.5 CON vs magic wands, staves, rods, spells, poison
    saveConBonus: true,
    // Detect: stonework traps, sliding walls, new construction, approximate depth (1-2 on d6)
    detectStonework: 2,
  },
  elf: {
    // +1 to hit with swords (short, long) and bows (not crossbow)
    weaponBonus: { short_sword: 1, long_sword: 1, short_bow: 1, long_bow: 1, comp_long_bow: 1, comp_short_bow: 1 },
    // 90% resistance to sleep and charm
    sleepCharmResist: 90,
    // When alone (or 90'+ ahead) and not in metal armor: surprise on 1-4
    surprise: { threshold: 4, condition: 'alone_no_metal' },
    // Secret doors: 1 in 6 passive, 2 in 6 active, concealed 3 in 6
    secretDoors: { passive: 1, active: 2, concealed: 3 },
    // Languages: elvish, gnome, halfling, goblin, hobgoblin, orcish, gnoll, common
    bonusLanguages: ['elvish', 'gnome', 'halfling', 'goblin', 'hobgoblin', 'orcish', 'gnoll'],
  },
  gnome: {
    // +1 to hit vs kobolds and goblins
    monsterBonus: { kobold: 1, goblin: 1 },
    // Same giant-class defense as dwarf
    defenseBonus: { giant: 4, ogre: 4, ogre_mage: 4, troll: 4, hill_giant: 4, stone_giant: 4,
                    frost_giant: 4, fire_giant: 4, cloud_giant: 4, storm_giant: 4, titan: 4 },
    saveConBonus: true,
    // Detect: underground direction, slope, unsafe walls/ceilings, depth, nearby water (various on d6)
    detectUnderground: { direction: 3, slope: 4, unsafe: 5, depth: 4 },
    bonusLanguages: ['gnome', 'dwarf', 'halfling', 'goblin', 'kobold'],
  },
  'half-elf': {
    // 30% resistance to sleep and charm
    sleepCharmResist: 30,
    // Secret doors: active searches only
    secretDoors: { passive: 0, active: 2, concealed: 3 },
    bonusLanguages: ['elvish', 'gnome', 'halfling', 'goblin', 'hobgoblin', 'orcish', 'gnoll'],
  },
  halfling: {
    // OSRIC Marksmanship
    weaponBonus: { sling: 3, short_bow: 3, long_bow: 3, comp_long_bow: 3, comp_short_bow: 3 },
    // Save bonus: same as dwarf (per 3.5 CON)
    saveConBonus: true,
    // When alone and not in metal armor: surprise on 1-4 (same as elf)
    surprise: { threshold: 4, condition: 'alone_no_metal' },
    bonusLanguages: ['halfling', 'dwarf', 'gnome', 'goblin', 'orcish'],
  },
  'half-orc': {
    bonusLanguages: ['orcish'],
  },
};

const RACIAL_ADJ = {
  human:    {},
  dwarf:    { con: 1, cha: -1 },
  elf:      { dex: 1, con: -1 },
  halfling: { str: -1, dex: 1 },
  gnome:    {},
  'half-elf': {},
  'half-orc': { str: 1, con: 1, cha: -2 },
};

// --- Racial Ability Min/Max (PHB p15, Table III) ---
// [min, max] per ability. Same for M/F for simplicity (using male maxes).
const RACIAL_LIMITS = {
  human:    { str:[3,18], int:[3,18], wis:[3,18], dex:[3,18], con:[3,18], cha:[3,18] },
  dwarf:    { str:[8,18], int:[3,18], wis:[3,18], dex:[3,17], con:[12,19], cha:[3,16] },
  elf:      { str:[3,18], int:[8,18], wis:[3,18], dex:[7,19], con:[6,18], cha:[8,18] },
  gnome:    { str:[6,18], int:[7,18], wis:[3,18], dex:[3,18], con:[8,18], cha:[3,18] },
  'half-elf':{ str:[3,18], int:[4,18], wis:[3,18], dex:[6,18], con:[6,18], cha:[3,18] },
  halfling: { str:[6,17], int:[6,18], wis:[3,17], dex:[8,18], con:[10,19], cha:[3,18] },
  'half-orc':{ str:[6,18], int:[3,17], wis:[3,14], dex:[3,17], con:[13,19], cha:[3,12] },
};

// --- Class Minimum Ability Requirements (PHB ability tables) ---
const CLASS_MINS = {
  fighter:      { str: 9, dex: 6, con: 7, int: 3, wis: 6, cha: 6 },
  paladin:      { str: 12, dex: 6, con: 9, int: 9, wis: 13, cha: 17 },
  ranger:       { str: 13, dex: 6, con: 14, int: 13, wis: 14, cha: 6 },
  cleric:       { str: 6, con: 6, int: 6, wis: 9, cha: 6 },
  druid:        { str: 6, con: 6, int: 6, wis: 12, cha: 15 },
  'magic-user': { dex: 6, con: 6, int: 9, wis: 6, cha: 6 },
  illusionist:  { str: 6, dex: 16, int: 15, wis: 6, cha: 6 },
  thief:        { str: 6, dex: 9, con: 6, int: 6, cha: 6 },
  assassin:     { str: 12, dex: 12, con: 6, int: 11, wis: 6 },
  monk:         { str: 10, wis: 10, dex: 15 },
};

// --- Race/Class Restrictions (PHB p13, Table I) ---
const RACE_CLASSES = {
  human:    ['fighter','paladin','ranger','cleric','druid','magic-user','illusionist','thief','assassin','monk'],
  dwarf:    ['cleric','fighter','thief','assassin'],
  elf:      ['cleric','fighter','magic-user','thief','assassin'],
  gnome:    ['cleric','fighter','illusionist','thief','assassin'],
  'half-elf':['cleric','druid','fighter','ranger','magic-user','thief','assassin'],
  halfling: ['druid','fighter','thief'],
  'half-orc':['cleric','fighter','thief','assassin'],
};

const BASE_MOVE = { human: 12, elf: 12, 'half-elf': 12, 'half-orc': 12, dwarf: 9, gnome: 9, halfling: 9 };
function baseMoveInches(race, classes) {
  const list = Array.isArray(classes) ? classes : [classes];
  if (list.includes('monk')) return 15;
  return BASE_MOVE[race] || 12;
}

// --- Weapon Proficiency (OSRIC 3.0 PG ch. 3, each class's own entry) ---
// initial: weapons proficient at 1st level; penalty: to hit with any other weapon; at: the levels that add one more
const WEAPON_PROFICIENCY = {
  fighter:      { initial: 4, penalty: -2, at: [3, 5, 7, 9, 11, 13, 15, 17, 19] },
  paladin:      { initial: 3, penalty: -2, at: [5, 8, 11, 14, 17] },
  ranger:       { initial: 3, penalty: -2, at: [5, 8, 11, 14, 17] },
  cleric:       { initial: 2, penalty: -3, at: [4, 7, 10, 13] },
  druid:        { initial: 2, penalty: -4, at: [4, 7, 10, 13] },
  'magic-user': { initial: 1, penalty: -5, at: [6, 11, 16] },
  illusionist:  { initial: 1, penalty: -5, at: [6, 11, 16] },
  thief:        { initial: 2, penalty: -3, at: [6, 10, 14, 18] },
  assassin:     { initial: 3, penalty: -3, at: [4, 8, 12] },
  monk:         { initial: 1, penalty: -3, at: [3, 5, 7, 9, 11, 13] },
};

// OSRIC 3 Tables 1.1.7a and 1.6.2.8a. Also available before the rules module loads.
const CHA_REACTIONS = [-25,-20,-15,-10,-5,0,0,0,0,0,5,10,15,25,30,35,40];
function getChaReactionAdj(cha) {
  const score = Math.max(3,Math.min(19,parseInt(cha,10)||10));
  return CHA_REACTIONS[score-3];
}
function charismaProfile(kernel,score) {
  if (+score>=19) return {maximumHenchmen:20,loyaltyAdjustment:50,reactionAdjustment:40};
  return kernel.getCharismaDisplayProfile(+score);
}
function reactionBand(score) {
  return score<=5?'Very hostile':score<=25?'Hostile':score<=45?'Unfavourable':
    score<=55?'Neutral':score<=75?'Favourable':score<=95?'Friendly':'Very friendly';
}
// How many proficiency slots a character has at a given level
function getProficiencySlots(charClass, level) {
  const prof = WEAPON_PROFICIENCY[charClass];
  if (!prof) return 4; // fallback
  return prof.initial + prof.at.filter(l => l <= level).length;
}

// Weapon specialisation (OSRIC 3.0 PG 1.3.13, optional rule): fighters, paladins and rangers, at character creation only.
// A weapon is given as its equipment entry. Cost in proficiencies, the weapon's own included: two for a melee weapon or a
// crossbow, three for any other missile weapon; double specialisation takes one more and is for melee weapons other than
// pole arms and two-handed swords.
const SPECIALIST_CLASSES = ['fighter', 'paladin', 'ranger'];
function canSpecialise(classes) {
  return (Array.isArray(classes) ? classes : [classes]).some(c => SPECIALIST_CLASSES.includes(c));
}
function isMissileWeapon(def) { return !!(def && (def.ranged || def.hurled)); }
function canDoubleSpecialise(def) {
  return !!def && !isMissileWeapon(def) && !/pole arm|halberd|two-handed sword/i.test(def.name || '');
}
function specialisationCost(def, double) {
  if (!def) return 0;
  const base = isMissileWeapon(def) && !/crossbow/i.test(def.name || '') ? 3 : 2;
  return base + (double && canDoubleSpecialise(def) ? 1 : 0);
}

// Non-proficiency penalty for a class
function getNonProfPenalty(charClass) {
  const prof = WEAPON_PROFICIENCY[charClass];
  return prof ? prof.penalty : -2;
}

// --- Starting Age Tables (DMG p12) ---
// { base, dice:[n,s] } => base + NdS
const STARTING_AGE = {
  human: {
    cleric: { base:20, dice:[1,4] }, druid: { base:20, dice:[1,4] }, monk: { base:20, dice:[1,4] },
    fighter: { base:15, dice:[1,4] }, paladin: { base:15, dice:[1,4] }, ranger: { base:15, dice:[1,4] },
    'magic-user': { base:24, dice:[2,8] }, illusionist: { base:24, dice:[2,8] },
    thief: { base:20, dice:[1,4] }, assassin: { base:20, dice:[1,4] },
  },
  dwarf: {
    cleric: { base:250, dice:[2,20] }, fighter: { base:40, dice:[5,4] },
    thief: { base:75, dice:[3,6] }, assassin: { base:75, dice:[3,6] },
  },
  elf: {
    cleric: { base:500, dice:[10,10] }, fighter: { base:130, dice:[5,6] },
    'magic-user': { base:150, dice:[5,6] }, thief: { base:100, dice:[5,6] }, assassin: { base:100, dice:[5,6] },
  },
  gnome: {
    cleric: { base:300, dice:[3,12] }, fighter: { base:60, dice:[5,4] }, illusionist: { base:100, dice:[2,12] },
    thief: { base:80, dice:[5,4] }, assassin: { base:80, dice:[5,4] },
  },
  'half-elf': {
    cleric: { base:40, dice:[2,4] }, druid: { base:40, dice:[2,4] },
    fighter: { base:22, dice:[3,4] }, ranger: { base:22, dice:[3,4] },
    'magic-user': { base:30, dice:[2,8] }, thief: { base:22, dice:[3,8] },
    assassin: { base:22, dice:[3,8] },
  },
  halfling: {
    fighter: { base:20, dice:[3,4] }, druid: { base:40, dice:[3,4] }, thief: { base:40, dice:[2,4] },
  },
  'half-orc': {
    cleric: { base:20, dice:[1,4] }, fighter: { base:13, dice:[1,4] },
    thief: { base:20, dice:[2,4] }, assassin: { base:20, dice:[2,4] },
  },
};

// --- Age Categories (DMG p13) ---
// [youngAdult_start, mature_start, middleAged_start, old_start, venerable_start, max_venerable]
const AGE_BRACKETS = {
  human:             [14,  20,   40,   60,   90,  120],
  dwarf:             [35,  50,  150,  250,  350,  450],
  'mountain dwarf':  [40,  61,  176,  276,  401,  525],
  elf:               [100, 175, 550,  875, 1200, 1600],
  'high elf':        [100, 176, 551,  876, 1201, 1600],
  'aquatic elf':     [ 75, 151, 451,  701, 1001, 1200],
  drow:              [ 50, 101, 401,  601,  801, 1000],
  'gray elf':        [150, 251, 651, 1001, 1501, 2000],
  'wood elf':        [ 75, 151, 501,  801, 1101, 1350],
  gnome:             [50,  90,  300,  450,  600,  750],
  'half-elf':        [24,  40,  100,  175,  250,  325],
  halfling:          [22,  33,   68,  101,  144,  199],
  'half-orc':        [12,  16,   30,   45,   60,   80],
};

// Determine the interval scale for a race (for max age variable die)
// Returns 1, 10, or 20 based on venerable span
function _ageInterval(race) {
  const b = AGE_BRACKETS[race] || AGE_BRACKETS.human;
  const span = b[5] - b[4]; // venerable span = max_venerable - venerable_start
  if (span < 100) return 1;
  if (span <= 250) return 10;
  return 20;
}

// DMG p13 — Roll maximum character age
// Returns the age at which this character will die of natural causes
function rollMaxAge(race) {
  const b = AGE_BRACKETS[race] || AGE_BRACKETS.human;
  const oldLow  = b[3];
  const oldHigh = b[4] - 1;
  const venLow  = b[4];
  const venHigh = b[5];
  const interval = _ageInterval(race);

  const pct = Math.floor(Math.random() * 100) + 1; // d100

  let base;
  let variable = 0;

  if (pct <= 10) {
    // old, lowest age + d8
    base = oldLow;
    const d8 = Math.floor(Math.random() * 8) + 1;
    variable = d8 * interval;
  } else if (pct <= 25) {
    // old, highest age - d4
    base = oldHigh;
    const d4 = Math.floor(Math.random() * 4) + 1;
    variable = -(d4 * interval);
  } else if (pct <= 60) {
    // venerable, lowest age + d6
    base = venLow;
    const d6 = Math.floor(Math.random() * 6) + 1;
    variable = d6 * interval;
  } else if (pct <= 90) {
    // venerable, highest age - d10 (treat 10 as 0)
    base = venHigh;
    const d10 = Math.floor(Math.random() * 10); // 0-9
    variable = -(d10 * interval);
  } else {
    // venerable, highest age + d20 (treat 20 as 0)
    base = venHigh;
    const d20 = Math.floor(Math.random() * 20); // 0-19
    variable = d20 * interval;
  }

  return Math.max(base, base + variable);
}

// Magical aging causes (DMG p13)
// Returns years added to character age
const MAGICAL_AGING = {
  alter_reality:  3,
  gate:           5,
  limited_wish:   1,
  restoration:    2,
  resurrection:   3,
  wish:           3,
  speed_potion:   1,
  haste:          1,
};

// Apply unnatural aging to a character — ages them by years, recalculate category
// Returns { newAge, oldCat, newCat, statChanges } where statChanges are deltas
function applyUnnaturalAging(char, years) {
  const oldAge = char.age || 0;
  const newAge = oldAge + years;
  const race = char.race || 'human';
  const oldCat = getAgeCategory(race, oldAge);
  const newCat = getAgeCategory(race, newAge);
  const statChanges = {};
  for (let cat = oldCat + 1; cat <= newCat; cat++) {
    const before = {};
    for (const k of ABILITY_KEYS) before[k] = char[k] || 10;
    const after = applyAgeStep(before, race, cat);
    for (const k of ABILITY_KEYS) {
      if (after[k] !== before[k]) {
        statChanges[k] = (statChanges[k] || 0) + after[k] - before[k];
        char[k] = after[k];
      }
    }
  }
  char.age = newAge;
  return { newAge, oldCat, newCat, statChanges };
}

// Age category names and cumulative adjustments (DMG p13)
// Each entry: adjustments applied AT that category (cumulative with all previous)
const AGE_ADJ = [
  // 0: Young Adult
  { str: 0, int: 0, wis: -1, dex: 0, con: 1, cha: 0 },
  // 1: Mature
  { str: 1, int: 0, wis: 1, dex: 0, con: 0, cha: 0 },
  // 2: Middle Aged
  { str: -1, int: 1, wis: 1, dex: 0, con: -1, cha: 0 },
  // 3: Old
  { str: -2, int: 0, wis: 1, dex: -2, con: -1, cha: 0 },
  // 4: Venerable
  { str: -1, int: 1, wis: 1, dex: -1, con: -1, cha: 0 },
];
const AGE_CAT_NAMES = ['Youth', 'Adult', 'Grizzled', 'Elder', 'Ancient'];
const ABILITY_KEYS = ['str', 'int', 'wis', 'dex', 'con', 'cha'];

// --- Dice ---
function roll(n, s) {
  let total = 0;
  for (let i = 0; i < n; i++) total += Math.floor(Math.random() * s) + 1;
  return total;
}

function roll4d6drop() {
  const rolls = Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);
  rolls.sort((a, b) => a - b);
  return rolls[1] + rolls[2] + rolls[3];
}

// --- PHB Stat Generation Methods ---

function roll3d6() {
  return Math.floor(Math.random()*6)+1 + Math.floor(Math.random()*6)+1 + Math.floor(Math.random()*6)+1;
}

// Method I: 4d6 drop lowest, 6 scores, arrange freely
function rollMethodI() {
  const scores = [];
  for (let i = 0; i < 6; i++) scores.push(roll4d6drop());
  return [scores];
}

// Method II: 3d6 rolled 12 times, keep highest 6, arrange freely
function rollMethodII() {
  const rolls = [];
  for (let i = 0; i < 12; i++) rolls.push(roll3d6());
  rolls.sort((a, b) => b - a);
  return [rolls.slice(0, 6)];
}

// Method III: for each of 6 abilities (in order), roll 3d6 six times, keep highest
// Returns one set already in STR/INT/WIS/DEX/CON/CHA order (not rearrangeable)
function rollMethodIII() {
  const scores = [];
  for (let i = 0; i < 6; i++) {
    let best = 0;
    for (let j = 0; j < 6; j++) { const r = roll3d6(); if (r > best) best = r; }
    scores.push(best);
  }
  return [scores]; // fixed order
}

// Method IV: generate 12 complete characters (3d6 × 6 each), player picks one set
function rollMethodIV() {
  const sets = [];
  for (let c = 0; c < 12; c++) {
    const scores = [];
    for (let i = 0; i < 6; i++) scores.push(roll3d6());
    sets.push(scores);
  }
  return sets;
}

const ABILITY_MODES = {
  hardest:   { label: 'Hardest', dice: 3, arrange: false },
  difficult: { label: 'Difficult', dice: 3, arrange: true },
  normal:    { label: 'Normal', dice: 4, arrange: false },
  flexible:  { label: 'Flexible', dice: 4, arrange: true },
};
function rollAbilityMode(mode) {
  const m = ABILITY_MODES[mode] || ABILITY_MODES.flexible;
  const scores = [];
  for (let i = 0; i < 6; i++) scores.push(m.dice === 4 ? roll4d6drop() : roll3d6());
  return { scores, arrange: m.arrange };
}

// Roll 3 sets of 6 unassigned scores (legacy, kept for compatibility)
function rollThreeSets() {
  return [rollMethodI()[0], rollMethodI()[0], rollMethodI()[0]];
}

// PHB viability check: at least 2 scores >= 15
function isViable(scores) {
  return scores.filter(s => s >= 15).length >= 2;
}

// --- Apply racial adjustments to assigned stats ---
// Scores over the ancestral maximum are lowered to fit; scores under the minimum are left alone (see racialShortfalls).
function applyRacialAdj(stats, race) {
  const adj = RACIAL_ADJ[race] || {};
  const result = { ...stats };
  for (const [k, v] of Object.entries(adj)) {
    result[k] = (result[k] || 0) + v;
  }
  const limits = RACIAL_LIMITS[race] || RACIAL_LIMITS.human;
  for (const k of ABILITY_KEYS) {
    const mx = (limits[k] || [3, 18])[1];
    result[k] = Math.min(mx, result[k]);
  }
  return result;
}

function racialShortfalls(adjStats, race) {
  const limits = RACIAL_LIMITS[race] || RACIAL_LIMITS.human;
  const out = [];
  for (const k of ABILITY_KEYS) {
    const mn = (limits[k] || [3, 18])[0];
    if ((adjStats[k] || 0) < mn) out.push({ ability: k, required: mn, actual: adjStats[k] || 0 });
  }
  return out;
}

// --- Get age category index (0-4) ---
function getAgeCategory(race, age) {
  const brackets = AGE_BRACKETS[race] || AGE_BRACKETS.human;
  if (age < brackets[1]) return 0; // Young Adult
  if (age < brackets[2]) return 1; // Mature
  if (age < brackets[3]) return 2; // Middle Aged
  if (age < brackets[4]) return 3; // Old
  return 4; // Venerable
}

// --- Cumulative age adjustments for a given category ---
function getAgeCumulativeAdj(catIdx) {
  const totals = { str: 0, int: 0, wis: 0, dex: 0, con: 0, cha: 0 };
  for (let i = 0; i <= catIdx; i++) {
    for (const k of ['str', 'int', 'wis', 'dex', 'con', 'cha']) {
      totals[k] += AGE_ADJ[i][k];
    }
  }
  return totals;
}

// --- Apply age adjustments (after racial adj) ---
// Each threshold is applied in turn; a change that would break an ancestral limit is ignored (Wisdom may pass its maximum).
function applyAgeStep(stats, race, cat) {
  const limits = RACIAL_LIMITS[race] || RACIAL_LIMITS.human;
  const result = { ...stats };
  for (const k of ABILITY_KEYS) {
    const d = AGE_ADJ[cat][k];
    if (!d) continue;
    const [mn, mx] = limits[k] || [3, 18];
    const next = result[k] + d;
    if (next < mn) continue;
    if (next > mx && k !== 'wis') continue;
    result[k] = next;
  }
  return result;
}
function applyAgeAdj(stats, race, ageCat) {
  let result = { ...stats };
  for (let cat = 0; cat <= ageCat; cat++) result = applyAgeStep(result, race, cat);
  return result;
}

// --- Height/Weight Tables (DMG) ---
// Each entry: { avg, under: [d1,d2], over: [d1,d2] }
// Heights in inches, weights in pounds
const HEIGHT_WEIGHT = {
  male: {
    dwarf:    { hAvg: 48, hUnder: [1,4], hOver: [1,6],  wAvg: 150, wUnder: [2,16], wOver: [2,24] },
    elf:      { hAvg: 60, hUnder: [1,4], hOver: [1,6],  wAvg: 100, wUnder: [1,10], wOver: [1,20] },
    gnome:    { hAvg: 42, hUnder: [1,3], hOver: [1,3],  wAvg:  80, wUnder: [2, 8], wOver: [2,12] },
    'half-elf': { hAvg: 66, hUnder: [1,6], hOver: [1,6], wAvg: 130, wUnder: [1,20], wOver: [1,20] },
    halfling: { hAvg: 36, hUnder: [1,3], hOver: [1,6],  wAvg:  60, wUnder: [2, 8], wOver: [2,12] },
    'half-orc': { hAvg: 66, hUnder: [1,4], hOver: [1,4], wAvg: 150, wUnder: [2,16], wOver: [4,40] },
    human:    { hAvg: 72, hUnder: [1,12], hOver: [1,12], wAvg: 175, wUnder: [3,36], wOver: [5,60] },
  },
  female: {
    dwarf:    { hAvg: 46, hUnder: [1,4], hOver: [1,4],  wAvg: 120, wUnder: [2,16], wOver: [2,20] },
    elf:      { hAvg: 54, hUnder: [1,4], hOver: [1,6],  wAvg:  80, wUnder: [1,10], wOver: [2,12] },
    gnome:    { hAvg: 39, hUnder: [1,3], hOver: [1,3],  wAvg:  75, wUnder: [1, 8], wOver: [1, 8] },
    'half-elf': { hAvg: 62, hUnder: [1,6], hOver: [1,6], wAvg: 100, wUnder: [1,12], wOver: [2,16] },
    halfling: { hAvg: 33, hUnder: [1,3], hOver: [1,3],  wAvg:  50, wUnder: [2, 8], wOver: [2, 8] },
    'half-orc': { hAvg: 62, hUnder: [1,3], hOver: [1,3], wAvg: 120, wUnder: [3,18], wOver: [4,32] },
    human:    { hAvg: 66, hUnder: [1,6], hOver: [1,8],  wAvg: 130, wUnder: [3,30], wOver: [4,48] },
  },
};

// Height/weight determination percentile tables (DMG)
const HW_DIST = {
  dwarf:    { hUnder: 15, hOver: 80, wUnder: 20, wOver: 65 },
  elf:      { hUnder: 10, hOver: 80, wUnder: 15, wOver: 90 },
  gnome:    { hUnder: 20, hOver: 85, wUnder: 20, wOver: 75 },
  'half-elf': { hUnder: 35, hOver: 90, wUnder: 20, wOver: 85 },
  halfling: { hUnder: 10, hOver: 90, wUnder: 10, wOver: 50 },
  'half-orc': { hUnder: 45, hOver: 75, wUnder: 30, wOver: 55 },
  human:    { hUnder: 20, hOver: 80, wUnder: 25, wOver: 75 },
};

function rollRange([count, max]) {
  return roll(count, max / count);
}

function rollHeightWeight(race, gender) {
  const gdr = (gender === 'female') ? 'female' : 'male';
  const tbl = HEIGHT_WEIGHT[gdr][race] || HEIGHT_WEIGHT[gdr].human;
  const dist = HW_DIST[race] || HW_DIST.human;
  const isShort = tbl.hAvg < 60; // under 5' — smaller variance per DMG note

  // Height
  const hRoll = Math.floor(Math.random() * 100) + 1;
  let height;
  if (hRoll <= dist.hUnder) {
    height = tbl.hAvg - rollRange(tbl.hUnder);
  } else if (hRoll > dist.hOver) {
    height = tbl.hAvg + rollRange(tbl.hOver);
  } else {
    // Average band: roll d% for minor variance (DMG: 01-30 shorter 1-4.5", 71-00 taller 1-4.5")
    const vRoll = Math.floor(Math.random() * 100) + 1;
    const variance = isShort ? roll(1, 3) : roll(1, 4);
    if (vRoll <= 30) height = tbl.hAvg - variance;
    else if (vRoll >= 71) height = tbl.hAvg + variance;
    else height = tbl.hAvg;
  }

  // Weight
  const wRoll = Math.floor(Math.random() * 100) + 1;
  let weight;
  const lightRace = tbl.wAvg <= 100;
  if (wRoll <= dist.wUnder) {
    weight = tbl.wAvg - rollRange(tbl.wUnder);
  } else if (wRoll > dist.wOver) {
    weight = tbl.wAvg + rollRange(tbl.wOver);
  } else {
    const vRoll = Math.floor(Math.random() * 100) + 1;
    const variance = lightRace ? roll(1, 4) : roll(1, 8);
    if (vRoll <= 30) weight = tbl.wAvg - variance;
    else if (vRoll >= 71) weight = tbl.wAvg + variance;
    else weight = tbl.wAvg;
  }

  return { height: Math.max(24, height), weight: Math.max(30, weight) };
}

// Format height as feet/inches string
function formatHeight(inches) {
  return `${Math.floor(inches / 12)}'${inches % 12}"`;
}

// --- Secondary Skills (DMG p12) ---
const SECONDARY_SKILLS = [
  { range: [1,  2],  name: 'Armorer' },
  { range: [3,  4],  name: 'Bowyer/Fletcher' },
  { range: [5,  10], name: 'Farmer/Gardener' },
  { range: [11, 14], name: 'Fisher (netting)' },
  { range: [15, 20], name: 'Forester' },
  { range: [21, 23], name: 'Gambler' },
  { range: [24, 27], name: 'Hunter/Fisher' },
  { range: [28, 32], name: 'Husbandman' },
  { range: [33, 34], name: 'Jeweler/Lapidary' },
  { range: [35, 37], name: 'Leather Worker/Tanner' },
  { range: [38, 39], name: 'Limner/Painter' },
  { range: [40, 42], name: 'Mason/Carpenter' },
  { range: [43, 44], name: 'Miner' },
  { range: [45, 46], name: 'Navigator' },
  { range: [47, 49], name: 'Sailor' },
  { range: [50, 51], name: 'Shipwright' },
  { range: [52, 54], name: 'Tailor/Weaver' },
  { range: [55, 57], name: 'Teamster/Freighter' },
  { range: [58, 60], name: 'Trader/Barterer' },
  { range: [61, 64], name: 'Trapper/Furrier' },
  { range: [65, 67], name: 'Woodworker/Cabinetmaker' },
  { range: [68, 85], name: null }, // No skill of measurable worth
  // 86-00: roll twice (handled below)
];

function _rollOneSkillEntry() {
  const d = Math.floor(Math.random() * 85) + 1; // only 1-85, skipping the re-roll band
  for (const entry of SECONDARY_SKILLS) {
    if (d >= entry.range[0] && d <= entry.range[1]) return entry.name;
  }
  return null;
}

function rollSecondarySkills() {
  const d = Math.floor(Math.random() * 100) + 1;
  if (d >= 86) {
    // Roll twice, skip duplicates
    const a = _rollOneSkillEntry();
    const b = _rollOneSkillEntry();
    const skills = [];
    if (a) skills.push(a);
    if (b && b !== a) skills.push(b);
    return skills;
  }
  for (const entry of SECONDARY_SKILLS) {
    if (d >= entry.range[0] && d <= entry.range[1]) {
      return entry.name ? [entry.name] : [];
    }
  }
  return [];
}
function rollStartingAge(race, charClass) {
  const raceTable = STARTING_AGE[race] || {};
  const list = Array.isArray(charClass) ? charClass : [charClass];
  let entry = null, best = -1;
  for (const cls of list) {
    const e = raceTable[cls];
    if (!e) continue;
    const avg = e.base + e.dice[0] * (e.dice[1] + 1) / 2;
    if (avg > best) { best = avg; entry = e; }
  }
  if (!entry) {
    const brackets = AGE_BRACKETS[race] || AGE_BRACKETS.human;
    return brackets[0] + roll(1, 4);
  }
  return entry.base + roll(entry.dice[0], entry.dice[1]);
}

function missingClassMins(classes, stats) {
  for (const cls of classes) {
    const mins = CLASS_MINS[cls] || {};
    for (const [ability, minVal] of Object.entries(mins)) {
      if ((stats[ability] || 0) < minVal) return { cls, ability, required: minVal, actual: stats[ability] || 0 };
    }
  }
  return null;
}

function isListedMulticlass(race, classes) {
  const want = classes.slice().sort().join('|');
  return (MULTICLASS_COMBOS[race] || []).some(c => c.slice().sort().join('|') === want);
}

// Ancestry and class legality, before any age is known.
function checkAncestry(race, charClass, baseStats) {
  const classes = Array.isArray(charClass) ? charClass : [charClass];
  const label = classes.join('/');
  if (classes.length > 1) {
    if (!isListedMulticlass(race, classes)) return { valid: false, error: `A ${race} cannot be a ${label}.` };
  } else if (!(RACE_CLASSES[race] || RACE_CLASSES.human).includes(classes[0])) {
    return { valid: false, error: `A ${race} cannot be a ${label}.` };
  }
  const racialStats = applyRacialAdj(baseStats, race);
  for (const cls of classes) {
    if (getRaceLevelCap(race, cls, racialStats) === 0) return { valid: false, error: `A ${race} cannot be a ${label}.` };
  }
  const short = racialShortfalls(racialStats, race)[0];
  if (short) {
    return { valid: false, error: `A ${race} needs ${short.ability.toUpperCase()} ${short.required}, you have ${short.actual}.` };
  }
  return { valid: true, classes, racialStats };
}

// Scores as they stand once ancestry and a given age are applied, and whether the class (or combination) can be played.
function checkBuild(race, charClass, baseStats, age) {
  const pre = checkAncestry(race, charClass, baseStats);
  if (!pre.valid) return pre;
  const { classes, racialStats } = pre;
  const ageCat = getAgeCategory(race, age);
  const finalStats = applyAgeAdj(racialStats, race, ageCat);
  const miss = missingClassMins(classes, finalStats);
  if (miss) {
    return { valid: false, racialStats, finalStats, ageCat,
      error: `${miss.cls} requires ${miss.ability.toUpperCase()} ${miss.required}, you have ${miss.actual} at age ${age} (${AGE_CAT_NAMES[ageCat]}).` };
  }
  return { valid: true, classes, racialStats, finalStats, ageCat };
}

// --- Get valid classes for a race + stats (after racial adj) ---
function getValidClasses(race, adjStats) {
  const allowed = RACE_CLASSES[race] || RACE_CLASSES.human;
  if (racialShortfalls(adjStats, race).length) return [];
  return allowed.filter(cls => canPlayClass(race, cls, adjStats) && !missingClassMins([cls], adjStats));
}

// --- Validate a full character creation request ---
// charClass is a class id, or an array of them for a listed multi-class combination. opts.age reuses an age already rolled.
// Returns a complete generated profile or { valid:false, error }. Starting gold and HP are rolled separately.
function validateAndBuild(race, charClass, baseStats, gender, preRolledSkills, opts) {
  const classes = Array.isArray(charClass) ? charClass : [charClass];
  const pre = checkAncestry(race, classes, baseStats);
  if (!pre.valid) return { valid: false, error: pre.error };
  const age = (opts && opts.age != null) ? opts.age : rollStartingAge(race, classes);
  const chk = checkBuild(race, classes, baseStats, age);
  if (!chk.valid) return { valid: false, error: chk.error };
  const { racialStats, finalStats, ageCat } = chk;
  const ageCatName = AGE_CAT_NAMES[ageCat];

  const gdr = (gender === 'female') ? 'female' : 'male';
  const hw = rollHeightWeight(race, gdr);
  let { height, weight } = hw;
  if (race === 'human') {
    const extraHRoll = Math.floor(Math.random() * 100) + 1;
    const extraWRoll = Math.floor(Math.random() * 100) + 1;
    if (extraHRoll >= 96) height += (gdr === 'male') ? roll(1, 20) : roll(1, 12);
    if (extraWRoll >= 96) weight += (gdr === 'male') ? roll(10, 20) : roll(10, 12);
  }

  const secondarySkills = Array.isArray(preRolledSkills) ? preRolledSkills : rollSecondarySkills();
  const maxAge = rollMaxAge(race);

  return { valid: true, classes, finalStats, age, ageCat, ageCatName, racialStats, gender: gdr, height, weight, secondarySkills, maxAge };
}

// --- Starting Gold (PHB p35) ---
function rollStartingGold(charClass) {
  switch (charClass) {
    case 'fighter': case 'paladin': case 'ranger':
      return roll(5, 4) * 10;
    case 'cleric': case 'druid':
      return roll(3, 6) * 10;
    case 'thief': case 'assassin':
      return roll(2, 6) * 10;
    case 'magic-user': case 'illusionist':
      return roll(2, 4) * 10;
    case 'monk':
      return roll(5, 4);
    default:
      return roll(3, 6) * 10;
  }
}

// --- HP ---
const CLASS_HD = {
  fighter: 10, cleric: 8, thief: 6, 'magic-user': 4,
  ranger: 8, paladin: 10, assassin: 6, monk: 4, druid: 8, illusionist: 4,
};

// PHB: Only fighter sub-classes (fighter, paladin, ranger) get 18/xx percentile strength
const FIGHTER_TYPES = ['fighter', 'paladin', 'ranger'];

function rollPercentileStr(charClass, str) {
  if (str === 18 && FIGHTER_TYPES.includes(charClass)) {
    return roll(1, 100);
  }
  return 0;
}

function conHpBonus(con) {
  if (con <= 3) return -2;
  if (con <= 6) return -1;
  if (con <= 14) return 0;
  if (con === 15) return 1;
  if (con === 16) return 2;
  if (con === 17) return 3;
  if (con === 18) return 4;
  return 5; // 19 (dwarves, halflings, half-orcs can reach 19 CON)
}

const START_DICE = { ranger: 2, monk: 2 };
function rollHitDie(sides, con) {
  const r = roll(1, sides);
  return (con >= 19 && r === 1) ? 2 : r;
}
function classConBonus(charClass, con) {
  const bonus = conHpBonus(con);
  return (!FIGHTER_TYPES.includes(charClass) && bonus > 2) ? 2 : bonus;
}
function rollClassHp(charClass, con) {
  const hd = CLASS_HD[charClass] || 8;
  const bonus = classConBonus(charClass, con);
  const numDice = START_DICE[charClass] || 1;
  let total = 0;
  for (let i = 0; i < numDice; i++) total += rollHitDie(hd, con) + bonus;
  return total;
}
function rollHp(charClass, con) {
  return Math.max(1, rollClassHp(charClass, con));
}

// PHB: Class XP bonus for high primary ability scores (+10%)
// Returns bonus XP amount (integer) for a given base XP award.
// Each class has different requirements; some classes get no bonus at all.
function classXPBonus(charClass, stats, baseXP) {
  let qualifies = false;
  switch (charClass) {
    case 'fighter':     qualifies = stats.str > 15; break;
    case 'paladin':     qualifies = stats.str > 15 && stats.wis > 15; break;
    case 'ranger':      qualifies = stats.str > 15 && stats.int > 15 && stats.wis > 15; break;
    case 'cleric':      qualifies = stats.wis > 15; break;
    case 'druid':       qualifies = stats.wis > 15 && stats.cha > 15; break;
    case 'magic-user':  qualifies = stats.int > 15; break;
    case 'thief':       qualifies = stats.dex > 15; break;
    // Illusionist, Assassin, Monk: explicitly NO bonus per PHB
    case 'illusionist': qualifies = false; break;
    case 'assassin':    qualifies = false; break;
    case 'monk':        qualifies = false; break;
    default:            qualifies = false; break;
  }
  return qualifies ? Math.ceil(baseXP * 0.10) : 0;
}

// --- Valid Multiclass Combinations (PHB p33) ---
// Keyed by race. Each entry is an array of sorted class arrays.
// Humans use dual-class (different mechanic), not listed here.
const MULTICLASS_COMBOS = {
  dwarf: [
    ['fighter','thief'],
  ],
  elf: [
    ['fighter','magic-user'],
    ['fighter','thief'],
    ['magic-user','thief'],
    ['fighter','magic-user','thief'],
  ],
  gnome: [
    ['fighter','illusionist'],
    ['fighter','thief'],
    ['illusionist','thief'],
  ],
  'half-elf': [
    ['cleric','fighter'],
    ['cleric','ranger'],
    ['cleric','magic-user'],
    ['fighter','magic-user'],
    ['fighter','thief'],
    ['cleric','fighter','magic-user'],
    ['fighter','magic-user','thief'],
  ],
  halfling: [
    ['fighter','thief'],
  ],
  'half-orc': [
    ['cleric','fighter'],
    ['cleric','thief'],
    ['cleric','assassin'],
    ['fighter','thief'],
    ['fighter','assassin'],
  ],
};

// --- Level limits by ancestry (OSRIC 3.0 PG 1.2.x.3) ---
// null = unlimited, 0 = not allowed
// Stat-dependent caps: function(stats) => maxLevel
// Simple caps: integer
const RACE_LEVEL_CAPS = {
  dwarf: {
    cleric:       8,
    druid:        0,
    fighter:      (s) => s.str >= 18 ? 9 : s.str === 17 ? 8 : 7,
    paladin:      0,
    ranger:       0,
    'magic-user': 0,
    illusionist:  0,
    thief:        null,
    assassin:     9,
    monk:         0,
  },
  elf: {
    cleric:       7,
    druid:        0,
    fighter:      (s) => s.str >= 18 ? 7 : s.str === 17 ? 6 : 5,
    paladin:      0,
    ranger:       0,
    'magic-user': (s) => s.int >= 18 ? 11 : s.int === 17 ? 10 : 9,
    illusionist:  0,
    thief:        null,
    assassin:     10,
    monk:         0,
  },
  gnome: {
    cleric:       7,
    druid:        0,
    fighter:      (s) => s.str >= 18 ? 6 : 5,
    paladin:      0,
    ranger:       0,
    'magic-user': 0,
    illusionist:  (s) => (s.int + s.dex >= 35) ? 7 : (s.int >= 17 && s.dex >= 17) ? 6 : 5,
    thief:        null,
    assassin:     8,
    monk:         0,
  },
  'half-elf': {
    cleric:       5,
    druid:        14,
    fighter:      (s) => s.str >= 18 ? 8 : s.str === 17 ? 7 : 6,
    paladin:      0,
    ranger:       (s) => s.str >= 18 ? 8 : s.str === 17 ? 7 : 6,
    'magic-user': (s) => s.int >= 18 ? 8 : s.int === 17 ? 7 : 6,
    illusionist:  0,
    thief:        null,
    assassin:     11,
    monk:         0,
  },
  halfling: {
    cleric:       0,
    druid:        6,
    fighter:      4,
    paladin:      0,
    ranger:       0,
    'magic-user': 0,
    illusionist:  0,
    thief:        null,
    assassin:     0,
    monk:         0,
  },
  'half-orc': {
    cleric:       4,
    druid:        0,
    fighter:      10,
    paladin:      0,
    ranger:       0,
    'magic-user': 0,
    illusionist:  0,
    thief:        (s) => s.dex >= 17 ? 7 : 6,
    assassin:     15,
    monk:         0,
  },
  human: {
    fighter: null, paladin: null, ranger: null, cleric: null, druid: 14,
    'magic-user': null, illusionist: null, thief: null, assassin: 15, monk: 17,
  },
};

// Returns the level cap for a race/class combo given current stats.
// Returns: null = unlimited, 0 = not allowed, positive integer = max level
function getRaceLevelCap(race, charClass, stats) {
  const raceCaps = RACE_LEVEL_CAPS[race];
  if (!raceCaps) return null; // unknown race = no restriction
  const cap = raceCaps[charClass];
  if (cap === undefined) return 0; // not in table = not allowed
  if (typeof cap === 'function') return cap(stats || {});
  return cap; // null, 0, negative, or integer
}

function canPlayClass(race, charClass, stats) {
  if (race === 'human') return RACE_CLASSES.human.includes(charClass);
  const cap = getRaceLevelCap(race, charClass, stats);
  if (typeof cap === 'number' && cap <= 0) return false;
  return true;
}

// Returns array of valid multiclass combo arrays for a race given stats.
// Each element is a sorted array of class strings, e.g. ['fighter','magic-user']
// Filters out combos where the character doesn't meet CLASS_MINS for any component class.
function getValidMulticlasses(race, stats) {
  const combos = MULTICLASS_COMBOS[race] || [];
  if (racialShortfalls(stats, race).length) return [];
  return combos.filter(combo => !missingClassMins(combo, stats) && combo.every(cls => getRaceLevelCap(race, cls, stats) !== 0));
}

// AD&D 1e PHB p. 19: round the adjusted total once. Campaign minimum: 1 HP.
function classHpGain(adjusted, count) {
  return Math.max(1, Math.round(adjusted / count));
}
function rollMulticlassHp(classes, con) {
  const total = classes.reduce((sum, cls) => sum + rollClassHp(cls, con), 0);
  return classHpGain(total, classes.length || 1);
}

// OSRIC 3.0 PG 1.2. Apply at roll time, never write these modifiers into base stats.
function ancestry(c){
  const key=String(c?.race||'').toLowerCase().trim().replace(/[ _]+/g,'-').replace(/^half-?(elf|orc)$/,'half-$1');
  return Object.hasOwn(RACIAL_ABILITIES,key)?key:'';
}
function stalwartBonus(c){
  if(!RACIAL_ABILITIES[ancestry(c)]?.saveConBonus)return 0;
  const n=+c.con;
  return n>=18?5:n>=14?4:n>=11?3:n>=7?2:n>=4?1:0;
}
function foeSpecies(f){
  const m=f?.M||f;
  const name=String(m?.race||m?.species||m?.name||'').toLowerCase().replace(/\s*#\d+$/,'').trim().replace(/[, _-]+/g,'_');
  return name.replace(/^giant_(hill|stone|frost|fire|cloud|storm)$/,'$1_giant').replace(/^ogre_magi$/,'ogre_mage');
}
// Campaign rule. Only class-legal elven weapons waive the basic slot.
function elfWeapons(c){
  if(ancestry(c)!=='elf')return [];
  const E=window.ADNDEquipment;
  const classes=String(c.characterClass||'').toLowerCase().split('/').map(k=>k.trim().replace(/\s+/g,'-'));
  return Object.keys(RACIAL_ABILITIES.elf.weaponBonus).map(id=>E.WEAPONS[id]||E.RANGED_WEAPONS[id])
    .filter(d=>d&&classes.some(k=>E.canUseItem(k,d))).map(d=>d.name);
}
function innateWeapon(c,name){
  return ancestry(c)==='elf'&&elfWeapons(c).includes(window.ADNDEquipment.findWeapon(name)?.name);
}
function ancestryHit(c,w,f){
  const traits=RACIAL_ABILITIES[ancestry(c)];
  if(!traits)return 0;
  if(traits.monsterBonus&&f)return traits.monsterBonus[foeSpecies(f)]||0;
  if(!traits.weaponBonus||!w?.name)return 0;
  const id=(window.ADNDItemRules?.weapon?.(c,w)||window.ADNDEquipment?.findWeapon(w.name))?.id;
  return traits.weaponBonus[id]||0;
}
function giantPenalty(c,f){
  const table=RACIAL_ABILITIES[ancestry(c)]?.defenseBonus;
  if(!table||f?.M?.giant===false)return 0;
  return f?.M?.giant===true?4:table[foeSpecies(f)]||0;
}
function ancestryNotes(c){
  const race=ancestry(c),traits=RACIAL_ABILITIES[race],notes=[];
  if(!traits)return notes;
  if(RACIAL_VISION[race].infravision)notes.push(['Infravision','60 ft in darkness']);
  if(race==='elf')notes.push(['Fey Deftness','+1 to hit with pulled bows, short swords and long swords']);
  if(race==='halfling')notes.push(['Marksmanship','+3 to hit with pulled bows and slings']);
  if(traits.monsterBonus)notes.push(race==='dwarf'?['Grudge Bearers','+1 to hit goblins, hobgoblins, orcs and half-orcs']:['Ancestral Foes','+1 to hit goblins and kobolds']);
  if(traits.defenseBonus)notes.push(['Giant Slayers','Giants, titans, trolls and ogres take −4 to hit you']);
  if(traits.saveConBonus)notes.push(['Stalwart','+'+stalwartBonus(c)+' on saves against poison, aimed magic items and spells']);
  if(traits.secretDoors)notes.push(['Keen Detection',(race==='elf'?'Passing by 1 in 6. ':'')+'Searching 2 in 6 for secret doors, 3 in 6 for concealed doors']);
  if(traits.surprise)notes.push(['Lightfooted','Surprise on 1–4 in 6 in light or no armour, 90 ft from companions without Lightfooted. Opening a door reduces this to 1–2.']);
  if(traits.sleepCharmResist)notes.push(['Sleep and charm',traits.sleepCharmResist+'% resistance to magic before saves']);
  if(race==='gnome'||race==='dwarf')notes.push(['Stone-kenning',race==='gnome'?'Slopes 80%, unsafe stone 70%, depth 60%, north 50% · GM check':'Slopes or new work 75%, shifting walls 65%, stone traps or depth 50% · GM check']);
  if(race==='human')notes.push(['Advancement','No racial level limit']);
  return notes;
}

const ADNDChargen = {
  ancestry, elfWeapons, innateWeapon, ancestryHit, giantPenalty, stalwartBonus, ancestryNotes,
  classHpGain,
  RACIAL_ADJ, RACIAL_LIMITS, CLASS_MINS, RACE_CLASSES, RACIAL_VISION, RACIAL_ABILITIES,
  BASE_MOVE, baseMoveInches, ABILITY_MODES, rollAbilityMode, racialShortfalls, checkAncestry, checkBuild, missingClassMins,
  WEAPON_PROFICIENCY, getProficiencySlots, getNonProfPenalty,
  SPECIALIST_CLASSES, canSpecialise, canDoubleSpecialise, specialisationCost,
  STARTING_AGE, AGE_BRACKETS, AGE_ADJ, AGE_CAT_NAMES, MAGICAL_AGING,
  CLASS_HD, FIGHTER_TYPES,
  roll, roll4d6drop, rollThreeSets,
  rollMethodI, rollMethodII, rollMethodIII, rollMethodIV, isViable,
  rollHeightWeight, formatHeight, rollSecondarySkills, SECONDARY_SKILLS,
  applyRacialAdj, getAgeCategory, getAgeCumulativeAdj, applyAgeAdj,
  rollStartingAge, rollMaxAge, applyUnnaturalAging,
  getValidClasses, validateAndBuild,
  rollStartingGold, conHpBonus, rollHp, rollPercentileStr,
  classXPBonus, getChaReactionAdj, charismaProfile, reactionBand,
  MULTICLASS_COMBOS, RACE_LEVEL_CAPS,
  getRaceLevelCap, canPlayClass, getValidMulticlasses, rollMulticlassHp,
};
if (typeof module !== 'undefined' && module.exports) module.exports = ADNDChargen;
if (typeof window !== 'undefined') window.ADNDChargen = ADNDChargen;
