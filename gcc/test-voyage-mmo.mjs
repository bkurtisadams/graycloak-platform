// node --test gcc/test-voyage-mmo.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const html=read('greyhawk-map.html');
const data=new Map();
const ctx={URLSearchParams,GRID_COLS:146,GRID_ROWS:97,state:{hexData:{}},console:{log(){},warn(){},error(){}},
  localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},GCCSession:{campaign:()=>'demo'}};
ctx.window=ctx;vm.createContext(ctx);
for(const fn of ['darleneToInternal','hexIdStr','darleneColLabel','darleneDiagonal','waterTypeAtHex','shipStepAt','findShipPath','getHexTerrain','ghDateAdd','ghDateFromAbs']){
  const src=html.slice(html.indexOf('function '+fn+'(')),end=fn==='hexIdStr'?'}\n':'\n}';
  vm.runInContext(src.slice(0,src.indexOf(end)+end.length),ctx);
}
for(const f of ['landmarks','regions','terrain','world-rivers','world-roads','paths','seafaring','time','weather','weather-tables','land-weather','climate','voyage-mmo'])
  vm.runInContext(read('gcc-'+f+'.js'),ctx);
ctx.GH_CALENDAR=ctx.GHWeatherTables;
const m=ctx.GCCVoyageMMO,sea=ctx.GCCSeafaring,weather=ctx.GHLandWeather;
const a=ctx.darleneToInternal('P4-95'),b=ctx.darleneToInternal('H4-89');
const p=m.profile('merchantman',24);
const cal={year:569,month:0,day:7};
const path=m.route(a,b,p),leg={from:'Verbobonc',to:'Dyvers',distance:(path.length-1)*30,path};
test('all templates have an MMO travel class and keep the existing sail rating',()=>{
  for(const t of sea.SHIP_TEMPLATES){
    const profile=m.profile(t.id,t.dailySail);
    assert.ok(sea.SHIP_VESSELS[profile.vessel]);
    assert.equal(profile.scale,1);
  }
});
test('calendar matches the MMO including festivals and year rollover',()=>{
  assert.equal(m.advance(cal,1).month,1);
  assert.equal(m.advance({year:569,month:15,day:28},1).year,570);
  assert.equal(m.stamp(m.advance(cal,1),635)-m.stamp(cal,635),1440);
  assert.throws(()=>m.stamp({...cal,day:8}),/Invalid/);
});
test('both planners use the same route, current and fair-weather estimate',()=>{
  assert.deepEqual(path,ctx.findShipPath(a,b,'merchant_large'));
  const course=m.passage(leg,p);
  const days=path.slice(1).reduce((sum,_,i)=>sum+30/ctx.shipStepAt(path,i+1,p.vessel).miles,0);
  assert.equal(course.estimate(),Math.ceil(days));
  const first=course.at(0);
  assert.equal(first.base+first.delta,ctx.shipStepAt(path,1,p.vessel).miles);
  assert.equal(first.progress(0,first.base,false,[]),first.base+first.delta);
  assert.equal(first.waterType,'river');
});
test('a mixed-water day spends only its unused time at the new rate',()=>{
  const saved=ctx.shipStepAt;
  try{
    ctx.shipStepAt=(_,i)=>i===1?{base:35,water:'river',delta:16,miles:51}:{base:30,water:'lake',delta:0,miles:30};
    const course=m.passage({distance:60,path:path.slice(0,3)},p);
    assert.equal(course.at(0).progress(0,35,false,[]),42.353);
    assert.equal(course.at(30).waterType,'lake');
    assert.equal(course.at(50).progress(50,30,false,[]),10);
    assert.equal(course.at(0).progress(0,0,false,[]),0);
    ctx.shipStepAt=()=>({miles:null});
    assert.throws(()=>m.passage(leg,p),/cannot navigate/);
  }finally{ctx.shipStepAt=saved;}
});
test('a course reversal preserves partial miles and reverses the current',()=>{
  const course=m.returnCourse({legs:[leg],currentLegIdx:0,milesOnLeg:40,distanceCovered:40});
  const back=m.passage(course.back,p);
  assert.equal(course.back.to,'Verbobonc');
  assert.equal(course.back.distance,40);
  assert.equal(back.at(0).delta,-16);
  assert.equal(back.at(0).progress(0,35,false,[]),19);
  assert.equal(back.at(38).progress(38,35,false,[]),2);
  assert.deepEqual(back.at(0).hex,path[1]);
});
test('the ship and MMO share a campaign observation at the same hex and minute',()=>{
  const c=ctx.GHClimate.resolve({...a,terrain:ctx.getHexTerrain(a.col,a.row),site:'Verbobonc'});
  const w=weather.getForDay({...c,campaign:'demo',date:{year:569,monthIdx:0,day:7},minute:635});
  const found=m.observe(a,cal,635);
  assert.equal(found.summary,w.summary);
  assert.equal(found.wind.speed,w.wind.speed);
  assert.equal(found.wind.direction,w.wind.direction);
  assert.equal(found.hex,'P4-95');
  assert.deepEqual(m.observe(a,cal,635),found);
});
test('regional overrides respect campaign and expiration, and previews never roll storm drift',()=>{
  const normal=m.observe(a,cal,635),key=weather.overrideKey('demo',normal.region);
  const override=type=>data.set(key,JSON.stringify({type,speed:type==='fog-heavy'?8:60,direction:'W',temp:54,start:normal.at,end:normal.at+60}));
  try{
    override('fog-heavy');
    const fog=m.sailingWeather(a,cal,635);
    assert.equal(fog.precipitation.key,'heavy-fog');
    assert.equal(fog.voyageEffects.precipMultiplier,.5);
    assert.equal(fog.temperature.high,54);
    override('gale');
    assert.equal(m.observe(a,cal,635).voyageEffects,undefined);
    assert.equal(m.sailingWeather(a,cal,635).voyageEffects.hazardLevel,'storm');
    ctx.GCCSession.campaign=()=>'elsewhere';
    assert.notEqual(m.observe(a,cal,635).summary,'gale · 54°F · W 60 mph');
    ctx.GCCSession.campaign=()=>'demo';
    assert.equal(m.observe(a,cal,695).temperature.high,normal.temperature.high);
  }finally{data.delete(key);ctx.GCCSession.campaign=()=>'demo';}
});
test('sailing charges current once and stops at scheduled ports',async()=>{
  const v={legs:[leg],currentLegIdx:0,milesOnLeg:0,distanceCovered:0,totalDistance:leg.distance,
    dailySail:24,hullCurrent:34,hullMax:34,quality:'average',dayNumber:1,navSkill:15,crewMod:0};
  const obs={wind:{speed:25},precipitation:{}},travel=m.passage(leg,p).at(0);
  const result=await sea.createRules(()=>.99).sailDay(v,{weather:obs,travel,riverAt:()=>{throw Error('duplicate current')}});
  assert.equal(result.miles,51);
  assert.equal(result.events.filter(e=>e.type==='current').length,1);
  v.milesOnLeg=v.distanceCovered=leg.distance-4;
  const last=await sea.createRules(()=>.99).sailDay(v,{weather:obs,travel:m.passage(leg,p).at(v.milesOnLeg)});
  assert.equal(last.miles,4);
  assert.equal(v.portCall.port,'Dyvers');
});
test('campaign, scene handoff, live clock and ship availability use the latest applicable time',()=>{
  const at=m.stamp({year:570,month:2,day:2},1130);
  try {
    ctx.GCCSession.minute=()=>m.stamp(cal);
    assert.equal(m.portTime({setup:{syear:576}}),m.stamp(cal));
    ctx.location={search:'?voyageAt='+(at-10)};
    assert.equal(m.portTime(),at-10);
    ctx.GHWild={currentClock:()=>at};
    assert.deepEqual({...m.sessionTime()},{year:570,month:2,day:2,time:'18:50'});
    assert.equal(m.portTime({availableAt:at+1440}),at+1440);
    assert.equal(m.portTime({availableAt:at-1440}),at);
    assert.equal(ctx.GHWild.currentClock(),at);
  }finally{delete ctx.GHWild;delete ctx.location;delete ctx.GCCSession.minute;}
  assert.throws(()=>m.portTime(),/unavailable/);
});
test('Dyvers approach uses Nyr Dyv lake speed, with one rounding at arrival',()=>{
  const course=m.passage(leg,p);
  assert.equal(leg.distance,330);
  assert.equal(course.forecast().days,8);
  assert.equal(JSON.stringify(course.forecast().reaches.map(r=>[r.water,r.miles,r.rate])),
    JSON.stringify([['river',270,51],['lake',60,30]]));
  assert.equal(course.estimate(270),2);
  assert.equal(course.estimate(0,0),null);
  assert.equal(course.estimate(0,.5),12);
  assert.equal(m.passage(leg,m.profile('merchantman',48)).forecast().reaches[0].rate,86);
});
test('light wind is subtracted from each base speed on the river to lake transition',async()=>{
  const v={legs:[leg],currentLegIdx:0,milesOnLeg:240,distanceCovered:240,totalDistance:leg.distance,
    dailySail:24,hullCurrent:34,hullMax:34,quality:'average',dayNumber:1,navSkill:15,crewMod:0};
  const result=await sea.createRules(()=>.99).sailDay(v,{weather:{wind:{speed:8},precipitation:{}},travel:m.passage(leg,p).at(240)});
  assert.equal(result.miles,Number((30+(1-30/47)*26).toFixed(3)));
});

// Isolate the helm decision from rendering, with the real provisions check.
const helm=read('gcc-voyage.js');
vm.runInContext(read('gcc-ship-stores.js'),ctx);
const stop=vm.runInContext('(()=>{const stores=GCCShipStores;'+
  helm.slice(helm.indexOf('  function stopReason('),helm.indexOf('  async function sailUntilEvent('))+
  'return stopReason;})()',ctx);
test('Sail Until Event continues on routine days and pauses for damage and bad weather',()=>{
  const day={events:[{type:'weather',text:'Cloudy'},{type:'crew',text:'Rations consumed'}]};
  assert.equal(stop({},day),'');
  assert.match(stop({},{events:[{type:'damage',text:'Mast lost'}]}),/Mast lost/);
  for(const hazardLevel of ['gale','storm','hurricane'])
    assert.match(stop({},{...day,weather:{voyageEffects:{hazardLevel}}}),/Dangerous weather/);
});
test('Sail Until Event flags crew and provisions before a second day is spent',()=>{
  const ship={crewAboard:20,crewRequired:20,stores:{rations:20}};
  assert.equal(stop(ship,{events:[]}),'');
  ship.stores.rations=19;
  assert.match(stop(ship,{events:[]}),/Supplies/);
  ship.crewAboard=9;
  assert.match(stop(ship,{events:[]}),/crew/);
});
test('Sail Until Event includes log-only encounters, stopovers, and survivor recovery',()=>{
  assert.match(stop({},{events:[{type:'encounter',text:'Log jam'}]}),/Log jam/);
  assert.match(stop({portCall:{port:'Dyvers',departed:false}},{events:[]}),/Dyvers/);
  assert.match(stop({shipSank:true},{events:[]}),/survivor/);
});
test('time spent on an obstacle reduces both sail progress and downstream drift',async()=>{
  const v={legs:[leg],currentLegIdx:0,milesOnLeg:0,distanceCovered:0,totalDistance:leg.distance,
    dailySail:24,hullCurrent:34,hullMax:34,quality:'average',dayNumber:1,navSkill:15,crewMod:0};
  const travel=m.passage(leg,p).at(0),rules=sea.createRules(()=>.69);
  await rules.sailDay(v,{weather:{wind:{speed:25},precipitation:{}},travel,persistent:true,selection:'Log jam'});
  assert.equal(v.distanceCovered,0);
  assert.equal(rules.respond(v,'detour',{travel}).miles,25.5);
  assert.equal(v.dayNumber,1);
  assert.equal(v.distanceCovered,25.5);
});
