// adnd-dungeon.js v0.2.1 - 2026-12-11
// v0.2.1: a round stair (starting area V's spiral) is painted as a round stair with treads about a newel; it was a
//         striped square as wide as the stair, covering the floor around it.
// v0.2.0: traps work (adnd-traps.js): rooms' traps are set off, searched for and drawn; a passage trap door allows a
//         save, and a fall down it does 1d6 and item saves; dropTo puts the character on another level or room.
// v0.1.1: the floor is tiled in 3⅓ ft squares, three to a side of each 10' cell (OSRIC 1.6.11.2 advanced spacing) — the
//         spaces figures stand on — with a faint line between them; it was tiled in 5 ft squares, two to a side.
// Random OSRIC dungeons in the game (adnd-game.html). A level made by osric-dungeon.js (OSRIC 3.0 GMG 2.7 on the
// gc-map-tools generator) becomes a game scene: its walls, doors and secret doors, a floor picture painted from the
// pieces, a dark level for torches and infravision, stairs between levels (a deeper level is generated when you first
// take stairs down to it), the monsters each room was stocked with, and each room's treasure as a pile to take.
// The scene still measures in 5 ft map squares (two to a 10' cell), so sight, light and ranges work as in the other
// scenes; what is drawn, and where figures stand, is the 3⅓ ft space.
// GM rulings, Dec 2026 (confirmed readings of GMG 2.7): an even chance of trick or trap; a guard (D-10) and a hiding
// place (D-11) half the time; gems and jewellery multiplied by the dungeon level; D-1 starting areas on the 10' grid.
// Not yet here: tricks do nothing in play, NPC parties are not placed.
// RD2 named sites keep their floor state in the campaign. Unnamed saves
// keep the original per-character directory and can still be opened offline.
(function () {
  'use strict';
  // Keep one directory per character and campaign. Floor data stays in independent records.
  const prefix = 'gcc-expedition:';
  const scope = c => JSON.stringify([window.ADNDWhere?.camp() || '', c._id, 'dungeon']);
  const directory = c => prefix + scope(c);
  const pending = new Map();
  function read(k) {
    let raw = pending.get(k);
    try { raw ??= sessionStorage.getItem(k); } catch (_) {}
    if (raw != null) {
      if (!pending.has(k)) write(k, JSON.parse(raw)); // retry once on reload
    } else raw = localStorage.getItem(k);
    return JSON.parse(raw || 'null');
  }
  function write(k, value, durable = false) {
    if (k.startsWith('gcc-expedition:rd2:')) {
      if(window.SceneEconomy?.current?.keys.includes(k)){
        SceneEconomy.current.pending.set(k,JSON.stringify(value));return true;
      }
      return CampaignDungeons.record(k,value);
    }
    const raw = JSON.stringify(value);
    try { localStorage.setItem(k, raw); }
    catch (_) {
      if (durable) {
        toast('Dungeon entry cancelled. Free browser storage and try again.');
        return false;
      }
      pending.set(k, raw);
      try {
        sessionStorage.setItem(k, raw);
        toast('Dungeon changes saved only in this tab. Free storage before closing it.');
      } catch (_) { toast('Dungeon changes are in memory only. Keep this page open and free storage.'); }
      return false;
    }
    pending.delete(k);
    try { sessionStorage.removeItem(k); } catch (_) {}
    return true;
  }
  function index(c) {
    const saved = read(directory(c));
    if (saved) return saved;
    const legacy = 'gcc-dungeon-' + c._id;
    const old = read(legacy);
    if (old?.seed && (!old.scope || old.scope === scope(c))) {
      // Bind the original unscoped records to the first campaign that opens them.
      if (!old.scope) write(legacy, {...old, scope:scope(c)});
      return {active:old.seed, entries:[{...old, legacy:true}]};
    }
    return {entries:[]};
  }
  function recordKey(base, c = CUR, sc = SC) {
    if (sc !== 'dungeon') return base;
    const cfg = c === CUR && ON ? ON : cfgOf(c);
    if (!cfg) return base;
    if (cfg.site) {
      const shared=CampaignDungeons.key(base,c,cfg);
      if(shared)return shared;
      return prefix+'private:'+JSON.stringify([ADNDWhere.camp(),ADNDParty.me(),cfg.site,base]);
    }
    return directory(c) + ':' + JSON.stringify([cfg.seed, base]);
  }
  function readRecord(k) {
    if (k.startsWith('gcc-expedition:rd2:')) {
      const staged=window.SceneEconomy?.current?.pending.get(k);
      return staged?JSON.parse(staged):CampaignDungeons.record(k);
    }
    const value = read(k);
    if (value !== null || !ON?.legacy || !k.startsWith(directory(CUR)+':')) return value;
    const suffix = k.endsWith('-unlocked') ? '-unlocked' : '';
    const [seed, base] = JSON.parse(k.slice(directory(CUR).length+1, suffix ? -suffix.length : undefined));
    return seed === ON.seed ? JSON.parse(localStorage.getItem(base+suffix)||'null') : null;
  }
  function activate(c, cfg, durable) {
    const list = index(c);
    if (!list) return false;
    list.active = cfg.seed;
    list.entries = list.entries.filter(x=>x.seed!==cfg.seed).concat(cfg);
    return write(directory(c), list, durable);
  }
  const SQ = 2, PX = 24, SHEET = 400, MAXLV = 10;          // map squares per 10' cell; picture px per map square
  let GEN = null, ON = null, FRAME = null, ARR = {}, LEVELS = {};
  const cfgOf = c => {
    const list = index(c);
    return list?.entries.find(x=>x.seed === list.active);
  };

  function pip(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  const mx = (gx) => (gx - FRAME.x1) * SQ, my = (gy) => (gy - FRAME.y1) * SQ;
  const toMap = (pts) => pts.map(([x, y]) => [mx(x), my(y)]);
  function dirOf(h) { h = ((h % 360) + 360) % 360; return ({ 0: [0, -1], 90: [1, 0], 180: [0, 1], 270: [-1, 0], 45: [1, -1], 135: [1, 1], 225: [-1, 1], 315: [-1, -1] })[h] || [0, 1]; }

  // ── the generator ──
  function makeGen(cfg) {
    const g = new OSRICDungeon(), cv = document.createElement('canvas'), wrap = document.createElement('div');
    cv.width = 10; cv.height = 10; g._canvas = cv; g._wrap = wrap; g._seed = cfg.seed; g._startArea = cfg.start || 'random';
    return g;
  }
  async function genTo(n) {
    const generator=GEN,owner=CUR,origin=SC;
    for (let l = 1; l <= n; l++) {
      if (LEVELS[l]) continue;
      if (l > (ON.plan?.targets.length || MAXLV)) return false;
      if (l > 1 && !((GEN._levels[l] && GEN._levels[l].arrivals) || []).length) return false;
      {                                  // (a level above may already have put its stair pieces on this one)
        if (l > 1) ARR[l] = (GEN._levels[l].arrivals || []).slice();
        // The generator seeds Math.random and yields to the browser every few checks; anything else that ran in those
        // gaps (the game's drawing, a timer) would take numbers from the seeded stream and the same seed would build a
        // different dungeon next time. So its zero-delay yields run as microtasks: nothing else can interleave.
        const st = window.setTimeout;
        await new Promise((res) => st(res, 30));            // let a "Building…" toast paint first
        if(generator!==GEN||owner!==CUR||origin!==SC||!GCCLifecycle.status.running)return null;
        window.setTimeout = function (fn, ms, ...a) { if (!ms) { Promise.resolve().then(() => fn(...a)); return 0; } return st.call(window, fn, ms, ...a); };
        try {
          if (ON.plan) await GEN.generatePlanned(l, ON.seed, ON.plan);
          else await GEN.generateLevel(l, ON.seed, SHEET, SHEET);
        } finally { window.setTimeout = st; }
        for (const k in GEN._levels) if (+k !== l && (GEN._levels[k].arrivals || []).length) ARR[k] = (ARR[k] || []).concat(GEN._levels[k].arrivals.filter((a) => !(ARR[k] || []).some((b) => b.x === a.x && b.y === a.y && b.from === a.from)));
      }
      if (!FRAME) {                     // every level shares level 1's sheet (the generator lines arrivals up on it)
        const o = GEN._sheetOrigin || { x: 0, y: 0 }, wc = Math.ceil((ON.plan?.feet || SHEET) / 10), hc = wc;
        FRAME = { x1: o.x - Math.floor(wc / 2) - 1, y1: o.y - Math.floor(hc / 2) - 1, x2: o.x + Math.ceil(wc / 2) + 1, y2: o.y + Math.ceil(hc / 2) + 1 };
      }
      LEVELS[l] = convert(l);
      if(ON.site){
        const L=LEVELS[l], sizes=new Map();
        const capacity=poly=>{
          if(!sizes.has(poly))sizes.set(poly,spotsIn(poly,()=>0).length);
          return sizes.get(poly);
        };
        const visit=CampaignDungeons.populate(l,L.rooms,pip,(seed,m)=>GEN.settlers(seed,m),capacity);
        L.restock={weeks:visit.weeks,groups:visit.count,clock:visit.clock,events:visit.events,wars:visit.wars,recent:visit.recent};
      }
    }
    if (n > (ON.maxLevel || 1)) { ON.maxLevel = n; if(!ON.site)activate(CUR, ON, false); }
    return true;
  }

  // ── one level as a scene level ──
  function convert(l) {
    GEN._currentLevel = l;
    const boxes = GEN._boxesForWalls(), segs = GEN._deriveWalls(boxes), necks = (GEN._lastNecks || []).map((n) => n.poly);
    const floors = [], pools = [], stairsP = [];
    boxes.forEach((b) => { const t = b.p.item.type; if (t === 'door' || t === 'secret_door') return; const loop = GEN._pieceLoop(b);
      if (t === 'pool') pools.push(loop); else floors.push(loop); if (t === 'stairs') stairsP.push(b); });
    necks.forEach((p) => floors.push(p));
    const walls = [], doors = []; let id = 1;
    segs.forEach((s) => { const c = [mx(s.x1), my(s.y1), mx(s.x2), my(s.y2)];
      if (s.type === 'wall') walls.push(c.concat('wall'));
      else doors.push({ id: id++, kind: 'door', secret: s.type === 'secret', x1: c[0], y1: c[1], x2: c[2], y2: c[3], closed: true, locked: false, in: 'wall' }); });
    const rooms = GEN._levels[l].pieces.filter((p) => p.stock).map((p) => { const b = boxes.find((x) => x.p === p); return { p, poly: toMap(GEN._pieceLoop(b)), box: b }; });
    return { l, floors: floors.map(toMap), pools: pools.map(toMap), walls, doors, rooms, stairsP, wallSegs: segs };
  }
  function onFloor(l, x, y) { const L = LEVELS[l]; return !!L && L.floors.some((p) => pip(x, y, p)); }

  // ── the floor picture ──
  function paint(L) {
    const cols = (FRAME.x2 - FRAME.x1) * SQ, rows = (FRAME.y2 - FRAME.y1) * SQ, cv = document.createElement('canvas');
    cv.width = cols * PX; cv.height = rows * PX; const c = cv.getContext('2d'), r = OSRICDungeon.mulberry32(OSRICDungeon.seedOf(ON.seed) + L.l * 101);
    c.fillStyle = '#1a1511'; c.fillRect(0, 0, cv.width, cv.height);
    for (let i = 0; i < cols * rows / 6; i++) { c.fillStyle = r() < .5 ? 'rgba(0,0,0,.25)' : 'rgba(255,240,210,.035)'; c.fillRect(r() * cv.width, r() * cv.height, 2 + r() * 5, 2 + r() * 4); }
    const path = (poly) => { c.beginPath(); poly.forEach(([x, y], i) => (i ? c.lineTo(x * PX, y * PX) : c.moveTo(x * PX, y * PX))); c.closePath(); };
    c.save(); c.beginPath(); L.floors.forEach((p) => { p.forEach(([x, y], i) => (i ? c.lineTo(x * PX, y * PX) : c.moveTo(x * PX, y * PX))); c.closePath(); }); c.clip();
    c.fillStyle = '#6d6353'; c.fillRect(0, 0, cv.width, cv.height);
    const T = SQ * PX / 3, tc = Math.ceil(cv.width / T), tr = Math.ceil(cv.height / T);             // one 3⅓ ft space
    for (let y = 0; y < tr; y++) for (let x = 0; x < tc; x++) { c.fillStyle = 'rgba(' + (r() < .5 ? '0,0,0' : '255,245,220') + ',' + (.03 + r() * .05) + ')'; c.fillRect(x * T, y * T, T, T); }
    c.strokeStyle = 'rgba(20,15,10,.13)'; c.lineWidth = 1;
    for (let x = 0; x <= tc; x++) { if (x % 3 === 0) continue; c.beginPath(); c.moveTo(x * T + .5, 0); c.lineTo(x * T + .5, cv.height); c.stroke(); }
    for (let y = 0; y <= tr; y++) { if (y % 3 === 0) continue; c.beginPath(); c.moveTo(0, y * T + .5); c.lineTo(cv.width, y * T + .5); c.stroke(); }
    c.strokeStyle = 'rgba(20,15,10,.35)'; c.lineWidth = 1;                      // the 10' grid
    for (let x = 0; x <= cols; x += SQ) { c.beginPath(); c.moveTo(x * PX + .5, 0); c.lineTo(x * PX + .5, cv.height); c.stroke(); }
    for (let y = 0; y <= rows; y += SQ) { c.beginPath(); c.moveTo(0, y * PX + .5); c.lineTo(cv.width, y * PX + .5); c.stroke(); }
    c.restore();
    L.pools.forEach((p) => { path(p); c.fillStyle = '#2f4a55'; c.fill(); c.strokeStyle = '#22363e'; c.lineWidth = 3; c.stroke(); });
    L.stairsP.forEach((b) => { const x = mx(b.gx) * PX, y = my(b.gy) * PX, w = b.gw * SQ * PX, h = b.gh * SQ * PX, down = /down/i.test(b.p.label || '');
      c.fillStyle = down ? '#3e372d' : '#857a66'; c.strokeStyle = 'rgba(15,12,8,.8)'; c.lineWidth = 2;
      if (b.p.item.shape === 'circle') { const cx = x + w / 2, cy = y + h / 2, R = Math.min(w, h) / 2 - 2, n = R * .18;
        c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.fill(); c.stroke();
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; c.beginPath(); c.moveTo(cx + Math.cos(a) * n, cy + Math.sin(a) * n); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke(); }
        c.fillStyle = '#2a251e'; c.beginPath(); c.arc(cx, cy, n, 0, Math.PI * 2); c.fill(); c.stroke(); return; }
      c.fillRect(x, y, w, h);
      for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(x + w * i / 6, y + 3); c.lineTo(x + w * i / 6, y + h - 3); c.stroke(); } });
    c.strokeStyle = '#0b0907'; c.lineCap = 'round'; c.lineWidth = Math.max(5, PX * .3);
    L.wallSegs.forEach((s) => { if (s.type === 'door') return; c.beginPath(); c.moveTo(mx(s.x1) * PX, my(s.y1) * PX); c.lineTo(mx(s.x2) * PX, my(s.y2) * PX); c.stroke(); });
    return cv.toDataURL('image/png');
  }

  // ── stairs: a stair leads to the level its label names; the generator puts a matching stair piece on that level at
  //    the same place, which is where you come out (and how you go back). A trap door is one way.
  const centre = (b) => [b.gx + b.gw / 2, b.gy + b.gh / 2];
  function targetOf(b, l) {
    const lab = b.p.label || '', m = lab.match(/(down|up)\s*(\d+)?\s*level/i);
    if (/way in/i.test(lab) && l === 1) return { exit: true };
    if (/dead end/i.test(lab) || !m) return { blocked: 'The stairs end in a blank wall — a dead end.' };
    const to = l + (m[1].toLowerCase() === 'down' ? 1 : -1) * (+m[2] || 1);
    if (to < 1) return { exit: true };
    if (to > (ON.plan?.targets.length || MAXLV)) return { blocked: 'The stairs go down past where anyone has mapped.' };
    return { to, drop: /trap ?door/i.test(lab) };
  }
  function stairsFor(l) {
    const out = [], L = LEVELS[l], exits = [];
    L.stairsP.forEach((b) => {
      const [cx, cy] = centre(b), lab = b.p.label || '', rect = { x: mx(b.gx), y: my(b.gy), w: b.gw * SQ, h: b.gh * SQ };
      // the foot of a stair from a level above?
      for (const u of Object.keys(LEVELS).map(Number).filter((u) => u !== l)) for (const sb of LEVELS[u].stairsP) {
        const tg = targetOf(sb, u); if (tg.to !== l) continue; const [sx, sy] = centre(sb); if (Math.hypot(sx - cx, sy - cy) > 1.2) continue;
        if (tg.drop) out.push(Object.assign({ name: 'Below a trap door', own: 'L' + l, levels: ['L' + l, 'L' + l], dungeon: true, blocked: 'The chute you fell down is far out of reach overhead.' }, rect));
        else out.push(Object.assign({ name: u < l ? 'Stairs up' : 'Stairs down', own: 'L' + l, levels: ['L' + l, 'L' + u], dungeon: true, to: u, from: l, arriveAt: { x: mx(sx), y: my(sy) } }, rect));
        return;
      }
      const tg = targetOf(b, l);
      if (tg.exit) { if (l === 1) exits.push({ x: mx(cx), y: my(cy) }); return; }
      if (tg.blocked) { out.push(Object.assign({ name: lab, own: 'L' + l, levels: ['L' + l, 'L' + l], dungeon: true, blocked: tg.blocked }, rect)); return; }
      const arr = (ARR[tg.to] || []).filter((a) => a.from === l).sort((a, c) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(c.x - cx, c.y - cy))[0] || null;
      out.push(Object.assign({ name: lab, own: 'L' + l, levels: ['L' + l, 'L' + tg.to], dungeon: true, to: tg.to, from: l, drop: tg.drop, gc: [cx, cy], arr }, rect));
    });
    return { stairs: out, exits };
  }
  // where a stair comes out on the level it leads to: that level's stair piece at the same place, else the arrival square
  function landing(t) {
    if (t.arriveAt) return t.arriveAt;
    const L = LEVELS[t.to]; if (!L) return null;
    const T = t.gc && L.stairsP.find((b) => { const [x, y] = centre(b); return Math.hypot(x - t.gc[0], y - t.gc[1]) <= 1.2; });
    if (T) { const [x, y] = centre(T); return { x: mx(x), y: my(y) }; }
    if (t.arr) { const [dx, dy] = dirOf(t.arr.heading); return { x: mx(t.arr.x + dx * .5), y: my(t.arr.y + dy * .5) }; }
    return null;
  }

  // Once both floors exist, a normal stair must round-trip to its own footprint.
  // Never redirect an unmatched stair to another stair's nearest arrival.
  function connected(t) {
    if (t.blocked || t.drop || !t.to) return false;
    if (!LEVELS[t.to]) return true; // lazy generation, validated again before switching
    const dest = landing(t);
    if (!dest) return false;
    const inside = (s,p) => {
      const x=cc(ci(p.x)), y=cc(ci(p.y));
      return x>=s.x && x<s.x+s.w && y>=s.y && y<s.y+s.h;
    };
    const back=RAW.dungeon.stairs.find(s=>s.own==='L'+t.to && inside(s,dest));
    if (!back || back.drop || back.blocked || back.to!==t.from) return false;
    const origin=landing(back);
    return !!origin && inside(t,origin) && onFloor(t.to,cc(ci(dest.x)),cc(ci(dest.y)));
  }

  // ── monsters and treasure from each room's stock ──
  function groupsFor(l,only=null) {
    const L = LEVELS[l], out = [];
    const saved=ON.site?CampaignDungeons.active.state.foes:{};
    const cell=(x,y)=>Math.floor(x*1.5+1e-9)+','+Math.floor(y*1.5+1e-9);
    const occupied=new Set(Object.entries(saved).filter(([id,v])=>id.startsWith('L'+l+'-')&&Array.isArray(v))
      .flatMap(([,v])=>v.filter(f=>f&&!f.dead&&!f.fled).map(f=>cell(f.x,f.y))));
    L.rooms.forEach(({ p, poly }) => {
      if(only&&only.id!==p.id)return;
      if(only)p=only;
      const wave=p.settlers, m = wave?.monster || p.stock.monster; if (!m || !window.ADNDRoad?.statBlock) return;
      const flag=reason=>{p.review=m.name+' × '+m.number+' · '+reason;};
      delete p.review;
      if(!m.osricId)return flag('No matching bestiary entry');
      const r = OSRICDungeon.mulberry32(OSRICDungeon.seedOf(ON.seed) + l * 1000 + p.id), type = 'dg:' + m.osricId;
      if (!ADNDMonsters.get(type)) { const M = ADNDRoad.statBlock(m.osricId, r); if (M.gmOnly) return flag(M.gmAttack); ADNDMonsters.register(type, M); }
      const stats=ADNDMonsters.get(type);
      if(stats.gmAttack||stats.gmEffect)flag(stats.gmAttack||stats.gmEffect);
      // Keep replacement positions independent of which stat blocks this browser already cached.
      const spots = spotsIn(poly, wave?OSRICDungeon.mulberry32(OSRICDungeon.seedOf(wave.seed+'-position')):r), n = Math.min((m.number || 1)+(p.faction?.extra||0)+(p.faction?.command?.roles.length||0), spots.length);
      if (!n) return;
      const gid=wave?.id || 'L' + l + '-r' + p.id;
      // Recruits must not overlap surviving members who moved since creation.
      if(p.faction?.extra&&saved[gid]){
        const start=saved[gid].length;
        const free=spots.filter(pos=>!occupied.has(cell(...pos)));
        for(let i=start;i<n&&free.length;i++)spots[i]=free.shift();
      }
      const nm0 = m.name.replace(/^(.*?),\s*(.*)$/, '$2 $1'), nm = nm0.charAt(0).toUpperCase() + nm0.slice(1).toLowerCase();   // the dungeon table's name, "Rat, Giant" → "Giant rat"
      out.push({ id:gid, cacheSeed:(wave?.conquest||wave?.relocation)?null:wave?.seed, faction:p.faction, name: nm, level: 'L' + l, aggro: 6, leash: 10,
        intro: n > 1 ? n + ' ' + nm.toLowerCase() + (/(s|men)$/.test(nm) ? '' : 's') + ' are here!' : 'A ' + nm.toLowerCase() + ' is here!',
        members: spots.slice(0, n).map(([x, y],i) => ({
          type,x,y,...(p.faction?.command?DungeonCommand.member(p.faction,i,type):null)
        })) });
    });
    return out;
  }
  function spotsIn(poly, r) {
    const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), Gs = (10 / 3) / 5, out = [];
    for (let j = Math.floor(Math.min(...ys) / Gs); j * Gs < Math.max(...ys); j++) for (let i = Math.floor(Math.min(...xs) / Gs); i * Gs < Math.max(...xs); i++) {
      const x = (i + .5) * Gs, y = (j + .5) * Gs, e = .55;
      if (pip(x, y, poly) && pip(x - e, y, poly) && pip(x + e, y, poly) && pip(x, y - e, poly) && pip(x, y + e, poly)) out.push([x, y]);
    }
    for (let i = out.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; }
    return out;
  }
  // New arrivals bring modest spoils in addition to normal carried loot.
  // Keep an emptied cache as its own receipt, exactly like original hoards.
  function spoils(groups,foes) {
    if(!ON?.site)return;
    let changed=false;
    for(const g of groups){
      if(!g.cacheSeed || g.level!==LV)continue;
      const id='cache-'+g.id;
      if(LOOT.some(c=>c.id===id))continue;
      const members=foes.filter(f=>f.gid===g.id);
      if(!members.length || members.some(f=>f.warCleared||(!f.dead&&!f.fled&&!f.surrendered)))continue;
      const rnd=OSRICDungeon.mulberry32(OSRICDungeon.seedOf(g.cacheSeed+'-spoils'));
      const roll=n=>1+Math.floor(rnd()*n), depth=Number(LV.slice(1));
      const coins={cp:0,sp:roll(10)+roll(10),ep:0,gp:depth*(roll(6)+roll(6)),pp:0};
      const items=roll(12)===1?[ADNDTreasure.gem(rnd)]:[];
      const {x,y}=g.members[0];
      LOOT.push({id,level:LV,x,y,name:'Newcomers’ cache',kind:'hoard',coins,items});
      changed=true;
    }
    if(changed){saveLoot();nar('The new inhabitants left a cache of valuables behind.');}
  }
  function placeTreasure() {
    const l = +String(LV).slice(1), L = LEVELS[l]; if (!L) return;
    let made = false;
    L.rooms.forEach(({ p, poly }) => {
      const t = p.stock.treasure, id = 'dg-' + ON.seed + '-L' + l + '-' + p.id; if (!t || LOOT.some((x) => x.id === id)) return;
      const r = OSRICDungeon.mulberry32(OSRICDungeon.seedOf(ON.seed) + l * 2000 + p.id), items = [];
      for (let i = 0; i < (t.gems || 0); i++) items.push(ADNDTreasure.gem(r));
      for (let i = 0; i < (t.jewellery || 0); i++) items.push(ADNDTreasure.jewel(r));
      // A separate stream keeps existing treasure locations and gems stable.
      const magicRoll = OSRICDungeon.mulberry32(OSRICDungeon.seedOf(id + '-magic'));
      for (let i = 0; i < (t.magic || 0); i++) items.push(...ADNDTreasure.magicFind('any', magicRoll));
      const xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]), sp = spotsIn(poly, r)[0] || [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
      const name = String(t.container || 'A hoard').replace(/^./, (ch) => ch.toUpperCase());
      LOOT.push({ id, level: 'L' + l, x: sp[0], y: sp[1], name, kind: 'hoard', coins: { cp: t.cp || 0, sp: t.sp || 0, ep: t.ep || 0, gp: t.gp || 0, pp: t.pp || 0 }, items,
        hidden: !!t.hidden, found: !t.hidden, guard: t.guard || '', hideNote: t.hidden || '', room: poly });
      made = true;
    });
    if (made) saveLoot();
  }
  // Searching a room for a turn turns up treasure hidden in it (D-11). Returns a line to tell, or ''.
  function search(actor, within) {
    if (SC !== 'dungeon') return '';
    const here = LOOT.filter((c) => c.hidden && !c.found && c.level === LV && within(c.x,c.y));
    const tr = window.ADNDTraps ? ADNDTraps.search(actor, within) : '';
    if (!here.length) return tr;
    here.forEach((c) => { c.found = true; });
    saveLoot();
    return here.map((c) => 'Your search turns up hidden treasure' + (c.hideNote ? ' (' + c.hideNote.toLowerCase().replace(/\.$/, '') + ')' : '') + ': ' + c.name.toLowerCase() + '.').concat(tr ? [tr] : []).join(' ');
  }

  // ── the scene ──
  function register() {
    const levels = [], stairs = [], places = [];
    Object.keys(LEVELS).map(Number).sort((a, b) => a - b).forEach((l) => {
      const L = LEVELS[l]; if (!L.img) L.img = paint(L);
      levels.push({ id: 'L' + l, name: 'Level ' + l, image: L.img, dark: true, elevation: -10 * l, walls: L.walls, doors: L.doors, lights: [] });
      const S2 = stairsFor(l); stairs.push(...S2.stairs);
      if (l === 1) {
        const st = L.rooms.find((x) => x.p.stock.start) || L.rooms[0], xs = st.poly.map((q) => q[0]), ys = st.poly.map((q) => q[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        L.start = { level: 'L1', x: cx, y: pip(cx, cy + 2, st.poly) ? cy + 2 : cy };
        places.push({ id: 'surface', name: 'Way out to the surface', label: 'Way out ↑', x: cx, y: Math.min(...ys) + .8, kind: 'exit', level: 'L1' });
        S2.exits.forEach((e, i) => places.push({ id: 'surface' + i, name: 'Stairs up to the surface', label: 'Stairs up ↑', x: e.x, y: e.y, kind: 'exit', level: 'L1' }));
      }
    });
    const names = {}; levels.forEach((x) => { names[x.id] = x.name; });
    SCENES.dungeon = { name: ON.name || 'The dungeon', file: null, encounters: '(dungeon)', start: LEVELS[1].start, lobbyPx: 33, levelNames: names, places, dungeon: true };
    RAW.dungeon = { format: 'gcc-scene/2', id: 'dungeon', name: ON.name || 'The dungeon', cols: (FRAME.x2 - FRAME.x1) * SQ, rows: (FRAME.y2 - FRAME.y1) * SQ, ftPerSquare: 5, levels, stairs };
    const groups = []; Object.keys(LEVELS).forEach((l) => groups.push(...groupsFor(+l)));
    RAW.dungeon.generatedEncounters = { scene: 'dungeon', groups };
  }
  async function build(cfg, upTo) {
    ON = cfg; GEN = makeGen(cfg); if (window.ADNDTraps) ADNDTraps.reset(); FRAME = null; ARR = {}; LEVELS = {};
    const ok = await genTo(Math.max(1, upTo || 1));
    if(ok===null)return null;
    register(); return ok;
  }

  // ── entering, stairs, leaving ──
  // Read inventory without splitting torch stacks, lighting anything or consuming oil.
  function carriedLight(c){
    const rows=(c?.items||[]).filter(r=>r&&!r.treasure&&Number(r.qty??1)>0&&!awayOf(c,r));
    if(rows.some(r=>isTorchRow(r)&&(!r.st||r.st.burn>0)))return 'torch';
    if(rows.some(isLanternRow))return rows.some(r=>isLanternRow(r)&&r.st?.fuel>0)||rows.some(isOilRow)?'lantern':'dry';
    return '';
  }
  function lightNotice(inside=false){
    if(!CUR?.items)return '';
    const source=carriedLight(CUR);
    const prefix=inside?'It is dark. ':'Dungeon lighting · ';
    if(source==='torch'||source==='lantern'){
      if(curWeapon().twoHand)return prefix+'Ready a one-handed weapon to use your '+source+'.';
      return prefix+(inside?'Press 5 to light your '+source+'.':'You have a '+source+'. Press 5 after entering to light it.');
    }
    const other=party().find(a=>a.ch&&aHp(a)>0&&!a.stay&&!a.carried&&!a.fallen&&['torch','lantern'].includes(carriedLight(a.ch)));
    const reason=source==='dry'?'Your lantern needs oil.':'You have no usable torch or lantern.';
    const tip=other?'Transfer a light from '+aFirst(other)+' to the leader.':inside?'Check your party’s gear or use a light spell.':'The trader sells torches and lamp oil.';
    return prefix+reason+' '+tip;
  }
  function darknessNotice(){
    if(!torchLit&&!spellLights().length&&!infraSq()&&!allyInfra().length)toast(lightNotice(true));
  }
  async function enterSite(id) {
    if (partyRecovering() || SC!=='hommlet') return false;
    const owner=CUR;
    const cfg=await CampaignDungeons.open(id,owner);
    let ok=false;
    try {
      if(CUR!==owner || SC!=='hommlet')return false;
      ok=await begin(cfg,true);
      return ok;
    } finally { if(!ok)await CampaignDungeons.close(); }
  }
  async function begin(cfg,shared=false) {
    if(!shared && CampaignDungeons.active)return false;
    const owner = CUR, list = shared?{entries:[]}:index(owner);
    if (!list || partyRecovering()) { if (partyRecovering()) recoveringWin(); return false; }
    const seed = String(cfg.seed), old = list.entries.find(x=>x.seed===seed);
    const C = shared ? cfg : old || {seed, start:cfg.start || 'random', maxLevel:1};
    if (!old && cfg.size && cfg.size !== 'classic') {
      C.plan = OSRICDungeon.plan(seed,cfg.size,cfg.rooms,cfg.depth);
    }
    const prev = {GEN, ON, FRAME, ARR, LEVELS, scene:SCENES.dungeon, raw:RAW.dungeon};
    toast('Building the dungeon…');
    let entered = false, switched = false;
    try {
      if (!await build(C, C.maxLevel) || CUR !== owner) return false;
      if (!shared && !activate(owner, C, true)) return false;
      switched = !shared;
      if (await travelTo('dungeon', SCENES.dungeon.start, shared ? 'You descend into '+C.name+'.' : old ? 'You climb back down into the dungeon.' : 'A dark stair leads down from a ruined well-head. You descend into the dark.')===false) return false;
      entered = true;
    } finally {
      if (!entered && CUR === owner && ON === C) {
        if (switched) write(directory(owner), list);
        ({GEN, ON, FRAME, ARR, LEVELS} = prev);
        if (prev.scene) SCENES.dungeon = prev.scene; else delete SCENES.dungeon;
        if (prev.raw) RAW.dungeon = prev.raw; else delete RAW.dungeon;
        window.ADNDTraps?.reset();
      }
    }
    placeTreasure(); hud(); draw();
    warSigns(1);
    darknessNotice();
    return true;
  }
  // before the game loads a character's saved place: rebuild their dungeon if that is where they are
  async function restore(c,entry=null) {
    const loc=ADNDWhere.get(c._id);
    if(entry){
      if(loc?.kind!=='world'||!loc.sub||partyRecovering()||curHp()<=0||await ADNDParty.seatOf(ADNDWhere.camp(),c._id))
        throw Error('Enter from the world map with a solo character or personal party at the entrance.');
    }
    if (entry || (loc?.scene==='dungeon' && loc.site)) {
      const cfg=await CampaignDungeons.open(entry||loc.site,c,!entry,entry?loc:null);
      try{
        if(entry)cfg.worldEntrance={site:entry,col:loc.col,row:loc.row,hex:loc.hex,sub:loc.sub};
        const level=entry?1:Number(String(loc.level||'L1').slice(1));
        if(CUR!==c || !Number.isInteger(level) || level<1 || level>cfg.plan.targets.length ||
            !await build(cfg,level))throw Error('Could not restore the campaign floor.');
        if(entry&&!ADNDWhere.saved(c._id,loc))throw Error('Party moved during entry.');
        return true;
      }catch(e){await CampaignDungeons.close();throw e;}
    }
    const C = cfgOf(c);
    if (!C) {
      GEN = ON = FRAME = null; ARR = {}; LEVELS = {};
      delete SCENES.dungeon; delete RAW.dungeon;
      window.ADNDTraps?.reset();
      return false;
    }
    await build(C, C.maxLevel || 1);
    return true;
  }
  function warSigns(level){
    const restock=LEVELS[level]?.restock;
    if(!restock?.recent)return;
    restock.recent=false;
    logl('Broken weapons and overlapping tracks suggest a recent clash between rival bands.');
  }
  async function takeStairs(t) {
    if (t.blocked) { nar(t.blocked); stairHold = true; return; }
    const to = t.to;
    let td = '';
    if (t.drop && window.ADNDTraps) { td = ADNDTraps.trapDoor(t); if (td === 'held') { stairHold = true; hud(); draw(); return; } }
    if (!LEVELS[to]) { toast('You go down into the dark…'); const ok = await genTo(to); if(ok===null)return false; register(); if (!ok || !LEVELS[to]) { nar(t.drop ? 'The chute is choked with rubble a little way down. You climb back out.' : 'Rubble chokes the stairs a little way down.'); stairHold = true; return; } }
    if (!t.drop && !connected(t)) {
      stairHold=true;nar('These stairs have no safe return landing. You stay on this floor.');draw();return false;
    }
    const at = landing(t);
    if (!at || !onFloor(to, at.x, at.y)) { nar('The stairs end in fallen stone. There is no way through.'); stairHold = true; return; }
    if(!t.drop && !confirmDeparture(false)){stairHold=true;return false;}
    const up = to < (+String(LV).slice(1));
    if(!await loadScene('dungeon', 'L' + to))return false; buildSegs();
    tok.x = cc(ci(at.x)); tok.y = cc(ci(at.y)); stairHold = true; follow = true; placeParty(); savePos(); addMinutes(CUR, 1);
    placeTreasure();
    nar(td === 'known' ? 'You lower yourself into the trap door and slide down the chute to level ' + to + '.' : t.drop ? 'The floor gives way under you — a trap door! You drop down a chute to level ' + to + '.' : up ? 'You climb up to level ' + to + '.' : 'You go down to level ' + to + ' of the dungeon.');
    logl('Stairs to level ' + to + '.');
    warSigns(to);
    darknessNotice();
    hud(); draw();
    if (td === 'fell') await ADNDTraps.landed();
  }
  // put the character on level `to` at the floor nearest (x, y) — a chute, an elevator room, a teleporter
  async function dropTo(to, x, y, text) {
    if (to > (ON.plan?.targets.length || MAXLV)) return false;
    if (!LEVELS[to]) { toast('You go down into the dark…'); const ok = await genTo(to); if(ok===null)return false; register(); if (!ok || !LEVELS[to]) return false; }
    let at = null;
    for (let r = 0; r < 60 && !at; r += .5) for (let a = 0; a < 16 && !at; a++) { const px = x + Math.cos(a * Math.PI / 8) * r, py = y + Math.sin(a * Math.PI / 8) * r; if (onFloor(to, px, py)) at = { x: px, y: py }; }
    if (!at) return false;
    const was = +String(LV).slice(1);
    if (was !== to) { if(!await loadScene('dungeon', 'L' + to))return false; buildSegs(); }
    tok.x = cc(ci(at.x)); tok.y = cc(ci(at.y)); visCache = null; stairHold = true; follow = true; placeParty(); savePos(); addMinutes(CUR, 1);
    placeTreasure();
    if (text) nar(text);
    if (was !== to) {logl('Now on level ' + to + '.');warSigns(to);}
    hud(); draw();
    return true;
  }
  window.ADNDDungeon = { lightNotice, saved: c => index(c)?.entries || [], recordKey, readRecord, write, begin, enterSite, restore, arrival(){warSigns(1);darknessNotice();}, connected, takeStairs, search, spoils, placeTreasure, cfgOf, dropTo, groupsFor, spotsIn, pip, get on() { return ON; }, get gen() { return GEN; }, get levels() { return LEVELS; } };
})();
