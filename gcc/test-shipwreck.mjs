import test from 'node:test';
import assert from 'node:assert/strict';
import './gcc-seafaring.js';
import {defaults,profile,swim,begin,step,totals,apply} from './gcc-shipwreck.js';

const sea=globalThis.GCCSeafaring;
const pc=(mods={})=>({...profile({name:'Val',id:'v',hp:16}),...mods});
const ship=(n=10)=>({shipId:'cog',hullCurrent:0,crewRequired:n,crewAboard:n,crewLost:2,
  log:[{events:[]}],dayNumber:7,currentLegIdx:0,legs:[{waterType:'river',distance:30}]});
function wreck(n=10,cap=false){
  const v=ship(n);
  sea.checkLoss(v,[],cap);
  return v;
}
const advance=(s,rounds=1,r=.5)=>step(s,{key:'advance',rounds},()=>r);
const play=(v,options={},heroes=[],r=.5)=>begin(v,options,heroes,()=>r);
function until(s,round,r=.5){
  while(s.phase==='active'&&s.round<round)s=advance(s,1,r);
  return s;
}
test('combat loss captures roster and excludes earlier casualties',()=>{
  const v=ship();v.hullCurrent=8;
  v.pendingEncounter={name:'Raider',phase:'battle',naval:{heroes:[pc()],units:[{crew:7}]}};
  assert.equal(sea.resolveBattle(v,'Ship lost',8,3).repair,null);
  assert.equal(v.pendingEncounter,null);
  assert.equal(v.recovery.heroes[0].hp,16);
  assert.throws(()=>play(v));
  assert.throws(()=>play(v,{crew:10},[pc()]));
  const saved=until(play(v,{},[pc()]),20);
  assert.equal(totals(saved).saved,7);
  assert.equal(v.crewLost,5);
});
test('weather capsize through sailDay has no evacuation window',async()=>{
  const v={...ship(),hullCurrent:21,hullMax:21,windExposure:'watch',dailySail:30,quality:'average',
    currentDate:'Fireseek',milesOnLeg:0,distanceCovered:0,dayNumber:1,navSkill:12,sailSkill:12};
  const seq=[.9,0];
  await sea.createRules(()=>seq.shift()??0).sailDay(v,{weather:{wind:{speed:40},voyageEffects:{hazardLevel:'gale'}}});
  assert.ok(v.recovery.capsize);
  assert.equal(v.hullCurrent,0);
  assert.equal(defaults(v).sea,'storm');
});
test('capsize saves roll per sailor, no boats even if supplied',()=>{
  const v=wreck(4,true),seq=[0,.99,.99,0];
  const s=begin(v,{boats:6},[],()=>seq.shift());
  assert.equal(s.sinkAt,0);assert.equal(s.boats,0);
  assert.equal(totals(s).dead,2);
  assert.equal(totals(s).pending,2);
});
test('d10 waterline followed by d12 turns, rowboat only d10',()=>{
  const v=wreck();
  assert.equal(play(v).line,6);assert.equal(play(v).sinkAt,76);
  v.shipId='rowboat';
  const s=play(v);
  assert.equal(s.sinkAt,6);assert.equal(s.boats,0);
  assert.equal(totals(until(s,6,0)).dead,10);
});
test('abandoning avoids the death save and reaches shore',()=>{
  const s=play(wreck(),{plan:'swim',shore:160});
  assert.equal(advance(s).people[0].distance,80);
  const next=advance(advance(s),1,0);
  assert.equal(next.people[0].state,'ashore');
  assert.equal(next.phase,'report');
});
test('boats take twenty rounds, PCs first and no phantom seats',()=>{
  const s=play(wreck(14),{},[pc()]);
  assert.equal(totals(until(s,19)).saved,0);
  const t=until(s,20);
  assert.equal(t.people[0].state,'lifeboat');
  assert.equal(totals(t).saved,9);
  assert.equal(totals(t).pending,5);
  assert.equal(totals(until(t,76,0)).dead,5);
});
test('an early sinking cancels boat launch',()=>{
  const s=play(wreck(),{},[],0);
  assert.equal(s.sinkAt,11);
  assert.equal(totals(until(s,20,0)).dead,10);
});
test('armor, gear limit, strength, current and magical dog paddle',()=>{
  const o=defaults(wreck());
  assert.equal(swim(pc({armor:'mail'}),o).able,false);
  assert.equal(swim(pc({gear:21}),o).able,false);
  assert.equal(swim(pc({armor:'magic'}),o).yards,0);
  assert.equal(swim(pc({armor:'magic'}),{...o,shore:10}).yards,10);
  assert.equal(swim(pc({str:19}),{...o,shore:10,current:-1}).yards,100);
});
test('drop gear and cut free before breath expires',()=>{
  const s=play(wreck(1),{shore:80},[pc({plan:'swim',gear:25,armor:'plate'})]);
  const dropped=step(s,{index:0,key:'drop'});
  const cut=step(dropped,{index:0,key:'cut'});
  assert.equal(until(cut,3).people[0].state,'ashore');
  assert.equal(until(s,3,.99).people[0].state,'drowned');
  assert.equal(s.people[0].gear,25);
});
test('cold checks, flotation, treading and increasing risk',()=>{
  const o={...defaults(wreck()),sea:'rough',temp:35,shore:2000};
  assert.equal(swim(pc(),o).interval,2);
  assert.equal(swim(pc({warm:true}),o).interval,10);
  assert.equal(swim(pc({plan:'tread',float:20}),o).risk,65);
  assert.equal(swim(pc({plan:'tread',float:20,checks:1}),o).risk,75);
});
test('crew drowned in cold water, PC with protection survives',()=>{
  const s=play(wreck(2),{temp:35,plan:'tread'},[pc({warm:true,plan:'tread'})]);
  const t=until(s,2,0);
  assert.equal(totals(t).dead,2);
  assert.equal(totals(t).pending,1);
});
test('outside rescue honors capacity and preserves prior injuries',()=>{
  const s=play(wreck(10),{rescue:1,seats:3},[pc({down:true,hp:0})]);
  const t=advance(s);
  assert.equal(t.people[0].state,'rescued');
  assert.equal(t.people[0].hp,0);
  assert.equal(totals(t).saved,2);
  assert.equal(totals(t).pending,8);
  assert.throws(()=>play(wreck(),{seats:3}));
});
test('manual pickup requires rescuer and exact count',()=>{
  const s=play(wreck(5));
  const order={key:'pickup',source:'Dyvers patrol',count:3,index:0};
  assert.throws(()=>step(s,{...order,count:6}));
  assert.throws(()=>step(s,{...order,source:''}));
  const t=step(s,order);
  assert.equal(totals(t).pending,2);
  assert.equal(totals(step(t,{...order,count:2})).saved,5);
});
test('weather checks and reload preserve elapsed time and results',()=>{
  const s=play(wreck(),{plan:'tread',sea:'storm'});
  const t=advance(s,1,.99);
  assert.equal(totals(t).dead,10);
  const next=JSON.parse(JSON.stringify(s));
  assert.deepEqual(advance(next),advance(s));
});
test('apply once, never counts PCs as crew or charges a second day',()=>{
  const v=wreck(4,true);
  const s=v.recovery=play(v,{},[pc()],0);
  assert.throws(()=>apply(v,structuredClone(s)));
  apply(v,s);
  assert.equal(v.crewLost,6);assert.equal(v.crewAboard,0);
  assert.equal(v.dayNumber,7);assert.equal(v.log[0].events.length,1);
  assert.match(v.log[0].events[0].text,/Val — trapped/);
  assert.throws(()=>apply(v,s));
  assert.throws(()=>advance(s));
  sea.checkLoss(v,[]);
  assert.equal(v.recovery.phase,'closed');
});
test('large crew rolls stay compact',()=>{
  const s=begin(wreck(10000,true),{},[],Math.random);
  assert.ok(s.people.length<=2);
  assert.equal(totals(s).pending+totals(s).dead,10000);
  assert.ok(JSON.stringify(s).length<5000);
});
