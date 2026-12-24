// adnd-create.js v0.3.2 — campaign creation returns to the lobby with the signed-in owner.
// v0.3.1: the hit points rolled at creation open the character's level record (levelLog).
// v0.3.0: the proficiency slots are drawn as a tray (GM-approved sketch): each weapon fills one slot and a specialised
//         one is drawn as wide as the slots it fills; under it a row for each chosen weapon sets Proficient,
//         Specialised or Double and says what that gives the character now. The separate specialisation chips are gone.
// v0.2.0: weapon specialisation (OSRIC 3.0 PG 1.3.13, optional rule) on the Details step, for a fighter, paladin or ranger:
//         one weapon he is proficient with, for two proficiencies in all (three for a bow, sling or dart); double
//         specialisation for one more, melee weapons other than pole arms and two-handed swords. Saved as specWeapon
//         and specDouble.
// v0.1.7: typing the name no longer swallows the next click (the field redrew the screen as it lost focus, so the first
//         click after it — Male, an alignment, a proficiency — did nothing).
// v0.1.6: a character records the campaign it was rolled for (_born), once; one rolled for a campaign enters it without
//         waiting for the GM, any other character needs his approval.
// v0.1.5: a new character whose player is a member of the campaign joins it and enters (the game's afterCreate).
// Character creation as a screen of the game (adnd-game.html), built from the GM-approved mockup: five steps —
// scores, race and class, details, outfit, review — with the character taking shape in a card on the right.
// Rules: OSRIC 3.0 through adnd-chargen.js; the outfit is Hommlet's own smith and trader stock at their prices.
(function () {
  'use strict';
  const G = window, CG = () => G.ADNDChargen, E = () => G.ADNDEquipment;
  const AB = ['str', 'int', 'wis', 'dex', 'con', 'cha'];
  const AB_NAME = { str: 'STRENGTH', int: 'INTELLIGENCE', wis: 'WISDOM', dex: 'DEXTERITY', con: 'CONSTITUTION', cha: 'CHARISMA' };
  const STEPS = ['Scores', 'Race and class', 'Details', 'Outfit', 'Review'];
  const CLASSES = ['fighter', 'cleric', 'magic-user', 'thief', 'paladin', 'ranger', 'druid', 'illusionist', 'assassin', 'monk'];
  const RACES = ['human', 'dwarf', 'half-elf', 'half-orc', 'gnome', 'elf', 'halfling'];
  const MODES = [['flexible', 'Flexible: 4d6, drop lowest, arrange'], ['normal', 'Normal: 4d6, drop lowest, in order'], ['difficult', 'Difficult: 3d6, arrange'], ['hardest', 'Hardest: 3d6, in order']];
  const ALIGN = ['Lawful good', 'Lawful neutral', 'Lawful evil', 'Neutral good', 'Neutral', 'Neutral evil', 'Chaotic good', 'Chaotic neutral', 'Chaotic evil'];
  // Alignments a class may hold (OSRIC 3.0 Player Guide ch. 3, each class's "Alignment:" line); a class not listed may take any.
  const EVIL = ['Lawful evil', 'Neutral evil', 'Chaotic evil'];
  const CLASS_ALIGN = { paladin: ['Lawful good'], ranger: ['Lawful good', 'Neutral good', 'Chaotic good'], druid: ['Neutral'], assassin: EVIL,
    monk: ['Lawful good', 'Lawful neutral', 'Lawful evil'], thief: ['Neutral good', 'Lawful neutral', 'Neutral', 'Chaotic neutral'].concat(EVIL) };
  const CLASS_INFO = {
    fighter: ['The front line: best to-hit, most hit points, any weapon or armour.', 'd10', 'Any, and shields', 'Any', '5d4 × 10 gp'],
    paladin: ['A holy warrior: a fighter\'s arms with healing hands and protection from evil.', 'd10', 'Any, and shields', 'Any', '5d4 × 10 gp'],
    ranger: ['A hunter and scout: hard to surprise, deadly against giants and their kin.', 'd8, two at first level', 'Any, and shields', 'Any', '5d4 × 10 gp'],
    cleric: ['A priest in armour: heals, turns the undead and holds the line.', 'd8', 'Any, and shields', 'Club, flail, hammer, mace, staff', '3d6 × 10 gp'],
    druid: ['A priest of the wild: nature\'s spells, and at home out of doors.', 'd8', 'Leather, wooden shield', 'Club, dagger, dart, hammer, scimitar, sling, spear, staff', '3d6 × 10 gp'],
    'magic-user': ['A spell-caster: weak at first, with the widest magic of any class.', 'd4', 'None', 'Dagger, dart, staff', '2d4 × 10 gp'],
    illusionist: ['A caster of phantasms that work on senses and minds.', 'd4', 'None', 'Dagger, dart, staff', '2d4 × 10 gp'],
    thief: ['Locks, traps, shadows and a blade in the back.', 'd6', 'Leather, padded or studded; no shield', 'Club, dagger, dart, sling, most swords', '2d6 × 10 gp'],
    assassin: ['A killer for hire with a thief\'s skills.', 'd6', 'Leather or studded, and shields', 'Any', '2d6 × 10 gp'],
    monk: ['An ascetic who fights with open hands and wears no armour.', 'd4, two at first level', 'None', 'Club, crossbow, dagger, hand axe, javelin, pole arm, spear, staff', '5d4 gp'],
  };
  // name, or [name, how many]; bought in this order while the gold lasts
  const BASICS = ['Backpack', 'Flint and steel', ['Torch', 6], 'Waterskin', ['Rations, standard (1 day)', 3]];
  const KITS = {
    warrior: ['Long Sword', 'Scale Mail', 'Small Shield'].concat(BASICS),
    priest: ['Light Mace', 'Scale Mail', 'Small Shield', 'Holy symbol, wooden'].concat(BASICS),
    rogue: ['Short Sword', 'Leather Armour', 'Sling', 'Sling Bullets'].concat(BASICS),
    mage: ['Dagger'].concat(BASICS),
  };
  const KIT_OF = { fighter: 'warrior', paladin: 'warrior', ranger: 'warrior', cleric: 'priest', druid: 'rogue', thief: 'rogue', assassin: 'rogue', 'magic-user': 'mage', illusionist: 'mage', monk: 'mage' };
  const TABS = [['weapon', 'Weapons'], ['armor', 'Armour'], ['ranged', 'Missiles'], ['gear', 'Gear'], ['food', 'Food and light']];
  const title = s => String(s).replace(/(^|[-\s])([a-z])/g, (m, p, c) => p + c.toUpperCase());
  const esc = t => ESC(t);
  const $ = id => document.getElementById(id);
  const k = x => String(x || '').toLowerCase().trim();
  let S = null;

  function fresh() { return { step: 0, mode: 'flexible', pool: [], place: {}, pick: null, race: 'human', cls: null, sex: 'female', name: '', align: '', profs: [], spec: '', specDbl: false, cart: [], tab: 'weapon', book: null, rolls: {}, ages: {} }; }
  function roll() {
    const r = CG().rollAbilityMode(S.mode);
    S.pool = r.scores; S.arrange = r.arrange; S.place = {}; AB.forEach((a, i) => S.place[a] = i); S.pick = null; S.rolls = {}; S.ages = {}; S.cls = null; S.book = null; S.profs = []; S.spec = ''; S.specDbl = false; S.cart = [];
  }
  const base = () => { const o = {}; AB.forEach(a => o[a] = S.pool[S.place[a]]); return o; };
  const comps = v => !v ? [] : v.indexOf('mc:') === 0 ? v.slice(3).split('/') : [v];
  const ageFor = (race, cs) => { const key = race + '|' + cs.join('/'); if (!(key in S.ages)) S.ages[key] = CG().rollStartingAge(race, cs); return S.ages[key]; };
  const shortfall = race => CG().racialShortfalls(CG().applyRacialAdj(base(), race), race).map(x => x.ability.toUpperCase() + ' ' + x.required).join(', ');
  function check(race, cs) { const age = ageFor(race, cs), c = CG().checkBuild(race, cs, base(), age); return c.valid ? { age, ageCat: c.ageCat, stats: c.finalStats } : null; }
  function needs(cls, stats) { const m = CG().CLASS_MINS[cls] || {}; return Object.keys(m).filter(a => (stats[a] || 0) < m[a]).map(a => a.toUpperCase() + ' ' + m[a]).join(', '); }
  // The chosen build: final scores, and hit points and gold rolled once for this race and class.
  function build() {
    const cs = comps(S.cls); if (!cs.length) return null;
    const c = check(S.race, cs); if (!c) return null;
    const key = S.race + '|' + cs.join('/');
    if (!S.rolls[key]) {
      const st = c.stats, r = { hp: cs.length > 1 ? CG().rollMulticlassHp(cs, st.con) : CG().rollHp(cs[0], st.con), gold: CG().rollStartingGold(cs[0]), pct: 0 };
      if (cs.some(x => CG().FIGHTER_TYPES.indexOf(x) >= 0) && st.str === 18) r.pct = CG().rollPercentileStr('fighter', 18) || 0;
      S.rolls[key] = r;
    }
    return Object.assign({ comps: cs, key }, c, S.rolls[key]);
  }
  const slots = cs => Math.max.apply(null, cs.map(x => CG().getProficiencySlots(x, 1)));
  // proficiencies spent: one for each weapon, and what specialising costs beyond the weapon's own
  const wdef = n => E().findWeapon(n);
  const specCost = dbl => S.spec ? CG().specialisationCost(wdef(S.spec), dbl == null ? S.specDbl : dbl) : 0;
  const innate = () => CG().elfWeapons({race:S.race,characterClass:comps(S.cls).join('/')});
  const known = () => [...S.profs,...innate()];
  const used = () => S.profs.length + Math.max(0, specCost() - 1);
  const profNames = () => known().map(p => p === S.spec ? p + (S.specDbl ? ' (doubly specialised)' : ' (specialised)') : p);
  const penalty = cs => Math.max.apply(null, cs.map(x => CG().getNonProfPenalty(x)));
  const canUse = (cs, it) => cs.some(x => E().canUseItem(x, it));
  function weaponsFor(cs) {
    const W = E().WEAPONS, R = E().RANGED_WEAPONS, out = [];
    [W, R].forEach(tbl => Object.keys(tbl).forEach(id => { const it = tbl[id]; if (it && it.name && canUse(cs, it) && !out.includes(it.name)) out.push(it.name); }));
    return out.sort();
  }
  function aligns(cs) { let a = ALIGN.slice(); cs.forEach(x => { if (CLASS_ALIGN[x]) a = a.filter(v => CLASS_ALIGN[x].includes(v)); }); return a; }
  function stock() {
    if (S._stock) return S._stock;
    const out = [], seen = new Set();
    ['blacksmith', 'general'].forEach(sh => { const L = E().getShopListing(sh, null, { stock: 'village' }) || { items: [] }; L.items.forEach(it => { if (it.mount || it.vehicle || it.barding || it.group === 'mounts' || seen.has(it.name)) return; seen.add(it.name); out.push(it); }); });
    return (S._stock = out);
  }
  function tabOf(it) { const t = shopTab(it); return t === 'weapon' || t === 'armor' || t === 'ranged' ? t : t === 'food' || t === 'light' ? 'food' : 'gear'; }
  const spent = () => S.cart.reduce((s, it) => s + (+it.cost || 0), 0);
  const coins = gp => { const cp = Math.round(gp * 100), g = Math.floor(cp / 100), s = Math.floor(cp % 100 / 10), c = cp % 10; return [g ? g + ' gp' : '', s ? s + ' sp' : '', c ? c + ' cp' : ''].filter(Boolean).join(' ') || '0 gp'; };
  const dexAC = d => d >= 18 ? -4 : d === 17 ? -3 : d === 16 ? -2 : d === 15 ? -1 : d === 6 ? 1 : d === 5 ? 2 : d === 4 ? 3 : d <= 3 ? 4 : 0;
  function noteFor(a, v, B) {
    if (a === 'str') { let p = { hitAdjustment: 0, damageAdjustment: 0 }; try { if (typeof RULES !== 'undefined' && RULES) p = RULES.getStrengthCombatProfile(v, (B && B.pct) || 0); } catch (e) {} const f = n => (n > 0 ? '+' : '') + n; return p.hitAdjustment || p.damageAdjustment ? f(p.hitAdjustment) + ' to hit, ' + f(p.damageAdjustment) + ' damage' : 'no adjustment'; }
    if (a === 'int') { const n = v >= 19 ? 8 : v >= 18 ? 7 : v >= 17 ? 6 : v >= 16 ? 5 : v >= 14 ? 4 : v >= 12 ? 3 : v >= 10 ? 2 : v >= 8 ? 1 : 0; return n ? n + ' extra language' + (n === 1 ? '' : 's') : 'no extra languages'; }
    if (a === 'wis') { const n = v >= 18 ? 4 : v >= 17 ? 3 : v >= 16 ? 2 : v >= 15 ? 1 : v <= 3 ? -3 : v === 4 ? -2 : v <= 7 ? -1 : 0; return n ? (n > 0 ? '+' : '') + n + ' on saves against mind magic' : 'no adjustment'; }
    if (a === 'dex') { const n = dexAC(v); return n ? 'armour class ' + (n < 0 ? Math.abs(n) + ' better' : n + ' worse') : 'no adjustment'; }
    if (a === 'con') { let n = 0; try { n = CG().conHpBonus(v) || 0; } catch (e) {} return n ? (n > 0 ? '+' : '') + n + ' hit point' + (Math.abs(n) === 1 ? '' : 's') + ' a die' : 'no adjustment'; }
    const h = v >= 18 ? 15 : v === 17 ? 10 : v === 16 ? 8 : v === 15 ? 7 : v === 14 ? 6 : v >= 12 ? 5 : v >= 9 ? 4 : v >= 7 ? 3 : v >= 5 ? 2 : 1; let la = 0; try { if (typeof RULES !== 'undefined' && RULES) la = RULES.getCharismaDisplayProfile(v).loyaltyAdjustment || 0; } catch (e) {} return h + ' henchmen at most, their loyalty ' + (la > 0 ? '+' : la < 0 ? '−' : '') + Math.abs(la);
  }
  // The first spellbook (OSRIC 3.0 1.3.5.2 / 1.3.6.2): two rolled, the rest chosen here.
  function bookFor(cs) {
    const cls = cs.includes('magic-user') ? 'magic-user' : cs.includes('illusionist') ? 'illusionist' : null;
    if (!cls || typeof SPB === 'undefined' || !SPB) return null;
    if (S.book && S.book.cls === cls) return S.book;
    const pool = listNames(cls, 1).slice(), got = [];
    while (got.length < 2 && pool.length) got.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    const forced = cls === 'magic-user' && !got.some(n => nkey(n) === 'read magic') ? 'Read Magic' : '';
    return (S.book = { cls, rolled: got, forced, picks: cls === 'magic-user' ? (forced ? 1 : 2) : 1, chosen: [] });
  }
  function wornAC(B) { let ac = 10, sh = 0; S.cart.forEach(it => { if (it.category === 'armor') ac = it.ac; if (it.category === 'shield') sh = it.acBonus || 1; }); return ac - sh + dexAC(B.stats.dex); }
  function packRows() { const out = []; S.cart.forEach((it, i) => { const g = out.find(o => o.it === it); if (g) { g.n++; g.last = i; } else out.push({ it, n: 1, last: i }); }); return out; }
  const loadLb = () => Math.round(S.cart.reduce((s, it) => s + (+it.weight || 0), 0));
  function weapon1() { const w = S.cart.find(it => it.category === 'weapon') || S.cart.find(it => it.category === 'ranged'); return w ? w.name + ', ' + dmgExpr(w.damage).replace(/^1d/, 'd') : 'Fists'; }

  // ── drawing ──
  const opt = (cls, a, b, attrs) => '<button type="button" class="cc-ch cc-opt ' + cls + '" ' + (attrs || '') + '><b>' + esc(a) + '</b><span>' + esc(b) + '</span></button>';
  const head = (t, sub, extra) => '<div class="cc-h"><b>' + t + '</b><span class="cc-mu">' + sub + '</span>' + (extra || '') + '</div>';
  function side(B) {
    const st = B ? B.stats : S.pool.length ? base() : null, nm = S.name.trim();
    const sub = B ? title(S.race) + ' ' + B.comps.map(title).join(' / ').toLowerCase() : S.pool.length ? 'Scores placed: 6 of 6' : 'Roll to begin';
    let facts;
    if (S.step < 2 || !B) facts = [['Race', S.step > 0 ? title(S.race) : 'not chosen'], ['Class', B && S.step > 0 ? B.comps.map(title).join(' / ') + ' 1' : 'not chosen'], ['Age', B && S.step > 0 ? B.age + ' · ' + String(CG().AGE_CAT_NAMES[B.ageCat] || '').toLowerCase() : '—'], ['Hit points', B && S.step > 0 ? String(B.hp) : 'rolled at step 2'], ['Gold', B && S.step > 0 ? B.gold + ' gp' : 'rolled at step 2']];
    else if (S.step === 2) facts = [['Race', title(S.race)], ['Class', B.comps.map(title).join(' / ') + ' 1'], ['Hit points', String(B.hp)], ['Gold', B.gold + ' gp'], ['Proficient with', known().length ? profNames().join(', ') : 'nothing yet']];
    else facts = [['Armour class', String(wornAC(B))], ['Wielding', weapon1()], ['Load', loadLb() + ' lb'], ['Hit points', String(B.hp)], ['Gold left', coins(B.gold - spent())]];
    $('cc-side').innerHTML = '<span class="cc-sc">YOUR CHARACTER SO FAR</span><div style="display:flex;gap:12px;align-items:center"><div class="port" style="width:52px;height:52px;font-size:22px">' + esc(nm ? nm[0].toUpperCase() : '?') + '</div><div><div class="cz" style="font-size:17px;font-weight:700">' + esc(nm || 'Unnamed') + '</div><div class="cc-mu">' + esc(sub) + '</div></div></div>'
      + (st ? '<div class="ab-grid">' + AB.map(a => '<div class="ab"><div class="l">' + a.toUpperCase() + '</div><div class="v">' + st[a] + (a === 'str' && B && B.pct ? '<span style="font-size:11px">/' + (B.pct === 100 ? '00' : String(B.pct).padStart(2, '0')) + '</span>' : '') + '</div></div>').join('') + '</div>' : '')
      + facts.map(f => '<div class="cc-kv"><span>' + esc(f[0]) + '</span><span>' + esc(f[1]) + '</span></div>').join('');
  }
  function draw() {
    const B = build(), m = $('cc-main');
    $('cc-steps').innerHTML = STEPS.map((l, i) => '<span class="cc-ch ' + (i === S.step ? 'on' : i < S.step ? '' : 'off') + '" style="padding:7px 14px;font-size:14px">' + (i + 1) + ' ' + l + '</span>').join('');
    let h = '', hint = '', next = 'CONTINUE', ok = true;
    if (S.step === 0) {
      const sc = base();
      h = head('Ability scores', 'Roll six scores and place them where you want them.')
        + '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><label for="cc-mode" class="cc-mu">Method</label><select id="cc-mode" class="cc-bt" style="min-width:300px">' + MODES.map(x => '<option value="' + x[0] + '"' + (x[0] === S.mode ? ' selected' : '') + '>' + x[1] + '</option>').join('') + '</select><button type="button" class="cc-bt" id="cc-roll">Roll again</button><span class="cc-mu">Rolled: ' + S.pool.join(' · ') + '</span></div>'
        + '<div class="cc-g" style="grid-template-columns:repeat(6,minmax(0,1fr));gap:10px">' + AB.map(a => '<button type="button" class="cc-ch cc-slot on' + (S.pick === a ? ' pick' : '') + '" data-ab="' + a + '"' + (S.arrange ? ' draggable="true"' : '') + '><span class="cc-sc">' + AB_NAME[a] + '</span><span class="v">' + sc[a] + '</span><span class="n">' + esc(noteFor(a, sc[a], null)) + '</span></button>').join('') + '</div>'
        + '<span class="cc-sc" style="margin-top:4px">WHAT THESE SCORES OPEN</span><div class="cc-g" style="grid-template-columns:repeat(5,minmax(0,1fr))">' + CLASSES.map(c => { const n = needs(c, sc); return '<div class="cc-ch cc-opt ' + (n ? 'off' : 'on') + '"><b>' + title(c) + '</b><span>' + (n ? 'Needs ' + n : 'Open') + '</span></div>'; }).join('') + '</div>'
        + '<span class="cc-mu">A closed class says which score keeps it closed, so you can see what a swap would buy. Race and age can still shift a score at the next step.<br>Charisma is added to the loyalty of every man you hire, and loyalty is what they roll against to stand or run in a fight. It matters most to a character who adventures without other players.</span>';
      hint = S.arrange ? 'Drag one ability onto another to swap their scores, or click one and then the other. Nothing is final until you continue.' : 'This method keeps the scores in the order rolled.';
    } else if (S.step === 1) {
      const racesH = RACES.map(r => { const need = shortfall(r), adj = CG().RACIAL_ADJ[r] || {}, at = Object.keys(adj).map(a => (adj[a] > 0 ? '+' : '−') + Math.abs(adj[a]) + ' ' + title(a)).join(', ') || 'No adjustments'; return opt(need ? 'off' : r === S.race ? 'on' : '', title(r), need ? 'Closed: needs ' + need : at, need ? 'disabled' : 'data-race="' + r + '"'); }).join('');
      const allowed = CG().RACE_CLASSES[S.race] || [];
      const clsH = CLASSES.map(c => { let why = ''; if (!allowed.includes(c)) why = 'Not open to a ' + title(S.race).toLowerCase(); else { const o = check(S.race, [c]); if (!o) { const adj = CG().applyRacialAdj(base(), S.race); why = 'Needs ' + (needs(c, adj) || 'higher scores at this age'); } } return opt(why ? 'off' : c === S.cls ? 'on' : '', title(c), why || 'Open', why ? 'disabled' : 'data-cls="' + c + '"'); }).join('');
      const multi = ((CG().MULTICLASS_COMBOS || {})[S.race] || []).filter(cb => check(S.race, cb));
      const mH = multi.length ? '<span class="cc-sc">MULTI-CLASS</span><div style="display:flex;flex-wrap:wrap;gap:8px">' + multi.map(cb => { const v = 'mc:' + cb.join('/'); return opt(v === S.cls ? 'on' : '', cb.map(title).join(' / '), 'Open', 'data-cls="' + v + '"'); }).join('') + '</div>' : '';
      let card = '<div class="cc-ch cc-mu" style="padding:12px 14px">Choose a class to see what it brings.</div>';
      if (B) { const c0 = B.comps[0], I = CLASS_INFO[c0] || ['', '', '', '', ''], xp = B.comps.length === 1 && CG().classXPBonus(c0, B.stats, 100) > 0;
        card = '<div class="cc-ch" style="padding:12px 14px;display:flex;gap:24px"><div style="flex:1;display:flex;flex-direction:column;gap:4px"><span class="cz" style="font-size:17px;font-weight:700">' + B.comps.map(title).join(' / ') + '</span><span>' + esc(B.comps.map(x => (CLASS_INFO[x] || [''])[0]).join(' ')) + '</span><span class="cc-mu">' + (xp ? 'Prime requisite bonus: 10% more experience. You have it.' : 'Age ' + B.age + ' (' + String(CG().AGE_CAT_NAMES[B.ageCat] || '').toLowerCase() + ').') + '</span></div>'
          + '<div class="cc-g" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 18px;width:380px;flex-shrink:0;align-content:start"><span class="cc-mu">Hit die</span><span>' + esc(I[1]) + '</span><span class="cc-mu">Armour</span><span>' + esc(I[2]) + '</span><span class="cc-mu">Weapons</span><span>' + esc(I[3]) + '</span><span class="cc-mu">Proficiencies</span><span>' + slots(B.comps) + ' to start</span><span class="cc-mu">Starting gold</span><span>' + esc(I[4]) + '</span></div></div>'; }
      h = head('Race and class', 'Every choice is shown. Closed ones say why.') + '<span class="cc-sc">RACE</span><div class="cc-g" style="grid-template-columns:repeat(7,minmax(0,1fr))">' + racesH + '</div><span class="cc-sc">CLASS</span><div class="cc-g" style="grid-template-columns:repeat(5,minmax(0,1fr))">' + clsH + '</div>' + mH + card;
      hint = 'Choosing a class rolls hit points and starting gold. You can still go back and change it.'; ok = !!B;
    } else if (S.step === 2) {
      const al = aligns(B.comps); if (!al.includes(S.align)) S.align = al.length === 1 ? al[0] : '';
      const n = slots(B.comps), W = weaponsFor(B.comps).filter(w=>!innate().includes(w)); S.profs = S.profs.filter(p => W.includes(p)).slice(0, n);
      const canSp = CG().canSpecialise(B.comps);
      if (!canSp || !known().includes(S.spec)) { S.spec = ''; S.specDbl = false; }
      if (S.specDbl && !CG().canDoubleSpecialise(wdef(S.spec))) S.specDbl = false;
      if (used() > n) { S.spec = ''; S.specDbl = false; }
      const cost = (w, lvl) => lvl ? CG().specialisationCost(wdef(w), lvl > 1) : 1, lvlOf = w => w === S.spec ? (S.specDbl ? 2 : 1) : 0, free = n - used();
      const tray = '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px"><span class="cc-sc">YOUR ' + n + ' PROFICIENCY SLOT' + (n === 1 ? '' : 'S') + '</span><span class="cc-mu">' + (free ? free + ' free' : 'All filled') + '</span></div>'
        + '<div class="cc-g" style="grid-template-columns:repeat(' + n + ',minmax(0,1fr))">'
        + S.profs.concat(innate().filter(w=>w===S.spec)).map(w => { const l = lvlOf(w), c = cost(w, l)-Number(innate().includes(w)); return '<div class="cc-ch' + (l ? ' on' : '') + '" style="grid-column:span ' + c + ';padding:9px 12px;min-height:56px"><div style="font-weight:600' + (l ? ';color:var(--gold)' : '') + '">' + (l ? '★ ' : '') + esc(w) + (l ? ', ' + (l > 1 ? 'doubly ' : '') + 'specialised' : '') + '</div><div class="cc-mu" style="font-size:12px">' + (l ? 'Fills ' + c + ' slots' : '1 slot') + '</div></div>'; }).join('')
        + Array.from({ length: Math.max(0, free) }, () => '<div class="cc-ch off" style="padding:9px 12px;min-height:56px"><div class="cc-mu">Empty</div><div class="cc-mu" style="font-size:12px">Choose a weapon above</div></div>').join('') + '</div>'
        + (canSp ? '<span class="cc-mu">Specialising in a weapon can only be done now, at creation.</span>' : '');
      const gives = (w, l) => { const D = wdef(w) || {}; if (!l) return 'No penalty to hit';
        const more = D.ranged ? (D.ammoType === 'arrow' ? ', more shots a round from 7th level' : /bolt/.test(D.ammoType || '') ? ', faster shooting from 7th level' : '') : D.hurled ? '' : ', 3 attacks every 2 rounds';
        return (l > 1 ? '+3 to hit, +3 damage' : '+1 to hit, +2 damage') + more; };
      const seg = 'style="padding:8px 14px;min-height:40px;font-size:14px;text-align:center', lvlName = ['Proficient', 'Specialised', 'Double'];
      const rowsH = canSp && known().length ? '<span class="cc-sc" style="margin-top:4px">YOUR WEAPONS</span><div class="cc-ch" style="padding:0 14px;background:var(--panel)">'
        + known().map((w, i) => { const l = lvlOf(w), top = CG().canDoubleSpecialise(wdef(w)) ? 2 : 1;
          return '<div style="display:flex;align-items:center;gap:12px;padding:10px 0' + (i ? ';border-top:1px solid var(--brd3)' : '') + '"><div style="flex:1;min-width:0"><div style="font-weight:600">' + esc(w) + '</div><div class="cc-mu" style="font-size:12px">' + esc(gives(w, l)) + '</div></div><div style="display:flex;gap:4px">'
            + [0, 1, 2].filter(x => x <= top).map(x => { const can = S.profs.length + cost(w, x) - 1 <= n; return '<button type="button" class="cc-ch' + (x === l ? ' on' : '') + '" ' + seg + (x !== l && !can ? ';color:var(--tx3)' : '') + '" data-lvl="' + x + '" data-w="' + esc(w) + '">' + lvlName[x] + '</button>'; }).join('') + '</div></div>'; }).join('') + '</div>' : '';
      const specH = tray + rowsH;
      const bk = bookFor(B.comps);
      let spell = '';
      if (bk) { const have = bk.rolled.concat(bk.forced ? [bk.forced] : [], bk.chosen), left = bk.picks - bk.chosen.length;
        spell = '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px"><span class="cc-sc">SPELLBOOK · ' + (left ? 'CHOOSE ' + left + ' MORE' : 'COMPLETE') + '</span><span class="cc-mu">Rolled: ' + esc(bk.rolled.join(', ')) + (bk.forced ? ' · Read Magic, which every magic-user must have' : '') + '</span></div><div style="display:flex;flex-wrap:wrap;gap:6px">'
          + listNames(bk.cls, 1).map(nm => { const fixed = bk.rolled.includes(nm) || bk.forced === nm, on = have.includes(nm); return '<button type="button" class="cc-ch ' + (on ? 'on' : '') + '" style="padding:8px 12px;min-height:44px;font-size:14px" ' + (fixed ? 'disabled title="In your spellbook"' : 'data-spell="' + esc(nm) + '"') + '>' + esc(nm) + '</button>'; }).join('') + '</div>'; }
      h = head('Details', 'Who they are, and what they trained with.')
        + '<div style="display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap"><div style="display:flex;flex-direction:column;gap:4px;flex:1;min-width:240px"><label for="cc-name" class="cc-sc">NAME</label><input id="cc-name" maxlength="60" value="' + esc(S.name) + '" class="cc-bt" style="font-size:17px;text-align:left"></div>'
        + '<div style="display:flex;flex-direction:column;gap:4px"><span class="cc-sc">SEX</span><div style="display:flex;gap:6px"><button type="button" class="cc-bt' + (S.sex === 'female' ? ' on' : '') + '" data-sex="female">Female</button><button type="button" class="cc-bt' + (S.sex === 'male' ? ' on' : '') + '" data-sex="male">Male</button></div></div>'
        + '<div style="display:flex;flex-direction:column;gap:4px"><label for="cc-align" class="cc-sc">ALIGNMENT</label><select id="cc-align" class="cc-bt" style="min-width:190px">' + (al.length > 1 ? '<option value="">Choose…</option>' : '') + al.map(a => '<option' + (a === S.align ? ' selected' : '') + '>' + a + '</option>').join('') + '</select></div></div>'
        + '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:4px"><span class="cc-sc">WEAPON PROFICIENCIES</span><span class="cc-mu">Weapons ' + (B.comps.length > 1 ? 'your classes' : 'a ' + title(B.comps[0]).toLowerCase()) + ' may use. Gold ring = chosen.</span></div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:6px">' + (innate().length?'<div style="width:100%;color:var(--gold)">Elf · free · '+innate().map(esc).join(', ')+'</div>':'') + W.map(w => '<button type="button" class="cc-ch ' + (S.profs.includes(w) ? 'on' : '') + '" style="padding:8px 12px;min-height:44px;font-size:14px" data-prof="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div>' + specH + spell;
      const pl = n - used(), sl = bk ? bk.picks - bk.chosen.length : 0;
      ok = !!S.name.trim() && !!S.align && !pl && !sl;
      hint = !S.name.trim() ? 'Give the character a name.' : !S.align ? 'Choose an alignment.' : pl ? pl + ' proficienc' + (pl === 1 ? 'y' : 'ies') + ' left to choose. Without proficiency a ' + title(B.comps[0]).toLowerCase() + ' attacks at ' + String(penalty(B.comps)).replace('-', '−') + '.' : sl ? sl + ' spell' + (sl === 1 ? '' : 's') + ' left to choose for the spellbook.' : 'Any other weapon is used at ' + String(penalty(B.comps)).replace('-', '−') + ' to hit.';
    } else if (S.step === 3) {
      const left = B.gold - spent(), pen = String(penalty(B.comps)).replace('-', '−');
      const prof = it => (it.category === 'weapon' || it.category === 'ranged') && known().some(p => k(p) === k(it.name)) ? 0 : 1;
      const rows = stock().filter(it => tabOf(it) === S.tab).sort((a, b) => prof(a) - prof(b)).map(it => { const i = stock().indexOf(it), isW = it.category === 'weapon' || it.category === 'ranged', use = canUse(B.comps, it);
        const tag = !use ? 'not for your class' : isW ? (k(S.spec) === k(it.name) ? 'specialised' : known().some(p => k(p) === k(it.name)) ? 'proficient' : pen + ', not proficient') : '';
        return '<div class="cc-row"><div style="flex:1;min-width:0"><div><b>' + esc(it.name) + '</b>' + (it.sold ? ' <span class="cc-mu">' + esc(it.sold) + '</span>' : '') + (tag ? ' <span class="cc-mu">' + tag + '</span>' : '') + '</div><div class="cc-mu" style="font-size:12px">' + esc(shopLine(it)) + '</div></div><span style="width:70px;text-align:right">' + esc(E().priceText(+it.cost || 0, it.plus)) + '</span><button type="button" class="cc-bt" style="padding:6px 14px" data-add="' + i + '"' + (use && (+it.cost || 0) <= left + 1e-9 ? '' : ' disabled') + '>Add</button></div>'; }).join('');
      h = head('Outfit', 'Spend your starting gold before you set out.', '<button type="button" class="cc-bt" style="margin-left:auto" id="cc-kit">Standard ' + title(B.comps[0]).toLowerCase() + ' kit</button><button type="button" class="cc-bt" id="cc-clear">Clear</button>')
        + '<div style="display:flex;gap:16px;flex:1;min-height:0"><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;min-height:0"><div style="display:flex;gap:6px;flex-wrap:wrap">' + TABS.map(t => '<button type="button" class="cc-ch ' + (t[0] === S.tab ? 'on' : '') + '" style="padding:8px 14px;min-height:44px" data-tab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div><div style="flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px;padding-right:6px">' + rows + '</div></div>'
        + '<div class="cc-ch" style="width:290px;flex-shrink:0;padding:12px 14px;display:flex;flex-direction:column;gap:6px;overflow:auto"><span class="cc-sc">YOUR PACK</span>' + (S.cart.length ? packRows().map(g => '<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span>' + esc(g.it.name) + (g.n > 1 ? ' × ' + g.n : '') + '</span><span style="display:flex;gap:8px;align-items:center;white-space:nowrap"><span class="cc-mu">' + esc(coins((+g.it.cost || 0) * g.n)) + '</span><button type="button" class="cc-bt" style="padding:0;min-height:28px;width:28px" data-del="' + g.last + '" aria-label="Remove one ' + esc(g.it.name) + '">×</button></span></div>').join('') : '<span class="cc-mu">Nothing yet.</span>')
        + '<div style="border-top:1px solid var(--brd);margin-top:auto;padding-top:8px;display:flex;justify-content:space-between"><span>Spent</span><b>' + coins(spent()) + '</b></div><div style="display:flex;justify-content:space-between"><span>Left</span><b style="color:var(--gold)">' + coins(left) + '</b></div></div></div>';
      hint = 'This is the Hommlet smith\'s and trader\'s stock at their prices. Unspent gold comes with you; you can also skip this and shop in the village.';
    } else {
      const st = B.stats, sv = saves(B.comps), lang = langs(B), packN = packRows().filter(g => !['weapon', 'ranged', 'armor', 'shield'].includes(g.it.category)).map(g => g.it.name.toLowerCase() + (g.n > 1 ? ' × ' + g.n : ''));
      const armour = S.cart.filter(it => it.category === 'armor' || it.category === 'shield').map(it => it.name).join(', ') || 'None';
      const cards = [['WHO', 2, [['Name', S.name.trim()], ['Race and sex', title(S.race) + ', ' + S.sex], ['Age', String(B.age)], ['Alignment', S.align]]],
        ['CLASS', 1, [['Class', B.comps.map(title).join(' / ') + ' 1'], ['Hit points', String(B.hp)], ['Saves', sv.join(' · ')], ['Starting gold', B.gold + ' gp']]],
        ['FIGHTING', 3, [['Wielding', weapon1()], ['Strength', noteFor('str', st.str, B)], ['Proficient', profNames().join(', ') || '—'], ['Other weapons', String(penalty(B.comps)).replace('-', '−') + ' to hit']]],
        ['ARMOUR AND LOAD', 3, [['Armour class', String(wornAC(B))], ['Wearing', armour], ['Load', loadLb() + ' lb'], ['Base move', CG().baseMoveInches(S.race, B.comps) + '″']]],
        ['PACK', 3, [['Carrying', packN.length ? packN.join(', ') : 'nothing'], ['Purse', coins(B.gold - spent())]]],
        [S.book ? 'SPELLBOOK AND LANGUAGES' : 'LANGUAGES', 2, (S.book && bookFor(B.comps) ? [['Spellbook', S.book.rolled.concat(S.book.forced ? [S.book.forced] : [], S.book.chosen).join(', ')]] : []).concat([['Languages', lang || 'Common']])]];
      h = head('Review', 'Last look before the road.') + '<div class="cc-g" style="grid-template-columns:repeat(3,minmax(0,1fr));gap:12px">' + cards.map(c => '<div class="cc-ch" style="padding:12px 14px;display:flex;flex-direction:column;gap:5px;min-height:150px"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="cc-sc">' + c[0] + '</span><button type="button" class="btn" style="background:transparent;border-color:transparent;color:var(--gold);padding:2px 4px;font-size:13px" data-go="' + c[1] + '">Change</button></div>' + c[2].map(r => '<div style="display:flex;justify-content:space-between;gap:10px"><span class="cc-mu">' + esc(r[0]) + '</span><span style="text-align:right">' + esc(r[1]) + '</span></div>').join('') + '</div>').join('') + '</div>'
        + '<div class="cc-ch" style="padding:12px 14px;display:flex;flex-direction:column;gap:4px"><span class="cc-sc">WHERE YOU START</span><span>Hommlet, on ' + esc(dateText(START)) + '. The smith, the trader and the Inn of the Welcome Wench are marked on the Map (M).</span></div>';
      hint = 'The character is saved when you enter. The full record sheet stays available from the lobby.'; next = directoryType?'SAVE ACTOR':'ENTER HOMMLET'; if(directoryType)hint='Save this actor without switching your active character.';
      else if(creatorUid&&ADNDWhere.camp()){hint='Save to the lobby, then select Enter World to play.';next='SAVE CHARACTER';}
    }
    m.innerHTML = h; side(B);
    $('cc-hint').textContent = hint; $('cc-back').textContent = S.step ? 'Back' : 'Cancel'; $('cc-next').textContent = next; $('cc-next').disabled = !ok;
    bind(B);
  }
  function saves(cs) { const best = [99, 99, 99, 99, 99]; try { cs.forEach(c => ADNDClassData.getSavingThrows(c, 1).forEach((v, i) => { if (v < best[i]) best[i] = v; })); } catch (e) {} return best.map(v => v === 99 ? '—' : v); }
  function langs(B) {
    try { const known = [], avail = []; let bonus = 0;
      B.comps.forEach(c => { const L = ADNDClassData.getLanguages(S.race, c, B.stats.int); (L.known || []).forEach(x => { if (!known.includes(x)) known.push(x); }); if (L.bonusSlots > bonus) bonus = L.bonusSlots; (L.available || []).forEach(a => { if (!avail.includes(a)) avail.push(a); }); });
      return known.join(', ') + (bonus > 0 ? ' (+' + bonus + ' bonus' + (avail.length ? ': ' + avail.join(', ') : '') + ')' : ''); } catch (e) { return ''; }
  }
  function swap(a, b) { if (!S.arrange || a === b) return; const t = S.place[a]; S.place[a] = S.place[b]; S.place[b] = t; S.rolls = {}; S.ages = {}; S.cls = null; S.book = null; S.cart = []; }
  function bind(B) {
    const m = $('cc-main'), on = (sel, ev, fn) => m.querySelectorAll(sel).forEach(el => el.addEventListener(ev, e => fn(el, e)));
    if ($('cc-mode')) $('cc-mode').onchange = e => { S.mode = e.target.value; roll(); draw(); };
    if ($('cc-roll')) $('cc-roll').onclick = () => { roll(); draw(); };
    on('[data-ab]', 'click', el => { if (!S.arrange) return; const a = el.dataset.ab; if (S.pick && S.pick !== a) { swap(S.pick, a); S.pick = null; } else S.pick = S.pick === a ? null : a; draw(); });
    on('[data-ab]', 'dragstart', (el, e) => { e.dataTransfer.setData('text/plain', el.dataset.ab); });
    on('[data-ab]', 'dragover', (el, e) => { e.preventDefault(); });
    on('[data-ab]', 'drop', (el, e) => { e.preventDefault(); const a = e.dataTransfer.getData('text/plain'); if (AB.includes(a)) { swap(a, el.dataset.ab); S.pick = null; draw(); } });
    on('[data-race]', 'click', el => { S.race = el.dataset.race; if (S.cls && !check(S.race, comps(S.cls))) S.cls = null; S.book = null; S.cart = []; draw(); });
    on('[data-cls]', 'click', el => { if (S.cls !== el.dataset.cls) { S.cls = el.dataset.cls; S.profs = []; S.book = null; S.cart = []; S.align = ''; } draw(); });
    if ($('cc-name')) { $('cc-name').oninput = e => { S.name = e.target.value; side(build()); drawKeepName(); }; }
    on('[data-sex]', 'click', el => { S.sex = el.dataset.sex; draw(); });
    if ($('cc-align')) $('cc-align').onchange = e => { S.align = e.target.value; draw(); };
    on('[data-prof]', 'click', el => { const w = el.dataset.prof, i = S.profs.indexOf(w); if (i >= 0) { S.profs.splice(i, 1); if (w === S.spec) { S.spec = ''; S.specDbl = false; } } else if (used() < slots(B.comps)) S.profs.push(w); else toast('All ' + slots(B.comps) + ' slots are filled. Click a chosen weapon to give it up.'); draw(); });
    on('[data-lvl]', 'click', el => { const w = el.dataset.w, l = +el.dataset.lvl, n = slots(B.comps), c = l ? CG().specialisationCost(wdef(w), l > 1) : 1;
      if (!l) { if (w === S.spec) { S.spec = ''; S.specDbl = false; } }
      else if (S.profs.length + c - 1 > n) toast((l > 1 ? 'Double specialisation' : 'Specialising') + ' in the ' + w.toLowerCase() + ' costs ' + (c-Number(innate().includes(w))) + ' slot(s). Give up a weapon first.');
      else { S.spec = w; S.specDbl = l > 1; }
      draw(); });
    on('[data-spell]', 'click', el => { const bk = S.book, nm = el.dataset.spell, i = bk.chosen.indexOf(nm); if (i >= 0) bk.chosen.splice(i, 1); else if (bk.chosen.length < bk.picks) bk.chosen.push(nm); else toast('The spellbook is full. Click a chosen spell to give it up.'); draw(); });
    on('[data-tab]', 'click', el => { S.tab = el.dataset.tab; draw(); });
    on('[data-add]', 'click', el => { const it = stock()[+el.dataset.add]; if (!it) return; if (it.category === 'armor') S.cart = S.cart.filter(x => x.category !== 'armor'); if (it.category === 'shield') S.cart = S.cart.filter(x => x.category !== 'shield'); S.cart.push(it); if (spent() > B.gold + 1e-9) { S.cart.pop(); toast('Not enough gold.'); } draw(); });
    on('[data-del]', 'click', el => { S.cart.splice(+el.dataset.del, 1); draw(); });
    on('[data-go]', 'click', el => { S.step = +el.dataset.go; draw(); });
    if ($('cc-clear')) $('cc-clear').onclick = () => { S.cart = []; draw(); };
    if ($('cc-kit')) $('cc-kit').onclick = () => {
      S.cart = [];
      const list = KITS[KIT_OF[B.comps[0]] || 'warrior'].slice(), find = nm => stock().find(x => k(x.name) === k(nm)) || stock().find(x => k(x.name).indexOf(k(nm)) === 0);
      const w0 = find(list[0]), okW = it => it && canUse(B.comps, it) && known().some(p => k(p) === k(it.name));
      const sw = S.spec && find(S.spec);
      if (sw && sw.category === 'weapon' && canUse(B.comps, sw)) list[0] = sw.name;
      else if (!okW(w0)) { const alt = known().map(find).find(it => okW(it) && it.category === 'weapon') || known().map(find).find(okW); if (alt) list[0] = alt.name; }
      list.forEach(e => { const nm = Array.isArray(e) ? e[0] : e, n = Array.isArray(e) ? e[1] : 1, it = find(nm); if (!it || !canUse(B.comps, it)) return;
        for (let i = 0; i < n; i++) if (spent() + (+it.cost || 0) <= B.gold + 1e-9) S.cart.push(it); });
      draw();
    };
  }
  // typing a name redraws the footer and side card only, so the field keeps its caret
  function drawKeepName() { const B = build(), n = slots(B.comps) - used(), bk = S.book, sl = bk ? bk.picks - bk.chosen.length : 0; $('cc-next').disabled = !(S.name.trim() && S.align && !n && !sl); if (!S.name.trim()) $('cc-hint').textContent = 'Give the character a name.'; else if ($('cc-hint').textContent === 'Give the character a name.') $('cc-hint').textContent = ''; }

  function finish() {
    if(!directoryType&&ADNDWhere.camp()&&creatorUid!==(typeof GCCAuth==='undefined'?null:GCCAuth.getUser()?.uid||null)){
      toast('Your account changed. Restore the original sign-in before saving.');return;
    }
    const B = build(); if (!B) return;
    if(used()!==slots(B.comps)||S.profs.some(n=>innate().includes(n)||!weaponsFor(B.comps).includes(n))||
       new Set(S.profs).size!==S.profs.length||(S.spec&&!known().includes(S.spec))){
      S.step=2;draw();toast('Review your weapon choices before finishing.');return;
    }
    const st = B.stats, sv = saves(B.comps);
    let hw = null; try { hw = CG().validateAndBuild(S.race, B.comps, base(), S.sex, undefined, { age: B.age }); } catch (e) {}
    const c = { _id: GCC.genId ? GCC.genId('add') : 'add_' + Date.now(), _system: 'add1e', characterName: S.name.trim(), race: S.race, characterClass: B.comps.map(title).join('/'), level: B.comps.map(() => '1').join('/'),
      age: B.age, sex: S.sex === 'female' ? 'F' : 'M', alignment: S.align, moveBase: CG().baseMoveInches(S.race, B.comps) + '"', hpMax: B.hp, hpCurrent: B.hp, strPct: B.pct > 0 ? B.pct : '',
      proficienciesSet:true, wpReserved:0, proficiencies: S.profs.slice(), profNumber: slots(B.comps), nonProfPenalty: penalty(B.comps), languages: langs(B), acBase: 10, acDexAdj: dexAC(st.dex), items: [], weapons: [] };
    AB.forEach(a => c[a] = st[a]);
    c.levelLog = [{ label: B.comps.map(k => title(k) + ' 1').join(', '), roll: 'Rolled at creation' + (B.comps.length > 1 ? ', combined total divided by ' + B.comps.length + ', rounded to nearest' : ''), hp: B.hp, when: 'Created' }];
    if (S.spec && CG().canSpecialise(B.comps)) { c.specWeapon = S.spec; if (S.specDbl) c.specDouble = true; }
    if (hw && hw.valid) { c.height = CG().formatHeight ? CG().formatHeight(hw.height) : hw.height; c.weight = hw.weight; }
    ['savePPD', 'savePP', 'saveRSW', 'saveBW', 'saveSpell'].forEach((f, i) => { if (sv[i] !== '—') c[f] = sv[i]; });
    try { const u = typeof GCCAuth !== 'undefined' && GCCAuth.getUser && GCCAuth.getUser(); if (u && u.uid) c.ownerUid = u.uid; } catch (e) {}
    try { const cp = typeof ADNDWhere !== 'undefined' ? ADNDWhere.camp() : null; if (cp) c._born = { camp: cp, at: Date.now() }; } catch (e) {}
    setPurse(c, ADNDPurse.normalize({ gp: B.gold }));
    if (spent() > 0) setPurse(c, ADNDPurse.deductGP(ADNDPurse.normalize({ gp: B.gold }), spent()).purse);
    S.cart.forEach(it => grantItem(c, it));
    if (typeof stowAll === 'function') { stowAll(c); c._stowed = 1; }
    recalcAC(c);
    const bk = S.book && bookFor(B.comps);
    if (bk) { c.spells = bk.rolled.concat(bk.forced ? [bk.forced] : [], bk.chosen).map(n => ({ name: n, level: 1, qty: 0, cast: 0, memorized: false, cls: bk.cls })); c._bookInit = true; c.canPrepare = true; }
    if(directoryType){
      const cp=ADNDWhere.camp();
      if(directoryType==='npc'&&(!isGM()||(cp&&!CAMP_GM))){
        toast('GM approval is required to create an NPC. Check your campaign login.');return;
      }
      const options=draft();
      if(draftKey&&!options){toast('Creation request expired or login changed. Reopen it from Actors.');return}
      if(options?.party&&(!CAMP_GM||!isGM())){toast('Sign in as campaign GM to add a PC to the party.');return}
      c.actorType=directoryType;
      saveChar(c);
      if(!allChars().some(x=>x._id===c._id)){toast('Actor could not be saved. Check browser storage.');return}
      if(cp&&CAMP_GM)addToCampaign(c._id,directoryType,directoryType==='pc'&&!!options?.party);
      if(options){
        localStorage.removeItem(draftKey);
        try{
          const id=GCCActors.uid('actor',c._id);
          if(options.folder){
            const data=JSON.parse(localStorage.getItem(options.scope)||'null');
            if(data?.folders?.some(f=>f.id===options.folder)){
              data.places[id]=options.folder;localStorage.setItem(options.scope,JSON.stringify(data));
            }
          }
          const event='gcc-created-'+draftKey;
          localStorage.setItem(event,JSON.stringify({...options,id}));localStorage.removeItem(event);
        }catch{toast('Character saved. Check folder placement in Actors.')}
      }
      S=null;directoryType=null;
      history.replaceState(null,'',ADNDWhere.link('adnd-game.html',''));
      show('lobby');renderLobby();
      toast(c.characterName+' saved. '+(cp&&!inCampaign(c)?'Request campaign membership from the lobby.':'Return to the Actors tab.'));
      return;
    }
    saveChar(c);
    if (!allChars().some(x=>x._id===c._id)){toast('Could not save this character. Check browser storage.');return;}
    try { localStorage.setItem(ACTIVE_KEY, c._id); } catch (e) {}
    S = null;
    if (creatorUid&&ADNDWhere.camp()){afterCreate(c);return;}
    if (roster().some(x => String(x._id) === String(c._id))) { enterWorld(c._id); return; }
    if (typeof afterCreate === 'function') { afterCreate(c); return; }
    show('lobby'); renderLobby(); toast(c.characterName + ' is saved. The campaign\'s GM adds new characters to the campaign.');
  }
  function open() {
    if (!CG() || !E()) return;
    creatorUid=typeof GCCAuth==='undefined'?null:GCCAuth.getUser()?.uid||null;
    S = fresh(); roll(); if(directoryType)S.name=draft()?.name||''; show('create'); draw();
  }
  document.addEventListener('DOMContentLoaded', wire); if (document.readyState !== 'loading') wire();
  let wired = false;
  function wire() {
    if (wired || !$('cc-next')) return; wired = true;
    $('cc-next').onclick = () => { if (!S) return; if (S.step === 4) { finish(); return; } S.step++; draw(); };
    $('cc-back').onclick = () => { if (!S) return; if (S.step) { S.step--; draw(); return; } leave(); };
    $('cc-lobby').onclick = leave;
  }
  async function leave() {
    if (S && S.step > 0 && typeof GCCDialog !== 'undefined' && !(await GCCDialog.confirm('Leave character creation', 'This character has not been saved. Leave anyway?', { okText: 'Leave', danger: true }))) return;
    if(directoryType&&draft())localStorage.removeItem(draftKey);
    directoryType=null; S = null; show('lobby'); renderLobby();
  }
  const draftKey=new URLSearchParams(location.search).get('draft');
  function draft(){
    if(!/^gcc-create-\d+-\d+-\d+-\d+$/.test(draftKey))return null;
    const v=JSON.parse(localStorage.getItem(draftKey)||'null');
    if(!v||Date.now()-v.at>86400000)return null;
    const scope='gcc-directory:'+JSON.stringify([typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid||null,ADNDWhere.camp()]);
    return v.scope===scope?v:null;
  }
  let creatorUid=null;
  let directoryType=new URLSearchParams(location.search).get('createActor');
  G.ADNDCreate = { open };
  if(['pc','npc'].includes(directoryType))window.addEventListener('load',()=>open(),{once:true});
  else directoryType=null;
})();
