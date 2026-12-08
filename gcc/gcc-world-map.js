// gcc-world-map.js v0.3.0 — 2026-12-07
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
  const f = n => n.toFixed(1);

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
  function buildSubhex(cells, R, opts){
    const g = el('g', { class: 'subhex-art' });
    const fills = {}, o = { trunk: [], canopy: [], jungle: [], conifer: [], hill: [], peak: [], shade: [], tuft: [], dot: [] };
    const glyphs = !opts || opts.glyphs !== false, k = R / 2;
    for (const c of cells){
      const fill = c.fog ? FOG : subFill(c.t);
      let d = '';
      for (let i = 0; i < 6; i++){ const a = Math.PI / 3 * i; d += (i ? 'L' : 'M') + f(c.x + R * 1.02 * Math.cos(a)) + ' ' + f(c.y + R * 1.02 * Math.sin(a)); }
      (fills[fill] = fills[fill] || []).push(d + 'Z');
      if (c.fog || !glyphs || isWater(c.t)) continue;
      const j = (n, s) => (hash(c.Q, c.R, n) - .5) * s * k;
      const t = c.t;
      if (t === 'hardwood' || t === 'forest' || t === 'jungle' || t === 'forest_hills'){
        const two = t === 'forest_hills' ? [[.55, .35]] : [[-.6, -.45], [.65, .35]];
        if (t === 'forest_hills') o.hill.push(`M${f(c.x - 1.05 * k)} ${f(c.y + .1 * k)}q${f(1.05 * k)} ${f(-1.25 * k)} ${f(2.1 * k)} 0`);
        for (const [ox, oy] of two){
          const x = c.x + ox * k + j(1 + ox, .5), y = c.y + oy * k + j(3 + oy, .5), r = .55 * k;
          o.trunk.push(`M${f(x)} ${f(y + .95 * k)}V${f(y + .2 * k)}`);
          (t === 'jungle' ? o.jungle : o.canopy).push(`M${f(x - r)} ${f(y - .2 * k)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`);
        }
      } else if (t === 'conifer'){
        for (const [ox, oy] of [[-.6, -.3], [.6, .25]]){
          const x = c.x + ox * k + j(5 + ox, .4), y = c.y + oy * k + j(7 + oy, .4);
          o.trunk.push(`M${f(x)} ${f(y + .9 * k)}V${f(y + .5 * k)}`);
          o.conifer.push(`M${f(x)} ${f(y - .9 * k)}L${f(x + .6 * k)} ${f(y + .5 * k)}L${f(x - .6 * k)} ${f(y + .5 * k)}Z`);
        }
      } else if (t === 'hills'){
        const x = c.x + j(2, .6), y = c.y + .35 * k;
        o.hill.push(`M${f(x - 1.05 * k)} ${f(y)}q${f(1.05 * k)} ${f(-1.25 * k)} ${f(2.1 * k)} 0`);
        if (hash(c.Q, c.R, 4) < .5) o.hill.push(`M${f(x - .2 * k)} ${f(y - .9 * k)}q${f(.7 * k)} ${f(-.85 * k)} ${f(1.4 * k)} 0`);
      } else if (t === 'mountains'){
        const x = c.x + j(6, .4), y = c.y + .2 * k, h = 1.6 * k, w = h * .6;
        o.peak.push(`M${f(x - w)} ${f(y + h / 2)}L${f(x)} ${f(y - h / 2)}L${f(x + w)} ${f(y + h / 2)}Z`);
        o.shade.push(`M${f(x)} ${f(y - h / 2)}L${f(x + w)} ${f(y + h / 2)}L${f(x + w * .15)} ${f(y + h / 2)}Z`);
      } else if (t === 'swamp'){
        const x = c.x + j(8, .6), y = c.y + .4 * k;
        o.tuft.push(`M${f(x - .8 * k)} ${f(y)}h${f(1.6 * k)}M${f(x - .3 * k)} ${f(y)}l${f(-.4 * k)} ${f(-.8 * k)}M${f(x)} ${f(y)}v${f(-k)}M${f(x + .3 * k)} ${f(y)}l${f(.4 * k)} ${f(-.8 * k)}`);
      } else if (t === 'desert' || t === 'barrens'){
        for (let i = 0; i < (t === 'desert' ? 3 : 2); i++){
          const x = c.x + (hash(c.Q, c.R, 10 + i) - .5) * 2.2 * k, y = c.y + (hash(c.Q, c.R, 20 + i) - .5) * 2.2 * k, r = .13 * k;
          o.dot.push(`M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0`);
        }
      }
    }
    for (const fill in fills) el('path', { d: fills[fill].join(''), fill }, g);
    const S = (n, a) => o[n].length && el('path', Object.assign({ d: o[n].join('') }, a), g);
    S('dot',    { fill: '#a88f58' });
    S('hill',   { fill: 'none', stroke: '#6a5328', 'stroke-width': f(.22 * k), 'stroke-linecap': 'round' });
    S('tuft',   { fill: 'none', stroke: '#4f5f3c', 'stroke-width': f(.15 * k), 'stroke-linecap': 'round' });
    S('peak',   { fill: '#b9a993', stroke: '#5a4a38', 'stroke-width': f(.15 * k), 'stroke-linejoin': 'round' });
    S('shade',  { fill: '#7f6c58' });
    S('trunk',  { fill: 'none', stroke: '#4a3a22', 'stroke-width': f(.2 * k) });
    S('conifer',{ fill: '#4f6e3c', stroke: '#33492a', 'stroke-width': f(.12 * k), 'stroke-linejoin': 'round' });
    S('canopy', { fill: '#5c7a3e', stroke: '#3f5a2a', 'stroke-width': f(.12 * k) });
    S('jungle', { fill: '#4a6b34', stroke: '#2f4722', 'stroke-width': f(.12 * k) });
    return g;
  }

  window.GCCWorldMap = { init, build, buildNames, buildSubhex, subFill };
})();
