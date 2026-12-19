const assert=require('node:assert/strict');
const {merge,exchange}=require('../adnd-creature-sync.js');
const orc={id:'a',bookId:'orc',name:'Gorak',hp:6,hpMax:8};
const cat={id:'b',bookId:'cat',name:'Paws',hp:2,hpMax:2};
const hurt={...orc,hp:1,placement:{pc:'val',scene:'abbey',level:1,x:4,y:7}};
assert.deepEqual(merge([orc],[hurt],[orc,cat]),[hurt,cat]);
assert.deepEqual(merge([orc],[],[orc,cat]),[cat]);
assert.deepEqual(merge([orc],[orc],[]),[]);
assert.throws(()=>merge([orc],[hurt],[]),/Conflict/);
assert.throws(()=>merge([],[orc,orc],[]),/duplicate/);
let doc,writes=0;
const db={runTransaction:f=>f({
  get:async()=>({exists:!!doc,data:()=>doc}),
  set:(_,value)=>{doc=value;writes++}
})};
const run=(base,local,valid=()=>true)=>exchange(db,{},base,local,valid);
(async()=>{
  const a=await run([],[orc]),b=await run([],[]);
  assert.deepEqual(a,b);assert.equal(writes,1);
  await run(a,[hurt]);
  const other=await run(b,[orc,cat]);
  assert.deepEqual(other,[hurt,cat]);
  assert.equal(doc.rev,3);
  await assert.rejects(run(b,[{...orc,hp:3}]),/Conflict/);
  await assert.rejects(run(other,[],()=>false),/Local changes/);
  assert.equal(doc.rev,3);
  assert.deepEqual(JSON.parse(doc.rows),[hurt,cat]);
  console.log('Creature sync checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
