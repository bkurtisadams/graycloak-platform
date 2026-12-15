// gcc-world-map.js v0.4.0 — 2026-12-08
// v0.4.0: buildSubhex paints the subhex map as country (approved mockup, Dec 2026): same-coloured subhexes merge into
//         areas with softened edges, and the symbols are scattered at a size set by the zoom, not by the subhex.
// v0.3.0 — 2026-12-07
// v0.3.0: buildSubhex(cells, R) draws the 3-mile subhex map in the same style as the world hexes (approved mockup,
//         Dec 2026): the same terrain colours, with small trees, hill arcs, peaks, reeds and sand in each subhex.
// v0.2.0 — 2026-12-06
// v0.2.0: plains and clear land pale green (as on the Darlene map), barrens dusty olive; only deserts stay sand-coloured.
// Draws the World of Greyhawk map from the hex data instead of the Darlene scan: terrain fills, water shaded by
// distance from shore, coastlines traced along land/water hex edges, terrain symbols, and the area names in
// gcc-world-names.js. Every layer is a handful of aggregated <path>/<text> elements so 14,000 hexes stay cheap.
// The page supplies its grid geometry through GCCWorldMap.init({...}); build() returns the art group (drawn
// under the hex cells) and buildNames() the label group (drawn over rivers and roads, under landmarks).
(function(){
  const NS = 'http://www.w3.org/2000/svg';
  const FILL = {
    clear: '#d6dba8', plains: '#c6d197', barrens: '#bcb889', desert: '#e3c98c',
    hills: '#b9a56e', forest_hills: '#9fa266', mountains: '#9a8670',
    forest: '#7f9858', hardwood: '#7f9858', conifer: '#6f8a52', jungle: '#5f7f45', swamp: '#8a9670',
  };
  const WATER_BANDS = ['#7fabbb', '#6898ab', '#5b879a', '#4d7a8e', '#436f84', '#3a6378'];
  const BAND_AT = d => d <= 1 ? 0 : d === 2 ? 1 : d <= 3 ? 2 : d <= 5 ? 3 : d <= 8 ? 4 : 5;
  const LABEL = {
    water:     { fill: '#e6eef0', font: 'Cinzel, serif', weight: 700, op: .8 },
    forest:    { fill: '#24391b', font: 'Cinzel, serif', weight: 700, op: .78 },
    mountains: { fill: '#3d3024', font: 'Cinzel, serif', weight: 700, op: .8 },
    hills:     { fill: '#4f3c1c', font: 'Cinzel, serif', weight: 700, op: .78 },
    marsh:     { fill: '#33422a', font: 'Cinzel, serif', weight: 700, op: .78 },
    desert:    { fill: '#6e5629', font: 'Cinzel, serif', weight: 700, op: .78 },
    plains:    { fill: '#5a4a2c', font: 'Cinzel, serif', weight: 700, op: .72 },
    realm:     { fill: '#7a2e1c', font: 'Cinzel, serif', weight: 600, op: .55 },
  };
  const SIZE = { xl: 60, lg: 34, md: 22, sm: 15, xs: 11 };
  const REALM_SIZE = 15;

  let G = null;
  const isWater = t => !t || String(t).startsWith('water');

  function init(geom){ G = geom; }

  function hash(c, r, k){
    let h = (c * 73856093) ^ (r * 19349663) ^ (k * 83492791);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const f = n => n.toFixed(1), f2 = n => n.toFixed(2);

  function terrainGrid(){
    const t = [];
    for (let c = 0; c < G.cols; c++){
      t[c] = [];
      for (let r = 0; r < G.rows; r++) t[c][r] = G.terrainAt(c, r);
    }
    return t;
  }
  function neighbours(c, r){
    const odd = c % 2 === 1;
    const off = odd ? [[0,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]] : [[0,-1],[1,-1],[1,0],[0,1],[-1,0],[-1,-1]];
    return off.map(([dc, dr]) => [c + dc, r + dr]);
  }
  function shoreDistance(t){
    const d = t.map(col => col.map(() => Infinity));
    const q = [];
    for (let c = 0; c < G.cols; c++) for (let r = 0; r < G.rows; r++){
      if (isWater(t[c][r])) continue;
      d[c][r] = 0; q.push([c, r]);
    }
    for (let i = 0; i < q.length; i++){
      const [c, r] = q[i];
      for (const [nc, nr] of neighbours(c, r)){
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows) continue;
        if (d[nc][nr] !== Infinity) continue;
        d[nc][nr] = d[c][r] + 1; q.push([nc, nr]);
      }
    }
    return d;
  }
  function hexD(c, r, grow){
    const ctr = G.center(c, r);
    return G.corners(c, r).map(([x, y], i) => {
      const s = G.toStage(ctr.x + (x - ctr.x) * grow, ctr.y + (y - ctr.y) * grow);
      return (i ? 'L' : 'M') + f(s.x) + ' ' + f(s.y);
    }).join('') + 'Z';
  }
  function el(tag, attrs, parent){
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // Symbols in hex-local units (hex radius 20), offset by the stage centre.
  const TREES = [[-8,-6],[5,-8],[-2,2],[8,3],[-7,9],[3,10]];
  function symbols(t, c, r, sx, sy, out){
    const ter = t[c][r];
    const j = k => (hash(c, r, k) - .5) * 3;
    if (ter === 'hardwood' || ter === 'forest' || ter === 'jungle'){
      const n = ter === 'jungle' ? 6 : 5, rad = ter === 'jungle' ? 4.2 : 3.8;
      for (let i = 0; i < n; i++){
        const x = sx + TREES[i][0] + j(i), y = sy + TREES[i][1] + j(i + 9);
        out.trunk.push(`M${f(x)} ${f(y + 5)}V${f(y + 1)}`);
        (ter === 'jungle' ? out.jungle : out.canopy).push(`M${f(x - rad)} ${f(y - 1.5)}a${rad} ${rad} 0 1 0 ${f(2 * rad)} 0a${rad} ${rad} 0 1 0 ${f(-2 * rad)} 0`);
      }
    } else if (ter === 'conifer'){
      for (let i = 0; i < 5; i++){
        const x = sx + TREES[i][0] + j(i), y = sy + TREES[i][1] + j(i + 9);
        out.trunk.push(`M${f(x)} ${f(y + 5)}V${f(y + 2)}`);
        out.conifer.push(`M${f(x)} ${f(y - 6)}L${f(x + 4)} ${f(y + 2.5)}L${f(x - 4)} ${f(y + 2.5)}Z`);
      }
    } else if (ter === 'hills' || ter === 'forest_hills'){
      for (const [hx, hy] of ter === 'hills' ? [[-9,-2],[1,-7],[-1,6],[7,2]] : [[-8,-3],[3,4]]){
        const x = sx + hx + j(hx), y = sy + hy + j(hy);
        out.hill.push(`M${f(x - 5)} ${f(y)}q5 -6.5 10 0`);
      }
      if (ter === 'forest_hills') for (const [tx, ty] of [[5,-6],[-4,8]]){
        const x = sx + tx, y = sy + ty;
        out.trunk.push(`M${f(x)} ${f(y + 4)}V${f(y + 1)}`);
        out.canopy.push(`M${f(x - 3.2)} ${f(y - 1)}a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0 -6.4 0`);
      }
    } else if (ter === 'mountains'){
      for (const [mx, my, h] of [[-7,4,13],[5,2,15],[-1,-7,10]]){
        const x = sx + mx + j(mx), y = sy + my + j(my), w = h * .6;
        out.peak.push(`M${f(x - w)} ${f(y + h / 2)}L${f(x)} ${f(y - h / 2)}L${f(x + w)} ${f(y + h / 2)}Z`);
        out.shade.push(`M${f(x)} ${f(y - h / 2)}L${f(x + w)} ${f(y + h / 2)}L${f(x + w * .15)} ${f(y + h / 2)}Z`);
      }
    } else if (ter === 'swamp'){
      for (const [mx, my] of [[-8,-4],[5,-6],[-2,5],[8,6]]){
        const x = sx + mx + j(mx), y = sy + my + j(my);
        out.tuft.push(`M${f(x - 4)} ${f(y)}h8M${f(x - 1.5)} ${f(y)}l-2 -4M${f(x)} ${f(y)}v-5M${f(x + 1.5)} ${f(y)}l2 -4`);
      }
    } else if (ter === 'desert' || ter === 'barrens'){
      const n = ter === 'desert' ? 7 : 4;
      for (let i = 0; i < n; i++){
        const x = sx + (hash(c, r, i) - .5) * 24, y = sy + (hash(c, r, i + 20) - .5) * 24;
        out.dot.push(`M${f(x - .9)} ${f(y)}a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0`);
      }
    }
  }

  function build(){
    const g = el('g', { id: 'world-art' });
    g.style.pointerEvents = 'none';
    if (!G) return g;
    const t = terrainGrid(), dist = shoreDistance(t);
    const fills = {}, out = { trunk: [], canopy: [], jungle: [], conifer: [], hill: [], peak: [], shade: [], tuft: [], dot: [] };
    const coast = [];
    for (let c = 0; c < G.cols; c++) for (let r = 0; r < G.rows; r++){
      const ter = t[c][r];
      const color = isWater(ter) ? WATER_BANDS[BAND_AT(dist[c][r])] : (FILL[ter] || FILL.plains);
      (fills[color] = fills[color] || []).push(hexD(c, r, 1));
      if (isWater(ter)) continue;
      const ctr = G.center(c, r), s = G.toStage(ctr.x, ctr.y);
      symbols(t, c, r, s.x, s.y, out);
      const cs = G.corners(c, r);
      for (const [nc, nr] of neighbours(c, r)){
        if (nc < 0 || nr < 0 || nc >= G.cols || nr >= G.rows || !isWater(t[nc][nr])) continue;
        const nctr = G.center(nc, nr);
        const two = cs.map(([x, y]) => ({ x, y, d: (x - nctr.x) ** 2 + (y - nctr.y) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 2);
        const a = G.toStage(two[0].x, two[0].y), b = G.toStage(two[1].x, two[1].y);
        coast.push(`M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`);
      }
    }
    const waterFirst = Object.keys(fills).sort((a, b) => WATER_BANDS.includes(b) - WATER_BANDS.includes(a));
    let landStarted = false;
    for (const color of waterFirst){
      if (!WATER_BANDS.includes(color) && !landStarted){
        landStarted = true;
        el('path', { d: coast.join(''), fill: 'none', stroke: '#b4d0d6', 'stroke-width': 9, 'stroke-opacity': .55, 'stroke-linecap': 'round' }, g);
      }
      el('path', { d: fills[color].join(''), fill: color, stroke: color, 'stroke-width': .7, 'stroke-linejoin': 'round' }, g);
    }
    const S = (k, a) => out[k].length && el('path', Object.assign({ d: out[k].join('') }, a), g);
    S('dot',    { fill: '#a88f58' });
    S('hill',   { fill: 'none', stroke: '#7d6638', 'stroke-width': 1.3, 'stroke-linecap': 'round' });
    S('tuft',   { fill: 'none', stroke: '#4f5f3c', 'stroke-width': .9, 'stroke-linecap': 'round' });
    S('peak',   { fill: '#b9a993', stroke: '#5a4a38', 'stroke-width': 1, 'stroke-linejoin': 'round' });
    S('shade',  { fill: '#7f6c58' });
    S('trunk',  { fill: 'none', stroke: '#4b3a22', 'stroke-width': 1 });
    S('conifer',{ fill: '#4f6e3c', stroke: '#33492a', 'stroke-width': .7, 'stroke-linejoin': 'round' });
    S('canopy', { fill: '#5f7c40', stroke: '#3f5530', 'stroke-width': .7 });
    S('jungle', { fill: '#4a6b34', stroke: '#2f4722', 'stroke-width': .7 });
    el('path', { d: coast.join(''), fill: 'none', stroke: '#24404a', 'stroke-width': 2, 'stroke-linecap': 'round' }, g);
    return g;
  }

  function buildNames(opts){
    const g = el('g', { id: 'world-names' });
    g.style.pointerEvents = 'none';
    if (!G || !window.GCCWorldNames) return g;
    const showRealms = !opts || opts.realms !== false;
    const rs = G.rowStep();
    for (const n of window.GCCWorldNames.all()){
      if (n.kind === 'realm' && !showRealms) continue;
      const st = LABEL[n.kind] || LABEL.plains;
      const [col, row] = n.at;
      const p = G.toStage(G.offsetX + col * G.colStep(), G.offsetY + row * rs + rs * .25);
      const size = n.kind === 'realm' ? REALM_SIZE * (n.size === 'lg' ? 1.4 : 1) : SIZE[n.size || 'md'];
      const lines = n.name.toUpperCase().split('\n');
      const lh = size * 1.08;
      const text = el('text', {
        x: f(p.x), y: f(p.y - (lines.length - 1) * lh / 2),
        'text-anchor': 'middle', 'dominant-baseline': 'central',
        'font-family': st.font, 'font-weight': st.weight, 'font-size': size,
        'letter-spacing': f(size * (n.kind === 'realm' ? .12 : .2)),
        fill: st.fill, 'fill-opacity': st.op,
        class: 'wm-name wm-name-' + n.kind,
      }, g);
      if (n.rot) text.setAttribute('transform', `rotate(${n.rot} ${f(p.x)} ${f(p.y)})`);
      lines.forEach((ln, i) => {
        const ts = el('tspan', { x: f(p.x) }, text);
        if (i) ts.setAttribute('dy', f(lh));
        ts.textContent = ln;
      });
    }
    return g;
  }

  // ── The subhex map in the world-map style ──
  // cells: [{ x, y (stage), t (terrain key), Q, R, fog }]; R: the subhex radius in stage units. Returns one <g> with a
  // path per colour and per symbol kind (cheap however many cells are in view).
  const FOG = '#2b2620';
  function subFill(t){
    if (isWater(t)) return t === 'water_fresh' ? WATER_BANDS[0] : t === 'water_inland_sea' ? WATER_BANDS[2] : t === 'water_deep' ? WATER_BANDS[4] : WATER_BANDS[1];
    return FILL[t] || (t === 'clear' ? FILL.clear : FILL.plains);
  }
  // v0.4.0: painted. Subhexes of one colour merge into one area with a softened edge; trees, hills, peaks, reeds and
  // sand are scattered over the areas at a size set by the zoom (opts.zoom), not by the subhex, and thin out as the
  // map zooms out. Fogged subhexes are drawn last as plain hexes.
  const SUB_DIRS = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  const SUB_CORNER = [[2,0],[1,1],[-1,1],[-2,0],[-1,-1],[1,-1]];
  const SUB_GROUP = { hardwood: 'wood', forest: 'wood', jungle: 'jungle', conifer: 'conifer', forest_hills: 'fhills',
    hills: 'hills', mountains: 'mtn', swamp: 'swamp', desert: 'sand', barrens: 'sand', plains: 'grass' };
  const SUB_ORDER = [FILL.clear, FILL.plains, FILL.barrens, FILL.desert, FILL.hills, FILL.mountains, FILL.forest_hills,
    FILL.swamp, FILL.forest, FILL.conifer, FILL.jungle];
  const SUB_WOOD = new Set([FILL.forest, FILL.conifer, FILL.jungle, FILL.forest_hills]);
  function buildSubhex(cells, R, opts){
    const g = el('g', { class: 'subhex-art' });
    if (!cells.length) return g;
    const zoom = Math.max(.5, (opts && opts.zoom) || 4);
    const zq = Math.pow(1.5, Math.round(Math.log(zoom) / Math.log(1.5)));
    const u = 3.6 * Math.pow(zq, .4) / zq, px = 1 / zq;
    const SQ3 = Math.sqrt(3), byKey = new Map();
    for (const c of cells){ c.fillKey = c.fog ? FOG : subFill(c.t); byKey.set(c.Q + ',' + c.R, c); }
    const corner = (c, i) => [c.x + R * SUB_CORNER[i][0] / 2, c.y + R * SUB_CORNER[i][1] * SQ3 / 2];
    const raw = {}, edges = {}, shore = new Map();
    for (const c of cells){
      let d = '';
      for (let i = 0; i < 6; i++){ const a = Math.PI / 3 * i; d += (i ? 'L' : 'M') + f(c.x + R * 1.03 * Math.cos(a)) + ' ' + f(c.y + R * 1.03 * Math.sin(a)); }
      (raw[c.fillKey] = raw[c.fillKey] || []).push(d + 'Z');
      if (c.fog) continue;
      for (let i = 0; i < 6; i++){
        const n = byKey.get((c.Q + SUB_DIRS[i][0]) + ',' + (c.R + SUB_DIRS[i][1]));
        if (n && n.fillKey === c.fillKey) continue;
        const a = SUB_CORNER[i], b = SUB_CORNER[(i + 1) % 6], vx = 3 * c.Q, vy = 2 * c.R + c.Q;
        const start = (vx + a[0]) + ',' + (vy + a[1]);
        const edge = { p: corner(c, i), next: (vx + b[0]) + ',' + (vy + b[1]) };
        (edges[c.fillKey] ||= new Map()).set(start, edge);
        // Trace water as one body. Depth and lake colour changes are not coasts.
        if (WATER_BANDS.includes(c.fillKey) && (!n || !WATER_BANDS.includes(n.fillKey))) shore.set(start, edge);
      }
    }
    for (const fill in raw) if (fill !== FOG) el('path', { d: raw[fill].join(''), fill }, g);
    const smooth = E => {
      let d = '';
      const used = new Set();
      for (const k0 of E.keys()){
        if (used.has(k0)) continue;
        const L = [];
        for (let k = k0; E.has(k) && !used.has(k); k = E.get(k).next){ used.add(k); L.push(E.get(k).p); }
        const n = L.length;
        if (n < 3) continue;
        d += 'M' + f((L[0][0] + L[1][0]) / 2) + ' ' + f((L[0][1] + L[1][1]) / 2);
        for (let i = 1; i <= n; i++){
          const v = L[i % n], w = L[(i + 1) % n];
          d += 'Q' + f(v[0]) + ' ' + f(v[1]) + ' ' + f((v[0] + w[0]) / 2) + ' ' + f((v[1] + w[1]) / 2);
        }
        d += 'Z';
      }
      return d;
    };
    const fillsInOrder = SUB_ORDER.filter((c, i) => edges[c] && SUB_ORDER.indexOf(c) === i)
      .concat(Object.keys(edges).filter(c => !SUB_ORDER.includes(c)));
    for (const fill of fillsInOrder){
      const wood = SUB_WOOD.has(fill), water = WATER_BANDS.includes(fill);
      // Soften land transitions without changing the terrain used for travel.
      const d = smooth(edges[fill]);
      if (!water) el('path', { d, fill: 'none', stroke: fill, 'stroke-width': f2(Math.min(.55*R,4*px)), 'stroke-opacity': .32 }, g);
      el('path', { d, fill, stroke: water ? 'none' : wood ? '#3f5a2a' : '#5a4a2c',
        'stroke-opacity': wood ? .32 : .12, 'stroke-width': f2((wood ? 1 : .7)*px), 'stroke-linejoin': 'round' }, g);
    }
    if (shore.size) el('path', { class: 'subhex-shore', d: smooth(shore), fill: 'none',
      stroke: '#24404a', 'stroke-opacity': .65, 'stroke-width': f2(1.5*px), 'stroke-linejoin': 'round' }, g);
    if (!opts || opts.glyphs !== false){
      const c0 = cells[0];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const c of cells){ if (c.x < minX) minX = c.x; if (c.x > maxX) maxX = c.x; if (c.y < minY) minY = c.y; if (c.y > maxY) maxY = c.y; }
      const groupAt = (x, y) => {
        const dx = x - c0.x, dy = y - c0.y;
        const qf = (2 / 3) * dx / R, rf = (-dx / 3 + SQ3 * dy / 3) / R, sf = -qf - rf;
        let q = Math.round(qf), r = Math.round(rf);
        const s = Math.round(sf), dq = Math.abs(q - qf), dr = Math.abs(r - rf), ds = Math.abs(s - sf);
        if (dq > dr && dq > ds) q = -r - s; else if (dr > ds) r = -q - s;
        const c = byKey.get((c0.Q + q) + ',' + (c0.R + r));
        return c && !c.fog ? SUB_GROUP[c.t] : null;
      };
      const lv = Math.round(Math.log(zq) / Math.log(1.5));
      const scatter = (groups, sp, seed, draw, prob) => {
        const rs = sp * .82;
        for (let iy = Math.floor(minY / rs) - 1; iy * rs < maxY + sp; iy++){
          const row = [];
          for (let ix = Math.floor(minX / sp) - 1; ix * sp < maxX + sp; ix++){
            if (prob && hash(ix, iy, seed + 9 + lv * 101) > prob) continue;
            const x = ix * sp + ((iy & 1) ? sp / 2 : 0) + (hash(ix, iy, seed + lv * 101) - .5) * sp * .62;
            const y = iy * rs + (hash(ix, iy, seed + 1 + lv * 101) - .5) * sp * .5;
            const grp = groupAt(x, y);
            if (grp && groups.includes(grp)) row.push([x, y, hash(ix, iy, seed + 2 + lv * 101), grp]);
          }
          if (row.length) draw(row);
        }
      };
      const P = (d, a) => { if (d.length) el('path', Object.assign({ d: d.join('') }, a), g); };
      const circle = (x, y, r) => `M${f(x - r)} ${f(y)}a${f2(r)} ${f2(r)} 0 1 0 ${f2(2 * r)} 0a${f2(r)} ${f2(r)} 0 1 0 ${f2(-2 * r)} 0`;
      scatter(['grass'], u * 3.4, 11, row => P(row.map(([x, y]) =>
        `M${f(x - u * .28)} ${f(y - u * .3)}L${f(x - u * .12)} ${f(y)}M${f(x)} ${f(y - u * .42)}V${f(y)}M${f(x + u * .28)} ${f(y - u * .3)}L${f(x + u * .12)} ${f(y)}`),
        { fill: 'none', stroke: '#7c8a52', 'stroke-width': f2(u * .09), 'stroke-linecap': 'round', 'stroke-opacity': .8 }), .55);
      scatter(['sand'], u * 1.9, 61, row => P(row.map(([x, y]) => circle(x, y, u * .11)), { fill: '#a88f58' }), .7);
      scatter(['swamp'], u * 2.1, 21, row => P(row.map(([x, y]) =>
        `M${f(x - u * .7)} ${f(y)}h${f2(u * 1.4)}M${f(x - u * .25)} ${f(y)}l${f2(-u * .3)} ${f2(-u * .6)}M${f(x)} ${f(y)}v${f2(-u * .8)}M${f(x + u * .25)} ${f(y)}l${f2(u * .3)} ${f2(-u * .6)}`),
        { fill: 'none', stroke: '#46573a', 'stroke-width': f2(u * .11), 'stroke-linecap': 'round' }));
      scatter(['hills', 'fhills'], u * 3.3, 31, row => P(row.map(([x, y, h]) => {
        const w = u * (1.9 + h * .9);
        return `M${f(x - w / 2)} ${f(y)}q${f2(w / 2)} ${f2(-w * .66)} ${f2(w)} 0`
          + (h > .6 ? `M${f(x + w * .3)} ${f(y - w * .2)}q${f2(w * .28)} ${f2(-w * .34)} ${f2(w * .56)} 0` : '')
          + `M${f(x + w * .12)} ${f(y - w * .2)}l${f2(w * .1)} ${f2(w * .14)}`;
      }), { fill: 'none', stroke: '#6a5328', 'stroke-width': f2(u * .13), 'stroke-linecap': 'round' }));
      scatter(['mtn'], u * 2.9, 41, row => {
        const pk = [], sh = [];
        for (const [x, y, h] of row){
          const hh = u * (1.9 + h * .9), w = hh * .62;
          pk.push(`M${f(x - w)} ${f(y + hh / 2)}L${f(x)} ${f(y - hh / 2)}L${f(x + w)} ${f(y + hh / 2)}Z`);
          sh.push(`M${f(x)} ${f(y - hh / 2)}L${f(x + w)} ${f(y + hh / 2)}L${f(x + w * .12)} ${f(y + hh / 2)}L${f(x + w * .2)} ${f(y)}Z`);
        }
        P(pk, { fill: '#c4b59e', stroke: '#4f4032', 'stroke-width': f2(u * .12), 'stroke-linejoin': 'round' });
        P(sh, { fill: '#7a6753' });
      });
      scatter(['wood', 'jungle', 'fhills', 'conifer'], u * (zq >= 6 ? 1.55 : 2.1), 51, row => {
        const tr = [], c1 = [], c2 = [], jg = [], cf = [];
        for (const [x, y, h, grp] of row){
          if (grp === 'fhills' && h < .45) continue;
          const r = u * (.52 + h * .22);
          if (grp === 'conifer'){
            tr.push(`M${f(x)} ${f(y + r * 1.5)}V${f(y + r * .8)}`);
            cf.push(`M${f(x)} ${f(y - r * 1.4)}L${f(x + r * .95)} ${f(y + r * .9)}L${f(x - r * .95)} ${f(y + r * .9)}Z`);
            continue;
          }
          tr.push(`M${f(x)} ${f(y + r * 1.75)}V${f(y + r * .6)}`);
          (grp === 'jungle' ? jg : h > .5 ? c1 : c2).push(circle(x, y, r));
        }
        P(tr, { fill: 'none', stroke: '#4a3a22', 'stroke-width': f2(u * .17) });
        P(c2, { fill: '#567539', stroke: '#34491f', 'stroke-width': f2(u * .09) });
        P(c1, { fill: '#66873f', stroke: '#34491f', 'stroke-width': f2(u * .09) });
        P(jg, { fill: '#4a6b34', stroke: '#2f4722', 'stroke-width': f2(u * .09) });
        P(cf, { fill: '#4f6e3c', stroke: '#2c4023', 'stroke-width': f2(u * .09), 'stroke-linejoin': 'round' });
      });
    }
    if (raw[FOG]) el('path', { d: raw[FOG].join(''), fill: FOG }, g);
    return g;
  }

  window.GCCWorldMap = { init, build, buildNames, buildSubhex, subFill };
})();
