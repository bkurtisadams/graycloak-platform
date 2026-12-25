import {test} from "node:test";
import assert from "node:assert/strict";
import {historyReader,runWithHistory} from "../history-query.mjs";

function firestore(rows=[],fail=null) {
  const queries=[];
  const tx={async get(q) {
    queries.push(q.steps);
    if(fail && q.steps.some(([s])=>s==="where") && q.steps.some(([s])=>s==="orderBy")) throw fail;
    const filter=q.steps.find(([op])=>op==="where");
    return {docs:rows.filter(h=>!filter || h.players.includes(filter[3])).slice(0,q.steps.at(-1)[1])
      .map(h=>({id:h.id,data:()=>h}))};
  }};
  const db={collection(path) {
    const query=steps=>Object.fromEntries([["steps",steps],...["where","orderBy","startAfter","startAt","offset","select","limit"]
      .map(op=>[op,(...args)=>query([...steps,[op,...args]])])]);
    return query([["collection",path]]);
  },runTransaction:fn=>fn(tx)};
  return {queries,tx,db};
}
const path="oddCampaigns/test/fights";
test("personal Firestore query filters before ordering, cursor and limit, referee sees all",async()=>{
  const {queries,tx,db}=firestore();
  const read=historyReader(tx,db,"__name__");
  for(const field of ["createdAt","archivedAt"]) {
    await read(path,field,{time:123,id:"old"},21,"bob");
    const q=queries.at(-1);
    assert.deepEqual(q.slice(0,5),[["collection",path],["where","players","array-contains","bob"],
      ["orderBy",field,"desc"],["orderBy","__name__","desc"],["startAfter",123,"old"]]);
    assert.equal(q[5][0],"select");
    assert.ok(!q[5].includes("people"));
    assert.deepEqual(q.at(-1),["limit",21]);
  }
  await read(path,"createdAt",null,21,null);
  assert.ok(!queries.at(-1).some(([method])=>method==="where"));
});
test("missing index retries in a fresh transaction, reads personal fallback once and sorts ties",async()=>{
  const {queries,db}=firestore([
    {id:"a",players:["bob"],createdAt:3},{id:"z",players:["ann"],createdAt:8},
    {id:"b",players:["bob"],createdAt:3},{id:"c",players:["bob"],createdAt:2}
  ],Object.assign(Error("requires an index"),{code:9}));
  let calls=0;
  await runWithHistory(db,"__name__",async(tx,read)=>{
    calls++;
    const rows=await read(path,"createdAt",null,2,"bob");
    assert.deepEqual(rows.map(h=>h.fid),["b","a"]);
    const rest=await read(path,"createdAt",{time:3,id:"a"},2,"bob");
    assert.deepEqual(rest.map(h=>h.fid),["c"]);
  });
  assert.equal(calls,2);
  assert.equal(queries.length,2);
  assert.ok(queries.every(q=>q[1][3]==="bob"));
});
test("unrelated Firestore failures are never converted to empty results",async()=>{
  const {tx,db,queries}=firestore([],Object.assign(Error("denied"),{code:7}));
  await assert.rejects(historyReader(tx,db,"id")(path,"createdAt",null,21,"bob"),/denied/);
  assert.equal(queries.length,1);
});
