// adnd-chargen-test.js - headless validation of the ported engine
const CG = require('./adnd-chargen.js');

let pass = 0, fail = 0;
function ok(name, cond) { cond ? (pass++) : (fail++, console.log(' FAIL: ' + name)); }
function inRange(v, lo, hi) { return typeof v === 'number' && v >= lo && v <= hi; }

// --- DMG methods: shape + ranges ---
const mI = CG.rollMethodI();
ok('Method I returns 1 set', Array.isArray(mI) && mI.length === 1);
ok('Method I set has 6 scores', mI[0].length === 6);
ok('Method I scores 3-18', mI[0].every(s => inRange(s, 3, 18)));

const mII = CG.rollMethodII();
ok('Method II returns 1 set of 6', mII.length === 1 && mII[0].length === 6);
ok('Method II scores 3-18', mII[0].every(s => inRange(s, 3, 18)));
ok('Method II kept the highest 6 (sorted desc)', mII[0].every((s,i,a) => i===0 || a[i-1] >= s));

const mIII = CG.rollMethodIII();
ok('Method III returns 1 set of 6 (fixed order)', mIII.length === 1 && mIII[0].length === 6);
ok('Method III scores 3-18', mIII[0].every(s => inRange(s, 3, 18)));

const mIV = CG.rollMethodIV();
ok('Method IV returns 12 sets', mIV.length === 12);
ok('Method IV each set has 6 scores 3-18', mIV.every(set => set.length === 6 && set.every(s => inRange(s,3,18))));

// --- viability (the two-15s PHB rule) ---
ok('isViable true for two 15s', CG.isViable([15,15,9,9,9,9]) === true);
ok('isViable true for higher', CG.isViable([18,16,3,3,3,3]) === true);
ok('isViable false for one 15', CG.isViable([15,14,14,14,14,14]) === false);
ok('isViable false for none', CG.isViable([14,14,14,14,14,14]) === false);

// --- racial adjustment + validateAndBuild ---
const base = { str:16, int:12, wis:11, dex:15, con:15, cha:10 };
const human = CG.validateAndBuild('human', 'fighter', base, 'male');
ok('human fighter is valid', human.valid === true);
ok('build returns finalStats with 6 abilities', human.valid && ['str','int','wis','dex','con','cha'].every(k => k in human.finalStats));
ok('build returns an age', human.valid && inRange(human.age, 1, 200));
ok('build returns height/weight', human.valid && human.height > 0 && human.weight > 0);
ok('build returns secondarySkills array', human.valid && Array.isArray(human.secondarySkills));

// race/class legality
const badRace = CG.validateAndBuild('halfling', 'magic-user', base, 'male');
ok('halfling magic-user rejected', badRace.valid === false && typeof badRace.error === 'string');

// class minimum failure
const weak = { str:6, int:6, wis:6, dex:6, con:6, cha:6 };
const badMin = CG.validateAndBuild('human', 'paladin', weak, 'male');
ok('underqualified paladin rejected', badMin.valid === false);

// dwarf con bonus applied (con +1)
const dwarf = CG.applyRacialAdj({ str:14, int:10, wis:10, dex:10, con:14, cha:10 }, 'dwarf');
ok('dwarf gets +1 con, -1 cha', dwarf.con === 15 && dwarf.cha === 9);

// --- getValidClasses ---
const strong = CG.applyRacialAdj({ str:17, int:16, wis:16, dex:16, con:16, cha:17 }, 'human');
const valid = CG.getValidClasses('human', strong);
ok('getValidClasses returns an array', Array.isArray(valid) && valid.length > 0);
ok('high stats qualify for paladin', valid.includes('paladin'));
const lowCha = CG.getValidClasses('human', { str:12, int:9, wis:13, dex:12, con:12, cha:9 });
ok('low cha disqualifies paladin', !lowCha.includes('paladin'));

// --- OSRIC 3.0: classes by ancestry (PG 1.2.x.3) ---
const all18 = { str:18, int:18, wis:18, dex:18, con:18, cha:18 };
const fit = (race) => CG.applyRacialAdj(all18, race);
ok('dwarf, elf, gnome clerics are playable', ['dwarf','elf','gnome'].every(r => CG.getValidClasses(r, fit(r)).includes('cleric')));
ok('half-orc cleric is a valid single class', CG.getValidClasses('half-orc', fit('half-orc')).includes('cleric'));
ok('halfling druid is a valid single class', CG.getValidClasses('halfling', fit('halfling')).includes('druid'));
ok('half-orc cleric/fighter builds', CG.validateAndBuild('half-orc', ['cleric','fighter'], all18, 'male', []).valid === true);
ok('half-orc cleric/assassin builds', CG.validateAndBuild('half-orc', ['cleric','assassin'], all18, 'male', []).valid === true);
ok('half-elf magic-user/thief is not a listed combination', CG.validateAndBuild('half-elf', ['magic-user','thief'], all18, 'male', []).valid === false);
ok('unlisted combination rejected', CG.validateAndBuild('elf', ['cleric','fighter'], all18, 'male', []).valid === false);
ok('level limits: half-orc cleric 4, assassin 15', CG.getRaceLevelCap('half-orc','cleric',all18) === 4 && CG.getRaceLevelCap('half-orc','assassin',all18) === 15);
ok('level limits: half-orc thief 7 at Dex 17, else 6', CG.getRaceLevelCap('half-orc','thief',{dex:17}) === 7 && CG.getRaceLevelCap('half-orc','thief',{dex:16}) === 6);
ok('level limits: halfling fighter 4, druid 6', CG.getRaceLevelCap('halfling','fighter',all18) === 4 && CG.getRaceLevelCap('halfling','druid',all18) === 6);
ok('level limits: gnome illusionist 7/6/5', CG.getRaceLevelCap('gnome','illusionist',{int:18,dex:17}) === 7 && CG.getRaceLevelCap('gnome','illusionist',{int:17,dex:17}) === 6 && CG.getRaceLevelCap('gnome','illusionist',{int:18,dex:16}) === 5);
ok('level limits: half-elf ranger by Strength', CG.getRaceLevelCap('half-elf','ranger',{str:18}) === 8 && CG.getRaceLevelCap('half-elf','ranger',{str:16}) === 6);

// --- ancestry minimums are never raised (PG ch. 2) ---
const lowCon = { str:14, int:10, wis:10, dex:10, con:8, cha:10 };
ok('dwarf Con is not raised to the minimum', CG.applyRacialAdj(lowCon, 'dwarf').con === 9);
ok('Con 8 dwarf is refused', CG.validateAndBuild('dwarf', 'fighter', lowCon, 'male', []).valid === false);
ok('no dwarf class offered under the minimum', CG.getValidClasses('dwarf', CG.applyRacialAdj(lowCon, 'dwarf')).length === 0);
ok('scores over the maximum are lowered to fit', CG.applyRacialAdj(all18, 'half-orc').str === 18 && CG.applyRacialAdj(all18, 'half-orc').cha === 12);

// --- class minimums (PG 1.3.x.1), checked after age ---
ok('monk needs only Str 10, Wis 10, Dex 15', CG.getValidClasses('human', { str:10, int:3, wis:10, dex:15, con:3, cha:3 }).includes('monk'));
ok('fighter needs Con 7', !CG.getValidClasses('human', { str:12, int:10, wis:10, dex:10, con:6, cha:10 }).includes('fighter'));
const pal = { str:12, int:9, wis:13, dex:6, con:9, cha:17 };
ok('Wis 13 paladin fails as a Youth', CG.validateAndBuild('human', 'paladin', pal, 'male', [], { age: 17 }).valid === false);
ok('Wis 14 paladin passes as a Youth', CG.validateAndBuild('human', 'paladin', { ...pal, wis: 14 }, 'male', [], { age: 17 }).valid === true);
ok('Con 13 ranger passes as a Youth (+1 Con)', CG.checkBuild('human', 'ranger', { str:13, int:13, wis:15, dex:6, con:13, cha:6 }, 17).valid === true);

// --- ages (PG 1.2.x.2) ---
ok('thresholds: human adult at 20', CG.getAgeCategory('human', 19) === 0 && CG.getAgeCategory('human', 20) === 1);
ok('thresholds: dwarf adult at 50', CG.getAgeCategory('dwarf', 49) === 0 && CG.getAgeCategory('dwarf', 50) === 1);
ok('thresholds: elf grizzled at 550, half-orc ancient at 60', CG.getAgeCategory('elf', 550) === 2 && CG.getAgeCategory('half-orc', 60) === 4);
ok('category names', CG.AGE_CAT_NAMES.join() === 'Youth,Adult,Grizzled,Elder,Ancient');
let agesOk = true;
for (let i = 0; i < 300; i++) {
  if (!inRange(CG.rollStartingAge('human', 'paladin'), 16, 19)) agesOk = false;
  if (!inRange(CG.rollStartingAge('human', 'cleric'), 21, 24)) agesOk = false;
  if (!inRange(CG.rollStartingAge('dwarf', 'cleric'), 252, 290)) agesOk = false;
  if (!inRange(CG.rollStartingAge('halfling', 'druid'), 43, 52)) agesOk = false;
  if (!inRange(CG.rollStartingAge('elf', ['fighter','magic-user']), 155, 180)) agesOk = false;
  if (!inRange(CG.rollStartingAge('dwarf', ['fighter','thief']), 78, 93)) agesOk = false;
}
ok('starting ages, multi-class uses the oldest class', agesOk);
const grizzled = CG.applyAgeAdj({ str:18, int:10, wis:18, dex:10, con:18, cha:10 }, 'human', 2);
ok('an adjustment past a limit is ignored, not banked', grizzled.str === 17 && grizzled.con === 17);
ok('Wisdom may pass the ancestral maximum with age', grizzled.wis === 19);

// --- rolling modes (PG 1.1.1) ---
ok('four modes', Object.keys(CG.ABILITY_MODES).join() === 'hardest,difficult,normal,flexible');
ok('hardest and normal stay in order', CG.rollAbilityMode('hardest').arrange === false && CG.rollAbilityMode('normal').arrange === false);
ok('difficult and flexible arrange', CG.rollAbilityMode('difficult').arrange === true && CG.rollAbilityMode('flexible').arrange === true);
ok('a mode rolls six scores 3-18', CG.rollAbilityMode('hardest').scores.length === 6 && CG.rollAbilityMode('flexible').scores.every(v => inRange(v, 3, 18)));

// --- movement ---
ok('base move by ancestry', CG.baseMoveInches('dwarf', ['fighter']) === 9 && CG.baseMoveInches('elf', ['fighter']) === 12 && CG.baseMoveInches('human', ['monk']) === 15);

// --- first-level hit points ---
let hpOk = true;
for (let i = 0; i < 2000; i++) {
  if (!inRange(CG.rollHp('monk', 10), 2, 8)) hpOk = false;
  if (!inRange(CG.rollHp('ranger', 17), 8, 22)) hpOk = false;
  if (!inRange(CG.rollHp('thief', 19), 4, 8)) hpOk = false;
  if (!inRange(CG.rollMulticlassHp(['fighter','thief'], 10), 1, 8)) hpOk = false;
  if (!inRange(CG.rollMulticlassHp(['fighter','magic-user'], 17), 4, 10)) hpOk = false;
  if (!inRange(CG.rollMulticlassHp(['cleric','ranger'], 10), 2, 12)) hpOk = false;
}
ok('hit points: monk 2d4, Con 19 turns a 1 into a 2, multiclass adjusted total rounded once', hpOk);
ok('half points round up and each level grants at least one HP', CG.classHpGain(19,2) === 10 && CG.classHpGain(1,3) === 1 && CG.classHpGain(-2,2) === 1);

// --- derived rolls ---
const hp = CG.rollHp('fighter', 15);
ok('fighter L1 HP in d10+conBonus range', inRange(hp, 1, 13));
const gold = CG.rollStartingGold('fighter');
ok('starting gold is a positive number', typeof gold === 'number' && gold > 0);

// --- weapon specialisation (PG 1.3.13) ---
{
  const W = n => ({ name: n }), M = (n, x) => Object.assign({ name: n, ranged: true }, x || {});
  ok('specialisation: fighters, paladins and rangers only, a multi-class fighter included',
    CG.canSpecialise('fighter') && CG.canSpecialise(['paladin']) && CG.canSpecialise('ranger') && CG.canSpecialise(['fighter', 'thief']) && !CG.canSpecialise('cleric') && !CG.canSpecialise(['magic-user', 'thief']));
  ok('specialisation costs two proficiencies for a melee weapon or a crossbow, three for other missiles',
    CG.specialisationCost(W('Long Sword')) === 2 && CG.specialisationCost(M('Light Crossbow')) === 2 && CG.specialisationCost(M('Heavy Crossbow')) === 2 &&
    CG.specialisationCost(M('Long Bow')) === 3 && CG.specialisationCost(M('Sling')) === 3 && CG.specialisationCost({ name: 'Dart', hurled: true }) === 3 && CG.specialisationCost(W('Spear')) === 2);
  ok('double specialisation: a third proficiency, melee weapons other than pole arms and two-handed swords',
    CG.specialisationCost(W('Long Sword'), true) === 3 && CG.canDoubleSpecialise(W('Dagger')) && !CG.canDoubleSpecialise(W('Pole Arm')) && !CG.canDoubleSpecialise(W('Halberd')) &&
    !CG.canDoubleSpecialise(W('Two-Handed Sword')) && !CG.canDoubleSpecialise(M('Long Bow')) && CG.specialisationCost(M('Long Bow'), true) === 3 && CG.specialisationCost(W('Pole Arm'), true) === 2);
}

// --- multiclass ---
const mc = CG.getValidMulticlasses('elf', strong);
ok('elf multiclass options returned', Array.isArray(mc));
const mchp = CG.rollMulticlassHp(['fighter','magic-user'], 15);
ok('multiclass HP is a positive number', typeof mchp === 'number' && mchp > 0);

// --- distribution sanity: Method I should beat Method III rarely-but-plausibly on viability ---
let viableI = 0;
for (let i = 0; i < 1000; i++) if (CG.isViable(CG.rollMethodI()[0])) viableI++;
ok('Method I viability plausible (200-900/1000)', inRange(viableI, 200, 900));

console.log(`\n${pass}/${pass+fail} passed` + (fail ? ` (${fail} FAILED)` : ' — all green'));
process.exit(fail ? 1 : 0);
