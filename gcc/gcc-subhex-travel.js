// gcc-subhex-travel.js v0.3.1 — 2026-12-12 (a road on the near bank alone is no bridge; a swim takes its 10 minutes)
// v0.3.0: routeVia: a route through chosen stops; crossings: where roads meet rivers
// Travel on the 3-mile subhex map (approved mockup, Dec 2026): what a subhex costs to cross, the quickest way between
// two subhexes, how far a party gets by nightfall, and a route laid out day by day with its camps and encounter checks.
//
// Rules (GM rulings, Dec 2026):
//   OSRIC 3.0 PG 1.5.3.2 hiking — movement rate (inches × 10) × 0.20 / 0.15 / 0.10 miles a day on level / rugged /
//     very rugged ground; on a road or trail the level rate. Forest is rugged. A forced march adds up to 100%.
//   PHB: a day's march is two half-day treks — checks fall one in each half, and arrival is "morning" or "afternoon".
//   OSRIC 3.0 GMG 2.4.1.3 wandering monsters — morning, afternoon and night; 1 in 12, 1 in 20 on a road or patrolled
//     ground (gcc-encounters.js rolls them; this file only says where the party will be).
//   World of Greyhawk II rivers — fords, bridges and ferries cost nothing; a party in armour or carrying goods builds
//     floats, half a day; otherwise it swims (about 10 minutes; DMG drowning risk, rolled by the caller).
//
// Pure logic. The page supplies the map through init(host):
//   host.terrainAt(Q, R)   → terrain key of the subhex ('hardwood', 'hills', 'water_fresh', …)
//   host.difficulty(key)   → 'normal' | 'rugged' | 'very_rugged' | null (null: cannot be walked)
//   host.onRoad(Q, R)      → true where a road or trail runs through the subhex
//   host.onRiver(Q, R)     → true where a river runs through the subhex
//   host.crossingAt(Q, R)  → 'bridge' | 'ford' | 'ferry' | null
//   host.ownerOf(Q, R)     → { col, row } of the 30-mile hex
//   host.patrolled(col,row)→ optional: true where encounters are 1 in 20 regardless of roads
const GCCSubhexTravel = (function(){
  'use strict';

  const SUB_MILES = 3;
  const RATE = { normal: 0.20, rugged: 0.15, very_rugged: 0.10 };
  const FLOATS_DAYS = 0.5;               // World of Greyhawk II: building floats takes about half a day
  const SWIM_MINUTES = 10;               // GM ruling: a swim across takes about 10 minutes
  const MARCH_MINUTES = 720;             // a day's march: two half-day treks of six hours
  const NB = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  let H = null;

  const key = (Q, R) => Q + ',' + R;
  const unkey = k => { const i = k.indexOf(','); return { Q: +k.slice(0, i), R: +k.slice(i + 1) }; };
  const dist = (a, b) => (Math.abs(a.Q - b.Q) + Math.abs(a.Q + a.R - b.Q - b.R) + Math.abs(a.R - b.R)) / 2;

  function init(host){ H = host; cache.clear(); }
  function invalidate(){ cache.clear(); }

  // Per-subhex facts, cached: terrain, difficulty, road, river, crossing.
  const cache = new Map();
  function cell(Q, R){
    const k = key(Q, R);
    let c = cache.get(k);
    if (c) return c;
    const t = H.terrainAt(Q, R);
    c = { Q, R, t, diff: t ? H.difficulty(t) : null, road: !!H.onRoad(Q, R), river: !!H.onRiver(Q, R), cross: H.crossingAt ? H.crossingAt(Q, R) : null };
    cache.set(k, c);
    return c;
  }

  // Miles a day on this subhex for a party of movement rate `move` (inches), at pace (1 = normal … 2 = +100%).
  function milesPerDay(c, move, pace){
    const d = c.road ? 'normal' : c.diff;
    if (!d || !RATE[d]) return 0;
    return move * 10 * RATE[d] * (pace || 1);
  }
  function cellDays(c, o){
    const m = milesPerDay(c, o.move, o.pace);
    return m > 0 ? SUB_MILES / m : Infinity;
  }
  // Is stepping from a onto b a river crossing with nothing to cross by?
  function crossing(a, b){
    if (!b.river || a.river || b.road) return null;
    if (b.cross || a.cross) return null;
    return true;
  }
  // Days to go from subhex a to neighbouring subhex b: half of each, plus floats where there is no way across.
  function stepDays(a, b, o){
    const base = (cellDays(a, o) + cellDays(b, o)) / 2;
    if (!isFinite(base)) return Infinity;
    return base + (crossing(a, b) ? (o.swim ? SWIM_MINUTES / MARCH_MINUTES : FLOATS_DAYS) : 0);
  }
  // Centre-to-centre travel charges both halves of an edge. Keep ferry,
  // weather and camp delays separate from the underlying walking time.
  function routeBreakdown(rt){
    const runs=[];
    let roadMiles=0;
    for(let i=1;i<rt.cells.length;i++){
      for(const c of [rt.cells[i-1],rt.cells[i]]){
        const key=c.road?'road':c.t;
        if(!runs.length||runs.at(-1).key!==key)runs.push({key,miles:0,minutes:0});
        const run=runs.at(-1);
        run.miles+=SUB_MILES/2;
        run.minutes+=cellDays(c,rt)*MARCH_MINUTES/2;
        if(c.road)roadMiles+=SUB_MILES/2;
      }
    }
    return {runs,roadMiles};
  }
  const minDays = o => SUB_MILES / (o.move * 10 * RATE.normal * (o.pace || 1));

  // A tiny binary heap keyed on f.
  function Heap(){ this.a = []; }
  Heap.prototype.push = function(k, f){ const a = this.a; a.push([f, k]); let i = a.length - 1; while (i){ const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } };
  Heap.prototype.pop = function(){ const a = this.a, top = a[0], last = a.pop(); if (a.length){ a[0] = last; let i = 0; for (;;){ const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; };
  Object.defineProperty(Heap.prototype, 'size', { get(){ return this.a.length; } });

  // Quickest way from `from` to `to` ({Q,R}); o = { move, pace, swim, maxNodes }. Returns null if no way.
  function route(from, to, o){
    o = Object.assign({ move: 12, pace: 1, swim: false, maxNodes: 250000 }, o);
    const start = cell(from.Q, from.R), goal = cell(to.Q, to.R);
    if (!isFinite(cellDays(goal, o))) return null;
    // Prefer an uninterrupted road, even where a bend costs extra steps.
    // A destination off the network needs an approach on foot. Penalize those
    // steps only in the search, never in the clock or encounter calculation.
    if (o.preferRoads && start.road && goal.road){
      const connected = search(start, goal, o, true);
      if (connected) return connected;
    }
    return search(start, goal, o, false);
  }
  function search(start, goal, o, roadOnly){
    const h = c => dist(c, goal) * minDays(o);
    const g = new Map([[key(start.Q, start.R), 0]]), prev = new Map(), done = new Set();
    const open = new Heap(); open.push(key(start.Q, start.R), h(start));
    let n = 0;
    while (open.size){
      const [, k] = open.pop();
      if (done.has(k)) continue;
      done.add(k);
      const c = cell(...Object.values(unkey(k)));
      if (c.Q === goal.Q && c.R === goal.R) break;
      if (++n > o.maxNodes) return null;
      for (const [dq, dr] of NB){
        const nb = cell(c.Q + dq, c.R + dr), nk = key(nb.Q, nb.R);
        if (done.has(nk) || (roadOnly && !nb.road)) continue;
        const w = stepDays(c, nb, o);
        if (!isFinite(w)) continue;
        const penalty = o.preferRoads && !nb.road ? 2 * minDays(o) : 0;
        const ng = g.get(k) + w + penalty;
        if (ng < (g.has(nk) ? g.get(nk) : Infinity)){ g.set(nk, ng); prev.set(nk, k); open.push(nk, ng + h(nb)); }
      }
    }
    const gk = key(goal.Q, goal.R);
    if (!g.has(gk)) return null;
    const cells = [];
    for (let k = gk; k; k = prev.get(k)) cells.unshift(cell(...Object.values(unkey(k))));
    return timed(cells, o);
  }
  // The way from `from` to `to` through the subhexes in `via`, in order: the quickest way between each pair of stops.
  // o.maxNodesFor(a, b), if given, sets how far each leg may search.
  function routeVia(from, via, to, o){
    o = Object.assign({ move: 12, pace: 1, swim: false }, o);
    const stops = [from].concat(via || [], [to]);
    let cells = null;
    for (let i = 1; i < stops.length; i++){
      const a = stops[i - 1], b = stops[i];
      if (a.Q === b.Q && a.R === b.R) continue;
      const leg = route(a, b, Object.assign({}, o, { maxNodes: o.maxNodesFor ? o.maxNodesFor(a, b) : o.maxNodes || 250000 }));
      if (!leg) return null;
      cells = cells ? cells.concat(leg.cells.slice(1)) : leg.cells;
    }
    return cells ? timed(cells, o) : null;
  }
  // Where roads and trails meet rivers: groups of neighbouring subhexes that a road and a river both run through.
  // road, river, cross: Sets of 'Q,R'; kindAt(Q, R) gives a feature kind on that subhex or null. Each group is
  // { kind, cells, at }: kind is bridge, footbridge, ford or ferry when a subhex of the group carries one, 'crossing'
  // when the 30-mile map has a crossing there, else 'unknown'; at is the authored crossing or the group midpoint.
  const CROSSING_KINDS = ['bridge', 'footbridge', 'ford', 'ferry'];
  function crossings(road, river, cross, kindAt){
    const shared = new Set([...road].filter(k => river.has(k))), seen = new Set(), out = [];
    for (const k0 of shared){
      if (seen.has(k0)) continue;
      const cells = [], stack = [k0]; seen.add(k0);
      while (stack.length){
        const c = unkey(stack.pop()); cells.push(c);
        for (const [dq, dr] of NB){ const nk = key(c.Q + dq, c.R + dr); if (shared.has(nk) && !seen.has(nk)){ seen.add(nk); stack.push(nk); } }
      }
      const kinds = cells.map(c => kindAt ? kindAt(c.Q, c.R) : null);
      const kind = kinds.find(x => CROSSING_KINDS.includes(x)) || (cells.some(c => cross.has(key(c.Q, c.R))) ? 'crossing' : 'unknown');
      const mq = cells.reduce((a, c) => a + c.Q, 0) / cells.length, mr = cells.reduce((a, c) => a + c.R, 0) / cells.length;
      const at = cells[kinds.indexOf(kind)] || cells.find(c => cross?.has(key(c.Q,c.R))) || cells.slice().sort((a, b) => (Math.abs(a.Q - mq) + Math.abs(a.R - mr)) - (Math.abs(b.Q - mq) + Math.abs(b.R - mr)))[0];
      out.push({ kind, cells, at });
    }
    return out;
  }
  // Times along a chain of neighbouring subhexes: T[i] = days from setting out to reaching cells[i].
  function timed(cells, o){
    const T = [0], crossings = [];
    for (let i = 1; i < cells.length; i++){
      const a = cells[i - 1], b = cells[i];
      if (crossing(a, b)) crossings.push({ i, Q: b.Q, R: b.R, how: o.swim ? 'swim' : 'floats' });
      T.push(T[i - 1] + stepDays(a, b, o));
    }
    return { cells, T, days: T[T.length - 1], miles: (cells.length - 1) * SUB_MILES, crossings, move: o.move, pace: o.pace || 1, swim: !!o.swim };
  }

  // Every subhex the party can reach within `budget` days (default: by nightfall, 1 day). Map key → days.
  function reach(from, o, budget){
    o = Object.assign({ move: 12, pace: 1, swim: false }, o);
    budget = budget == null ? 1 : budget;
    const D = new Map([[key(from.Q, from.R), 0]]), done = new Set(), open = new Heap();
    open.push(key(from.Q, from.R), 0);
    while (open.size){
      const [d0, k] = open.pop();
      if (done.has(k)) continue;
      done.add(k);
      const c = cell(...Object.values(unkey(k)));
      for (const [dq, dr] of NB){
        const nb = cell(c.Q + dq, c.R + dr), nk = key(nb.Q, nb.R);
        if (done.has(nk)) continue;
        const nd = d0 + stepDays(c, nb, o);
        if (nd > budget + 1e-9) continue;
        if (nd < (D.has(nk) ? D.get(nk) : Infinity)){ D.set(nk, nd); open.push(nk, nd); }
      }
    }
    return D;
  }
  // The outline of a reach: segments between a reached subhex and one not reached, as [{a:{Q,R}, dir}] for drawing.
  function reachEdges(D){
    const out = [];
    D.forEach((_, k) => { const c = unkey(k); NB.forEach(([dq, dr], i) => { if (!D.has(key(c.Q + dq, c.R + dr))) out.push({ Q: c.Q, R: c.R, dir: i }); }); });
    return out;
  }

  // Where the party is at time t (days from setting out) along a timed route.
  function at(rt, t){
    let j = 0;
    while (j < rt.T.length - 1 && rt.T[j + 1] <= t + 1e-9) j++;
    return rt.cells[j];
  }

  // The route day by day: miles, terrain crossed, where each night's camp falls, and the three checks.
  function days(rt){
    const out = [], total = rt.days;
    const n = Math.max(1, Math.ceil(total - 1e-9));
    const chance = c => {
      if (c.road) return 20;
      const o = H.ownerOf ? H.ownerOf(c.Q, c.R) : null;
      return o && H.patrolled && H.patrolled(o.col, o.row) ? 20 : 12;
    };
    for (let d = 0; d < n && rt.cells.length > 1; d++){
      const last = d === n - 1, endT = last ? total : d + 1;
      const seg = [];
      for (let i = 1; i < rt.cells.length; i++) if (rt.T[i] > d + 1e-9 && rt.T[i] <= endT + 1e-9) seg.push(rt.cells[i]);
      const start = at(rt, d), noon = at(rt, d + 0.5), end = at(rt, endT);
      const checks = [
        { when: 'morning', cell: start, t: d },
        { when: 'afternoon', cell: d + 0.5 < total ? noon : end, t: d + 0.5 },
        { when: 'night', cell: end, t: d + 1 },
      ].map(x => ({ when: x.when, Q: x.cell.Q, R: x.cell.R, terrain: x.cell.t, road: x.cell.road,
        made: !(last && x.t >= total - 1e-9), chance: chance(x.cell) }));
      const xs = rt.crossings.filter(x => rt.T[x.i] > d + 1e-9 && rt.T[x.i] <= endT + 1e-9);
      out.push({
        n: d + 1, last, miles: seg.length * SUB_MILES,
        terrains: [...new Set(seg.map(c => c.road ? 'road' : c.t))],
        end: { Q: end.Q, R: end.R }, noon: d + 0.5 < total ? { Q: noon.Q, R: noon.R } : null,
        checks, crossings: xs,
      });
    }
    const frac = total - Math.floor(total - 1e-9);
    return { days: out, arrive: { day: Math.max(1, Math.ceil(total - 1e-9)), half: total < 1e-9 ? null : frac <= 0.5 ? 'morning' : 'afternoon' } };
  }

  // OSRIC forced march: the chance of exhaustion is the percentage added to speed (one roll for the whole group).
  const exhaustionChance = pace => Math.max(0, Math.round(((pace || 1) - 1) * 100));
  // DMG swimming, over the 10-minute crossing: metal armour cannot swim; leather or padded 5% an hour; +2% an hour
  // for every 5 lb carried besides the armour. Returns null when the swimmer cannot swim at all, else the % chance.
  function drownChance(armour, carriedLb){
    if (armour === 'metal') return null;
    const perHour = (armour === 'leather' || armour === 'padded' ? 5 : 0) + 2 * Math.floor((carriedLb || 0) / 5);
    return perHour * SWIM_MINUTES / 60;
  }

  return { init, invalidate, cell, milesPerDay, routeBreakdown, stepDays, route, routeVia, crossings, timed, reach, reachEdges, at, days, exhaustionChance, drownChance,
    key, unkey, dist, NB, SUB_MILES, RATE, FLOATS_DAYS, SWIM_MINUTES };
})();
if (typeof window !== 'undefined') window.GCCSubhexTravel = GCCSubhexTravel;
if (typeof module !== 'undefined') module.exports = GCCSubhexTravel;
