const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
global.window=global;
const store=new Map();
global.localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
for(const f of ['gcc-encounter-data','gcc-encounters','gcc-wilderness-clock'])require('../'+f+'.js');
const ctx={gccTerrain:'hardwood',dmgTerrain:'forest',population:'uninhabited'};
Math.random=()=>0.9;
for(const [terrain,count] of Object.entries({forest:6,marsh:6,plain:3,hills:3,mountains:2,desert:3,scrub:4})){
  for(const [population,die] of Object.entries({dense:20,patrolled:12,uninhabited:10})){
    const config={key:terrain+population,mode:'dmg'};
    for(const e of GHClock.between(480,1920,'dmg')){
      GHClock.check(config,e,{...ctx,population,dmgTerrain:terrain},'march');
    }
    const rows=GHClock.read(config.key);
    assert.equal(rows.length,count);
    assert.ok(rows.every(r=>r.die===die));
  }
}
const c={key:'party',mode:'osric'};
for(const e of GHClock.between(480,540,'osric'))GHClock.check(c,e,ctx,'search');
GHClock.merge('other',GHClock.read('party'));
const other={...c,key:'other'};
for(const e of GHClock.between(480,1920,'osric'))GHClock.check(other,e,ctx,'rest');
assert.deepEqual(GHClock.read('other').map(x=>x.abs),[540,900,1380]);
assert.equal([...GHClock.between(540,899,'osric')].length,0);
assert.equal([...GHClock.between(0,1440*40,'dmg')].length,240);
const sheet=fs.readFileSync(__dirname+'/../adnd.html','utf8');
const off=vm.runInNewContext(sheet.slice(sheet.indexOf('function offPerson('),sheet.indexOf('function calcWeight('))+';offPerson');
const rows=[{in:'bag'},{_id:'bag',in:'saddle'},{_id:'saddle',away:{hold:'horse'}},{_depth:1},{_depth:0}];
assert.deepEqual(rows.map((_,i)=>off(rows,i)),[true,true,true,true,false]);
delete rows[2].away;
assert.equal(off(rows,0),false);
console.log('21 terrain/population combinations, OSRIC intervals, reconnect and saddlebag checks passed');
const trip={cursor:540,sub:{times:[480,600,720],T:[0,1/6,2/6],i:0,endAbs:720}};
GHClock.delay(trip,90);
assert.deepEqual(trip.sub.times,[480,690,810]);
assert.equal(trip.cursor,630);
GHClock.delay(trip,900);
assert.equal(trip.cursor,1530);
assert.deepEqual(trip.sub.times,[480,1980,2100]);

// Older or malformed local history must not break the next travel check.
store.set('party','{"rows":[]}');
assert.deepEqual(GHClock.read('party'),[]);
store.set('party','[null,{"abs":540}]');
assert.deepEqual(GHClock.read('party'),[{abs:540}]);
require('../gcc-weather-tables.js');require('../gcc-land-weather.js');
require('../gcc-wilderness-travel.js');
global.GHClimate={at:()=>({})};
global.ADNDWhere={camp:()=>1};
global.ghDateFromAbs=()=>({date:{}});
const storm={start:510,end:570,movement:'F:1/8, H:1/4, C:No'};
global.GHLandWeather={getForDay:({minute})=>({intervals:[storm],active:minute>=510&&minute<570?storm:null})};
assert.equal(GHWild.walk({},480,840,90,false).at,623);
assert.equal(GHWild.walk({},480,840,90,true).at,615);
storm.movement='Stopped';
const leg=GHWild.walk({},480,840,90,false);
assert.equal(leg.at,630);
const journey={cursor:525,sub:{times:[480,630],cells:[{},{}],spans:[null,leg.spans],endAbs:630}};
GHClock.delay(journey,60);
assert.equal(journey.sub.endAbs,645);
console.log('Malformed histories, foot and mounted weather, interrupted travel passed');

// PT9.7.1. Compare the same crossing before and after a road encounter.
for(const start of [0,419,480,1110,1111,1122,1180,1200,1439]){
  assert.deepEqual(GHClock.leg(start,90,false),{start,limit:start+360});
  assert.equal(GHClock.camping({autoCamp:false},start),false);
}
assert.equal(GHClock.leg(1180,15,true).start,1180);
assert.equal(GHClock.leg(1122,90,true).start,1920);
assert.equal(GHClock.camping({},1380),true); // saved before PT9.7.1
for(const autoCamp of [false,true]){
  const s={autoCamp,arrivals:[1080,1170],T:[0,90/720],cells:[{},{}],
    spans:[null,[{start:1080,end:1170,rate:1}]],endAbs:1170};
  const trip={cursor:1090,sub:s};
  GHClock.delay(trip,60);
  assert.equal(trip.cursor,1150);
  assert.equal(s.endAbs,autoCamp?2000:1230);
  assert.equal(s.spans[1][0].start,autoCamp?1920:1150);
}
const fallback={cursor:1390,sub:{autoCamp:false,times:[1350,1440],T:[0,90/720]}};
GHClock.delay(fallback,60);
assert.equal(fallback.sub.endAbs,1500);
console.log('PT9.7.1 night departures, opt-in stops and delays passed');
