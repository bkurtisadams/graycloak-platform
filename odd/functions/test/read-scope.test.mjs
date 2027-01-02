import test from "node:test";
import assert from "node:assert/strict";
import {campaign,cid,lid,root,ok} from "./support/expedition.mjs";
import {setup,lower,record} from "./support/multiplayer.mjs";

const chars=root+"/characters",map=root+"/world/map",known=root+"/world/known";
function populate(g,base){
  const saved=g.save(),reads=[];
  saved.docs.find(([path])=>path===known)[1].hexes["12,-9"]={t:"woods",rumoured:true};
  for(let i=0;i<500;i++){
    const id="remote"+i;
    saved.docs.push([chars+"/"+id,{...base,id,party:id,owner:id,viewers:[id],ownership:{[id]:3},
      hex:{q:20,r:-20},where:"Far away",under:i%2?{lid:lower,x:1,y:1}:null,doing:i%3?"road":"dead"}]);
  }
  const game=campaign({saved,trace:e=>reads.push(e)});
  return {game,reads,act:async(p,op,args={})=>{
    reads.length=0;
    const r=await ok(op,game.request(p.uid,"oddWorld",{op,cid,id:p.id,...args}));
    assert.ok(!reads.some(e=>e.list||e.path.includes("/remote")||e.ids?.some(id=>id.startsWith("remote"))));
    return r;
  }};
}

test("world path reads the stored party and local terrain, preserving distant knowledge",async()=>{
  const {g,D}=await setup();
  const {game,reads,act}=populate(g,record(g,D[0]));
  await act(D[0],"enter",{place:"road"});
  assert.deepEqual(reads.filter(e=>e.keys).map(e=>e.keys.length),[1]);
  assert.ok(!reads.some(e=>e.path===known));
  const old=game.read(known).hexes;
  game.setDice(6);
  const moved=await act(D[0],"move",{dir:"SW"});
  assert.equal(moved.parties[0].members.length,2);
  assert.ok(moved.partialParties);
  assert.ok(!reads.some(e=>e.get&&[map,known].includes(e.path)));
  assert.deepEqual(reads.filter(e=>e.keys).map(e=>e.keys.length),[61,61]);
  assert.ok(reads.some(e=>e.merged?.length));
  const after=game.read(known).hexes;
  for(const [k,v] of Object.entries(old))if(!Object.hasOwn(moved.discovered,k))assert.deepEqual(after[k],v);
  assert.ok(Object.keys(old).some(k=>!Object.hasOwn(moved.discovered,k)));
  game.setDice(1);
  await act(D[0],"camp");
  assert.ok(!reads.some(e=>e.path===known));
  await act(D[0],"parties");
  assert.ok(!reads.some(e=>[map,known].includes(e.path)));
});

test("delve moves retain same-level parties and exclude remote levels and the atlas",async()=>{
  const {g,A,B}=await setup({sharedRoom:true});
  const {reads,act}=populate(g,record(g,A[0]));
  const r=await act(A[0],"delveMove",{lid,to:{x:3,y:1}});
  assert.deepEqual(new Set(r.delve.parties.map(p=>p.id)),new Set([A[0].id,B[0].id]));
  assert.ok(!reads.some(e=>e.path===map||e.path===known||e.path.includes(lower)));
  assert.deepEqual(reads.filter(e=>e.conditions).map(e=>e.conditions[0][0]),["under.lid","roomSettled.lid"]);
  assert.equal(reads.flatMap(e=>e.ids??[]).length,4);
});
