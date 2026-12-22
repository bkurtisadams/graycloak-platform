// adnd-retinue.js v0.5.1 - 2026-12-11
// v0.5.1: a henchman's rear AC keeps a Dexterity penalty; only the shield and a Dexterity bonus are lost from behind (PG 1.6.3.3).
// v0.5.0: hirelings have ability scores (GM rulings, Dec 2026): straight 3d6, then the DMG's adjustments for non-player
//         characters (p. 100) on top of the usual racial ones — labourer Strength +1 to +3, mercenary Strength +1,
//         Constitution +3 and at least 4 hit points — held within the race's normal limits. Constitution moves hit points.
// v0.4.0: a soldier can be paid above the standard wage (good ×1½, very good ×2), which counts in loyalty (2.2.4 pay modifiers).
// v0.3.0: quest helpers (farmhand, woodsman): lent for one quest, no wage, no share of treasure or experience.
// v0.2.1: notes on what the offer does not yet model (magic items +15%, associates).
// v0.2.0: alignment of hirelings and henchmen rolled on the DMG's NPC table (d10); hirelings' alignment counts in loyalty.
// Hirelings and henchmen for the AD&D/OSRIC game (browser global ADNDRetinue).
// Source: OSRIC 3.0 Gamemaster Guide ch. 2 — intro ("relationship categories", shares, 0-level NPCs),
// 2.2.1 Standard Hirelings (Table 2.2.1A), 2.2.2 Expert Hirelings / Soldiers (Table 2.2.2B),
// 2.2.3 Henchmen (Table 2.2.3A, recruiting, the offer), 2.2.4 Loyalty (modifier tables, Table 2.2.4A).
// Money here is in silver pieces (sp) for wages and gold pieces (gp) for kit and offers, as the book prints them.
(function () {
  'use strict';
  const R = () => window.GraycloakOSRIC3 || null;
  const d = (n) => 1 + Math.floor(Math.random() * n);
  const nd = (n, s) => { let t = 0; for (let i = 0; i < n; i++) t += d(s); return t; };
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const DAY = 1440, MONTH = 28 * DAY, YEAR = 364 * DAY;     // Greyhawk calendar: 28-day months, 364-day year

  // ── Table 2.2.1A: standard hirelings that go into dungeons ──
  // In a dungeon a hireling wants triple the daily wage and a quarter share (GMG ch. 2 intro; 2.2.1 Torchbearer).
  // Unclassed and 0 level: an untrained human has 1d4 hp; they attack in the monster "<1-1" row.
  const STANDARD = {
    torchbearer: { name: 'Torchbearer', daily: 1, monthly: 20, hp: '1d4', training: 'untrained', ac: 10, move: 120,
      weapon: { name: 'Club', dmg: '1d6', id: 'club' }, noncombatant: true,
      blurb: 'Carries your light so your hands are free.' },
    porter: { name: 'Porter', daily: 1, monthly: 20, hp: '1d4', training: 'untrained', ac: 10, move: 120,
      weapon: { name: 'Club', dmg: '1d6', id: 'club' }, noncombatant: true, carry: 500,
      blurb: 'A labourer who carries for you: about 45 lb, more or less by his Strength.' },
  };

  // ── Table 2.2.2B: men-at-arms who fight on foot (wage sp a month, kit gp, move ft, AC, damage) ──
  // 0 level, trained: 1d6 hp. "Range increment" in the book; the game uses the weapon's own short/medium/long bands.
  const SOLDIERS = {
    footman_light: { name: 'Light footman', wage: 20, kit: 32, move: 90, ac: 6, kitText: 'studded leather, large shield, spear, hand axe',
      melee: { name: 'Spear', dmg: '1d6', id: 'spear' } },
    footman_heavy: { name: 'Heavy footman', wage: 40, kit: 62, move: 60, ac: 6, kitText: 'scale mail, halberd, short sword',
      melee: { name: 'Halberd', dmg: '1d10', id: 'halberd' } },
    bowman_short: { name: 'Short bowman', wage: 40, kit: 34, move: 90, ac: 7, kitText: 'studded leather, short bow, 12 arrows, hand axe',
      melee: { name: 'Hand axe', dmg: '1d6', id: 'hand_axe' }, ranged: { name: 'Short bow', dmg: '1d6', id: 'short_bow', ammo: 12 } },
    bowman_long: { name: 'Long bowman', wage: 80, kit: 79, move: 90, ac: 7, kitText: 'studded leather, long bow, 12 arrows, hand axe',
      melee: { name: 'Hand axe', dmg: '1d6', id: 'hand_axe' }, ranged: { name: 'Long bow', dmg: '1d6', id: 'long_bow', ammo: 12 } },
    crossbowman: { name: 'Crossbowman', wage: 40, kit: 31, move: 90, ac: 7, kitText: 'studded leather, light crossbow, 12 bolts, hand axe',
      melee: { name: 'Hand axe', dmg: '1d6', id: 'hand_axe' }, ranged: { name: 'Light crossbow', dmg: '1d4+1', id: 'light_crossbow', ammo: 12 } },
    slinger: { name: 'Slinger', wage: 60, kit: 28, move: 90, ac: 6, kitText: 'studded leather, small shield, sling, 12 bullets, hand axe',
      melee: { name: 'Hand axe', dmg: '1d6', id: 'hand_axe' }, ranged: { name: 'Sling', dmg: '1d4+1', id: 'sling', ammo: 12 } },
  };
  // Lent by a quest giver for one job (GM ruling, Dec 2026): no wage, no share of treasure or experience. Not for hire.
  const HELPERS = {
    farmhand: { name: 'Farmhand', wage: 0, kit: 0, move: 120, ac: 8, kitText: 'leather jerkin, club', helper: true,
      melee: { name: 'Club', dmg: '1d6', id: 'club' } },
    woodsman: { name: 'Woodsman', wage: 0, kit: 0, move: 120, ac: 8, kitText: 'leather, spear, sling, 12 stones', helper: true,
      melee: { name: 'Spear', dmg: '1d6', id: 'spear' }, ranged: { name: 'Sling', dmg: '1d4', id: 'sling', ammo: 12 } },
  };
  Object.assign(SOLDIERS, HELPERS);
  // Who is looking for soldiering work in a village this month (GM setting; "some may be found in small villages").
  const VILLAGE_SOLDIERS = [['footman_light', () => d(4) - 1], ['footman_heavy', () => d(3) - 1], ['bowman_short', () => d(3) - 1],
    ['crossbowman', () => d(2) - 1], ['slinger', () => d(2) - 1], ['bowman_long', () => (d(6) === 1 ? 1 : 0)]];

  // ── names (generic) ──
  const NAMES = {
    male: ['Aldo', 'Bertil', 'Corwin', 'Dunstan', 'Edric', 'Fenn', 'Garrick', 'Hal', 'Ivo', 'Jory', 'Kester', 'Lew', 'Merrick', 'Ned', 'Piers', 'Rowan', 'Simkin', 'Tobin', 'Ulf', 'Wat', 'Alard', 'Bennet', 'Colm', 'Daveth'],
    female: ['Ada', 'Brynn', 'Cora', 'Della', 'Edda', 'Gwen', 'Hild', 'Ilse', 'Joan', 'Kat', 'Lise', 'Maud', 'Nell', 'Orla', 'Petra', 'Rose', 'Sabine', 'Tilda', 'Una', 'Wynn', 'Agnet', 'Bryony'],
    dwarf: ['Durgan', 'Hargin', 'Torvik', 'Brodda', 'Gundra', 'Kelda', 'Orrin', 'Bazrim'],
    elf: ['Aerin', 'Faelar', 'Ilmeth', 'Sylwen', 'Thalin', 'Liriel', 'Caelith', 'Mirel'],
    gnome: ['Fizwick', 'Nim', 'Bodkin', 'Tibble', 'Wren', 'Pocket'],
    halfling: ['Pip', 'Tamsin', 'Milo', 'Rosie', 'Bramble', 'Hob'],
    'half-orc': ['Grusk', 'Varga', 'Thokk', 'Urza', 'Mog'],
  };
  function nameFor(race, sex) {
    const list = NAMES[race] || NAMES[sex === 'female' ? 'female' : 'male'];
    return race === 'human' || race === 'half-elf' ? pick(NAMES[sex === 'female' ? 'female' : 'male']) : pick(list);
  }
  const uid = () => 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ── alignment ──
  const ALIGN = ['LG', 'NG', 'CG', 'LN', 'N', 'CN', 'LE', 'NE', 'CE'];
  const ALIGN_NAME = { LG: 'Lawful Good', NG: 'Neutral Good', CG: 'Chaotic Good', LN: 'Lawful Neutral', N: 'Neutral', CN: 'Chaotic Neutral', LE: 'Lawful Evil', NE: 'Neutral Evil', CE: 'Chaotic Evil' };
  // DMG Personae of Non-Player Characters, Alignment (d10) — GM ruling (Dec 2026): hirelings and would-be henchmen are
  // NPCs met rather than created, so their alignment is rolled on this table (rerolled when it doesn't suit the class).
  const DMG_ALIGN_D10 = ['LG', 'LN', 'LE', 'NE', 'CE', 'CN', 'CG', 'NG', 'N', 'N'];
  function alignCode(s) {
    if (!s) return null; const t = String(s).toLowerCase().replace(/[^a-z ]/g, ' ');
    if (/true neutral|^\s*neutral\s*$/.test(t) || t.trim() === 'n') return 'N';
    const lc = /lawful/.test(t) ? 'L' : /chaotic/.test(t) ? 'C' : 'N', ge = /good/.test(t) ? 'G' : /evil/.test(t) ? 'E' : 'N';
    const c = lc + ge; return c === 'NN' ? 'N' : ALIGN.includes(c) ? c : null;
  }
  const axes = (c) => { c = c === 'N' ? 'NN' : c; return [{ L: 0, N: 1, C: 2 }[c[0]], { G: 0, N: 1, E: 2 }[c[1]]]; };
  // Similar / Different / Opposed / Irreconcilable (2.2.4 examples: LN→N similar, CN→NG different, NG→CE opposed, LG→CE irreconcilable)
  function alignRelation(a, b) {
    if (!a || !b) return 'Similar'; const [x1, y1] = axes(a), [x2, y2] = axes(b), s = Math.abs(x1 - x2) + Math.abs(y1 - y2);
    return s <= 1 ? 'Similar' : s === 2 ? 'Different' : s === 3 ? 'Opposed' : 'Irreconcilable';
  }
  const CLASS_ALIGN = { paladin: ['LG'], ranger: ['LG', 'NG', 'CG'], druid: ['N'], assassin: ['LE', 'NE', 'CE'], thief: ['LN', 'N', 'CN', 'LE', 'NE', 'CE'] };
  function rollAlignment(classes) {
    classes = classes || [];
    for (let i = 0; i < 200; i++) { const a = DMG_ALIGN_D10[d(10) - 1]; if (classes.every((c) => !CLASS_ALIGN[c] || CLASS_ALIGN[c].includes(a))) return a; }
    return 'N';
  }

  // ── 2.2.4 loyalty ──
  const PC_ALIGN_MOD = { L: 10, N: 0, C: -10 }, PC_GE_MOD = { G: 5, N: 0, E: -5 };
  const REL_MOD = { Similar: 0, Different: -10, Opposed: -20, Irreconcilable: -30 };
  const TRAINING_MOD = { untrained: -30, semi: -20, untested: -10, trained: 0, veteran: 10, elite: 20, leader: 30 };
  const TRAINING_NAME = { untrained: 'Untrained', semi: 'Semi-trained', untested: 'Trained, but untested', trained: 'Trained', veteran: 'Veteran', elite: 'Elite', leader: 'Leader' };
  const PAY_MOD = { unpaid: -20, late: -15, verypoor: -10, poor: -5, standard: 0, good: 5, verygood: 10 };
  const PAY_NAME = { unpaid: 'Unpaid', late: 'Late', standard: 'Standard', good: 'Good', verygood: 'Very good' };
  // GM number: what "good" and "very good" pay cost, as multiples of the Table 2.2.2B wage
  const PAY_RATE = { standard: 1, good: 1.5, verygood: 2 };
  function wageOf(m) { const S = SOLDIERS[m.type]; return S ? Math.round(S.wage * (PAY_RATE[m.pay] || 1)) : 0; }
  function serviceMod(mins) {
    if (mins < MONTH) return [-5, '0–1 month']; const y = mins / YEAR;
    if (y < 1) return [0, 'under a year']; if (y < 2) return [5, '1–2 years']; if (y < 3) return [10, '2–3 years'];
    if (y < 4) return [15, '3–4 years']; if (y < 5) return [20, '4–5 years']; return [25, '5+ years'];
  }
  function trainingOf(m) {
    if (m.kind === 'torchbearer' || m.kind === 'porter') return 'untrained';
    const b = +m.battles || 0; return b >= 5 ? 'veteran' : b >= 1 ? 'trained' : 'untested';
  }
  function loyalty(pc, m, nowAbs) {
    const parts = [['Base', 50]];
    let cha = 0; try { cha = R() ? (globalThis.ADNDAbilities?.charisma(R(),+pc.cha || 10) || R().getCharismaDisplayProfile(+pc.cha || 10)).loyaltyAdjustment : 0; } catch (e) {}
    if (cha) parts.push(['Your Charisma', cha]);
    parts.push([m.kind === 'henchman' ? 'Henchman' : 'Hireling', m.kind === 'henchman' ? 10 : -10]);
    const sv = serviceMod(Math.max(0, nowAbs - (m.hiredAbs || nowAbs))); if (sv[0]) parts.push(['Service ' + sv[1], sv[0]]);
    const tr = trainingOf(m); if (TRAINING_MOD[tr]) parts.push([TRAINING_NAME[tr], TRAINING_MOD[tr]]);
    const pay = payStatus(m, nowAbs); if (PAY_MOD[pay]) parts.push(['Pay ' + PAY_NAME[pay].toLowerCase(), PAY_MOD[pay]]);
    const pa = alignCode(pc.alignment);
    if (pa) { const [lc, ge] = pa === 'N' ? ['N', 'N'] : [pa[0], pa[1]]; const v = PC_ALIGN_MOD[lc] + PC_GE_MOD[ge]; if (v) parts.push(['Your alignment', v]); }
    const ma = m.kind === 'henchman' && m.ch ? alignCode(m.ch.alignment) : m.align || null;
    if (ma) { const rel = alignRelation(pa, ma); if (REL_MOD[rel]) parts.push([rel + ' alignment', REL_MOD[rel]]); }
    if (m.loyaltyAdj) parts.push(['Other', m.loyaltyAdj]);
    const score = parts.reduce((s, p) => s + p[1], 0);
    return { score, parts, word: loyaltyWord(score), training: TRAINING_NAME[tr], pay };
  }
  // Table 2.2.4A
  function loyaltyWord(s) {
    if (s < 1) return { name: 'None', text: 'Could desert or worse at any time.' };
    if (s <= 25) return { name: 'Disloyal', text: 'Will seek personal gain at all times.' };
    if (s <= 50) return { name: 'Somewhat loyal', text: 'Will serve, but exploit any advantage to the full.' };
    if (s <= 75) return { name: 'Fairly loyal', text: 'Will perform routine tasks most of the time.' };
    if (s <= 100) return { name: 'Loyal', text: 'Will attempt to serve, even in difficult situations.' };
    return { name: 'Fanatical', text: 'Will serve unquestioningly and fight to the death.' };
  }
  // late: money owed, or a month's wage due and unpaid; unpaid: a full month past due
  function payStatus(m, nowAbs) {
    if (m.paidUntil != null && nowAbs >= m.paidUntil + MONTH) return 'unpaid';
    if ((+m.owedSp || 0) > 0 || (m.paidUntil != null && nowAbs >= m.paidUntil)) return 'late';
    return m.kind === 'soldier' && (m.pay === 'good' || m.pay === 'verygood') ? m.pay : 'standard';
  }

  // ── shares (GMG ch. 2 intro "Math Tip"): 4 per character, 2 per henchman, 1 per hireling; XP the same ──
  function shareOf(m) { return m.quest ? 0 : m.kind === 'henchman' ? 2 : 1; }

  // ── 0-level hirelings ──
  function rollDice(expr) { const m = String(expr).match(/(\d+)d(\d+)([+-]\d+)?/); return m ? nd(+m[1], +m[2]) + (+m[3] || 0) : 1; }
  // ── ability scores for hirelings: straight 3d6; the DMG's NPC adjustments by race and occupation in addition to the
  // usual racial ones; in spite of all additions normal ability limits cannot be exceeded ──
  const NPC_RACE = { dwarf: { str: 1, con: 1, cha: -1 }, elf: { int: 1, dex: 1 }, gnome: { wis: 1, con: 1, cha: -1 }, halfling: { dex: 1, con: 1 } };
  function occupationOf(m) { return m.kind === 'soldier' && !(SOLDIERS[m.type] || {}).helper ? 'mercenary' : 'laborer'; }
  function rollAbilities(m) {
    let sc = roll3d6x6(); const race = m.race || 'human', C = window.ADNDChargen;
    if (race !== 'human' && C && C.applyRacialAdj) { try { sc = C.applyRacialAdj(sc, race); } catch (e) {} }
    const add = (o) => { for (const k in o) sc[k] = (sc[k] || 0) + o[k]; };
    add(NPC_RACE[race] || {});
    if (occupationOf(m) === 'mercenary') add({ str: 1, con: 3 }); else add({ str: d(3) });
    const lim = (C && C.RACIAL_LIMITS && (C.RACIAL_LIMITS[race] || C.RACIAL_LIMITS.human)) || {};
    for (const k of ['str', 'int', 'wis', 'dex', 'con', 'cha']) { const r = lim[k] || [3, 18]; sc[k] = Math.max(r[0], Math.min(r[1], sc[k])); }
    return sc;
  }
  // a hireling gets his scores once; Constitution moves his hit points, and a mercenary has at least 4
  function giveAbilities(m) {
    if (!m || m.ch || m.abil || !R()) return false;
    m.abil = rollAbilities(m);
    let adj = 0; try { adj = +R().getConstitutionDisplayProfile(m.abil.con).hitPointAdjustment || 0; } catch (e) {}
    const was = +m.hpMax || 1; let mx = Math.max(1, was + adj); if (occupationOf(m) === 'mercenary') mx = Math.max(4, mx);
    if (mx !== was) { if (m.hp != null && +m.hp > 0) m.hp = Math.max(1, +m.hp + (mx - was)); m.hpMax = mx; }
    return true;
  }
  function makeHireling(kind, nowAbs) { const m = makeHireling0(kind, nowAbs); giveAbilities(m); return m; }
  function makeSoldier(type, nowAbs) { const m = makeSoldier0(type, nowAbs); giveAbilities(m); return m; }
  function makeHireling0(kind, nowAbs) {
    const S = STANDARD[kind]; const sex = d(6) === 1 ? 'female' : 'male';
    return { id: uid(), kind, name: nameFor('human', sex), sex, race: 'human', hpMax: Math.max(1, rollDice(S.hp)), hp: null, ac: S.ac, move: S.move,
      melee: S.weapon, align: rollAlignment([]), hiredAbs: nowAbs, battles: 0, xp: 0 };
  }
  function makeSoldier0(type, nowAbs) {
    const S = SOLDIERS[type]; const sex = d(10) === 1 ? 'female' : 'male';
    return { id: uid(), kind: 'soldier', type, name: nameFor('human', sex), sex, race: 'human', hpMax: d(6), hp: null, ac: S.ac, move: S.move,
      melee: S.melee, ranged: S.ranged || null, ammo: S.ranged ? S.ranged.ammo : 0, align: rollAlignment([]), hiredAbs: nowAbs, paidUntil: nowAbs + MONTH, battles: 0, xp: 0 };
  }
  function villageSoldiers() { const out = []; VILLAGE_SOLDIERS.forEach(([t, f]) => { const n = Math.max(0, f()); if (n) out.push({ type: t, n }); }); return out; }

  // ── 2.2.3 henchmen ──
  // Table 2.2.3A. The printed table skips 81–90; those rolls are rolled again (flagged for the GM).
  function rollBaseClass() { for (;;) { const r = d(100); if (r <= 40) return 'fighter'; if (r <= 60) return 'magic-user'; if (r <= 80) return 'cleric'; if (r >= 91) return 'thief'; } }
  const SUB = { fighter: [['ranger', 10], ['paladin', 10]], 'magic-user': [['illusionist', 6]], cleric: [['druid', 6]], thief: [['assassin', 6]] };
  const PRIME = { fighter: ['str'], paladin: ['str', 'wis'], ranger: ['str', 'wis'], cleric: ['wis'], druid: ['wis', 'cha'], 'magic-user': ['int'], illusionist: ['int', 'dex'], thief: ['dex'], assassin: ['str', 'int', 'dex'] };
  function rollRace() {
    if (d(100) <= 80) return 'human';
    const W = [['half-elf', 5], ['dwarf', 4], ['halfling', 4], ['elf', 3], ['gnome', 2], ['half-orc', 2]]; let r = d(20);
    for (const [k, w] of W) { r -= w; if (r <= 0) return k; } return 'human';
  }
  function roll3d6x6() { return { str: nd(3, 6), int: nd(3, 6), wis: nd(3, 6), dex: nd(3, 6), con: nd(3, 6), cha: nd(3, 6) }; }
  function allowed(race, cls, sc) { try { return R().getSingleClassEligibility(race, cls, sc).allowed; } catch (e) { return true; } }
  const CLASS_LABEL = { fighter: 'Fighter', paladin: 'Paladin', ranger: 'Ranger', cleric: 'Cleric', druid: 'Druid', 'magic-user': 'Magic-User', illusionist: 'Illusionist', thief: 'Thief', assassin: 'Assassin' };
  const HD_SIZE = { fighter: 10, paladin: 10, ranger: 8, cleric: 8, druid: 8, 'magic-user': 4, illusionist: 4, thief: 6, assassin: 6 };
  function rollApplicant(pcLevel) {
    let race = rollRace(), base = rollBaseClass(), sc = null, cls = base;
    for (let t = 0; t < 200; t++) {           // "given that the prospective character qualifies"
      const raw = roll3d6x6(); let s = raw; try { if (R()) s = R().applyRacialAbilityAdjustments(raw, race); } catch (e) {}
      if (allowed(race, base, s)) { sc = s; break; }
      if (t === 120) race = 'human';
    }
    if (!sc) { race = 'human'; sc = { str: 13, int: 13, wis: 13, dex: 13, con: 13, cha: 10 }; }
    for (const [sub, n] of SUB[base] || []) if (d(n) === 1 && allowed(race, sub, sc)) { cls = sub; break; }
    let classes = [cls];
    if (race !== 'human' && R()) {             // demi-humans may take two or three classes if the relevant scores are over 13
      try {
        const combos = R().getValidMulticlassCombinations(race, sc).filter((c) => c.includes(cls) && c.every((k) => (PRIME[k] || []).every((a) => sc[a] > 13)));
        if (combos.length) classes = pick(combos).slice();
      } catch (e) {}
    }
    const r = d(100); let level = 1;
    if (pcLevel >= 13) level = r <= 25 ? 2 : r <= 50 ? 3 : 1; else if (pcLevel >= 7) level = r <= 10 ? 2 : 1;
    const sex = d(3) === 1 ? 'female' : 'male', align = rollAlignment(classes);
    let strPct = 0; if (sc.str === 18 && classes.some((c) => ['fighter', 'paladin', 'ranger'].includes(c))) strPct = d(100);
    // hit points: first level by the kernel (Con included), more levels by the class die; shared across classes
    let hp = 0;
    classes.forEach((c) => { let h = 0; try { h = R().rollStartingHitPoints(c, sc.con); } catch (e) { h = d(HD_SIZE[c] || 6); }
      for (let l = 2; l <= level; l++) h += Math.max(1, d(HD_SIZE[c] || 6)); hp += h; });
    hp = Math.max(1, Math.floor(hp / classes.length));
    const ch = { _id: uid(), characterName: nameFor(race, sex), sex, race, characterClass: classes.map((c) => CLASS_LABEL[c]).join('/'),
      level: classes.map(() => level).join('/'), alignment: ALIGN_NAME[align], ...sc, strPct, hpMax: hp, hpCurrent: hp, xpTotal: 0, weapons: [], items: [] };
    return { id: uid(), ch, classes, level, seen: describe(ch, classes, level) };
  }
  // Only what an interviewer can see (2.2.3 "Characteristics"): no alignment, Constitution or level.
  function describe(ch, classes, level) {
    const s = +ch.str, x = +ch.dex, c = +ch.cha, look = [];
    look.push(s >= 18 ? 'huge and heavily muscled' : s >= 16 ? 'powerfully built' : s >= 13 ? 'well built' : s <= 6 ? 'slight' : s <= 8 ? 'wiry' : 'of ordinary build');
    if (x >= 16) look.push('quick on their feet'); else if (x <= 6) look.push('clumsy');
    look.push(c >= 16 ? 'an easy, winning manner' : c >= 13 ? 'a pleasant manner' : c <= 6 ? 'a surly manner' : c <= 8 ? 'a sullen manner' : 'a plain manner');
    const said = classes.map((k) => (k === 'assassin' ? 'thief' : k)).map((k) => CLASS_LABEL[k]).join('/');
    const exp = level > 1 ? 'has clearly seen some fighting' : 'looks green';
    return { said, look: look.join(', '), exp };
  }
  // The offer (2.2.3): 100 gp a level gives 30%, +1% per 10 gp more, to 60%; no room and board −25%;
  // useful magic +15% (none offered here yet); plus the Charisma adjustment (Table 1.1.7a).
  // The offer (2.2.3): 100 gp a level at least (30%), +1% per 10 gp above that to 60%; -25% without room and board; the
  // PC's Charisma reaction adjustment (Table 1.1.7a; GM ruling, Dec 2026).
  // Not yet: any magic item useful to the NPC adds 15% (magical ammunition counts only in sixes) — needs a way to put
  // items from your pack into the offer. Also not yet: associates and exceptional henchmen (an NPC in your power more
  // than two levels above you serves only as an associate for an adventure or two).
  function offerChance(pc, app, gp, room) {
    const min = 100 * app.level; if (gp < min) return { chance: 0, parts: [['Below the minimum of ' + min + ' gp', 0]] };
    const parts = [['Offer of ' + gp + ' gp', Math.min(60, 30 + Math.floor((gp - min) / 10))]];
    if (!room) parts.push(['No room and board', -25]);
    let cha = 0; try { cha = R() ? (globalThis.ADNDAbilities?.charisma(R(),+pc.cha || 10) || R().getCharismaDisplayProfile(+pc.cha || 10)).reactionAdjustment : 0; } catch (e) {}
    if (cha) parts.push(['Your Charisma', cha]);
    return { chance: Math.max(0, parts.reduce((s, p) => s + p[1], 0)), parts };
  }
  // Recruiting (2.2.3): once a month. Crier 10 gp (1d10%), notices 50 gp (10d4%), agents 300 gp (5d10%, at least 10%),
  // standing rounds 1d4% per 10 gp (at most 5d4%). Each method beyond the first takes 5% off the sum.
  const METHODS = { crier: { name: 'Public crier', cost: 10 }, notices: { name: 'Notices posted', cost: 50 }, agents: { name: 'Agents', cost: 300 } };
  function recruitPercent(sel, roundsGp) {
    const parts = [];
    if (sel.crier) parts.push(['Crier 1d10', d(10)]);
    if (sel.notices) parts.push(['Notices 10d4', nd(10, 4)]);
    if (sel.agents) parts.push(['Agents 5d10', Math.max(10, nd(5, 10))]);
    const n = Math.min(5, Math.floor((+roundsGp || 0) / 10)); if (n) parts.push(['Rounds ' + n + 'd4', nd(n, 4)]);
    const extra = Math.max(0, parts.length - 1); if (extra) parts.push(['Several methods', -5 * extra]);
    return { pct: Math.max(0, parts.reduce((s, p) => s + p[1], 0)), parts };
  }

  // ── a henchman's kit: complete equipment for the class, which the employer must provide ──
  const KITS = {
    fighter: ['chain_mail', 'small_shield', 'long_sword', 'dagger'], paladin: ['chain_mail', 'small_shield', 'long_sword', 'dagger'],
    ranger: ['chain_mail', 'small_shield', 'long_sword', 'dagger'], cleric: ['chain_mail', 'small_shield', 'mace'],
    druid: ['leather', 'scimitar'], 'magic-user': ['quarterstaff', 'dagger'], illusionist: ['quarterstaff', 'dagger'],
    thief: ['leather', 'short_sword', 'dagger'], assassin: ['leather', 'short_sword', 'dagger'],
  };
  const SUPPLIES = ['backpack', 'rations', 'waterskin'];
  function kitFor(classes) {
    const E = window.ADNDEquipment || {}; const has = (k) => classes.includes(k);
    let ids = (KITS[classes.find((c) => ['fighter', 'paladin', 'ranger'].includes(c)) || classes.find((c) => ['cleric', 'druid'].includes(c)) || classes.find((c) => ['thief', 'assassin'].includes(c)) || classes[0]] || KITS.fighter).slice();
    if ((has('thief') || has('assassin')) && ids.includes('chain_mail')) ids = ids.map((x) => (x === 'chain_mail' ? 'leather' : x)).filter((x) => x !== 'small_shield');
    if ((has('magic-user') || has('illusionist')) && ids.includes('small_shield')) ids = ids.filter((x) => x !== 'small_shield');
    const parts = ids.concat(SUPPLIES).map((id) => {
      const e = (E.ARMOR || {})[id] || (E.SHIELDS || {})[id] || (E.WEAPONS || {})[id] || (E.RANGED_WEAPONS || {})[id] || (E.SUPPLIES || E.GEAR || {})[id];
      const cat = (E.ARMOR || {})[id] ? 'armor' : (E.SHIELDS || {})[id] ? 'shield' : ((E.WEAPONS || {})[id] || (E.RANGED_WEAPONS || {})[id]) ? 'weapon' : 'supply';
      return { id, cat, name: e ? e.name : id, cost: e ? +e.cost || 0 : 0, e };
    });
    return { parts, cost: parts.reduce((s, p) => s + p.cost, 0), text: parts.filter((p) => p.cat !== 'supply').map((p) => p.name.toLowerCase()).join(', ') + ', pack and rations' };
  }
  function equip(ch, kit) {
    let acBase = 10, sh = 0; ch.weapons = []; ch.items = [];
    kit.parts.forEach((p) => {
      if (p.cat === 'armor') { acBase = p.e.ac; ch.armorWorn = p.name; }
      else if (p.cat === 'shield') sh = -(p.e.acBonus || 1);
      else if (p.cat === 'weapon') ch.weapons.push({ name: p.name });
      ch.items.push({ name: p.name, qty: 1, ref:p.id, weight: (p.e && p.e.weight || 0) * 10,
        notes:p.cat==='weapon'&&p.e?.ranged?'ranged':p.cat,worn:p.cat==='armor'||p.cat==='shield' });
    });
    let da = 0; try { da = R() ? R().getDexterityDisplayProfile(+ch.dex || 10).defenseAdjustment || 0 : 0; } catch (e) {}
    ch.acBase = acBase; ch.acShieldAdj = sh; ch.acDexAdj = da; ch.ac = acBase + sh + da; ch.acShieldless=acBase+da; ch.acRear = acBase + Math.max(0, da);
    return ch;
  }
  function makeHenchman(app, nowAbs) {
    const kit = kitFor(app.classes); equip(app.ch, kit);
    try { if (window.ADNDClassData && ADNDClassData.getSavingThrows) { const best = [99, 99, 99, 99, 99];
      app.classes.forEach((c) => (ADNDClassData.getSavingThrows(c, app.level) || []).forEach((v, j) => { if (v < best[j]) best[j] = v; }));
      ['savePPD', 'savePP', 'saveRSW', 'saveBW', 'saveSpell'].forEach((f, j) => { if (best[j] < 99) app.ch[f] = best[j]; }); } } catch (e) {}
    return { id: app.ch._id, kind: 'henchman', name: app.ch.characterName, sex: app.ch.sex, race: app.ch.race, classes: app.classes, ch: app.ch,
      hiredAbs: nowAbs, battles: 0, xp: 0 };
  }

  window.ADNDRetinue = { STANDARD, SOLDIERS, METHODS, DAY, MONTH, YEAR, ALIGN_NAME, CLASS_LABEL,
    makeHireling, makeSoldier, villageSoldiers, rollApplicant, offerChance, recruitPercent, kitFor, makeHenchman,
    loyalty, loyaltyWord, payStatus, PAY_RATE, PAY_NAME, wageOf, shareOf, nameFor, giveAbilities, rollAbilities, occupationOf, alignCode, alignRelation, rollAlignment, rollDice, trainingOf };
})();
