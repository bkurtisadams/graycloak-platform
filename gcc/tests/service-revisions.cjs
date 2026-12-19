const assert=require('node:assert/strict');
const H=require('../adnd-henchmen.js');
let record=null;
const ref={collection:()=>ref,doc:()=>ref,where:()=>ref,get:async()=>({exists:false,forEach:()=>{}})};
H.useDb({...ref,runTransaction:async fn=>fn({
  get:async()=>({exists:!!record,data:()=>record}),
  set:(_,v)=>record=v,update:(_,v)=>Object.assign(record,v),delete:()=>record=null
})},'gm');
(async()=>{
  const ch={characterName:'Melos',hpCurrent:10,portrait:'private'};
  const old=await H.transition('A','mel',null,'kris',ch);
  assert.equal(record.of,'kris');
  assert.equal(record.sheet.portrait,undefined);
  await H.writeBack('A','mel',{...ch,hpCurrent:8},2,'kris');
  await assert.rejects(H.transition('A','mel',old,'',null),/changed/);
  const next=await H.transition('A','mel',record,'val',record.sheet);
  assert.equal(record.sheet.hpCurrent,8);
  await assert.rejects(H.writeBack('A','mel',ch,4,'kris'),/Stale/);
  await H.transition('A','mel',next,'',null);
  assert.equal(record,null);
  await assert.rejects(H.writeBack('A','mel',ch,4,'val'),/Stale/);
  console.log('Service revision checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});

// An unconfirmed empty snapshot cannot discharge the company.
let deliver,unsubscribed=false;
ref.onSnapshot=(_,callback)=>{deliver=callback;return ()=>{unsubscribed=true}};
const seen=[];
const stop=H.watchCompany('A','kris',docs=>seen.push(docs),assert.fail);
for(const metadata of [{fromCache:true},{hasPendingWrites:true},{}])
  deliver({metadata,forEach:()=>{}});
assert.deepEqual(seen,[[]]);
stop();assert(unsubscribed);
const mel={id:'mel',campaign:true,campaignId:'A',ch:{hpCurrent:5},rev:1,sig:'old'};
const ret={members:[mel,{...mel,id:'foreign',campaignId:'B'},{id:'local'},{...mel,id:'pending',pendingService:true}]};
const backups=[];
const released=H.reconcile('A','kris',ret,[],0,m=>backups.push(m));
assert.deepEqual(backups,[mel]);
assert.deepEqual(released.members.map(m=>m.id),['foreign','local','pending']);
assert.throws(()=>H.reconcile('A','kris',ret,[],0,()=>{throw Error('quota')}),/quota/);
assert.equal(ret.members.length,4);
const hired=H.reconcile('A','val',{members:[]},[{id:'mel',of:'val',rev:2,sheet:{characterName:'Melos'}}],1,assert.fail);
assert.equal(hired.members[0].name,'Melos');
assert.equal(hired.added.length,1);
console.log('Offline snapshots, recovery, reassignment and campaign isolation passed');
