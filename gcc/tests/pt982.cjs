const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const keys=new Map(),group=['b','a','c','d'],log=[];
const store={setItem:(k,v)=>keys.set(k,v),getItem:k=>keys.get(k)??null,removeItem:k=>keys.delete(k)};
const ctx=vm.createContext({
  window:null,crypto:require("node:crypto").webcrypto,console,GHSave:store,localStorage:store,CUR:{_id:'b'},
  ADNDWhere:{pc:'b',company:()=>group.slice(1),clockKey:id=>'clock:'+id,scoped:(name,id)=>name+':camp:'+id},
  logl:s=>log.push(s),Math:Object.create(Math)
});
ctx.window=ctx;
const load=file=>fs.readFileSync(__dirname+'/../'+file,'utf8');
for(const file of ['gcc-time.js','gcc-effects.js','gcc-rest-effects.js','gcc-march.js'])vm.runInContext(load(file),ctx);
const M=ctx.GHMarch,T=ctx.GHTime;
const midnight=571*364*1440;
const key=id=>ctx.ADNDWhere.scoped('gh-field-book',id);
const book=id=>JSON.parse(store.getItem(key(id)));
function start(roll=32){
  keys.clear();log.length=0;
  T.sync(group,midnight-1);
  for(const id of group)store.setItem(key(id),JSON.stringify({track:true,food:2,water:2,
    march:{today:{day:midnight/1440-1,peak:1.5,roll,group,minutes:90}}}));
  ctx.Math.random=()=>{throw Error('Must reuse the saved die')};
}
function check(exhausted){
  for(const id of group){
    const m=book(id).march;
    assert.equal(m.today,undefined);
    assert.equal(m.last.resolvedAt,midnight);
    assert.equal(m.last.exhausted,exhausted);
    assert.equal(!!m.exhausted,exhausted);
    const effects=ctx.GHEffects.list(id,{type:'rest_exhaustion'});
    assert.equal(effects.length,Number(exhausted));
    if(exhausted)assert.equal(effects[0].startedAt,midnight*10);
  }
  assert.equal(log.filter(s=>s.includes('Midnight')).length,1);
  assert.equal(store.getItem(key('reserve')),null);
}
start(50);
T.sync(group,midnight-1);
assert.ok(M.status().includes('risk at midnight'));
T.sync(group,midnight);
T.sync(group,midnight);
check(true);
start(51);
T.sync(group,midnight+1440*5);
check(false);
assert.ok(M.status().includes('No exhaustion'));
start();
store.setItem('clock:b',JSON.stringify(T.parts(midnight+420)));
T.saved('b');T.saved('b');
check(true);
console.log('PASS midnight boundary, year change, skipped dates, successful check and stale save');
start();
// Supply snapshot taken before midnight. The encounter consumes only the first minute.
Object.assign(ctx,{SC:'dungeon',SCENES:{dungeon:{dungeon:true}},CB:null,d:()=>1,
  nowAbs:()=>midnight-1,addMinutes:(c,n)=>T.sync(group,midnight-1+n),ESC:String,
  toast(){},saveChar(){},saveRet(){},savePos(){},hud(){},draw(){}});
Object.assign(ctx,{ME0:{},party:()=>[],fxActorId:()=>ctx.CUR._id});
vm.runInContext(load('adnd-game.html').match(/function logSceneRest[\s\S]*?\n\}/)[0],ctx);
vm.runInContext(load('adnd-dungeon-rest.js').replace("SC==='dungeon'?wander(start+elapsed):patrol()","({gmOnly:true,name:'Test',number:1})"),ctx);
assert.equal(ctx.DungeonRest.check(480,[],'Camp',book('b')),true);
check(true);
assert.equal(book('b').campMinutes,1);
const partial=ctx.GHEffects.list('b',{history:true,type:'rest_rest'});
assert.equal(partial.length,1);
assert.equal(partial[0].duration,10);
assert.equal(partial[0].data.interrupted,true);
assert.equal(book('b').food,2);
assert.equal(T.absolute(T.read('b')),midnight);
console.log('PASS interrupted dungeon supplies do not restore pending roll');
const replay={log:[],sub:{departure:midnight-1,autoCamp:false,pace:1.5,
  spans:[null,[{start:midnight-1,end:midnight,rate:1}]]}};
M.record(replay,midnight);
check(true);
assert.equal(replay.log.length,0);
start();
M.record({log:[],sub:{flight:true}},midnight);
check(true);
console.log('PASS stale journey replay and midnight after switching travel mode');
