const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({crypto:require('node:crypto').webcrypto,
  ADNDWhere:{camp:()=>null,scoped:()=>''},GHSave:{getItem:()=>null},GHTime:{startAbs:600}});
for(const file of ['gcc-effects','gcc-party-effects','gcc-character-spells']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'),ctx);
}
const {GHPartyEffects:P,GHEffects:E}=ctx;
const state={heroes:[{id:'A',company:[{id:'C'}]}],monsters:[{id:'M'}],rounds:42,
  battle:{round:4,seg:3,effects:[{id:'C',key:'bless',until:5,seg:2},{id:'M',key:'sleep',until:6}]}};
const follower=structuredClone(state);
for(const s of [state,follower,state])P.normalize(s,'demo/party@19');
assert.equal(JSON.stringify(state),JSON.stringify(follower));
const [a,b]=state.battle.effects;
assert.equal(a.effect.duration,9);
assert.equal(b.effect.duration,17);
assert.equal(a.effect.sourceId,'legacy');
for(const patch of [{effect:null},{id:'missing'},{until:7},{key:'unknown'},
  {effect:{...a.effect,id:b.effect.id}},{effect:{...a.effect,sourceId:''}}]){
  const bad=structuredClone(state);
  Object.assign(bad.battle.effects[0],patch);
  assert.throws(()=>P.normalize(bad,'demo'));
}
const fx=E.instance('A',{type:'spell_bless',sourceId:'private',duration:60,data:{note:'private'}},500);
const actor={fx:[{spellFx:fx},{k:'legacy'}]};
assert.equal(E.lastMinute('A',[actor]),50);
assert.throws(()=>E.lastMinute('A',[{fx:[actor.fx[0],actor.fx[0]]}]),/Duplicate/);
assert.throws(()=>E.lastMinute('A',[{healthFx:[{...fx,duration:-1}]}]));
const payload=P.project('A',[fx,{...fx,visibility:'gm'},{...fx,targetId:'B'},{...fx,type:'gm_condition'}]);
assert.ok(!payload.includes('private'));
const data={uid:'alice',revision:1,minute:50,payload};
assert.equal(P.read(data,'alice').length,1);
assert.throws(()=>P.read(data,'bob'));
assert.throws(()=>P.read({...data,minute:49},'alice'));
assert.throws(()=>P.read({...data,payload:P.project('A',[fx,fx])},'alice'));
console.log('PASS legacy migration, reconnect identity, deadline, invalid saves and visibility');

// Commit two changes before the Firestore listener echoes the first write.
(async()=>{
  let fire,remote=null,live=[fx],resolve;
  const commits=[];
  Object.assign(ctx,{CUR:{_id:'A'},setTimeout,clearTimeout,console,
    GHTime:{latest:()=>50},GHSave:{ready:Promise.resolve(),getItem:()=>JSON.stringify({
      version:1,through:500,owner:'A',records:live})}});
  const ref={collection:()=>({doc:()=>({onSnapshot:(_,next)=>{
    fire=next;return ()=>{};
  }})})};
  const db={runTransaction:fn=>fn({
    get:async()=>({exists:!!remote,data:()=>remote}),
    set:(_,d)=>{remote=d;commits.push(d.revision);resolve();}
  })};
  const ch=P.watch(db,ref,()=> 'alice',()=>{});
  ch.update({members:{A:'alice'}});
  const wait=()=>new Promise((ok,fail)=>{
    const t=setTimeout(()=>fail(Error('Missing commit')),1500);
    resolve=()=>{clearTimeout(t);ok()};
  });
  fire({metadata:{},exists:false});
  await wait();
  // A suppression event arrives while the first transaction is completing.
  const store={};
  ctx.GHSave.setItem=(k,v)=>{store[k]=v;live=JSON.parse(v).records};
  ctx.GCCRecovery={};
  E.suppress('A',fx.id);
  await wait();
  assert.deepEqual(commits,[1,2]);
  assert.equal(JSON.parse(remote.payload)[0].status,'suppressed');
  ch.stop();
  console.log('PASS immediate edit before listener acknowledgement');
})().catch(err=>{console.error(err);process.exitCode=1});
