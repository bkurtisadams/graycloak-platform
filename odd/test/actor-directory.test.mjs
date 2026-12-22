import test from "node:test";
import assert from "node:assert/strict";
import {living,fallen,memorial,newestFirst,mapRecovery} from "../actor-directory.mjs";

const old={name:"Aren",status:"ready",owner:"me",doing:"dead",hp:0,lastBattle:{dead:true,day:24,title:"Goblins"}};
const draft={status:"draft",owner:"me",hp:0};
const hero={status:"ready",owner:"me",hp:3,doing:"town"};

test("drafts are separate from the fallen and living",()=>{
  assert.ok(!fallen(draft) && !living(draft));
  assert.ok(fallen(old) && !living(old) && living(hero) && !fallen(hero));
});
test("archive uses recorded events, without guessing missing days or killers",()=>{
  assert.equal(memorial(old).line,"Day 24 · Goblins");
  assert.equal(memorial({lastBattle:{dead:false,day:2}}).line,"Fallen");
  assert.equal(memorial({death:{day:28,where:"The Barrows",turn:4},diedIn:"Rats"}).line,"Day 28 · Rats · The Barrows · Turn 4");
});
test("moving possessions does not reorder deaths or preserve stale flags",()=>{
  const a={...old,updatedAt:200,death:{day:28,at:1},items:[{}],heir:{name:"Bren"}};
  const b={...a,updatedAt:100,death:{day:28,at:2},items:[],inheritedBy:"b"};
  assert.deepEqual([old,a,b].sort(newestFirst),[b,a,old]);
  assert.ok(memorial(a).pack && memorial(a).heir);
  assert.ok(!memorial(b).pack && !memorial(b).heir);
});
test("recovery prompts respect living characters, ownership and unfinished drafts",()=>{
  assert.equal(mapRecovery([old],"me"),"Choose replacement");
  assert.equal(mapRecovery([old,draft],"me"),"Continue creation");
  assert.equal(mapRecovery([old,draft,hero],"me"),"");
  assert.equal(mapRecovery([old],"other"),"");
});
