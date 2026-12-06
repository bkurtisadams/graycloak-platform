// gcc-world-roads-build.mjs v0.1.0 — writes gcc-world-roads.js
// Run from the repository root:   node gcc\gcc-world-roads-build.mjs
//
// The Darlene map prints no roads, so the overland network is laid out here from the landmark list and the
// hex terrain: every settlement is joined to its neighbours by the cheapest overland route (open country is
// cheap, forest and hills dearer, marsh, jungle and mountains dearest, water impassable, unbridged rivers
// cost extra so routes share their crossings). A minimum spanning network joins every settlement on a
// landmass; extra links are added where the network detour is much longer than the direct way. Links between
// settled lands are roads; links into the wild lands, over very rugged ground or to villages and castles are
// tracks (trails). Change the tables below and run again; the GM edits the result in the Hex Editor.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const DIR = dirname(fileURLToPath(import.meta.url));
const COLS = 146, ROWS = 97;

const ctx = { console, localStorage: { getItem: () => null, setItem() {} } };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['gcc-terrain.js', 'gcc-landmarks.js', 'gcc-paths.js']) vm.runInContext(readFileSync(join(DIR, f), 'utf8'), ctx, { filename: f });
const { GCCTerrain, GCCLandmarks, GCCPaths } = ctx;

const COST = { clear: 1, plains: 1, barrens: 1.6, desert: 2.6, hills: 2.2, hardwood: 2.2, forest: 2.2, conifer: 2.4,
  forest_hills: 3.4, swamp: 4, jungle: 4.5, mountains: 7 };
const RIVER_COST = { stream: 0.3, river: 1.5, great_river: 3 };
const VERY_RUGGED = new Set(['mountains', 'swamp', 'jungle', 'forest_hills']);
const EXCLUDE = new Set(['Forgotten City']);
const WILD = new Set(['Glot', 'Krakenheim', 'Djekul', 'Jotsplat', 'Knudje', 'Soill', 'Vlekstaad', 'Purmill', 'Kelten',
  'Callbut', 'Dandredun', 'Eru-Tovar', 'Yecha', 'Atirr', 'Molag', 'Dorakaa', 'Riftcrag', 'Stoink', 'Rookroost',
  'Redpsan', 'Grabford', 'Ullakand', 'Antalotol', 'Kester', 'Ekul', 'Kro Terlep', 'Spinecastle']);
const NEAREST = 4, MAX_LINK = 34, DETOUR = 1.6, SHARE = 0.45;

function terrain(c, r) {
  const v = GCCTerrain.get(c, r);
  return v == null ? 'plains' : (typeof v === 'string' ? v : v.t);
}
const isWater = (c, r) => String(terrain(c, r)).startsWith('water');
function hexCost(c, r) { return isWater(c, r) ? Infinity : (COST[terrain(c, r)] ?? 1.5); }
function riverCost(a, b) {
  const rivers = GCCPaths.riversAt(b.col, b.row);
  if (!rivers.length) return 0;
  const e = GCCPaths.edgeBetween(b.col, b.row, a.col, a.row);
  if (rivers.some(s => s.entryEdge === e || s.exitEdge === e)) return 0;
  return Math.max(...rivers.map(s => RIVER_COST[s.type] ?? 1.5));
}
const NB = { even: [[0, -1], [1, -1], [1, 0], [0, 1], [-1, 0], [-1, -1]], odd: [[0, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]] };
function neighbours(c, r) {
  return NB[c % 2 ? 'odd' : 'even'].map(([dc, dr]) => ({ col: c + dc, row: r + dr }))
    .filter(h => h.col >= 0 && h.col < COLS && h.row >= 0 && h.row < ROWS);
}
const key = (c, r) => c * ROWS + r;

function darleneToInternal(label) {
  const m = String(label).trim().toUpperCase().match(/^([A-Z])(\d*)-(\d+)$/);
  if (!m) return null;
  const idx = (m[2] ? +m[2] - 1 : 0) * 26 + (m[1].charCodeAt(0) - 65);
  const col = COLS - 1 - idx;
  const row = +m[3] - 1 - (idx === 0 ? 0 : Math.floor(idx / 2) + 1);
  return col >= 0 && col < COLS && row >= 0 && row < ROWS ? { col, row } : null;
}

const nodes = [];
for (const [id, lm] of Object.entries(GCCLandmarks.data)) {
  if (EXCLUDE.has(lm.name) || !['city', 'town', 'village', 'castle'].includes(lm.kind)) continue;
  const h = darleneToInternal(id);
  if (!h || isWater(h.col, h.row)) continue;
  nodes.push({ name: lm.name, kind: lm.kind, wild: WILD.has(lm.name), ...h });
}
const nodeAt = new Map(nodes.map((n, i) => [key(n.col, n.row), i]));

function dijkstra(src, shared, stopAt) {
  const dist = new Float64Array(COLS * ROWS).fill(Infinity), prev = new Int32Array(COLS * ROWS).fill(-1);
  const heap = [[0, key(src.col, src.row)]];
  dist[key(src.col, src.row)] = 0;
  while (heap.length) {
    let bi = 0;
    for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i;
    const [d, k] = heap[bi]; heap[bi] = heap[heap.length - 1]; heap.pop();
    if (d > dist[k]) continue;
    if (stopAt !== undefined && k === stopAt) break;
    if (d > MAX_LINK * 1.5) break;
    const c = Math.floor(k / ROWS), r = k % ROWS;
    for (const nb of neighbours(c, r)) {
      const base = hexCost(nb.col, nb.row);
      if (!isFinite(base)) continue;
      const nk = key(nb.col, nb.row);
      const step = (shared && shared.has(nk) ? base * SHARE : base) + riverCost({ col: c, row: r }, nb) * (shared && shared.has(nk) && shared.has(k) ? 0 : 1);
      if (d + step < dist[nk]) { dist[nk] = d + step; prev[nk] = k; heap.push([dist[nk], nk]); }
    }
  }
  return { dist, prev };
}
function pathTo(prev, k) {
  const out = [];
  for (; k !== -1; k = prev[k]) out.push({ col: Math.floor(k / ROWS), row: k % ROWS });
  return out.reverse();
}

const candidates = new Map();
nodes.forEach((n, i) => {
  const { dist } = dijkstra(n);
  nodes.map((m, j) => ({ j, d: dist[key(m.col, m.row)] }))
    .filter(x => x.j !== i && x.d <= MAX_LINK)
    .sort((a, b) => a.d - b.d).slice(0, NEAREST)
    .forEach(({ j, d }) => { const k = i < j ? `${i}|${j}` : `${j}|${i}`; if (!candidates.has(k)) candidates.set(k, { a: Math.min(i, j), b: Math.max(i, j), d }); });
});
const sorted = [...candidates.values()].sort((x, y) => x.d - y.d);

const parent = nodes.map((_, i) => i);
const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
const adj = nodes.map(() => []);
const links = [];
for (const e of sorted) {
  const ra = find(e.a), rb = find(e.b);
  if (ra === rb) continue;
  parent[ra] = rb; links.push(e); adj[e.a].push([e.b, e.d]); adj[e.b].push([e.a, e.d]);
}
function netDist(a, b) {
  const dist = nodes.map(() => Infinity); dist[a] = 0;
  const q = [a];
  while (q.length) {
    q.sort((x, y) => dist[x] - dist[y]);
    const u = q.shift();
    if (u === b) break;
    for (const [v, w] of adj[u]) if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; q.push(v); }
  }
  return dist[b];
}
for (const e of sorted) {
  if (links.includes(e)) continue;
  if (netDist(e.a, e.b) > e.d * DETOUR) { links.push(e); adj[e.a].push([e.b, e.d]); adj[e.b].push([e.a, e.d]); }
}

const shared = new Set();
const roads = [];
const settled = n => !n.wild && (n.kind === 'city' || n.kind === 'town');
links.sort((x, y) => (settled(nodes[y.a]) && settled(nodes[y.b])) - (settled(nodes[x.a]) && settled(nodes[x.b])) || x.d - y.d);
for (const e of links) {
  const A = nodes[e.a], B = nodes[e.b];
  const target = key(B.col, B.row);
  const { prev } = dijkstra(A, shared, target);
  const chain = pathTo(prev, target);
  if (chain.length < 2) continue;
  chain.forEach(h => shared.add(key(h.col, h.row)));
  const rugged = chain.filter(h => VERY_RUGGED.has(terrain(h.col, h.row))).length / chain.length;
  const kind = settled(A) && settled(B) && rugged < 0.34 ? 'road' : 'track';
  const [p, q] = [A.name, B.name].sort();
  roads.push({ name: `${p}–${q} ${kind === 'road' ? 'road' : 'trail'}`, kind, chain: chain.map(h => [h.col, h.row]) });
}
roads.sort((a, b) => a.name.localeCompare(b.name));

const counts = { road: roads.filter(r => r.kind === 'road').length, track: roads.filter(r => r.kind === 'track').length };
const out = `// gcc-world-roads.js — generated by gcc-world-roads-build.mjs v0.1.0. Do not edit by hand: change the builder and
// run it again, or edit the roads in the Hex Editor (those edits are kept as overrides on top of these).
// ${nodes.length} settlements, ${counts.road} roads, ${counts.track} trails. Loaded by gcc-paths.js as its base roads.
window.GCC_WORLD_ROADS = ${JSON.stringify({ version: '0.1.0', roads })};
`;
writeFileSync(join(DIR, 'gcc-world-roads.js'), out);
console.log(`${nodes.length} settlements -> ${counts.road} roads, ${counts.track} trails`);
const lone = nodes.filter((n, i) => !links.some(e => e.a === i || e.b === i)).map(n => n.name);
if (lone.length) console.log('unlinked:', lone.join(', '));
