// osric-dungeon.js v0.2.1 - 2026-12-11
// v0.2.1: a stair drawn inside a room (starting areas V and VI) has no walls of its own; the spiral stair of area V was
//         ringed by a closed round wall, shutting in whoever came down it.
// OSRIC 3.0 random dungeons (GMG 2.7) on the gc-map-tools generator's geometry (vendor/gc-map-tools/dungeon-generator.js,
// run outside Foundry). The generator lays out passages, rooms, doors and stairs on OSRIC's tables (osric-dungeon-data.js);
// this layer stocks each room the OSRIC way and keeps it on the room as data the game can use:
//   room.stock = { contents, monster:{name, osricId, level, formula, number, note}, npcParty:{…}, treasure:{…},
//                  trap:{name} | trick:{feature, effect}, notes:[…] }
// Seeded: the same seed builds the same dungeon. Level 1 opens with a D-1 starting area (I-VI, drawn on the 10' grid
// from the book's pictures; its doors and passages are the first exits), or with a D-2 room if the GM picks that.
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

  // Table D-1 starting areas, read off the book's six pictures onto the 10' grid (x east, y south, in squares).
  // parts: r [x, y, w, h] or convex poly corners (the wall view needs convex parts); th = the way a passage stub runs out. exits: door or open passage on the
  // N/S/E/W edge of a part, at the square named. Stairs are the way in from above.
  const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
  const R = (id, r, o) => Object.assign({ id, r, name: o && o.name || 'Starting area' }, o || {});
  const START_AREAS = {
    1: { w: 11, h: 9, main: 'body', note: 'A 110\' cross passage with two short passages north, opening south into a tapering hall and a passage south; a door at every end.',
      parts: [R('bar', [0, 2, 11, 1]), R('n1', [3, 0, 1, 2], { type: 'passage', th: 0 }), R('n2', [7, 0, 1, 2], { type: 'passage', th: 0 }),
        { id: 'funnel', name: 'Starting area', poly: [[3, 3], [8, 3], [7, 4], [4, 4]] }, R('body', [4, 4, 3, 2]), R('s', [5, 6, 1, 3], { type: 'passage', th: 180 })],
      exits: [{ of: 'bar', side: 'W', at: [0, 2], door: 1 }, { of: 'bar', side: 'E', at: [11, 2], door: 1 }, { of: 'n1', side: 'N', at: [3, 0], door: 1 },
        { of: 'n2', side: 'N', at: [7, 0], door: 1 }, { of: 's', side: 'S', at: [5, 9], door: 1 }] },
    2: { w: 11, h: 8, main: 'hall', note: 'A central hall with stepped wings to four corner passages and a niche north; a door at each corner passage and in the niche.',
      parts: [R('tla', [0, 0, 3, 1]), R('tlc', [2, 1, 1, 1]), R('up', [2, 2, 7, 1]), R('trc', [8, 1, 1, 1]), R('tra', [8, 0, 3, 1]), R('niche', [5, 1, 1, 1], { type: 'passage', th: 0 }),
        R('hall', [4, 3, 3, 2]), R('lo', [2, 5, 7, 1]), R('blc', [2, 6, 1, 1]), R('bla', [0, 7, 3, 1]), R('brc', [8, 6, 1, 1]), R('bra', [8, 7, 3, 1])],
      exits: [{ of: 'tla', side: 'W', at: [0, 0], door: 1 }, { of: 'tra', side: 'E', at: [11, 0], door: 1 }, { of: 'bla', side: 'W', at: [0, 7], door: 1 },
        { of: 'bra', side: 'E', at: [11, 7], door: 1 }, { of: 'niche', side: 'N', at: [5, 1], door: 1 }] },
    3: { w: 9, h: 10, main: 'big', note: 'Stairs down from above into a 30\' wide hall with arms east and west, opening into a 90\' × 30\' room; doors at the end of each arm and in three walls of the room.',
      parts: [R('stairs', [4, 0, 1, 2], { type: 'stairs', name: 'Stairs (the way in)' }), R('col', [3, 2, 3, 5]), R('la', [1, 3, 2, 1]), R('ls', [1, 2, 1, 1], { type: 'passage', th: 0 }),
        R('ra', [6, 3, 2, 1]), R('rs', [7, 2, 1, 1], { type: 'passage', th: 0 }), R('big', [0, 7, 9, 3])],
      exits: [{ of: 'ls', side: 'N', at: [1, 2], door: 1 }, { of: 'rs', side: 'N', at: [7, 2], door: 1 }, { of: 'big', side: 'W', at: [0, 8], door: 1 },
        { of: 'big', side: 'E', at: [9, 8], door: 1 }, { of: 'big', side: 'S', at: [4, 10], door: 1 }] },
    4: { w: 9, h: 8, main: 'oct', note: 'Stairs up from the south into an eight-sided chamber; open passages lead north, east and west.',
      parts: [{ id: 'oct', name: 'Starting area', poly: [[3, 1], [6, 1], [8, 3], [8, 4], [6, 6], [3, 6], [1, 4], [1, 3]] }, R('n', [4, 0, 1, 1], { type: 'passage', th: 0 }),
        R('w', [0, 3, 1, 1], { type: 'passage', th: 270 }), R('e', [8, 3, 1, 1], { type: 'passage', th: 90 }), R('stairs', [4, 6, 1, 2], { type: 'stairs', name: 'Stairs (the way in)' })],
      exits: [{ of: 'n', side: 'N', at: [4, 0] }, { of: 'w', side: 'W', at: [0, 3] }, { of: 'e', side: 'E', at: [9, 3] }] },
    5: { w: 11, h: 7, main: 'oct', note: 'An eight-sided chamber with a spiral stair in the middle (the way in); doors north and south, open passages east and west, and a closet off the east side behind a door.',
      parts: [{ id: 'oct', name: 'Starting area', poly: [[4, 0], [7, 0], [9, 2], [9, 5], [7, 7], [4, 7], [2, 5], [2, 2]] }, R('w', [0, 3, 2, 1], { type: 'passage', th: 270 }),
        R('e', [9, 3, 2, 1], { type: 'passage', th: 90 }), R('closet', [9, 4, 1, 1], { sealed: true, name: 'Closet' }),
        R('spiral', [4, 2, 3, 3], { type: 'stairs', circle: true, inside: true, name: 'Spiral stairs (the way in)' })],
      inner: [{ at: [8, 4], side: 'west', seg: [[1, 0], [1, 1]] }],
      exits: [{ of: 'w', side: 'W', at: [0, 3] }, { of: 'e', side: 'E', at: [11, 3] }, { of: 'oct', side: 'N', at: [5, 0], door: 1 }, { of: 'oct', side: 'S', at: [5, 7], door: 1 }] },
    6: { w: 9, h: 8, main: 'top', note: 'A 90\' × 40\' room around two 20\' pillars, entered by stairs at the west end of a small room to the south; an open passage north, doors east and west, and a door at the east end of the stair room.',
      parts: [R('n', [4, 0, 1, 1], { type: 'passage', th: 0 }), R('top', [0, 1, 9, 1]), R('ml', [0, 2, 1, 2]), R('mc', [3, 2, 3, 2]), R('mr', [8, 2, 1, 2]), R('bot', [0, 4, 9, 1]),
        R('s', [4, 5, 1, 2], { type: 'passage', th: 180 }), R('sr', [2, 7, 5, 1], { name: 'Stair room' }), R('stairs', [2, 7, 2, 1], { type: 'stairs', inside: true, name: 'Stairs (the way in)' })],
      exits: [{ of: 'n', side: 'N', at: [4, 0] }, { of: 'top', side: 'W', at: [0, 1], door: 1 }, { of: 'mr', side: 'E', at: [9, 2], door: 1 }, { of: 'sr', side: 'E', at: [7, 7], door: 1 }] },
  };
  // Edges two polygons share (axis-aligned runs on the same line), as [x1, y1, x2, y2].
  function sharedEdges(a, b) {
    const edges = (P) => P.map((p, i) => [p, P[(i + 1) % P.length]]), out = [];
    for (const [p1, p2] of edges(a)) for (const [q1, q2] of edges(b)) {
      if (p1[1] === p2[1] && q1[1] === q2[1] && p1[1] === q1[1]) { const lo = Math.max(Math.min(p1[0], p2[0]), Math.min(q1[0], q2[0])), hi = Math.min(Math.max(p1[0], p2[0]), Math.max(q1[0], q2[0])); if (hi > lo) out.push([lo, p1[1], hi, p1[1]]); }
      else if (p1[0] === p2[0] && q1[0] === q2[0] && p1[0] === q1[0]) { const lo = Math.max(Math.min(p1[1], p2[1]), Math.min(q1[1], q2[1])), hi = Math.min(Math.max(p1[1], p2[1]), Math.max(q1[1], q2[1])); if (hi > lo) out.push([p1[0], lo, p1[0], hi]); }
    }
    return out;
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
    // D-1: roll d6 for starting area I-VI (or this._startArea = 1-6, or 'room' for a D-2 room as before).
    async _startLevel() {
      this._addLog(`<b>=== Starting Level ${this._level} ===</b>`, 'dg-log-roll');
      const pickArea = this._startArea, n = pickArea === 'room' ? 0 : (+pickArea >= 1 && +pickArea <= 6 ? +pickArea : d(6));
      if (!n) {
        this._addLog('Level 1 opens with a standard room (D-2), by the GM\'s choice.', 'dg-log-detail');
        await this._rollRoom('room', { minExits: 1 });
      } else {
        this._addLog(`<b>Starting area</b> (D-1${pickArea && pickArea !== 'random' ? ', GM\'s choice' : ', d6: ' + n}): area ${ROMAN[n]}`, 'dg-log-room');
        this._placeStartArea(n);
      }
      if (!this._resumeNextBranch()) { this._addLog('  The starting area\'s exits could not be placed — generation cannot proceed.', 'dg-log-detail'); this._exhausted = true; }
    }
    // Lay a D-1 template centred on the cursor: its parts, the openings between them, its doors and open passages.
    _placeStartArea(n) {
      const A = START_AREAS[n], ox = Math.round(this._curX) - Math.floor(A.w / 2), oy = Math.round(this._curY) - Math.floor(A.h / 2), placed = {};
      for (const part of A.parts) {
        let item, gx, gy;
        if (part.poly) {
          const xs = part.poly.map((q) => q[0]), ys = part.poly.map((q) => q[1]); gx = ox + Math.min(...xs); gy = oy + Math.min(...ys);
          item = { name: part.name, fw: (Math.max(...xs) - Math.min(...xs)) * 10, fh: (Math.max(...ys) - Math.min(...ys)) * 10, shape: 'poly', poly: part.poly.map((q) => [q[0] - Math.min(...xs), q[1] - Math.min(...ys)]) };
        } else { gx = ox + part.r[0]; gy = oy + part.r[1]; item = { name: part.name, fw: part.r[2] * 10, fh: part.r[3] * 10, shape: part.circle ? 'circle' : 'rect' }; }
        const type = part.type || 'room';
        item.type = type; item.color = type === 'stairs' ? D.COLORS.stairs : type === 'passage' ? D.COLORS.passage : D.COLORS.room; item.startArea = n;
        if (part.th != null) item.th = part.th;
        if (part.inside) item.inside = true; if (part.sealed) item.sealed = true;
        placed[part.id] = this._placePiece(item, gx, gy, part.label || part.name, '');
      }
      // Openings between the parts (where two parts share an edge), kept on each part for the wall view.
      const parts = Object.values(placed).filter((p) => !p.item.inside && !p.item.sealed);
      for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
        for (const sg of sharedEdges(this._pieceCorners(parts[i]), this._pieceCorners(parts[j]))) for (const p of [parts[i], parts[j]]) (p.item.joins ||= []).push([sg[0] - p.gx, sg[1] - p.gy, sg[2] - p.gx, sg[3] - p.gy]);
      }
      for (const dr of A.inner || []) this._placePiece({ name: 'Door', fw: dr.side === 'west' || dr.side === 'east' ? 5 : 10, fh: dr.side === 'west' || dr.side === 'east' ? 10 : 5, shape: 'rect', color: D.COLORS.door, type: 'door', doorSeg: dr.seg }, ox + dr.at[0], oy + dr.at[1], 'Door', '');
      const main = placed[A.main];
      main.stock = { contents: 'start', start: ROMAN[n], notes: ['Starting area ' + ROMAN[n] + ' (Table D-1). ' + A.note] };
      this._lastRoomPiece = main;
      // The exits: a door rolls what lies beyond it (D-20), an open passage goes on the frontier.
      const SIDE = { N: ['north', 0], S: ['south', 180], E: ['east', 90], W: ['west', 270] };
      for (const ex of A.exits) {
        const [side, out] = SIDE[ex.side], x = ox + ex.at[0], y = oy + ex.at[1], alongX = ex.side === 'N' || ex.side === 'S';
        const pos = { side, outHeading: out, cx: alongX ? x + 0.5 : x, cy: alongX ? y : y + 0.5, gx: ex.side === 'W' ? x - 1 : x, gy: ex.side === 'N' ? y - 1 : y };
        if (ex.door) { this._curHeading = out; this._placeRoomExit(placed[ex.of], pos, { kind: 'door', wall: side, width: 10 }, 10, alongX, false); }
        else { this._pushBranch(pos.cx, pos.cy, out, 10); this._addLog(`  Exit: open passage (${side})`, 'dg-log-detail'); }
      }
    }
    // Start-area parts open onto each other where they meet.
    _capsOf(b) {
      const caps = super._capsOf(b), j = b.p.item.joins; if (!j) return caps;
      return caps.concat(j.map((s) => ({ x1: b.gx + s[0], y1: b.gy + s[1], x2: b.gx + s[2], y2: b.gy + s[3] })));
    }
    // A stair drawn inside a room (starting areas V and VI) stands on that room's floor and has no walls of its own.
    _deriveWalls(boxes) { return super._deriveWalls(boxes.filter((b) => !b.p.item.inside)); }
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
  OSRICDungeon.START_AREAS = START_AREAS; OSRICDungeon.mulberry32 = mulberry32; OSRICDungeon.seedOf = seedOf; OSRICDungeon.bestiaryId = bestiaryId;
  window.OSRICDungeon = OSRICDungeon;
})();
