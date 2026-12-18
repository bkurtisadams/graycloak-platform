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
t('crossings: groups, kinds and the middle cell', () => {
  const road = new Set(['0,0', '1,0', '2,0', '3,0', '4,0', '9,9']), river = new Set(['2,0', '3,0', '2,1', '9,9', '20,20']), cross = new Set();
  let xs = T.crossings(road, river, cross, () => null);
  assert.strictEqual(xs.length, 2);
  const a = xs.find(x => x.cells.length === 2), b = xs.find(x => x.cells.length === 1);
  assert.strictEqual(a.kind, 'unknown'); assert.strictEqual(b.kind, 'unknown');
  xs = T.crossings(road, river, cross, (Q, R) => Q === 3 && R === 0 ? 'ford' : null);
  assert.strictEqual(xs.find(x => x.cells.length === 2).kind, 'ford');
  xs = T.crossings(road, river, new Set(['2,0']), () => null);
  assert.strictEqual(xs.find(x => x.cells.length === 2).kind, 'crossing');
  assert.strictEqual(T.crossings(new Set(['0,0']), new Set(['5,5']), cross, () => null).length, 0);
});
// A river along Q = 1: stepping onto it from the west bank.
const bank = roads => { T.init({ terrainAt: () => 'plain', difficulty: () => 'normal', onRoad: (Q, R) => roads.has(Q + ',' + R), onRiver: Q => Q === 1, crossingAt: () => null,
  ownerOf: () => ({ col: 0, row: 0 }) }); return o => T.stepDays(T.cell(0, 0), T.cell(1, 0), Object.assign({ move: 12 }, o)); };
t('a road on the near bank alone is no bridge', () => {
  assert.strictEqual(bank(new Set())({}), 0.625);
  assert.strictEqual(bank(new Set(['0,0']))({}), 0.625);
  assert.strictEqual(bank(new Set(['0,0', '1,0']))({}), 0.125);
});
t('a swim takes its 10 minutes', () => {
  assert.ok(Math.abs(bank(new Set())({ swim: true }) - (0.125 + 10 / 720)) < 1e-12);
});
const bend = new Set(['0,0','0,1','0,2','1,2','2,2','3,2','4,1','4,0']);
const target = {Q:4,R:0};
T.init({terrainAt:()=> 'plain',difficulty:()=> 'normal',onRoad:(q,r)=>bend.has(q+','+r),onRiver:()=>false});
t('follow a winding road without charging the search preference as time',()=>{
  const fast=T.route(A,target,{}), r=T.route(A,target,{preferRoads:true});
  assert.ok(r.cells.every(c=>c.road) && r.miles>fast.miles);
  assert.strictEqual(r.days,r.miles/24);
});
t('road preference still reaches a place past the end of a road',()=>{
  const r=T.route(A,{Q:5,R:0},{preferRoads:true});
  assert.strictEqual(r.cells.at(-1).Q,5);
  assert.strictEqual(r.days,r.miles/24);
});
t('disconnected roads fall back to walking',()=>{
  bend.delete('2,2'); T.invalidate();
  const r=T.route(A,target,{preferRoads:true});
  assert.ok(r && r.cells.some(c=>!c.road));
});
t('9-inch road approach and return use half of each endpoint',()=>{
  const hill={Q:0,R:0,t:'hills',diff:'rugged',road:false};
  const road={Q:1,R:0,t:'plains',diff:'normal',road:true};
  const next={...road,Q:2};
  for(const cells of [[hill,road],[road,hill],[road,next],[hill,road,next]]){
    const rt=T.timed(cells,{move:9}),{runs,roadMiles}=T.routeBreakdown(rt);
    const mixed=cells.includes(hill);
    assert.equal(roadMiles,rt.miles-(mixed?1.5:0));
    assert.equal(runs.reduce((sum,r)=>sum+r.miles,0),rt.miles);
    assert.equal(Math.round(rt.days*720),mixed?(cells.length===2?140:260):120);
    assert.equal(runs.reduce((sum,r)=>sum+r.minutes,0),Math.round(rt.days*720));
    assert.equal(runs[0].key,cells[0].road?'road':'hills');
  }
});
console.log(n + ' travel tests passed');
