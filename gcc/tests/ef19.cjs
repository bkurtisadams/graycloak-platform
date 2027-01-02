// In-memory Firestore fixture for failures that a live network cannot time deterministically.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
let user='alice',remote=null,offline=false,interrupt;
const disk=new Map(),notices=[];
const store={getItem:k=>disk.get(k)??null,setItem:(k,v)=>disk.set(k,v)};
const ref={collection:()=>ref,doc:()=>ref,onSnapshot:()=>()=>{},
  async runTransaction(fn){
    if(offline)throw Error('offline');
    let next;
    const ok=await fn({get:async()=>({exists:!!remote,data:()=>remote}),set:(_,d)=>next=d});
    if(next){
      remote=next;
      if(interrupt){const cb=interrupt;interrupt=null;cb()}
    }
    return ok;
  }};
function boot(){
  const ctx=vm.createContext({console:{warn(){}},crypto:require('node:crypto').webcrypto,
    setTimeout,clearTimeout,TextEncoder,GHSave:store,localStorage:store,toast:m=>notices.push(m),
    ADNDWhere:{camp:()=>'demo',scoped:(k,id)=>k+':demo:'+id},
    ADNDParty:{me:()=>user,ready:async()=>true,effectDatabase:()=>ref},GHTime:{latest:()=>100}});
  for(const mod of ['effects','effect-sync'])vm.runInContext(fs.readFileSync(__dirname+'/../gcc-'+mod+'.js','utf8'),ctx);
  const {GHEffectSync:S,GHEffects:E}=ctx;
  E.define('test',{name:'probe',category:'custom'});
  return {S,E};
}
(async()=>{
  const key='gh-effects:demo:A';
  let {S,E}=boot();
  await S.open(['A']);
  const f=E.create('A',{type:'test',sourceId:'a'});
  interrupt=()=>E.suppress('A',f.id);
  await S.flush('A');
  assert(await S.flush('A'));
  assert.equal(remote.revision,2);
  assert.equal(JSON.parse(remote.payload).records[0].status,'suppressed');
  offline=true;
  E.remove('A',f.id);
  assert.equal(await S.flush('A'),false);
  assert.equal(S.publishable('A'),false);
  S.stop();
  offline=false;
  ({S,E}=boot());
  await S.open(['A']);
  assert(await S.flush('A'));
  assert.equal(remote.revision,3);
  assert.equal(JSON.parse(remote.payload).records[0].status,'removed');
  S.stop();
  console.log('PASS edits during commit, offline changes, restart and removal receipt');
  const original=disk.get(key),valid=remote;
  remote={...valid,payload:'bad'};
  ({S,E}=boot());
  await S.open(['A']);
  assert.equal(disk.get(key),original);
  assert.equal(S.publishable('A'),false);
  S.stop();
  remote=valid;
  user='bob';
  await assert.rejects(S.open(['A']),/another sign-in/);
  assert.equal(disk.get(key),original);
  user='alice';
  await S.open(['A']);
  remote={...valid,token:'another writer',revision:4};
  E.create('A',{type:'test',sourceId:'a'});
  assert.equal(await S.flush('A'),false);
  assert.match(S.status('A'),/conflict/);
  assert.equal(remote.payload,original);
  S.stop();
  console.log('PASS damaged cloud checkpoint, same-browser account change and transaction conflict');
})().catch(e=>{console.error(e);process.exitCode=1});
