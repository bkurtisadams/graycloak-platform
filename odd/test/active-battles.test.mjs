import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {battleRows} from "../active-battles.mjs";

test("directory combines the selected board and private background headers",()=>{
  const rows=battleRows({
    game:{battles:[{fid:"a"},{fid:"b"},{fid:"done"}],people:{u:{name:"Lee"}}},
    current:"a",header:{title:"Road",wild:{hex:{q:0,r:-1}},waitingOn:["u"],round:2},
    background:new Map([
      ["b",{header:{title:"Stairs",delve:{lid:"L2"},ownerUid:"u",players:["u"],waitingOn:["referee"]}}],
      ["done",{header:{settled:true}}]
    ]),
    away:u=>u==="u",characters:[{name:"Ada",encounter:{fid:"b"}}]
  });
  assert.deepEqual(rows.map(r=>[r.title,r.selected,r.priority,r.location]),[
    ["Road",true,false,"Wilderness · Hex 0, -1"],["Stairs",false,true,"Dungeon · L2"]
  ]);
  assert.ok(rows[0].details.includes("Waiting on Lee (away)"));
  assert.ok(!rows[0].details.join().includes("Ada"));
  assert.ok(rows[1].details.includes("Characters · Ada"));
  assert.ok(rows[1].details.includes("Opened by Lee"));
});

test("active registry works without history, including pending and interrupted updates",()=>{
  const background=new Map([["0",{error:true}],["1",{header:{phase:"over"}}],["2",{header:{aftermath:true}}]]);
  assert.deepEqual(battleRows({game:{},background}),[]);
  const battles=Array.from({length:32},(_,i)=>({fid:String(i)}));
  const rows=battleRows({game:{battles},background});
  assert.equal(rows.length,32);
  assert.deepEqual(rows.filter(r=>r.priority).map(r=>r.status),["Updates paused","Awaiting settlement","Aftermath"]);
  assert.equal(rows.at(-1).status,"Connecting");
});

test("Pages assembly can stamp the bare online module import",()=>{
  const page=readFileSync(new URL("../combat-grid.html",import.meta.url),"utf8");
  assert.match(page,/import\s*\{\s*connectOnline\s*\}\s*from\s*["']\.\/online\.mjs["']/);
});
