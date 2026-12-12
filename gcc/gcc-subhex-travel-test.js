const assert = require('assert');
const T = require('./gcc-subhex-travel.js');
// A flat plain with a road that bends round a lake: the quickest way across is the road, a stop forces the other way.
const road = new Set(); for (let Q = 0; Q <= 8; Q++) road.add(Q + ',0');
T.init({ terrainAt: () => 'plain', difficulty: () => 'normal', onRoad: (Q, R) => road.has(Q + ',' + R), onRiver: () => false, crossingAt: () => null,
  ownerOf: () => ({ col: 0, row: 0 }) });
let n = 0; const t = (name, f) => { f(); n++; };
const A = { Q: 0, R: 0 }, B = { Q: 8, R: 0 };
t('a route through a stop passes through it', () => {
  const stop = { Q: 4, R: -4 };
  const r = T.routeVia(A, [stop], B, { move: 12 });
  assert.ok(r.cells.some(c => c.Q === 4 && c.R === -4), 'stop missing from the route');
  assert.deepStrictEqual([r.cells[0].Q, r.cells[0].R, r.cells[r.cells.length - 1].Q, r.cells[r.cells.length - 1].R], [0, 0, 8, 0]);
});
t('a stop off the quickest way makes the route longer', () => {
  const direct = T.route(A, B, { move: 12 }), via = T.routeVia(A, [{ Q: 4, R: -4 }], B, { move: 12 });
  assert.ok(via.miles > direct.miles && via.days > direct.days);
});
t('cells chain without a repeat at the joins', () => {
  const r = T.routeVia(A, [{ Q: 4, R: -4 }], B, { move: 12 });
  for (let i = 1; i < r.cells.length; i++) assert.ok(T.dist(r.cells[i - 1], r.cells[i]) === 1, 'cells ' + (i - 1) + ' and ' + i + ' are not neighbours');
  assert.strictEqual(r.T.length, r.cells.length);
});
t('a stop where the party stands, or on the goal, changes nothing', () => {
  const direct = T.route(A, B, { move: 12 }), r = T.routeVia(A, [A, B], B, { move: 12 });
  assert.deepStrictEqual(r.cells.map(c => c.Q + ',' + c.R), direct.cells.map(c => c.Q + ',' + c.R));
});
t('no stops is the quickest route', () => {
  assert.strictEqual(T.routeVia(A, [], B, { move: 12 }).miles, T.route(A, B, { move: 12 }).miles);
});
console.log(n + ' travel tests passed');
