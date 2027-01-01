// Run from gcc with node tests/ef15.cjs.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const db=new Map(),c=vm.createContext({console,crypto:require('node:crypto').webcrypto,
  GHSave:{getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v)},
  ADNDWhere:{company:()=>[],clockKey:id=>'clock:'+id,scoped:(a,id)=>a+':town:'+id}});
for(const module of ['time','effects','character-spells','lighting','health','area-effects','monster-effects'])
  vm.runInContext(fs.readFileSync(__dirname+'/../gcc-'+module+'.js','utf8'),c);
const {GHTime:T,GHEffects:E,GHCharacterSpells:S,GHLighting:L,GHHealth:H,GHAreaEffects:A,GHMonsterEffects:M}=c;
const t=T.startAbs,owner='a',pc={_id:owner,hpMax:8,hpCurrent:8,fx:[
  {k:'light',until:t+12,src:'A'},{k:'mirror',n:3,until:t+6},
  {k:'shadowDrain',monster:true,expiries:[t+3,t+8],sources:['a','b'],until:t+8}]};
const sync=(h,at=t,reason='restore')=>{
  S.sync(h,owner,owner,at,reason);
  L.magic(h,owner,owner,at,reason);
};
const events=[];
E.subscribe(e=>events.push(e));
T.sync([owner],t);
const legacy=structuredClone(pc);
sync(pc);
const early=structuredClone(pc);
const [light,mirror,drain]=pc.fx.map(e=>e.lightFx||e.spellFx);
E.suppress(owner,light.id);
E.update(owner,mirror.id,{data:{...mirror.data,images:1}});
const fresh={};
sync(fresh);sync(fresh);
assert.equal(fresh.fx.length,3);
assert.equal(fresh.fx.find(e=>e.k==='mirror').n,1);
assert.equal(fresh.fx.find(e=>e.k==='light').off,true);
assert.equal(fresh.fx.find(e=>e.k==='shadowDrain').expiries.join(),[t+3,t+8].join());
E.remove(owner,mirror.id,'dispelled');
for(const stale of [early,legacy]){
  sync(stale);
  assert.equal(stale.fx.length,2);
  assert.equal(stale.fx.find(e=>e.k==='light').lightFx.id,light.id);
}
assert.equal(E.list(owner,{history:true}).length,3);
const infection=H.infection(pc,pc,t,'rat','Rat');
H.publish(pc,pc,owner,t);
delete pc.healthFx;
H.prepare(pc,pc,t,owner);
assert.equal(pc.healthFx[0].id,infection.id);
H.resolve(pc,infection.id);H.publish(pc,pc,owner,t);
H.prepare(pc,pc,t,owner);
assert.equal(pc.healthFx.length,0);
console.log('PASS partial sheets, legacy replay, suppressed light, images, Shadow and GM resolution');

const scope=drain.data.scope;
E.reconcile(owner,scope,[drain],t+2);
E.reconcile(owner,scope,[],t+1);
assert(E.list(owner).some(e=>e.id===drain.id));
const copy=structuredClone(drain);
copy.data.scope='other';
assert.throws(()=>E.reconcile(owner,'other',[copy],t+2),/identity/);
const lag=()=>db.set('clock:a',JSON.stringify({...T.parts(t),note:1}));
lag();
assert.equal(T.latest([owner]),t+2);
T.saved(owner);
assert.equal(T.absolute(T.read(owner)),t+2);
assert.equal(T.read(owner).note,1);
lag();
let legs=[];
c.GHTravelLights={advance:(ids,a,b)=>legs.push([a,b])};
assert.equal(T.sync([owner,'b'],t+1),t+2);
assert.equal(legs.length,0);
assert.equal(T.sync([owner,'b'],t+12),t+12);
assert.deepEqual(legs,[[t+2,t+12]]);
lag();T.sync([owner]);sync(fresh,t+12);
assert.equal(fresh.fx.length,0);
assert.equal(events.filter(x=>x.kind==='expired').length,2);
E.advance([owner],t+15);
assert.equal(T.latest([owner]),t+15);
assert.equal(E.lastMinute('empty',[{items:[{st:{travelThrough:t+5,lightFx:light}}]}]),t+5);
console.log('PASS stale omission, ID collision, unchanged and terminal clocks, fuel alignment, single expiry');

const ctx={owner:'z',minute:t,seg:4,round:3,place:'vault'},book='gh-effects:town:z';
const b={zones:[{k:'prayer',x:1,y:1,r:2,to:5}]};
A.publish(b,ctx);
const checkpoint=structuredClone(b),id=b.zones[0].areaFx.id;
db.delete(book);
A.restore(checkpoint,ctx,[]);
assert.equal(E.list('z')[0].id,id);
E.remove('z',id,'dispelled');
A.restore(checkpoint,ctx,[]);
assert.equal(checkpoint.zones.length,0);
const f={name:'Rat'};
const held=M.add(f,'held',{to:6,src:'Wiz'},ctx).foeFx;
delete f.fx;
M.restore(f,{...ctx,minute:t+1,round:0},true);
assert.equal(f.fx[0].foeFx.id,held.id);
assert.equal(f.fx[0].to,2);
assert.equal(f.fx[0].src,'Wiz');
console.log('PASS checkpoint-only area recovery, terminal replay and book-only monster condition');
