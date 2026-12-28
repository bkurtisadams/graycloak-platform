import test from "node:test";
import assert from "node:assert/strict";
import {beginRun,runBoundary,nextCommand,sendOnce} from "../combat-procedure.mjs";

const board = {fid:"a",round:3,ids:[1,2],solo:true,step:"move-A"};
const start = (mode="round")=>beginRun(board.fid,board.round,board.ids,mode);
test("one round finishes before any action in the next round",()=>{
  const run=start();
  assert.equal(runBoundary(run,board),"");
  assert.equal(runBoundary(run,{...board,round:4}),"Round complete.");
});
test("extended runs stop after five rounds or another controller joining",()=>{
  const run=start("out");
  assert.equal(runBoundary(run,{...board,round:7}),"");
  assert.match(runBoundary(run,{...board,round:8}),/Five/);
  assert.match(runBoundary(run,{...board,solo:false}),/controller/);
});
test("fight changes, casualties, control swaps and aftermath require review",()=>{
  const run=start();
  for(const patch of [{fid:"b"},{ids:[1]},{ids:[1,3]},{aftermath:{}},{round:2}])
    assert.ok(runBoundary(run,{...board,...patch}));
});
test("replan each approach and target before marking only outstanding figures ready",async()=>{
  const run=start(),commands=[];
  const close=[1,2].map(id=>({type:"close-on",id,targetId:4}));
  const target={type:"orders",id:2,target:4};
  for(const state of [{close},{close:close.slice(1)},{},{step:"orders",targets:[target]},{step:"orders",ids:[2]}]){
    const cmd=nextCommand({...board,...state},run.sent);
    await sendOnce(run,cmd,a=>commands.push(a));
  }
  assert.deepEqual(commands,[...close,{type:"ready",ids:[1,2]},target,{type:"ready",ids:[2]}]);
});
test("waiting and unsafe orders never submit",()=>{
  const sent=new Set();
  assert.deepEqual(nextCommand({...board,ids:[]},sent),{wait:true});
  for(const risk of ["helpless","allies","ambiguous target","broken weapon"])
    assert.deepEqual(nextCommand({...board,risk},sent),{pause:risk});
});
test("duplicate callbacks and uncertain results never replay a command",async()=>{
  const run=start(),cmd=nextCommand(board,run.sent);
  let calls=0;
  const send=async()=>{ calls++;throw Error("disconnected"); };
  const pending=sendOnce(run,cmd,send);
  await sendOnce(run,cmd,send);
  await assert.rejects(pending,/disconnected/);
  assert.equal(run.busy,false);
  assert.match(nextCommand(board,run.sent).pause,/progress/);
  await sendOnce(run,cmd,send);
  assert.equal(calls,1);
});

import {handoffId} from "../combat-procedure.mjs";
test("G5 phase automation cannot cross movement, orders or round boundaries",()=>{
  const run=beginRun("a",3,[1,2],"phase","move-A");
  assert.equal(runBoundary(run,board),"");
  for(const patch of [{step:"move-B"},{step:"orders"},{round:4}])
    assert.equal(runBoundary(run,{...board,...patch}),"Phase complete.");
});
test("G5 handoff respects inspections and aim until confirmed completion",()=>{
  const input={owed:[2,3],selected:1};
  assert.equal(handoffId(input),null);
  assert.equal(handoffId({...input,completed:true}),2);
  assert.equal(handoffId({...input,changed:true}),2);
  assert.equal(handoffId({...input,changed:true,selected:3}),3);
  assert.equal(handoffId({...input,completed:true,aiming:true}),null);
  assert.equal(handoffId({...input,changed:true,owed:[]}),null);
});
