// osric-dungeon.js v0.1.0 - 2026-12-07
// OSRIC 3.0 random dungeons (GMG 2.7) on the gc-map-tools generator's geometry (vendor/gc-map-tools/dungeon-generator.js,
// run outside Foundry). The generator lays out passages, rooms, doors and stairs on OSRIC's tables (osric-dungeon-data.js);
// this layer stocks each room the OSRIC way and keeps it on the room as data the game can use:
//   room.stock = { contents, monster:{name, osricId, level, formula, number, note}, npcParty:{…}, treasure:{…},
//                  trap:{name} | trick:{feature, effect}, notes:[…] }
// Seeded: the same seed builds the same dungeon. Level 1 opens with a room from D-2 (D-1 starting areas: next pass).
// Needs: vendor/gc-map-tools/dungeon-data.js, osric-dungeon-data.js, vendor/gc-map-tools/dungeon-generator.js (with the
// Foundry stand-ins below loaded first), adnd-bestiary.js.
(function () {
  'use strict';
  const T = window.OSRIC_DUNGEON, D = DMG_DUNGEON;
  const d = (n) => 1 + Math.floor(Math.random() * n);
  const dice = (f) => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(String(f).replace(/\s+/g, '')); if (!m) return Math.max(1, parseInt(f, 10) || 1); let t = 0; for (let i = 0; i < +m[1]; i++) t += d(+m[2]); return Math.max(1, t + (+m[3] || 0)); };
  const pick = (rows, r) => rows.find((x) => r >= x.range[0] && r <= x.range[1]) || rows[rows.length - 1];
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const seedOf = (s) => { if (Number.isFinite(+s) && String(s).trim() !== '') return +s >>> 0; let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  // Names on the dungeon tables that the bestiary files differently.
  const ALIAS = {
    'Men, Bandit': 'bandit-brigand-footman', 'Men, Berserker': 'berserker', 'Bat': 'bat-ordinary', 'Rat, Giant': 'rat-giant-big', 'Giant Ant, Worker': 'ant-giant-worker',
    'Zombie': 'zombie-zombie', 'Zombie, Monster': 'zombie-monster-zombie', 'Spider, Giant (big)': 'spider-giant-big', 'Spider, Giant (bigger)': 'spider-giant-bigger',
    'Spider, Giant (biggest)': 'spider-giant-biggest', 'Centipede, giant (big)': 'centipede-giant-big', 'Centipede, Giant (biggest)': 'centipede-giant-biggest',
    'Ape, Carnivorous': 'ape-carnivorous', 'Lizard, Giant': 'lizard-giant-giant', 'Demon, Quasit': 'quasit', 'Demon, Dretch': 'dretch', 'Demon, Shub': 'shub-rutterkith',
    'Devil, Erinyes': 'erinyes', 'Tiger, Smilodon': 'tiger-smilodon', 'Wolf, Dire': 'wolf-dire', 'Devil, Assagim': 'assagim-nipheribu-nuperibbo',
    'Giant, Ettin': 'ettin', 'Demon, Babau': 'babau',
  };
  function bestiaryId(name) {
    if (Object.prototype.hasOwnProperty.call(ALIAS, name)) return ALIAS[name];
    if (/^Hydra,/.test(name)) return 'hydra-headed';
    const B = window.ADNDBestiary; return B ? B.find(name) : null;
  }
  // "Giant (1-3 Fire, 4-6 Stone)" → "Giant, Fire"; "Sphinx (1-3 Gyno-, 4-6 Hieraco-)" → "Sphinx, Gyno"
  function splitName(name) {
    const m = /^(.*?)\s*\((\d+-\d+ [^)]*)\)\s*$/.exec(name); if (!m) return name;
    const opts = m[2].split(',').map((x) => /(\d+)-(\d+)\s+(.+)/.exec(x.trim())).filter(Boolean).map((x) => [+x[1], +x[2], x[3].replace(/-$/, '').trim()]);
    const r = d(Math.max(...opts.map((o) => o[1]))), o = opts.find((x) => r >= x[0] && r <= x[1]) || opts[0];
    return m[1].replace(/,\s*$/, '') + ', ' + o[2];
  }
  // 2.7.3.1: a lower-level monster deeper down comes in greater numbers (×1 per level beyond its own: 1d6 → 3d6 two
  // levels down); a higher-level one nearer the surface comes in fewer (−1 per level above).
  function scaleFormula(f, ml, dl) {
    if (!f) return f; const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(f.replace(/\s+/g, ''));
    if (ml < dl) { const k = 1 + dl - ml; return m ? (+m[1] * k) + 'd' + m[2] + (m[3] ? (+m[3] * k >= 0 ? '+' : '') + (+m[3] * k) : '') : String((parseInt(f, 10) || 1) * k); }
    if (ml > dl) { const k = ml - dl; return m ? m[1] + 'd' + m[2] + (((+m[3] || 0) - k) >= 0 ? '+' : '') + ((+m[3] || 0) - k) : String(Math.max(1, (parseInt(f, 10) || 1) - k)); }
    return f;
  }
  function npcParty(dl) {
    const n = d(4) + 1, out = [], count = {};
    while (out.length < n) {
      const r = d(100), c = T.NPC_CLASSES.find(([lo, hi]) => r >= lo && r <= hi); if ((count[c[2]] || 0) >= c[3]) continue;
      if ((c[2] === 'Paladin' && count.Assassin) || (c[2] === 'Assassin' && count.Paladin)) continue;
      count[c[2]] = (count[c[2]] || 0) + 1;
      const level = dl <= 4 ? dl : dl >= 13 ? d(6) + 10 : d(8) + 4;
      let race = 'Human'; if (d(100) <= 20) { const a = d(100), A = T.NPC_ANCESTRY.find(([lo, hi]) => a >= lo && a <= hi); race = A[2]; }
      out.push({ cls: c[2], level, race });
    }
    const hench = 9 - n, hirelings = dl <= 3;
    return { characters: out, henchmen: hench, note: (hirelings ? 'henchmen and hirelings' : 'henchmen only (no hirelings below level 3)') + ' to make 9' };
  }

  const Base = DungeonGeneratorApp;
  class OSRICDungeon extends Base {
    constructor(opts) { super(opts); this.logLines = []; this._pendingNotes = []; this._contentsTable = D.TABLE_V_F; }
    _buildContentsTable() { this._contentsTable = D.TABLE_V_F; }
    _addLog(text, cls) { this.logLines.push({ text: String(text), cls: cls || '', level: this._currentLevel }); }
    _updateLevelDisplay() {} _updateUndoButtons() {} render() {}

    // A level, seeded. Returns this level's pieces (rooms carry .stock).
    async generateLevel(level, seed, widthFt, heightFt) {
      const prev = Math.random; Math.random = mulberry32(seedOf(seed) + level * 7919);
      try { this._initLevel(level); this._currentLevel = level; await this._generateLevel(widthFt || 400, heightFt || 400, 800); }
      finally { Math.random = prev; }
      return this._levels[level].pieces;
    }
    async _startLevel() {
      this._addLog(`<b>=== Starting Level ${this._level} ===</b>`, 'dg-log-roll');
      this._addLog('OSRIC D-1: the level opens with a standard room (D-2) — the drawn starting areas I–VI come in a later pass.', 'dg-log-detail');
      await this._rollRoom('room', { minExits: 1 });
      if (!this._resumeNextBranch()) { this._addLog('  Start room\'s exits could not be placed — generation cannot proceed.', 'dg-log-detail'); this._exhausted = true; }
    }
    // When only making a map, a wandering monster result is rolled again (D-18 row 20).
    async _rollWanderingMonster() { this._addLog('  (Making a map — the wandering monster result is ignored and the check rolled again.)', 'dg-log-detail'); }

    // ── room stocking (D-8 and its sub-tables) ──
    _stock(room) { room = room || this._lastRoomPiece; if (!room) return null; if (!room.stock) room.stock = { notes: [] }; if (this._pendingNotes.length) { room.stock.notes.push(...this._pendingNotes); this._pendingNotes = []; } return room.stock; }
    // Notes rolled while a room is sized (pools, wells, lakes) wait until the room is placed; a size that didn't fit
    // takes its notes with it.
    _note(text) { this._pendingNotes.push(text); this._addLog('  ' + text, 'dg-log-detail'); }
    async _rollRoom(type, opts) { this._pendingNotes = []; return super._rollRoom(type, opts); }
    async _rollContents(opts = {}) {
      const room = opts.room || this._lastRoomPiece;
      const r = opts.forceContents ? { result: opts.forceContents, desc: opts.forceContents.replace('_', ' and '), roll: '—' } : D.rollTable(this._contentsTable);
      this._addLog(`  <b>Contents</b> (d20: ${r.roll}): ${r.desc}`, 'dg-log-contents');
      const st = this._stock(room); if (st) st.contents = r.result;
      if (r.result === 'monster') this._stockMonster(room, false);
      else if (r.result === 'monster_treasure') this._stockMonster(room, true);
      else if (r.result === 'treasure') this._rollTreasure(false, room);
      else if (r.result === 'special') this._rollSpecialContents(room);
      else if (r.result === 'trick_trap') this._roomTrap(room);
    }
    async _generateMonster(withTreasure) { this._stockMonster(this._lastRoomPiece, withTreasure); }
    _stockMonster(room, withTreasure) {
      const dl = this._level, ml = T.monsterLevel(dl), row = pick(T.LEVELS[ml.level], d(100));
      let name = row.name, formula = row.lair, note = '', npc = null;
      if (name === 'NPC Party') npc = npcParty(dl);
      else if (name === 'Dragon') { const dr = pick(T.DRAGONS[ml.level], d(100)); name = 'Dragon, ' + dr.colour.replace(/^2× /, ''); note = (dr.colour.startsWith('2×') ? 'two dragons, ' : '') + dr.age + ', ' + dr.hp + ' hp per HD'; }
      else name = splitName(name);
      // A hydra has as many hit dice as heads (the table gives the heads).
      const hy = /^Hydra, (\d+)(?: or (\d+))? heads$/.exec(name); if (hy) { const heads = hy[2] ? (d(2) === 1 ? +hy[1] : +hy[2]) : +hy[1]; note = heads + ' heads (' + heads + ' HD)'; }
      const scaled = npc ? null : scaleFormula(formula, ml.level, dl), number = npc ? null : dice(scaled);
      const st = this._stock(room);
      const mon = { name, osricId: npc ? null : bestiaryId(name), level: ml.level, formula: scaled, number, note };
      if (st) { if (npc) st.npcParty = { ...npc, level: ml.level }; else st.monster = mon; }
      this._addLog(`  <b>Monster</b> (matrix d20 ${ml.roll} → level ${ml.level}): ${npc ? 'NPC party — ' + npc.characters.map((c) => c.race + ' ' + c.cls + ' ' + c.level).join(', ') + ', ' + npc.henchmen + ' ' + npc.note
        : number + ' × ' + name + ' (lair ' + scaled + (scaled !== formula ? ', ' + formula + ' adjusted for dungeon level ' + dl : '') + ')' + (note ? ' — ' + note : '') + (mon.osricId ? '' : ' [no OSRIC stat block]')}`, 'dg-log-contents');
      if (withTreasure) this._rollTreasure(true, room);
    }
    // D-12 (×dungeon level except magic; with a monster: two rolls, +1 to each), D-9 container, 50%: D-10 and D-11.
    _rollTreasure(withMonster, room) {
      const lvl = this._level, rolls = withMonster ? 2 : 1, t = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0, gems: 0, jewellery: 0, magic: 0, rolls: [] };
      for (let i = 0; i < rolls; i++) {
        const r = d(20) + (withMonster ? 1 : 0), row = pick(T.TREASURE, r); t.rolls.push(r);
        if (row.dice) { let n = 0; for (let k = 0; k < row.dice[0]; k++) n += d(row.dice[1]); t[row.kind] += n * row.dice[2] * lvl; }
        else if (row.kind === 'gems') { if (d(8) <= 5) t.gems += d(3) * lvl; else t.jewellery += lvl; }
        else if (row.kind === 'maybe_magic') { if (d(8) >= 6) t.magic++; }
        else t.magic++;
      }
      t.container = pick(D.TABLE_V_H, d(20)).result;
      if (d(2) === 1) { t.guard = pick(D.TABLE_V_I, d(20)).desc; t.hidden = pick(D.TABLE_V_J, d(20)).desc; }
      const st = this._stock(room); if (st) st.treasure = t;
      const coins = ['pp', 'gp', 'ep', 'sp', 'cp'].filter((k) => t[k]).map((k) => t[k].toLocaleString() + ' ' + k);
      const bits = coins.concat(t.gems ? [t.gems + ' gem' + (t.gems > 1 ? 's' : '')] : [], t.jewellery ? [t.jewellery + ' jewellery'] : [], t.magic ? [t.magic + ' magic item' + (t.magic > 1 ? 's' : '')] : []);
      this._addLog(`  <b>Treasure</b> (D-12 d20${withMonster ? '+1, twice' : ''}: ${t.rolls.join(', ')}): ${bits.join(', ') || 'nothing'} — ${t.container}${t.guard ? '; guarded: ' + t.guard + '; hidden: ' + t.hidden : ''}`, 'dg-log-treasure');
    }
    // D-8 19: a trick or a trap (2.7.2) — even chance of each.
    _roomTrap(room) {
      const st = this._stock(room || this._lastRoomPiece);
      if (d(2) === 1) { const trap = T.TRAPS[Math.floor((d(100) - 1) / 2)]; if (st) st.trap = { name: trap }; this._addLog(`  <b>Trap</b> (2.7.2.1A): ${trap}`, 'dg-log-danger'); }
      else { const f = pick(T.TRICK_FEATURE, d(100)).desc, e = T.TRICK_EFFECT[d(100) - 1]; if (st) st.trick = { feature: f, effect: e }; this._addLog(`  <b>Trick</b> (2.7.2.2): ${f} — ${e.toLowerCase()}`, 'dg-log-danger'); }
    }
    // D-8 18: stairs in the room (D-13), drawn at its centre; the crawl doesn't follow them.
    _rollSpecialContents(room = null) {
      const r = D.rollTable(D.TABLE_VI); this._addLog(`  Stairs in the room (D-13, d20: ${r.roll}): ${r.desc}`, 'dg-log-detail');
      const st = this._stock(room); if (st) st.stairs = r.desc;
      if (this._autoPlace && room) {
        const item = { name: 'Stairs', fw: 10, fh: 10, shape: 'rect', color: D.COLORS.stairs, type: 'stairs' };
        const gw = Math.max(1, Math.ceil(room.item.fw / 10)), gh = Math.max(1, Math.ceil(room.item.fh / 10));
        this._placePiece(item, room.gx + Math.floor((gw - 1) / 2), room.gy + Math.floor((gh - 1) / 2), `Stairs (${r.desc})`, '');
      }
    }
    // D-13 dead ends have no chute in OSRIC.
    async _applyStairs(r) {
      if (r.special !== 'dead_end') return super._applyStairs(r);
      const p = this._placeFeature(this._stairsItem(), `Stairs (${r.desc})`); if (!p) return 'blocked';
      if (!this._resumeNextBranch()) this._exhausted = true; return true;
    }
    // D-4: 16-20 roll again and add the result to 1,000 sq ft; each further 16-20 adds another 1,000.
    _rollUnusualSize() {
      let extra = 0;
      for (;;) { const r = D.rollTable(D.TABLE_V_B); if (r.reroll) { extra += 1000; continue; }
        if (extra) this._addLog(`  Unusual size: ${extra.toLocaleString()} + ${r.sqft} = ${(extra + r.sqft).toLocaleString()} sq ft (D-4)`, 'dg-log-detail'); return extra + r.sqft; }
    }
    // D-3 footnote: circular rooms 1-6 pool (D-15), 7 well, 8-11 shaft.
    _circularFeature() { const r = d(20); if (r <= 6) { this._note('Circular room: pool'); this._rollPoolDetail(true); } else if (r === 7) this._note('Circular room: a well'); else if (r <= 11) this._note('Circular room: a shaft'); }
    _rollPoolDetail(guaranteed) {
      const p = D.rollTable(D.TABLE_VIII_A);
      if (p.result === 'none') { if (guaranteed) this._note('Pool (no monster)'); return; }
      if (p.result !== 'magic_pool') { this._note(p.desc); return; }
      const m = d(20); let x;
      if (m <= 8) x = 'turns gold pieces into ' + (d(20) <= 12 ? 'platinum' : 'lead') + ', once';
      else if (m <= 15) x = 'each character who enters loses (01-50) or gains (51-00) 1 point of a random ability, once';
      else if (m <= 17) { const a = d(20); x = 'talking pool, ' + (a <= 6 ? 'lawful good' : a <= 9 ? 'lawful evil' : a <= 12 ? 'chaotic good' : a <= 17 ? 'chaotic evil' : 'true neutral') + ': 1 wish to its alignment (within 24 hours), 1d20 damage to others'; }
      else { const a = d(20); x = 'transporter: ' + (a <= 7 ? 'back to the surface' : a <= 12 ? 'elsewhere on this level' : a <= 16 ? '1 level down' : 'many miles away'); }
      this._note('Magic pool (D-17): ' + x);
    }
    _lakeDetail() { const l = pick(T.LAKES, d(20)); if (l.result !== 'none') this._note(l.desc); }
    // When a room is placed, notes rolled while sizing it (pools, wells) go with it.
    _placeRoomSliding(item, label) { const p = super._placeRoomSliding(item, label); if (p) { this._lastRoomPiece = p; this._stock(p); } else this._pendingNotes = []; return p; }
  }
  OSRICDungeon.mulberry32 = mulberry32; OSRICDungeon.seedOf = seedOf; OSRICDungeon.bestiaryId = bestiaryId;
  window.OSRICDungeon = OSRICDungeon;
})();
