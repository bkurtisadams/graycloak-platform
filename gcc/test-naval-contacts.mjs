// node --test gcc/test-naval-contacts.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-seafaring.js';
const sea=globalThis.GCCSeafaring;
const sky={wind:{speed:25},sky:'Clear',hex:'P4-95'};
function ship(){
  return {legs:[{from:'Verbobonc',to:'Dyvers',distance:120,waterType:'river'}],currentLegIdx:0,
    milesOnLeg:0,distanceCovered:0,totalDistance:120,dayNumber:1,currentDate:'8 Fireseek 569 CY',
    hullMax:20,hullCurrent:20,crewRequired:10,crewAboard:10,dailySail:40,dailyOar:0,navSkill:12,crewMod:0};
}
function dice(...rolls){return sea.createRules(()=>rolls.shift()??.5);}
async function sight(type=0,v=ship(),weather=sky){
  const result=await dice(0,type,.999).sailDay(v,{weather,persistent:true});
  assert.equal(result.miles,0);
  assert.equal(result.arrival,null);
  assert.equal(v.distanceCovered,0);
  return v;
}
test('1/2/3 independent checks, first sighting stops the sequence',()=>{
  for(const [water,n] of Object.entries({openWater:1,coastal:2,river:3,lake:3})){
    let calls=0;
    assert.equal(sea.createRules(()=>{calls++;return .99;}).watch(water,sky),null);
    assert.equal(calls,n);
    const c=dice(...Array(n-1).fill(.99),0).watch(water,sky);
    assert.equal(c.watch,n);
    assert.equal(c.checks,n);
    assert.equal(dice(.05,.05,.05).watch(water,sky),null);
  }
});
test('fog limits detection and surface contacts keep weather and position',async()=>{
  const c=(await sight()).pendingEncounter;
  assert.equal(c.hex,'P4-95');
  assert.equal(c.range,9*1760);
  assert.equal(c.hostile,true);
  const fog=(await sight(0,ship(),{...sky,precipitation:{key:'heavy-fog'}})).pendingEncounter;
  assert.ok(fog.range<=400);
  assert.equal(fog.waterType,'river');
});
test('a saved sighting blocks time, premature battle results and invalid actions',async()=>{
  const v=await sight(),saved=JSON.stringify(v);
  assert.equal(await dice().sailDay(v,{weather:sky,persistent:true}),null);
  assert.equal(sea.resolveBattle(v,'Won'),false);
  assert.equal(dice().respond(v,'pass'),null);
  assert.equal(JSON.stringify(v),saved);
});
test('truce, parley and peaceful passage resume the same leg once',async()=>{
  const v=await sight(),r=dice(.99,.99);
  r.respond(v,'hail');
  assert.equal(v.pendingEncounter.hostile,false);
  assert.equal(r.respond(v,'hail'),null);
  const result=r.respond(v,'pass');
  assert.equal(result.miles,40);
  assert.equal(v.dayNumber,1);
  assert.equal(v.pendingEncounter,null);
  assert.equal(r.respond(v,'pass'),null);
});
test('pursuit survives a JSON reload, then escape pays for both exchanges',async()=>{
  const v=await sight();
  dice(.99,0).respond(v,'evade');
  assert.equal(v.pendingEncounter.phase,'pursued');
  assert.ok(v.pendingEncounter.range<9*1760);
  const reload=JSON.parse(JSON.stringify(v));
  const result=dice(0).respond(reload,'evade');
  assert.equal(result.miles,32);
  assert.equal(reload.distanceCovered,32);
  assert.equal(reload.hullCurrent,20);
});
test('third failed evasion leads to battle without automatic damage or movement',async()=>{
  const v=await sight();
  for(let i=0;i<3;i++)dice(.99,0).respond(v,'evade');
  assert.equal(v.pendingEncounter.phase,'battle');
  assert.equal(v.hullCurrent,20);
  assert.equal(v.distanceCovered,0);
  assert.equal(dice().contactOptions(v).length,0);
  assert.ok(sea.resolveBattle(v,'Won',2,1));
  assert.equal(v.hullCurrent,18);
  assert.equal(v.crewAboard,9);
  assert.equal(sea.resolveBattle(v,'Won',2,1),false);
});
test('submerged threats cannot be hailed and close immediately on failed evasion',async()=>{
  const v=await sight(.21);
  assert.equal(dice().respond(v,'hail'),null);
  dice(.99).respond(v,'evade');
  assert.equal(v.pendingEncounter.phase,'battle');
});
test('failed deterrence applies the existing evasion penalty and cannot be repeated',async()=>{
  const v=await sight();
  dice(.99).respond(v,'deter');
  assert.equal(dice().respond(v,'deter'),null);
  const result=dice(.69,0).respond(v,'evade');
  assert.match(result.events[0].text,/60%/);
  assert.equal(v.pendingEncounter.phase,'pursued');
});
test('friendly pursuit can be broken off or completed',async()=>{
  const v=await sight(.11);
  assert.equal(v.pendingEncounter.hostile,false);
  dice(.99).respond(v,'pursue');
  assert.equal(v.pendingEncounter.phase,'chasing');
  const copy=structuredClone(v);
  assert.equal(dice().respond(copy,'pass').miles,36);
  dice(.99).respond(v,'pursue');
  dice(.99).respond(v,'pursue');
  assert.equal(v.pendingEncounter.phase,'alongside');
  assert.equal(dice().respond(v,'part').miles,28);
});
test('quiet checks and the first hit record the actual d20 rolls',async()=>{
  const quiet=await dice(.05,.55,.99).sailDay(ship(),{weather:sky,persistent:true});
  assert.deepEqual(quiet.events.filter(e=>e.type==='watch').map(e=>e.roll),[2,12,20]);
  const v=ship();
  const hit=await dice(.99,0,.51).sailDay(v,{weather:sky,persistent:true});
  assert.deepEqual(hit.events.filter(e=>e.type==='watch').map(e=>e.roll),[20,1]);
  assert.equal(v.pendingEncounter.kind,'obstruction');
});
test('sunken barge pauses without combat and the decision survives a reload',async()=>{
  const v=await sight(.51);
  assert.equal(sea.resolveBattle(v,'Won'),false);
  const copy=JSON.parse(JSON.stringify(v)),rules=dice();
  assert.equal(rules.respond(copy,'fight'),null);
  assert.equal(rules.respond(copy,'detour').miles,20);
  assert.equal(rules.respond(copy,'detour'),null);
  assert.equal(dice(.99).respond(v,'pilot').miles,0);
  assert.equal(v.dayNumber,1);
});
test('GM selection uses the right table and never fabricates a watch roll',async()=>{
  const v=ship();
  const result=await dice().sailDay(v,{weather:sky,persistent:true,selection:'Log jam'});
  assert.equal(result.events[0].roll,null);
  assert.equal(v.pendingEncounter.forced,true);
  assert.equal(dice(0).respond(v,'pilot').miles,40);
  assert.throws(()=>dice().watch('river',sky,[],'Lake monster'),/water type/);
});
test('salvage grants one day of supplies exactly once',async()=>{
  const v=ship();v.stores={rations:17};v.legs[0].waterType='coastal';
  const rules=dice();
  await rules.sailDay(v,{weather:sky,persistent:true,selection:'Wreck (salvageable)'});
  assert.equal(rules.respond(v,'salvage').miles,20);
  assert.equal(v.stores.rations,27);
  assert.equal(rules.respond(v,'salvage'),null);
  assert.equal(v.stores.rations,27);
});
test('aid, charting and passing spend only the displayed time',async()=>{
  for(const [waterType,selection,action,miles] of [
    ['lake','Sunken ruins visible','mark',30],['lake','Sunken ruins visible','ignore',40],
    ['coastal','Stranded sailors','aid',20],['lake','Fog bank (navigation hazard)','detour',20]
  ]){
    const v=ship();v.legs[0].waterType=waterType;
    await dice().sailDay(v,{weather:sky,persistent:true,selection});
    assert.equal(dice().respond(v,action).miles,miles);
    assert.equal(v.pendingEncounter,null);
  }
});
test('MMO movement and customs run once on arrival after a contact',async()=>{
  const v=await sight(.11);
  let calls=0;
  const result=dice().respond(v,'pass',{travel:{base:40,water:'river',progress(){calls++;return 130;}},
    appraisal:{loads:2,valueGp:400}});
  assert.equal(calls,1);
  assert.equal(result.miles,120);
  assert.equal(v.portCall.customs.apprGp,400);
  assert.equal(v.portCall.port,'Dyvers');
  assert.equal(v.finished,true);
  assert.equal(v.pendingEncounter,null);
});
test('the old battle format still accepts results',()=>{
  const v=ship();
  v.pendingEncounter={name:'Pirates'};
  assert.ok(sea.resolveBattle(v,'Escaped'));
});
test('displayed odds use weather, water, damage and no extra roll',async()=>{
  const v=await sight();
  const r=sea.createRules(()=>{throw Error('Preview rolled dice');});
  const evade=()=>Object.fromEntries(r.contactOptions(v)).evade;
  assert.match(evade(),/80%/);
  v.pendingEncounter.waterType='openWater';
  v.hullCurrent=18;
  assert.match(evade(),/20%/);
  v.lastWeather={...sky,precipitation:{key:'fog'}};
  assert.match(evade(),/70%/);
  assert.equal(r.contactRange(v.pendingEncounter),'9 mi');
});
test('a becalmed ship cannot choose to run, and failed deterrence opens battle',async()=>{
  const v=await sight(0,ship(),{wind:{speed:0}});
  assert.equal(dice().respond(v,'evade'),null);
  dice(.99).respond(v,'deter');
  assert.equal(v.pendingEncounter.phase,'battle');
});
test('a successful drive-off keeps the day and rolls no damage',async()=>{
  const v=await sight();
  const result=dice(0).respond(v,'deter');
  assert.equal(result.miles,40);
  assert.equal(v.hullCurrent,20);
  assert.equal(v.pendingEncounter,null);
});
test('weather damage is applied just once during an extended chase',async()=>{
  const v=await sight(0,{...ship(),leaking:true});
  assert.equal(v.hullCurrent,19);
  dice(.99,.1).respond(v,'evade');
  dice(0).respond(v,'evade');
  assert.equal(v.hullCurrent,19);
});
