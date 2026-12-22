// node gcc/test-seafaring.mjs — no DOM, Firebase, installed packages or network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = file => readFileSync(new URL(file, import.meta.url),'utf8');
const headless = { module:{ exports:{} } };
vm.runInNewContext(read('gcc-seafaring.js'),headless);
const sea = headless.module.exports;
const weather = { wind:{ speed:25 }, precipitation:{} };
const route = [0,1,2].map(col => ({col,row:0}));
const inGrid = (c,r) => c>=0 && c<3 && r===0;
const vessel = () => ({
  legs:[{path:route,from:'A',to:'B',distance:120,waterType:'river'}],
  hullMax:20,hullCurrent:20,currentLegIdx:0,dayNumber:1,currentDate:'1 Fireseek 569 CY',
  dailySail:35,dailyOar:10,milesOnLeg:0,distanceCovered:0,totalDistance:120,navSkill:12,crewMod:0
});
test('vessel capabilities and auto propulsion',()=>{
  assert.equal(sea.shipMilesPerDay('raft','sea'),null);
  assert.equal(sea.shipDefaultPropulsion('galley_small','marsh'),'oared');
  assert.equal(sea.shipMilesPerDay('galley_small','marsh'),5);
  assert.equal(sea.shipMilesPerDay('merchant_large','river','oared'),10);
  assert.equal(sea.shipMilesPerDay('merchant_large','river','auto'),35);
  assert.equal(sea.shipMilesPerDay('merchant_large','stream'),null);
});
test('inland craft cannot cross a sea hex',()=>{
  const options = {inGrid,waterAt:()=> 'sea'};
  assert.equal(sea.shipRoute(route[0],route[2],'raft',options),null);
  assert.equal(sea.shipRoute(route[0],route[2],'warship',options).length,3);
});
test('adjacency alone does not connect two river segments',()=>{
  const options = {inGrid,waterAt:()=> 'river',riverAt:()=>null};
  assert.equal(sea.shipRoute(route[0],route[2],'warship',options),null);
  assert.equal(sea.shipStep(route,1,'warship',options.waterAt,options.riverAt).miles,null);
  assert.equal(sea.voyageRoute(route[0],route[2],{inGrid,isWater:()=>false,riverEdge:()=>false}),null);
});
test('port transitions inherit navigable water',()=>{
  const step = at => sea.shipStep(route,1,'merchant_large',at);
  assert.equal(step(c=>c===0?'river':'port').miles,35);
  assert.equal(step(c=>c===2?'lake':'port').miles,30);
});
for (const mph of [-2,0,2]){
  test('shared travel and sailing current '+mph+' mph',async()=>{
    const riverAt = () => ({mph, direction:mph>0?'with':mph<0?'against':'cross'});
    const step = sea.shipStep(route,1,'merchant_large',()=> 'river',riverAt);
    const result = await sea.createRules(()=>.99).sailDay(vessel(),{weather,riverAt});
    assert.equal(result.miles,35+8*mph);
    assert.equal(result.miles,step.miles);
  });
}
test('weather is supplied by the host, rowing is possible in a calm',async()=>{
  const draft = vessel();
  const calm = {wind:{speed:0}};
  const result = await sea.createRules(()=>.99).sailDay(draft,{weather:calm});
  assert.equal(draft.lastWeather,calm);
  assert.equal(result.miles,10);
  assert.equal(result.speedInfo.rowed,true);
});
test('arrival returns a port call and a single settlement note',async()=>{
  const v = vessel();
  v.distanceCovered = v.milesOnLeg = 110;
  const rules = sea.createRules(()=>.99);
  const result = await rules.sailDay(v,{weather,appraisal:{loads:2,valueGp:700}});
  assert.equal(result.miles,10);
  assert.equal(result.arrival.type,'arrival');
  assert.equal(v.portCall.customs.apprGp,700);
  assert.equal(await rules.sailDay(v,{weather}),null);
});
test('isolated random streams and battle decisions',async()=>{
  const hostile = sea.createRules(()=>0), clear = sea.createRules(()=>.99);
  const a=vessel(), b=vessel();
  a.legs[0].waterType='coastal';
  await Promise.all([hostile.sailDay(a,{weather}),clear.sailDay(b,{weather})]);
  assert.ok(a.pendingEncounter);
  assert.equal(b.distanceCovered,35);
  assert.equal(await hostile.sailDay(a,{weather}),null);
  assert.equal(sea.resolveBattle(a,'Won',2).repair.hullDamage,2);
  assert.equal(sea.resolveBattle(a,'Won',2),false);
  assert.equal(b.hullCurrent,20);
});

// Run the actual map adapter and both consumers with controlled terrain.
const html = read('greyhawk-map.html');
const section = (a,b) => {
  const begin=html.indexOf(a), end=html.indexOf(b,begin);
  assert.ok(begin>=0 && end>begin,'Missing map section '+a);
  return html.slice(begin,end);
};
test('MMO preview and execution use identical rates in both directions',()=>{
  const host = {
    GCCSeafaring:sea, GRID_COLS:3,GRID_ROWS:1,HEX_MILES:30,
    GCCPaths:{riversAt:()=>[{type:'river'}],edgeRiverCurrentMph:(a,r,b)=>({mph:2*Math.sign(b-a),riverName:'Test'})},
    getHexTerrain:()=> 'plains'
  };
  host.window=host;
  vm.runInNewContext([
    section('const { SHIP_VESSELS','// ── REGIONS'),
    section('function findShipPath','// ── GREYHAWK COMMON CALENDAR'),
    section('function computeJourneyDuration','// Rough projection:'),
    section('function buildJourneyTimeline','function journeyElapsed')
  ].join('\n'),host);
  const profile={mode:'ship',vessel:'merchant_large'};
  for (const [from,to,speed] of [[0,2,51],[2,0,19]]){
    const path=host.findShipPath(route[from],route[to],profile.vessel);
    const preview=host.computeJourneyDuration(path,profile);
    assert.equal(preview.impassable,false);
    assert.equal(preview.days,60/speed);
    assert.equal(preview.days,host.buildJourneyTimeline(path,profile).at(-1).endDay);
  }
});
