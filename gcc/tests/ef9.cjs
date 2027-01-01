// Run from gcc using node tests/ef9.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=f=>fs.readFileSync(__dirname+'/../'+f,'utf8');
const db=new Map();
function boot(){
  const c=vm.createContext({console,crypto:require('node:crypto').webcrypto,
    GHSave:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)},
    ADNDWhere:{pc:'p',clockKey:id=>'clock:'+id,scoped:(base,id)=>base+':town:'+id,company:()=>['q']}});
  c.window=c;
  for(const file of ['gcc-time','gcc-effects','gcc-monster-effects','gcc-area-effects'])vm.runInContext(read(file+'.js'),c);
  return c;
}
let c=boot();
const t=c.GHTime.startAbs,owner='p',loc=c.GHAreaEffects.location;
const place=loc('dungeon','L1',{site:'Copper Vault',seed:'a'});
const clock={owner,place,minute:t,round:4,seg:6};
c.GHTime.sync([owner],t);
const foe={gid:'g',i:2};
const zone={k:'stink',x:2,y:3,r:4,to:6,src:'cloud',casterId:'p',lvl:3,clear:new Set([foe]),
  holes:[{x:1,y:1,half:2}],resistance:{'g#2':true}};
const b={round:4,zones:[zone]};
const publish=()=>c.GHAreaEffects.publish(b,clock);
publish();publish();
const id=zone.areaFx.id,list=()=>c.GHEffects.list(owner,{targetId:place});
assert.equal(list().length,1);
c.GHEffects.suppress(owner,id);
assert(!c.GHAreaEffects.live(zone,clock));
c.GHEffects.resume(owner,id);
assert(c.GHAreaEffects.live(zone,clock));
c.GHAreaEffects.publish(b,{...clock,seg:1});
assert.equal(list()[0].startedAt,t*10+5);
assert.equal(list()[0].duration,25);
assert.equal(list()[0].expiresAt,(t+3)*10);
const stale=JSON.parse(JSON.stringify(b));
const f2={effectTargetId:foe.effectTargetId};
function restore(p=place,copy={}){
  c.GHAreaEffects.restore(copy,{...clock,place:p},[f2]);
  return copy.zones;
}
c=boot();
for(const other of [loc('dungeon','L2',{site:'Copper Vault'}),loc('dungeon','L1',{site:'Other'}),
  loc('dungeon','L1',{seed:'Copper Vault'}),loc('hommlet',null)])
  assert.equal(restore(other).length,0);
assert.notEqual(loc('road',null,null,{encounterId:'e',stagedAt:1}),loc('road',null,null,{encounterId:'e',stagedAt:2}));
c.GHTime.sync([owner],t+1);
Object.assign(clock,{minute:t+1,round:0,seg:1});
const [z]=restore();
assert.equal(z.areaFx.id,id);
assert.equal(z.to,1);
assert(z.clear.has(f2));
assert(z.resistance['g#2']);
assert.equal(z.holes.length,1);
assert(c.GHAreaEffects.live(z,{...clock,minute:t+2,round:1,seg:10}));
assert(!c.GHAreaEffects.live(z,{...clock,minute:t+3,round:2}));
c.GHTime.sync([owner],t+3);clock.minute=t+3;
assert.equal(restore(place,stale).length,0);
const legacy=()=>({round:0,zones:[{k:'prayer',src:'test',to:3,x:0,y:0,r:2}]});
const fight=legacy();
restore(place,fight);
assert.equal(list().length,1);
assert.equal(restore(place,legacy()).length,1);
fight.zones=[];
c.GHAreaEffects.publish(fight,clock,'dispelled');
assert.equal(restore(place,legacy()).length,0);
const light={key:'lamp',fire:true,x:1,y:1,r:3};
const env=(out,temp)=>c.GHAreaEffects.environment(clock,[{...light,out}],temp,'gm');
env(false,0);
const lamp=list().find(e=>e.type==='scene_light');
assert.equal(list().length,2);
env(true,null);
assert.equal(list().length,1);
assert.equal(list()[0].status,'suppressed');
c=boot();env(false,null);
assert.equal(list()[0].id,lamp.id);
assert.equal(list()[0].status,'active');
assert.equal(list()[0].duration,null);
console.log('PASS segment deadlines, floor/site isolation, road identity, cloud saves, stale replay, legacy adoption, lighting and local temperature');
