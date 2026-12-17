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
