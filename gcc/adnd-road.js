// adnd-road.js v0.5.4
// Carry a visible mark into a chosen fight, retaining reaction, surprise and peaceful confirmation.
// v0.5.3: brigands, pirates and juju zombies (neutral with an evil tendency in brackets) count as evil (GM ruling).
// v0.5.2: OSRIC monsters carry the spell tags the hand-built ones have (align, person, undead, mindless) plus construct and
//         elemental, so charm person, sleep, protection from evil, command and turning undead treat them by the book.
// v0.5.1: a Dexterity penalty to surprise only lengthens surprise your side already has (GM ruling, OSRIC 1.6.1.1).
// v0.5.0: a rest taken here is a camp in the wilds and gets a camp's encounter checks (OSRIC GMG 2.4.1.3: two by day,
//         one at night), from the rolls the map sent along (P.camp); an encounter ends the rest at its hour and is
//         staged in place of this one, with the party in camp.
// v0.4.0: after a meeting the place stays yours (GM, Dec 2026): no card of choices over the scene — search, tend the
//         wounded, cast, rest or walk about as you like, and press Leave this place when you are ready; only then are
//         you asked whether to go on, stop here or turn back.
// v0.3.5: the fight is told the side's surprise roll as well as yours after Dexterity, so each companion counts his own.
// v0.3.4: statBlock(osricId) — the game's stat block for an OSRIC bestiary entry, for random dungeons (adnd-dungeon.js).
// v0.3.3: on a road (patrolled country) a war band of 10+ dice is cut to a tenth of the dice (20d10 → 2d10).
// v0.3.2: fights the OSRIC stat block the world map rolled (osricId from the ch. 9 tables), not a name search.
// v0.3.1: time spent at the site is what this page adds to the clock, not the clock's difference (a party's later
//         date arriving mid-fight was counted as hours spent).
// v0.3.0: after the fight — Continue the journey, Make camp here (the game's Rest window: healing, spells back after a
//         night), Stop the journey here, or Turn back; the time spent here goes back with the choice.
// v0.2.0: parley by OSRIC PG Table 1.6.2.8a with the Charisma reaction modifier (Table 1.1.7a); number encountered from the
//         encounter table when it gives one, else OSRIC's No. Encountered.
// Road and wilderness encounters for adnd-game.html. The world map (greyhawk-map.html) stages a rolled encounter in
// localStorage 'gcc-road-encounter' and opens adnd-game.html?enter=1&road=1; this file builds a battlefield from the
// hex's terrain, puts the monsters at the encounter distance, and offers the player Fight / Parley / Flee.
// The outcome goes back in 'gcc-road-result' and the world map carries on (or ends) the journey.
// Rules: monster statistics OSRIC 3.0 GMG ch. 10 (adnd-bestiary.js, number from "No. Encountered", "Lair Chance");
// surprise and encounter distance as the game's fights (OSRIC); pursuit and evasion: DMG "Pursuit and Evasion of
// Pursuit" (GM rulings, Dec 2026: average intelligence and up pursue 50% of the time; a semi-intelligent or lesser
// monster pursues 80%; low intelligence by numbers 20/40/80%). Loaded before the game's own script; every function
// here runs after the game has booted, so it can use the game's globals.
(function () {
  'use strict';
  // The first page may be a lobby without a pc query. Pin the encounter
  // to its actual owner, even when the user changed PCs in this document.
  const travelKey=(base,id)=>id?ADNDWhere.scoped(base,id):base;
  const owner=()=>GCCSession.active()||ADNDWhere.pc;
  const key=(id=owner())=>travelKey('gcc-road-encounter',id);
  const resultKey=(id=owner())=>travelKey('gcc-road-result',id);
  const COLS = 100, ROWS = 70, SQ = 16;
  function load(id=owner()){
    try{return JSON.parse(GHSave.getItem(key(id))||'null')}catch{return null}
  }
  function store(p){
    try{
      const raw=JSON.stringify(p);
      GHSave.setItem(key(),raw);
      return GHSave.getItem(key())===raw;
    }catch{return false}
  }
  let leaving=false;
  async function commitResult(P,result){
    const id=owner(),raw=JSON.stringify({...result,rootId:P.rootId,encounterId:P.encounterId,stagedAt:P.stagedAt,char:id});
    const current=load(id);
    if(!current||current.stagedAt!==P.stagedAt||current.encounterId!==P.encounterId)throw Error('Encounter changed. Reload before leaving.');
    GHSave.setItem(resultKey(id),raw);
    await GHSave.flush();
    if(owner()!==id||GHSave.warning()||GHSave.getItem(resultKey(id))!==raw||load(id)?.stagedAt!==P.stagedAt)throw Error('Result not saved. Check Storage & Sync and retry.');
    GHSave.removeItem(key(id));await GHSave.flush();
  }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const dice = (expr, r) => { const m = String(expr).match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/); if (!m) { const n = parseInt(expr, 10); return isNaN(n) ? null : n; }
    let t = 0; for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(r() * +m[2]); return t + (m[3] ? (m[3] === '-' ? -1 : 1) * +m[4] : 0); };

  // OSRIC GMG Table 2.1.4A, base XP and XP per hp by hit dice (used when a stat block gives a range or no figure)
  const XP_TABLE = [[0, 5, 1], [1, 10, 1], [2, 30, 1], [3, 50, 2], [4, 75, 3], [5, 110, 4], [6, 160, 6], [7, 225, 8], [8, 350, 10], [9, 600, 12], [10, 700, 13],
    [11, 900, 14], [12, 1200, 16], [13, 1500, 17], [14, 1800, 18], [15, 2100, 19], [16, 2400, 20], [17, 2700, 23], [18, 3000, 25], [19, 3500, 28], [20, 4000, 30], [21, 4500, 33]];
  const xpByTable = hd => { const r = XP_TABLE[Math.max(0, Math.min(21, hd))]; return [r[1], r[2]]; };

  const TERRAIN = {
    plains: { k: 'plains', label: 'open plains', evade: -50, grass: '#9aa060', trees: 0.01 }, clear: { k: 'plains', label: 'open country', evade: -50, grass: '#a3a56c', trees: 0.01 },
    desert: { k: 'desert', label: 'desert', evade: -50, grass: '#d8c08a', rocks: 0.01 }, barrens: { k: 'barrens', label: 'scrub and rough ground', evade: 10, grass: '#b59f72', rocks: 0.03, scrub: 0.08 },
    hills: { k: 'hills', label: 'hills', evade: 10, grass: '#a4a067', rocks: 0.02, hills: true }, swamp: { k: 'swamp', label: 'marsh', evade: 10, grass: '#7d8a5a', pools: 0.05 },
    forest: { k: 'forest', label: 'forest', evade: 30, grass: '#7f8f52', trees: 0.15 }, hardwood: { k: 'forest', label: 'forest', evade: 30, grass: '#7f8f52', trees: 0.15 },
    conifer: { k: 'forest', label: 'pine forest', evade: 30, grass: '#6f7f4c', trees: 0.16, pine: true }, jungle: { k: 'forest', label: 'jungle', evade: 30, grass: '#5f7a40', trees: 0.22 },
    forest_hills: { k: 'forest', label: 'wooded hills', evade: 30, grass: '#8a9258', trees: 0.12, hills: true }, mountains: { k: 'mountains', label: 'mountains', evade: 30, grass: '#9b8e76', rocks: 0.07, hills: true },
  };
  const terrainOf = t => TERRAIN[t] || TERRAIN.plains;

  // ── the monster ──
  // No inferred combat profile for a missing monster or a special attack.
  const damageExpr=x=>/^[1-9]\d*(?:d[1-9]\d*)?(?:\s*[+-]\s*\d+)?$/.test(x);
  function manualEntry(mm,name){
    const h=String(mm.hitDice??'').trim().match(/^(\d+)\s*(?:([+-])\s*(\d+))?$/);
    const ac=Number(mm.armorClass);
    if(!h||!+h[1]||!String(mm.armorClass??'').trim()||!Number.isFinite(ac))return null;
    const n=Number(mm.attacks),parts=String(mm.damage||'').split('/').map(x=>x.trim());
    const ok=Number.isInteger(n)&&n>0&&n<=100&&(parts.length===1||parts.length===n)&&parts.every(damageExpr);
    return {name:mm.name||name,ac,hd:{hitDice:+h[1],modifier:h[2]?(h[2]==='+'?'plus':'minus'):null,bonus:+h[3]||0},
      move:parseInt(mm.move,10),size:/^(S|small)$/i.test(mm.size)?'S':/^(L|large)$/i.test(mm.size)?'L':'M',
      attacks:ok?Array.from({length:n},(_,i)=>({name:'attack',dmg:parts[i]||parts[0]})):[],
      atkText:mm.damage,lair:parseInt(mm.lairProbability,10)||0,int:mm.intelligence,noEnc:mm.numberAppearing};
  }
  function applyTraits(M,e){
    for(const key of ['gmEffect','fearFire','disease','swim','treasureType','abilities','reference','powers','barghest','minimumWeapon','fireImmune','magicResistance','strength',
      'halfEdged','halfWeapon','silverWeapon','halfSilver','bluntOnly','coldImmune','halfCold',
      'lightningImmune','halfLightning','firePerDie','golemMagic','paralysis','turns','ghoulTouch','petrifies','drainStrength','ignoreProtection'])if(e[key]!=null&&M[key]==null)M[key]=e[key];
  }
  // Read pre-PT4 snapshots without rerolling HD, equipment or any saved values.
  function restoredStats(saved,entry){
    if(!entry||saved?.source!=='osric'||saved.book!==entry.name)return saved;
    const result={...saved};
    applyTraits(result,entry);
    if(saved.attacks?.length&&saved.attacks.length===entry.attacks?.length){
      result.attacks=saved.attacks.map((a,i)=>{
        const rule=entry.attacks[i];
        return rule.poison&&!a.poison&&rule.dmg===a.dmg?
          {...a,poison:rule.poison,poisonSave:rule.poisonSave||0}:a;
      });
    }
    return result;
  }
  function monsterFor(P, r=Math.random) {
    const B=window.ADNDBestiary,id=P.osricId||B?.find(P.monster||P.mm?.name||'');
    const book=P.template||(id&&B?.get(id==='rat-giant'?'rat-giant-sumatran':id)),name=book?.name||P.monster||P.mm?.name||id||'Unidentified encounter';
    const hasCore=e=>e&&Number.isFinite(e.ac)&&(e.hd?.hitDice>0||damageExpr(e.hp)||e.hdRange?.[0]>0);
    const e=hasCore(book)||P.template?book:(P.mm&&manualEntry(P.mm,name));
    if(!hasCore(e))
      return {name,book:name,source:'review',gmOnly:true,gmAttack:'Incomplete AC or hit dice. Resolve the encounter manually.',attacks:[]};
    const automatic=!e.gmAttack&&e.attacks?.length&&e.attacks.every(a=>a.byWeapon||damageExpr(a.dmg));
    let hd = e.hd ? Object.assign({}, e.hd) : { hitDice: 0, modifier: null, bonus: 0 };
    if (e.hdRange) hd = { hitDice: e.hdRange[0] + Math.floor(r() * (e.hdRange[1] - e.hdRange[0] + 1)), modifier: null, bonus: 0 };
    const xp = e.xp || (e.xpByHd && e.xpByHd[hd.hitDice]) || xpByTable(hd.hitDice + (hd.modifier === 'plus' ? 1 : 0));
    const M = { name: e.fearFire?'Giant rat (Sumatran)':shortName(e.name), book: e.name, page: e.page, ac: e.ac, hd, hp: e.hp, move: e.move || e.fly || e.swim || 0,
      attacks: automatic?e.attacks.map(a => ({name:a.name,dmg:a.byWeapon?'1d6':a.dmg,...(a.poison?{poison:a.poison,poisonSave:a.poisonSave||0}:{})})):[], xp, morale: e.morale != null ? e.morale : null,
      size: ({ H: 'L', G: 'L' })[e.size] || e.size || 'M', infravision: /infravision/i.test(e.senses || ''), loot: e.loot && Object.keys(e.loot).length ? e.loot : null,
      lairChance: e.lair || 0, int: e.int || '', noEnc: e.noEnc || '', source: e===book?'osric':'mm' };
    if(!automatic)M.gmAttack=e.gmAttack||e.atkText||'Attack requires adjudication';
    applyTraits(M,e);
    if (e===book) Object.assign(M, spellTags(P.template?.baseId||id||'', e));
    if(P.template){
      if(Array.isArray(e.creatureFamilies))M.creatureFamilies=e.creatureFamilies.slice();
      else if(e.baseId&&window.ADNDItemRules&&window.ADNDBestiary?.get(e.baseId)){
        M.creatureFamilies=window.ADNDItemRules.creatureFamilies(window.ADNDBestiary.get(e.baseId));
      }
      M.name=e.name;M.abilities=e.abilities||'';
      for(const k of ['person','mindless','construct','elemental'])if(e.tags?.[k]!=null)M[k]=e.tags[k];
      if(e.tags?.undead)M.undead=e.tags.undead==='None'?null:e.tags.undead;
      if(e.tags?.infra!=null)M.infravision=e.tags.infra;
      if(/^(?:[LCN][GEN]|N)$/i.test(e.align))M.align=e.align.toUpperCase();
    }
    return M;
  }
  // ── spell tags for an OSRIC bestiary entry (same fields as adnd-monsters.js TAGS) ──
  // align: the stat block's alignment as a code (LG … CE, N); a tendency in brackets is left out ("Neutral (chaotic evil)"
  // is N), and "Any evil" counts as evil. person: a character ancestry or a small or medium biped like one (PG charm person,
  // p. 202). undead: the turning row from the GMG's "Turned as Undead" line (poltergeist as wandering, type 1; crypt things
  // and skeleton warriors are not turned). mindless: oozes, slimes, jellies and moulds. construct and elemental: immune to
  // command (PG p. 128), as undead are.
  const PERSON = new Set(['bandit-brigand-archer', 'bandit-brigand-footman', 'bandit-brigand-light-cavalry', 'bandit-brigand-medium-cavalry',
    'berserker', 'buccaneer-pirate', 'caveman', 'dwarf', 'elf', 'gnome', 'goblin', 'halfling', 'hobgoblin', 'kobold', 'lizard-man',
    'merchant-archers', 'merchant-footmen', 'merchant-medium-cavalry', 'merchant-merchants-and-drovers', 'mounted-nomads', 'mystic-nomad',
    'orc', 'pilgrim', 'tribal-warriors', 'troglodyte', 'gnoll-kin-flind', 'grimlock', 'locathah', 'merman', 'triton',
    'sahuagin-baron', 'sahuagin-guard', 'sahuagin-hatchling', 'sahuagin-king', 'sahuagin-normal', 'sahuagin-priestess', 'sahuagin-prince',
    'sahuagin-warchief', 'brownie', 'dryad', 'nixie', 'pixie', 'sprite', 'leprechaun', 'satyr-faun']);
  const UNDEAD = { 'skeleton': 'skeleton', 'poltergeist': 'skeleton', 'zombie-zombie': 'zombie', 'ghoul': 'ghoul', 'shadow': 'shadow',
    'wight': 'wight', 'ghast': 'ghast', 'zombie-monster-zombie': 'ghast', 'wraith': 'wraith', 'coffer-corpse': 'wraith', 'mummy': 'mummy',
    'spectre': 'spectre', 'zombie-juju': 'spectre', 'vampire': 'vampire', 'ghost': 'ghost', 'lich': 'lich', 'banshee-groaning-spirit': 'fiend' };
  const MINDLESS = new Set(['gelatinous-cube', 'grey-ooze', 'mould-brown', 'mould-yellow', 'slime-green', 'stunjelly', 'yellowmusk-vine', 'yellowmusk-vine-zombie']);
  // A neutral entry with an evil tendency in brackets, as "Neutral (chaotic
  // evil)" for brigands and pirates or "Neutral (evil)" for juju zombies,
  // counts as evil (GM's ruling).
  function alignCode(t) {
    const tend = String(t || '').toLowerCase().match(/^\s*neutral\s*\(\s*(?:(lawful|chaotic|neutral)\s+)?evil\s*\)/);
    if (tend) return (tend[1] ? tend[1][0].toUpperCase() : 'N') + 'E';
    const s = String(t || '').replace(/\([^)]*\)/g, ' ').toLowerCase();
    if (/\bany evil\b/.test(s)) return 'E';
    const m = s.match(/\b(lawful|chaotic|neutral)\s+(good|evil|neutral)\b/);
    if (m) { const c = m[1][0].toUpperCase() + m[2][0].toUpperCase(); return c === 'NN' ? 'N' : c; }
    return /^\s*neutral\b/.test(s) ? 'N' : '';
  }
  function spellTags(id, e) {
    const t = {}, a = alignCode(e.align);
    if (a) t.align = a;
    if (PERSON.has(id)) t.person = true;
    if (UNDEAD[id]) t.undead = UNDEAD[id];
    if (MINDLESS.has(id)) t.mindless = true;
    if (/^golem-/.test(id)) t.construct = true;
    if (/^elemental-/.test(id)) t.elemental = true;
    return t;
  }
  function shortName(n) {
    let s = String(n).replace(/\s*\(.*$/, '');
    const m = s.match(/^(.*?),\s*(.*)$/);
    if (m) s = m[2] + ' ' + m[1];
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  }
  function plural(s, n) {
    if (n === 1) return s.toLowerCase();
    const w = s.toLowerCase();
    if (/(man)$/.test(w)) return w.replace(/man$/, 'men');
    if (/wolf$/.test(w)) return w.replace(/wolf$/, 'wolves');
    if (/[^aeiou]y$/.test(w)) return w.replace(/y$/, 'ies');
    if (/(s|x|ch|sh)$/.test(w)) return w + 'es';
    return w + 's';
  }
  function intScore(t) {
    const nums = (String(t).match(/\d+/g) || []).map(Number);
    if (nums.length) return Math.min(...nums);
    if (/non/i.test(t)) return 0; if (/animal/i.test(t)) return 1; if (/semi/i.test(t)) return 2; if (/low/i.test(t)) return 5; return 8;
  }

  // ── the battlefield ──
  function buildMap(P, M, r) {
    const T = terrainOf(P.terrain), blocked = new Uint8Array(COLS * ROWS), walls = [], deco = [];
    const sx = 32, sy = 35, road = P.hasRoad;
    const roadY = x => sy + 5 * Math.sin((x - sx) / 17 + P.phase);
    const nearRoad = (x, y) => road && Math.abs(y - roadY(x)) < 2.6;
    const keepClear = (x, y) => Math.hypot(x - sx, y - sy) < 4 || nearRoad(x, y);
    const put = (x, y) => { blocked[y * COLS + x] = 1; };
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
      if (keepClear(x + .5, y + .5)) continue;
      const v = r();
      if (T.trees && v < T.trees) { put(x, y); walls.push([x + .15, y + .15, x + .85, y + .85, 'wall'], [x + .85, y + .15, x + .15, y + .85, 'wall']); deco.push(['tree', x, y]); }
      else if (T.rocks && v < T.rocks) { put(x, y); walls.push([x + .2, y + .5, x + .8, y + .5, 'fence'], [x + .5, y + .2, x + .5, y + .8, 'fence']); deco.push(['rock', x, y]); }
      else if (T.scrub && v < T.scrub) deco.push(['scrub', x, y]);
    }
    if (T.pools) for (let i = 0; i < Math.round(COLS * ROWS * T.pools / 9); i++) {
      const cx = 3 + Math.floor(r() * (COLS - 6)), cy = 3 + Math.floor(r() * (ROWS - 6)), w = 2 + Math.floor(r() * 3), h = 1 + Math.floor(r() * 3);
      if (Math.hypot(cx - sx, cy - sy) < 7 || nearRoad(cx, cy)) continue;
      for (let y = cy; y < cy + h; y++) for (let x = cx; x < cx + w; x++) put(x, y);
      walls.push([cx, cy, cx + w, cy, 'fence'], [cx + w, cy, cx + w, cy + h, 'fence'], [cx + w, cy + h, cx, cy + h, 'fence'], [cx, cy + h, cx, cy, 'fence']);
      deco.push(['pool', cx, cy, w, h]);
    }
    walls.push([0, 0, COLS, 0, 'wall'], [COLS, 0, COLS, ROWS, 'wall'], [COLS, ROWS, 0, ROWS, 'wall'], [0, ROWS, 0, 0, 'wall']);
    return { T, blocked, walls, deco, start: { x: sx + .5, y: sy + .5 }, roadY: road ? roadY : null };
  }
  function paint(map, P, r) {
    const cv = document.createElement('canvas'); cv.width = COLS * SQ; cv.height = ROWS * SQ;
    const c = cv.getContext('2d'), T = map.T;
    c.fillStyle = T.grass; c.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < 260; i++) { c.globalAlpha = .09; c.fillStyle = r() < .5 ? '#000' : '#fff';
      c.beginPath(); c.ellipse(r() * cv.width, r() * cv.height, 20 + r() * 70, 10 + r() * 34, r() * 3, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    if (T.hills) for (let i = 0; i < 18; i++) { const x = r() * cv.width, y = r() * cv.height, w = 120 + r() * 220;
      for (let k = 4; k > 0; k--) { c.strokeStyle = 'rgba(70,52,28,.22)'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, w * k / 4, w * k / 8, .2, 0, 7); c.stroke(); } }
    if (map.roadY) {
      c.lineCap = 'round';
      [[3.4 * SQ, '#9c8458'], [2.6 * SQ, '#c2a979']].forEach(([w, col]) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath();
        for (let x = -1; x <= COLS + 1; x += .5) { const y = map.roadY(x); x < 0 ? c.moveTo(x * SQ, y * SQ) : c.lineTo(x * SQ, y * SQ); } c.stroke(); });
      c.setLineDash([3, 14]); c.strokeStyle = '#a88e60'; c.lineWidth = 2; c.beginPath();
      for (let x = -1; x <= COLS + 1; x += .5) { const y = map.roadY(x); x < 0 ? c.moveTo(x * SQ, y * SQ) : c.lineTo(x * SQ, y * SQ); } c.stroke(); c.setLineDash([]);
    }
    map.deco.filter(d => d[0] === 'pool').forEach(([, x, y, w, h]) => { c.fillStyle = '#4f6f6a'; c.strokeStyle = '#3a514b'; c.lineWidth = 2;
      c.beginPath(); c.ellipse((x + w / 2) * SQ, (y + h / 2) * SQ, w * SQ / 2 + 3, h * SQ / 2 + 3, 0, 0, 7); c.fill(); c.stroke(); });
    map.deco.filter(d => d[0] === 'scrub').forEach(([, x, y]) => { c.fillStyle = '#7a7a48'; c.beginPath(); c.ellipse((x + .5) * SQ, (y + .5) * SQ, SQ * .45, SQ * .3, 0, 0, 7); c.fill(); });
    map.deco.filter(d => d[0] === 'rock').forEach(([, x, y]) => { c.fillStyle = '#8c8578'; c.strokeStyle = '#4e463b'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo((x + .15) * SQ, (y + .8) * SQ); c.lineTo((x + .35) * SQ, (y + .2) * SQ); c.lineTo((x + .8) * SQ, (y + .3) * SQ); c.lineTo((x + .9) * SQ, (y + .85) * SQ); c.closePath(); c.fill(); c.stroke(); });
    if (P.lair && P.lairAt) { const [hx, hy] = P.lairAt; c.fillStyle = 'rgba(40,28,16,.55)'; c.beginPath(); c.ellipse(hx * SQ, hy * SQ, SQ * 3.2, SQ * 2.2, 0, 0, 7); c.fill();
      c.fillStyle = '#5c4630'; [[-1.4, -.6], [1.2, -.9], [.2, 1]].forEach(([dx, dy]) => { c.beginPath(); c.moveTo((hx + dx - .9) * SQ, (hy + dy + .6) * SQ); c.lineTo((hx + dx) * SQ, (hy + dy - .9) * SQ); c.lineTo((hx + dx + .9) * SQ, (hy + dy + .6) * SQ); c.closePath(); c.fill(); });
      c.fillStyle = '#d87a2a'; c.beginPath(); c.arc(hx * SQ, (hy - .1) * SQ, SQ * .3, 0, 7); c.fill(); }
    map.deco.filter(d => d[0] === 'tree').forEach(([, x, y]) => {
      const X = (x + .5) * SQ, Y = (y + .5) * SQ, R = SQ * (.7 + r() * .3);
      c.fillStyle = 'rgba(30,40,20,.45)'; c.beginPath(); c.arc(X + 3, Y + 4, R, 0, 7); c.fill();
      if (T.pine) { c.fillStyle = '#3f5a33'; c.strokeStyle = '#2a3d22'; c.beginPath(); c.moveTo(X, Y - R * 1.2); c.lineTo(X + R, Y + R * .7); c.lineTo(X - R, Y + R * .7); c.closePath(); c.fill(); c.stroke(); }
      else { c.fillStyle = '#4f6b34'; c.strokeStyle = '#2f4320'; c.lineWidth = 1.2; c.beginPath(); c.arc(X, Y, R, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#6a8a45'; c.beginPath(); c.arc(X - R * .3, Y - R * .3, R * .45, 0, 7); c.fill(); } });
    return cv.toDataURL('image/png');
  }

  // ── staging the scene in the game ──
  function placeGroup(map, n, want, r) {
    const st = map.start, open = (x, y) => x > 1 && y > 1 && x < COLS - 2 && y < ROWS - 2 && !map.blocked[Math.floor(y) * COLS + Math.floor(x)];
    let best = null;
    for (let tries = 0; tries < 200 && !best; tries++) {
      const a = (map.roadY ? (r() < .7 ? 0 : Math.PI) : r() * Math.PI * 2) + (r() - .5) * .9;
      const x = st.x + Math.cos(a) * want, y = st.y + Math.sin(a) * want;
      if (open(x, y)) best = [x, y];
    }
    if (!best) best = [Math.min(COLS - 3, st.x + want), st.y];
    const pos = [], taken = new Set();
    for (let ring = 0; pos.length < n && ring < 30; ring++) for (let dy = -ring; dy <= ring && pos.length < n; dy++) for (let dx = -ring; dx <= ring && pos.length < n; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
      const x = Math.floor(best[0]) + dx * 1, y = Math.floor(best[1]) + dy * 1, k = x + ',' + y;
      if (taken.has(k) || !open(x + .5, y + .5)) continue; taken.add(k); pos.push([x + .5, y + .5]);
    }
    return { at: best, pos };
  }

  function patrolled(f) { const m = /^(\d+)d(\d+)(.*)$/.exec(String(f).replace(/\s+/g, '')); if (!m || +m[1] < 10) return null; return Math.max(1, Math.round(+m[1] / 10)) + 'd' + m[2] + m[3]; }

  async function begin(id,live=false) {
    const P=load(id), c=(live||personalLeader===id)&&String(CUR?._id)===String(id)?CUR:playable().find(x=>String(x._id)===String(id));
    if (!P || !c || isDead(c) || (live && personalLeader!==id && !playable().some(x=>String(x._id)===String(id)))) return false; // Authentication or roster sync may still be pending.
    CUR = c; show('world'); if(!live)loadRet();
    try { localStorage.setItem(ACTIVE_KEY, c._id); } catch (e) {}
    history.replaceState(null, '', location.href);
    CB = null;
    const r = rng(P.stagedAt % 2147483647);
    const ph = r(); if (P.phase == null) P.phase = ph * 6;
    const M = monsterFor(P, r);
    if(M.gmOnly){
      window.ROAD={P,M,spend(){}};
      const el=card('<div class="rc-h">GM resolution · '+ESC(M.name)+' × '+ESC(String(P.number??'?'))+'</div>'+
        '<p>'+ESC(M.gmAttack)+'</p><button class="rc-b">After GM resolution · return to map</button>');
      el.querySelector('button').onclick=()=>{P.done='resolved';leave(P.done,'stop');};
      return true;
    }
    const map = buildMap(P, M, r);
    if (!P.started) {
      // Old saves without a map roll still need the original generation path.
      if(P.encounterId && P.surprise && P.distance){
        const {partyRoll:rp,monsterRoll:rf,partySurprised,monsterSurprised}=P.surprise;
        const pcBase=partySurprised?rp:0, dx=dexProf().reactionAdjustment||0;
        P.sur={pc:pcBase?Math.max(0,pcBase-dx):0,foe:monsterSurprised?rf:0,rp,rf,pcBase};
        const {roll,close,yards}=P.distance;
        P.dist={roll,close,yd:yards,squares:yards*3/5};
        P.numberFrom=(P.countRule||'encounter')+' ('+(P.numberFormula||P.number)+')';
      }else{
        // how many: the encounter table's own number when it gives one (the DMG outdoor tables do); otherwise OSRIC's
        // "No. Encountered", which is meant for wilderness areas the GM hasn't given a table of their own (GMG 2.10.1)
        const fromTable = P.numberSource === 'table' && P.number > 0;
        const nm = (M.noEnc.match(/\d+d\d+(?:\s*[+-]\s*\d+)?|^\d+$/) || [])[0];
        // On a road the country is patrolled (GM ruling, Dec 2026): a war band's No. Encountered (10 dice or more) is cut
        // to a tenth of the dice — 20d10 gnolls become 2d10 — so the road meets a wandering group, not the whole tribe.
        const road = !fromTable && P.hasRoad && nm ? patrolled(nm) : null;
        P.number = Math.max(1, fromTable ? P.number : (road && dice(road, Math.random)) || (nm && dice(nm, Math.random)) || P.number || 1);
        P.numberFrom = fromTable ? 'the encounter table (' + (P.numberFormula || P.number) + ')' : road ? 'No. Encountered (' + M.noEnc + '), patrolled road (' + road + ')' : nm ? 'No. Encountered (' + M.noEnc + ')' : 'the encounter table';
        P.lair = M.lairChance > 0 && d(100) <= M.lairChance;
        if (P.lair && !fromTable) { const inLair = M.noEnc.match(/\((\d+d\d+)[^)]*in lair\)/); if (inLair) P.number = dice(inLair[1], Math.random) || P.number; }
        const sf = 2, rp = d(6), rf = d(6), dx = dexProf().reactionAdjustment || 0;
        const pcBase = rp <= sf ? rp : 0, foeBase = rf <= 2 ? rf : 0;
        P.sur = { pc: pcBase ? Math.max(0, pcBase - dx) : 0, foe: foeBase, rp, rf, pcBase };
        const close = !!(pcBase || foeBase), roll = close ? d(3) : d(4) + 4;
        P.dist = { roll, close, yd: roll * 10, squares: roll * 10 * 3 / 5 };
      }
      P.started = true;
      if(Number.isFinite(P.atAbs)&&P.atAbs>absMin(getClock(c)))saveClock(c,fromAbs(P.atAbs));
      P.startAbs = absMin(getClock(c));
      ['gcc-foes-road-', 'gcc-loot-road-', 'gcc-met-road-'].forEach(k => localStorage.removeItem(k + c._id));
      if(!store(P))throw Error('Could not save the encounter start.');
    }
    // Save before presenting choices. Reopening a pending encounter must not
    // reroll its intentions or disturb the seeded battlefield generator.
    if (!P.done && !P.reaction) {
      P.reaction = disposition(P, M);
      if (!store(P)) throw Error('Could not save encounter reaction.');
    }
    const grpPos = placeGroup(map, P.number, P.dist.squares, r);
    if (P.lair) { const dx = grpPos.at[0] - map.start.x, dy = grpPos.at[1] - map.start.y, L = Math.hypot(dx, dy) || 1;
      P.lairAt = [Math.min(COLS - 4, Math.max(4, grpPos.at[0] + dx / L * 9)), Math.min(ROWS - 4, Math.max(4, grpPos.at[1] + dy / L * 9))]; }
    const img = paint(map, P, r);
    ADNDMonsters.register('road-foe', M);
    SCENES.road = { name: P.place || 'The road', file: null, encounters: '(road)', start: map.start, lobbyPx: 8 };
    RAW.road = { roadIdentity:{encounterId:P.encounterId,stagedAt:P.stagedAt}, cols: COLS, rows: ROWS, ftPerSquare: 5, walls: map.walls, doors: [], lights: [], image: img, rooms: null, roofs: null };
    RAW.road.generatedEncounters = { scene: 'road', groups: [{ id: 'road', name: cap(plural(M.name, 2)), level: null, aggro: -1, leash: 200, outdoors: true, lair: !!P.lair,
      hoard: P.lair ? { x: P.lairAt[0], y: P.lairAt[1], name: 'Their camp', found: 'You search the camp the ' + plural(M.name, 2) + ' kept, and find where they hid their treasure.' } : null,
      intro: 'The ' + plural(M.name, P.number) + ' come at you!', members: grpPos.pos.map(([x, y]) => ({ type: 'road-foe', x, y })) }] };
    if(!await loadScene('road'))return false; buildSegs();
    tok.x = cc(ci(map.start.x)); tok.y = cc(ci(map.start.y)); follow = true; lastBldg = null; placeParty(); cam.z = .32;
    if (!P.done) { follow = false; cam.x = (map.start.x + grpPos.at[0]) / 2; cam.y = (map.start.y + grpPos.at[1]) / 2; }
    $('hint').textContent = 'Click the ground to walk · scroll to zoom · right-drag to look around';
    const saved = lj('gcc-feed-' + c._id); FEED.local = saved && saved.local || []; FEED.log = saved && saved.log || []; FEED.party = [];
    $('leave-btn').textContent = 'Continue the journey';
    resize(); hud(); renderFeed();
    // Time spent here counts only what this page adds to the clock (fight rounds, searching, camp) — not a jump to the
    // party's later date, which would push the journey on by days.
    window.ROAD = { P, M, map, spend(m) { if (!(m > 0)) return; P.spent = (+P.spent || 0) + m; store(P); } };
    if (resumeRescue()) return true;
    if (P.done) { nar(P.doneText || 'The way is clear.'); free(P.done); return true; }
    if (CombatSave.restore()) { card(''); return true; }
    if (FOES.length && FOES.every(f => !fighting(f))) { finish('won'); return true; }
    meet();
    return true;
  }

  // ── the meeting ──
  function light() { const h = getClock(CUR).min / 60; return h >= 7 && h < 17 ? ['full daylight', -30] : (h >= 5 && h < 7) || (h >= 17 && h < 19) ? ['twilight', -10] : ['starlight', 20]; }
  function speeds() {
    const { M } = window.ROAD;
    const mine = Math.min(moveRate() * 10, ...party().filter(m => aHp(m) > 0).map(m => aStat(m).move));
    return { mine, theirs: M.move ?? 90 };
  }
  function evadeChance() {
    const { P, M, map } = window.ROAD, s = speeds(), lt = light(), us = 1 + party().filter(m => aHp(m) > 0).length, them = FOES.filter(fighting).length;
    const parts = [['base', 80]];
    parts.push(s.mine > s.theirs ? ['you are faster', 10] : s.mine === s.theirs ? ['equal speed', 0] : ['they are faster', -20]);
    parts.push([map.T.label, map.T.evade]);
    parts.push(us < 6 ? ['your party under 6', 10] : us <= 11 ? ['your party 6–11', 0] : us <= 50 ? ['your party 12–50', -20] : ['your party over 50', -50]);
    parts.push(them < 12 ? ['they number under 12', -20] : them <= 24 ? ['they number 12–24', 0] : ['they number over 24', 10]);
    parts.push([lt[0], lt[1]]);
    return { chance: parts.reduce((t, p) => t + p[1], 0), parts };
  }
  function pursueChance() {
    const { M } = window.ROAD, i = intScore(M.int), us = 1 + party().filter(m => aHp(m) > 0).length, them = FOES.filter(fighting).length;
    if (i >= 8) return { chance: 50, why: 'they are intelligent (GM ruling: 50%)' };
    if (i >= 5) { const c = them < us ? 20 : them <= us * 1.5 ? 40 : them >= us * 3 ? 100 : 80; return { chance: c, why: 'low intelligence; ' + (c === 20 ? 'you outnumber them' : c === 40 ? 'about even numbers' : c === 100 ? 'they far outnumber you' : 'they outnumber you') }; }
    return { chance: 80, why: 'they are hungry beasts (semi-intelligent or less)' };
  }
  // Same percentile bands as parley (PG 1.6.2.8a). The behaviour and
  // circumstance adjustments below are campaign rulings.
  const band = score => window.ADNDChargen.reactionBand(score);
  function disposition(P,M) {
    const name=[P.osricId,P.monster,M.name].join(' ');
    const fixed=M.mindless||M.construct||/\b(skeletons?|zombies?)\b/i.test(name);
    const civilian=!fixed&&/\b(pilgrims?|merchants?|drovers?|caravans?)\b/i.test(name);
    const raider=/\b(bandits?|brigands?|pirates?|buccaneers?)\b/i.test(name);
    const mod=civilian?25:raider||M.undead?-25:P.lair?-15:0;
    const roll=fixed?null:d(100);
    const score=fixed?1:Math.min(100,Math.max(civilian?46:1,roll+mod));
    return {roll,mod,score,label:band(score),civilian,hostile:score<=25,
      peaceful:score>=46,talk:!fixed&&(civilian||intScore(M.int)>=5),
      reason:fixed?'implacable':civilian?'peaceful travellers':raider?'raiders':M.undead?'undead':P.lair?'defending lair':''};
  }
  const canParley = () => window.ROAD.P.reaction.talk;
  const fmt = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n) + '%';

  function card(html) {
    let el = $('road-card');
    if (!el) { el = document.createElement('div'); el.id = 'road-card'; $('vp').appendChild(el); }
    el.innerHTML = html; el.style.display = html ? 'flex' : 'none';
    $('hint').style.display = html ? 'none' : '';
    return el;
  }
  function meet() {
    const { P, M, map } = window.ROAD, n = FOES.filter(fighting).length, who = n + ' ' + plural(M.name, n);
    const yd = P.dist.yd;
    if(P.contact){ENC.groups[0].intro='You break off talks and attack.';present();return;}
    if(P.watch!==undefined)nar(P.watch?P.watch+' is on watch when the camp is disturbed.':'The camp is unguarded.');
    const reaction=P.reaction, surprised=P.sur.pc&&!P.sur.foe;
    const unseen=P.sur.foe&&!P.sur.pc;
    if (!unseen) sys('Reaction: '+(reaction.roll?'d100 <b>'+reaction.roll+'</b>'+
      (reaction.mod?' '+fmt(reaction.mod)+' '+reaction.reason:'')+
      (reaction.civilian?' (minimum neutral)':''):'implacable')+' — '+reaction.label+'.');
    if (surprised && reaction.hostile) {
      sys('Surprise: you d6 <b>' + P.sur.rp + '</b> · them d6 <b>' + P.sur.rf + '</b>. You are surprised for ' + P.sur.pcBase + ' segment' + (P.sur.pcBase > 1 ? 's' : '') + '.');
      nar((P.inCamp ? 'Your camp is surprised! ' : 'Ambush! ') + cap(who) + ' burst out at you, about ' + yd + ' yards off.');
      card(''); fight(); return;
    }
    const peaceful=!unseen&&reaction.peaceful;
    const behaviour=unseen?'':peaceful?(reaction.talk&&reaction.score>55?' They offer a greeting.':' They leave room for you to pass.'):
      reaction.hostile?' They threaten you.':' They watch you warily.';
    if(!reaction.hostile) ENC.groups[0].intro='You engage the '+plural(M.name,n)+'.';
    const lede = (P.inCamp ? 'Something comes on your camp. ' : '') + (unseen ? cap(who) + ', about ' + yd + ' yards off. They have not noticed you.' : cap(who) + (P.inCamp ? '' : ' ahead') + ', about ' + yd + ' yards off. They have seen you.');
    nar(lede+behaviour);
    sys('Surprise: you d6 <b>' + P.sur.rp + '</b> · them d6 <b>' + P.sur.rf + '</b>. ' + (unseen ? 'They are surprised for ' + P.sur.foe + ' segment' + (P.sur.foe > 1 ? 's' : '') + '.' : P.sur.foe && P.sur.pc ? 'Both sides are surprised.' : surprised?'They notice you first.':'Neither side is surprised.') +
      ' Number from ' + ESC(P.numberFrom || 'the table') + '.' + ' Distance ' + (P.dist.close ? '1d3' : '1d4+4') + ' → ' + P.dist.roll + ' × 10 yd.' + (P.lair ? ' They are at their lair.' : M.lairChance ? ' They are away from their lair.' : ''));
    if (M.source === 'mm') sys(ESC(M.book) + ': fought with Monster Manual figures; it carries no OSRIC loot.');
    present();
  }
  function action(key,label,hint='',primary=false){
    return '<button type="button" class="rc-b'+(primary?' rc-gold':'')+'" data-rc="'+key+'">'+
      ESC(label)+(hint?'<small>'+ESC(hint)+'</small>':'')+'</button>';
  }
  function greeting(P,M){
    if(P.reaction.hostile)return '“Speak quickly. Why should we let you through?”';
    if(!P.reaction.peaceful)return '“Keep your distance. What do you want?”';
    if(/pilgrim/i.test(M.name))return '“Peace, traveller. We are bound for a shrine. May your road be safe.”';
    if(/merchant|caravan|drover/i.test(M.name))return '“Mind the pack animals, friend. There is room to pass.”';
    return '“We mean you no harm. How goes your journey?”';
  }
  // Drawing a card never spends time, repeats narration or rolls dice.
  function present(view='main'){
    const {P,M,map}=window.ROAD, r=P.reaction, unseen=P.sur.foe&&!P.sur.pc;
    const n=FOES.filter(fighting).length, who=n+' '+plural(M.name,n);
    const safe=!unseen&&r.peaceful, talking=P.contact&&view==='main';
    const where=P.inCamp?'At camp':map.roadY?'On the road':'In the wilds';
    const head='<div class="rc-h"><span class="sc">'+where+' · '+ESC(map.T.label)+'</span><span>'+light()[0]+'</span></div>'+
      '<div class="rc-t"><b>'+ESC(cap(who))+'</b> · '+P.dist.yd+' yd · '+(unseen?'Unaware':r.label)+'</div>';
    const back=action('back-meet','Back');
    let line,buttons;
    if(view==='attack'){
      line='They are allowing you to pass. Attacking will start combat.';
      buttons=back+action('attack-now','Attack anyway');
    }else if(view==='observe'){
      const speed=speeds(), ev=evadeChance();
      line=(unseen?'They have not spotted you. ':P.lair?'You are at their lair. ':'They can see you. ')+
        (speed.mine>speed.theirs?'Your party is faster.':speed.mine===speed.theirs?'Your speeds are equal.':'They are faster than your party.')+
        (unseen?' You can slip away unnoticed.':safe?' They will let you pass.':
          ' Pursuit '+pursueChance().chance+'% · Evasion if pursued '+Math.max(0,Math.min(100,ev.chance))+'%.');
      buttons=back;
    }else if(talking){
      line=greeting(P,M);
      buttons=action('parley','Ask to pass',safe?'part peacefully':'refusal can lead to combat',true)+
        (safe?action('news','Ask about travel','then part peacefully'):action('yield','Give way','+15 reaction · 30 min if accepted'))+
        action('options','Other actions','both sides aware');
    }else{
      line=unseen?'They have not noticed you. Speaking will reveal your position.':
        safe?'They leave you room to pass.':r.hostile?'They threaten you.':'They watch you warily.';
      buttons=(unseen?action('slip','Slip away','unnoticed',true):safe?action('pass','Pass peacefully','no pursuit',true):action('flee','Flee',pursueChance().chance+'% pursuit · '+odds()+'% evasion'))+
        (r.talk?action('speak','Speak','Charisma '+fmt(chaReaction()),!safe&&!unseen):'')+
        action('observe','Observe','compare pace')+action('fight','Fight',unseen?'use surprise':'attack');
    }
    const el=card(head+'<div class="rc-speech">'+ESC(line)+'</div><div class="rc-row">'+buttons+'</div>');
    el.querySelectorAll('[data-rc]').forEach(b=>b.onclick=()=>{
      if(!b.isConnected||CB||P.done||window.ROAD?.P!==P)return;
      choose(b.dataset.rc);
    });
  }
  function speak(){
    const {P,M}=window.ROAD;
    if(!canParley())return;
    if(!P.contact){
      const next={...P,contact:true,sur:{...P.sur,pc:0,pcBase:0,foe:0}};
      if(!store(next)){toast('Could not save the conversation. Try again.');return;}
      Object.assign(P,next);
      nar(M.name+' · '+greeting(P,M));
    }
    present();
  }
  function advice(){
    const {P,map,M}=window.ROAD;
    if(!P.contact||!P.reaction.peaceful)return;
    const min=getClock(CUR).min;
    const tip=min<420||min>=1020?'“Full daylight starts at 7 AM. Keep a watch if you camp.”':
      '“You have '+Math.floor((1020-min)/60)+' hours and '+Math.floor((1020-min)%60)+' minutes before the light begins to fade.”';
    nar(M.name+' · '+tip+(map.roadY?' “Follow the road to keep your bearings.”':' “Keep a landmark in sight.”'));
    finish('parleyed');
  }
  function fight(close) {
    const { P } = window.ROAD, g = ENC.groups[0];
    card('');
    g.aggro = 999;
    g.preset = { sur: { pc: P.sur.pc, foe: P.sur.foe, base: P.sur.pcBase }, close: !!close };
    if (close) g.leash = 40;
    const pick=!close&&typeof sighted!=='undefined'&&sighted&&sightValid(sighted)&&personalSight(sighted)?sighted:null;
    startCombat(g,pick,true);
  }
  function choose(what) {
    const { P, M } = window.ROAD;
    if(what==='observe'||what==='options')return present(what);
    if(what==='back-meet')return present(P.contact?'options':'main');
    if(what==='speak')return speak();
    if(what==='news')return advice();
    if(what==='yield')return parley(true);
    if(what==='fight'&&P.reaction.peaceful&&!(P.sur.foe&&!P.sur.pc))return present('attack');
    if(what==='attack-now')what='fight';
    if (what === 'pass' && P.reaction.peaceful) {
      nar('You give the '+plural(M.name,2)+' room and part in peace.');
      finish('parleyed');return;
    }
    if (what === 'fight') {
      // A group that waited to talk already spent its surprise opportunity.
      if (!P.reaction.hostile && P.sur.pc && !P.sur.foe) P.sur={...P.sur,pc:0,pcBase:0};
      fight(); return;
    }
    if (what === 'parley') { parley(); return; }
    if (what === 'slip') { nar('You keep low and slip away before the ' + plural(M.name, 2) + ' notice you.'); finish('evaded'); return; }
    if (what !== 'flee') return;
    card('');
    if (!pursued()) { nar('They let you go.'); finish('evaded'); return; }
    nar('You run. The ' + plural(M.name, 2) + ' come after you!');
    let hours = 0;
    for (;;) {
      const ev = evadeChance(), s = speeds();
      if (evaded(ev,hours)) { nar(hours ? 'After ' + hours + ' hour' + (hours > 1 ? 's' : '') + ' of running and hiding, you finally lose them.' : 'You break their line of sight and lose them.'); finish('evaded'); return; }
      if (s.theirs > s.mine || ev.chance <= 0) { caught(hours); return; }
      if (hours >= 24) { caught(hours); return; }
      hours++; addMinutes(CUR, 60); hud();
    }
  }
  // OSRIC PG Table 1.1.7a: Charisma reaction modifier; Table 1.6.2.8a: NPC and monster reaction (d100 + modifier).
  // GM-ruling placeholders (Dec 2026, to confirm): "obviously outmatched" / "obviously going to win" = outnumbered 3 to 1.
  function chaReaction() { return window.ADNDChargen.getChaReactionAdj(CUR.cha); }
  function parley(yieldWay=false) {
    const { M } = window.ROAD, n = FOES.filter(fighting).length, us = 1 + party().filter(m => aHp(m) > 0).length;
    // Speaking applies Charisma once to the existing roll. Talking to a
    // peaceful traveller cannot turn numerical superiority into an ambush.
    const reaction=window.ROAD.P.reaction;
    if(!reaction.talk||!window.ROAD.P.contact)return;
    const mod=chaReaction(), r=Math.max(reaction.peaceful?46:1,Math.min(100,reaction.roll+reaction.mod+mod+(yieldWay?15:0)));
    const win=!reaction.peaceful&&n>=us*3, lose=us>=n*3, them='the '+plural(M.name,n);
    const row=[band(r),r>55?'pass':r>45?(win?'fight':'pass'):r>5&&r<=25&&lose?'go':'fight'];
    sys('Parley: d100 <b>'+reaction.roll+'</b> (original roll) '+fmt(reaction.mod)+' circumstances '+fmt(mod)+' Charisma'+
      (yieldWay?' +15 giving way':'')+(reaction.peaceful?' (minimum neutral)':'')+' = <b>'+r+'</b> — '+row[0]+'.');
    card('');
    const say = {
      'Very hostile': cap(them) + ' answer with a war-cry and charge.',
      'Hostile': lose ? cap(them) + ' snarl at you but, seeing the odds, back away into cover.' : cap(them) + ' have no interest in talk. They attack.',
      'Unfavourable': cap(them) + ' hear you out with narrowed eyes, then go for their weapons.',
      'Neutral': win ? cap(them) + ' look at how few you are, and laugh. They attack.' : cap(them) + ' listen, keep their distance, and let you go on your way.',
      'Favourable': cap(them) + ' lower their weapons and wait to hear what you offer. After some talk they let you pass.',
      'Friendly': cap(them) + ' greet you warily but kindly, trade news of the road, and let you pass.',
      'Very friendly': cap(them) + ' welcome you, share what they know of the way ahead, and wish you well.',
    }[row[0]];
    nar(say);
    if (row[1] === 'fight') { ENC.groups[0].intro='Talks have broken down.'; window.ROAD.P.sur = { pc: 0, foe: 0, rp: 0, rf: 0, pcBase: 0 }; fight(); return; }
    if(yieldWay&&row[1]==='pass'){
      addMinutes(CUR,30);hud();nar('You wait half an hour for them to move on.');
    }
    finish(row[1] === 'go' ? 'evaded' : 'parleyed');
  }
  const odds=(ev=evadeChance())=>Math.max(0,Math.min(100,ev.chance));
  function pursued(){
    const pc=pursueChance(), roll=d(100);
    sys('Pursuit: '+pc.chance+'% ('+ESC(pc.why)+') — d100 <b>'+roll+'</b>.');
    return roll<=pc.chance;
  }
  function evaded(ev,hours=0){
    const roll=d(100),chance=odds(ev);
    sys('Evasion'+(hours?' (hour '+hours+')':'')+': '+ev.parts.map(p=>p[0]==='base'?'80%':ESC(p[0])+' '+fmt(p[1])).join(', ')+
      ' = <b>'+chance+'%</b> — d100 <b>'+roll+'</b>.');
    return roll<=chance;
  }
  // Campaign ruling: a live battle gets one boundary attempt at round end.
  // Failure keeps the same combat, positions, damage and combat clock.
  function boundaryEscape(){
    if(!window.ROAD||!CB||!CB.fleeing)return false;
    if(CB.escapeCheck?.round===CB.round)return CB.escapeCheck.clear;
    CB.escapeCheck={round:CB.round,clear:false};
    if(!pursued()){CB.escapeCheck.clear=true;nar('Your pursuers give up at the edge of the field.');return true;}
    if(evaded(evadeChance())){CB.escapeCheck.clear=true;nar('You shake off pursuit at the edge of the field.');return true;}
    sys('They keep up with you. The fight continues.');return false;
  }
  function caught(hours) {
    nar('They catch up with you' + (hours ? ' after ' + hours + ' hour' + (hours > 1 ? 's' : '') + ' of pursuit' : '') + '. You must turn and fight.');
    window.ROAD.P.sur = { pc: 0, foe: 0, rp: 0, rf: 0, pcBase: 0 };
    fight(true);
  }

  // ── leaving ──
  function finish(outcome) {
    const { P } = window.ROAD;
    if(typeof clearSighting==='function')clearSighting();
    P.done = outcome; P.doneText = outcome === 'won' ? 'The fight is over.' : outcome === 'parleyed' ? 'You parted peacefully.' : 'You got away.';
    store(P);
    nar(outcome === 'won' ? 'The fight is over. The place is yours: search the fallen, tend the wounded, rest. Leave when you are ready.' : 'Do what you need to here, and leave when you are ready.');
    free(outcome);
  }
  // The scene stays as it is; the player does as he likes and leaves by the button.
  function free(outcome) {
    card('');
    $('hint').textContent = (outcome === 'won' ? 'Click a fallen foe ringed in gold to search · ' : '') + 'Tend the wounded and spells: the menu and B · Rest: 6 · Leave this place when you are ready';
    $('leave-btn').textContent = 'Leave this place';
  }
  function leaveCard(outcome) {
    card('<div class="rc-h"><span class="sc">LEAVING</span></div>' +
      '<div class="rc-row"><button type="button" class="rc-b rc-gold" data-rc="go">Go on with the journey<small>back to the map, marching on</small></button>' +
      '<button type="button" class="rc-b" data-rc="stop">Stop here<small>back to the map, standing at this spot</small></button></div>' +
      '<div class="rc-row"><button type="button" class="rc-b" data-rc="back">Turn back<small>head back to where you set out</small></button>' +
      '<button type="button" class="rc-b" data-rc="stay">Not yet<small>stay here a while longer</small></button></div>');
    $('road-card').querySelectorAll('[data-rc]').forEach(b => b.onclick = () => {
      const k = b.dataset.rc;
      if (k === 'go' || k === 'stop' || k === 'back') leave(null, k);
      else free(outcome);
    });
  }
  async function leave(outcome, after) {
    if(leaving)return;
    const P=window.ROAD?.P||load();
    if (CB) { toast('Not in the middle of a fight.'); return; }
    if (P && !P.done && FOES.some(fighting)) { toast('Choose how to handle the encounter first.'); return; }
    if (!outcome && !after && P && P.done) { leaveCard(P.done); return; }
    const out = outcome || (P && P.done) || 'won';
    const spent = P ? Math.max(0, Math.round(+P.spent || 0)) : 0;
    if(!P)return;
    leaving=true;
    try{
      saveChar(CUR);
      await commitResult(P,{outcome:out,after:after||'go',minutes:spent,clocked:!!P.clock,camped:!!P.camped});
      card('');
      window.ROAD=null;
      if(window.GCCLocalPilot?.resume())return;
      window.GCCSidebar?.handoff('world');
      location.replace(ADNDWhere.link('greyhawk-map.html',CUR._id));
    }catch(e){toast(e.message||'Cannot save the result. Retry leaving.')}
    finally{leaving=false}
  }
  // A rest of m minutes here: make the camp checks that fall in it (09:00, 15:00, 23:00). True when one brought an
  // encounter — the clock stops at its hour and the new meeting takes this one's place.
  const MOMENTS = [[540, 'am', 'day'], [900, 'pm', 'day'], [1380, 'night', 'night']];
  function campCheck(m) {
    const P = window.ROAD && window.ROAD.P, C = P && P.camp;
    if (!P || SC !== 'road' || !(m > 0)) return false;
    if(P.clock && !C){
      const now=absMin(getClock(CUR));
      P.camped=true;
      for(const ev of GHClock.between(now,now+m,P.clock.mode)){
        const r=GHClock.check(P.clock,ev,P.clock.ctx,'rest');
        if(!r?.occurred||!r.mmStats||!r.monster)continue;
        const hit={...GHClock.payload(r),clock:P.clock,climate:P.climate,terrain:P.terrain,hex:P.hex,place:P.place,hasRoad:P.hasRoad,slot:ev.slot,atAbs:ev.abs};
        disturb(P,hit,ev.abs,now);return true;
      }
      store(P);return false;
    }
    if(!C)return false; // Legacy pre-rolled saves only.
    const now = absMin(getClock(CUR)), end = now + m, day0 = Math.floor((P.startAbs != null ? P.startAbs : now) / 1440);
    P.camped = true;
    for (let day = Math.floor(now / 1440); day * 1440 <= end; day++) for (const [min, half, kind] of MOMENTS) {
      const t = day * 1440 + min; if (t <= now || t > end) continue;
      if (day === day0 && (C.skip || []).includes(half)) continue;
      const hit = kind === 'day' ? C.day[C.di++] : C.night[C.ni++];
      if (!hit) continue;
      store(P); disturb(P, hit, t, now); return true;
    }
    store(P); return false;
  }
  function disturb(P, hit, t, now) {
    const next = Object.assign({}, hit, { rootId:P.rootId, stagedAt: hit.stagedAt || Date.now(), returnUrl: P.returnUrl, inCamp: true, camped: true, spent: Math.max(0, Math.round(+P.spent || 0)+t-now),
      camp: P.camp && { day: P.camp.day, night: P.camp.night, di: P.camp.di, ni: P.camp.ni, skip: [] } });
    if(!store(next)){toast('Camp encounter could not be saved. Retry rest.');return}
    window.ROAD=null;
    addMinutes(CUR,t-now);
    logSceneRest(now,t-now,[],true);
    for(const k of ['gcc-foes-road-', 'gcc-loot-road-', 'gcc-met-road-'])localStorage.removeItem(k+CUR._id);
    saveChar(CUR); closeWin();
    nar('Your rest is broken: something is coming on the camp.');
    const id=CUR._id;
    const href=ADNDWhere.link('adnd-game.html?enter=1&road=1',id);
    if(!window.GCCLocalPilot?.enabled()){
      GHSave.flush().then(()=>location.replace(href)).catch(()=>toast('Could not save the camp encounter.'));
      return;
    }
    GHSave.flush().then(async()=>{
      if(CUR._id!==id||SC!=='road')return;
      if(!await begin(id,true))location.replace(href);
    }).catch(()=>location.replace(href));
  }
  // the fight's end, falling, and getting away are the game's own; these notice them in a road scene
  function afterCombat() {
    if (!window.ROAD || SC !== 'road' || CB) return;
    const P = window.ROAD.P;
    if (P.done) return;
    if (FOES.length && FOES.every(f => !fighting(f))) finish('won');
    else if (FOES.some(fighting)) finish('evaded');
  }
  function fell(dead=false) {
    const P=window.ROAD?.P||load();
    if(!P)return;
    window.ROAD=null;
    commitResult(P,{outcome:'fell',dead}).catch(e=>toast(e.message));
    card('');
  }

  const css = document.createElement('style');
  css.textContent = '#road-card{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);width:600px;max-width:calc(100% - 40px);z-index:30;display:none;flex-direction:column;gap:12px;' +
    'background:rgba(20,15,10,.96);border:1px solid #b0503f;border-radius:4px;box-shadow:0 10px 30px rgba(0,0,0,.6);padding:16px 18px;font-family:Alegreya,serif;color:#eadfc6}' +
    '#road-card .rc-h{display:flex;align-items:baseline;justify-content:space-between;gap:12px;font-size:12px;color:#a8977a}#road-card .rc-h .sc{color:#e8826a;font-size:12px;letter-spacing:1.5px}' +
    '#road-card .rc-t{font-size:18px;line-height:1.4;color:#f4ead2}#road-card .rc-row{display:flex;gap:10px}' +
    '#road-card .rc-b{flex:1;min-height:62px;font-family:Cinzel,serif;font-weight:700;font-size:15px;color:#eadfc6;background:#2a2117;border:1px solid #8a6a3a;border-radius:3px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}' +
    '#road-card .rc-b small{font-family:Alegreya,serif;font-weight:500;font-size:12px;color:#b9a888}#road-card .rc-b:hover:not(:disabled){border-color:#e2b45c}' +
    '#road-card .rc-gold{color:#1b140c;background:linear-gradient(180deg,#f0c873,#c8913a);border-color:#f6dca0}#road-card .rc-gold small{color:#4a3518}' +
    '#road-card .rc-n{font-size:12px;color:#8f8066;line-height:1.45}';
  css.textContent+='#road-card{max-height:90%;overflow:auto;box-sizing:border-box}#road-card .rc-row{flex-wrap:wrap}#road-card .rc-b{flex:1 1 112px}#road-card .rc-speech{line-height:1.4;color:#dccfb8}';
  document.head.appendChild(css);

  const statBlock = (osricId, r, template) => monsterFor({ osricId, template }, r || Math.random);
  window.ADNDRoad = { engageMarked(){
    if(!CB&&window.ROAD&&!ROAD.P.done&&$('road-card')?.style.display==='flex')choose('fight');
  }, boundaryEscape, pending: load, begin, leave, afterCombat, fell, statBlock, restoredStats, monsterFor, campCheck, get KEY(){return key()},get RES(){return resultKey()} };
})();
