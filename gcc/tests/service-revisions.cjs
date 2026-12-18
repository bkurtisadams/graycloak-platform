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
