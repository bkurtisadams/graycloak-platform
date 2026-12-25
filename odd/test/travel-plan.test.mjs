import {test} from "node:test";
import assert from "node:assert/strict";
import {nearby,preview} from "../travel-plan.mjs";
import {restEstimate} from "../village-ui.mjs";

const p={walks:true,hex:{q:0,r:0},spent:0,day:3,left:3};
const reach={allowance:3,hexes:{"2,0":{spent:2,path:[{q:1,r:0},{q:2,r:0}]},"1,0":{spent:1,path:[{q:1,r:0}]}}};
const map={"0,0":{t:"forest"},"1,0":{ford:true,place:"Crossing"}};
test("preview marks uncertain travel, orders revealed stops and blocks followers",()=>{
  const trip=preview(p,reach,map,"2,0");
  assert.match(trip.summary,/Day 4 · 10 mi · 2 movement · 1 left/);
  assert.match(trip.detail,/ford → unknown · Estimate/);
  assert.deepEqual(nearby(reach,map),["1,0"]);
  assert.deepEqual(nearby(reach,{...map,"2,0":{place:"Hill"}}),["1,0","2,0"]);
  assert.equal(preview({...p,walks:false},reach,map,"1,0"),null);
  assert.equal(preview({...p,encounter:{}},reach,map,"camp"),null);
});
test("camp distinguishes resting from ending a march",()=>{
  assert.match(preview(p,reach,map,"camp").detail,/2 encounter checks/);
  assert.match(preview({...p,spent:1,left:2},reach,map,"camp").summary,/give up 2/);
});
test("the inn caps recovery at full health",()=>{
  assert.match(restEstimate({dayOf:()=>8,heal:()=>3},{name:"Ada",hp:6,maxHp:7},6),/Day 8 → 14 · 6 → 7\/7 HP · heals 1/);
});
