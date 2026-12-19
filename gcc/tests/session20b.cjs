// node tests/session20b.cjs — deterministic checks without Firebase credentials.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../adnd-session.js'),'utf8');
const events={},store=new Map(),callbacks=[];
let user='u',off=0,resolveSeat;
const ctx={
  document:{currentScript:{dataset:{host:'scene'}}},
  addEventListener:(k,f)=>events[k]=f,
  CUR:{_id:'Val'},SC:'hommlet',PTY:{camp:'a',pid:'p',log:[]},
  ADNDWhere:{camp:()=>'a',scoped:(name,id)=>name+'/'+id},
  ADNDParty:{
    me:()=>user,ready:async()=>true,campaignOf:async()=>'a',
    seatOf:()=>new Promise(r=>resolveSeat=r),
    watchLog:(camp,pid,fn)=>{callbacks.push(fn);return ()=>off++}
  },
  sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  performance:{getEntriesByType:()=>[{type:'navigate'}]},
  getClock:()=>42,absMin:k=>k,SCENES:{hommlet:{settlement:true}},GHClimate:{resolve:()=>({})}
};
ctx.window=ctx;
vm.runInNewContext(fs.readFileSync(require.resolve('../adnd-lifecycle.js'),'utf8'),ctx);
vm.runInNewContext(source,ctx);
const s=ctx.GCCSession;
(async()=>{
  assert.equal(s.weather().at,42);
  ctx.SC='dungeon';assert.equal(s.weather(),undefined);
  const pending=s.party.lookup(ctx.CUR),chat=s.chat.party();
  await new Promise(setImmediate);
  const snapshot={at:Date.now(),to:'scene',sheets:[],token:'hen'};
  s.windows.save(snapshot);
  ctx.CUR={_id:'Kris'};resolveSeat('old');
  assert.equal(await pending,undefined);
  assert.equal(await chat.send('stale'),false);
  assert.ok(!s.windows.restore());
  ctx.CUR={_id:'Val'};
  assert.equal(s.windows.restore().token,'hen');
  assert.ok(!s.windows.restore());
  s.windows.save({...snapshot,at:Date.now()-121000});assert.ok(!s.windows.restore());
  const rows=[],stop=s.party.watch('watchLog','a','p',v=>rows.push(v));
  callbacks[0](1);events.pagehide();callbacks[0](2);
  events.pageshow();events.pageshow();callbacks[0](3);callbacks[1](4);
  user='other';callbacks[1](5);stop();stop();
  assert.deepEqual(rows,[1,4]);assert.equal(off,2);assert.equal(callbacks.length,2);
  console.log('PASS session identity, weather, windows, late replies and listener lifecycle');
})().catch(e=>{console.error(e);process.exitCode=1});
