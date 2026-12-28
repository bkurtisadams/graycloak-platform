import {test} from "node:test";
import assert from "node:assert/strict";
import {nearby,preview,itinerary} from "../travel-plan.mjs";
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

test("G9 breaks a journey at a river and replans after camping",()=>{
  const tiles={"0,0":{t:"woods"},"1,0":{t:"clear"},"2,0":{t:"river"},"3,0":{t:"mountains",track:true}};
  const route=itinerary(p,tiles,"3,0");
  assert.deepEqual(route.legs.map(l=>l.cost),[1,3,2]);
  assert.deepEqual(route.today,[{q:1,r:0}]);
  const stop={...p,spent:1,hex:{q:1,r:0}};
  assert.deepEqual(itinerary(stop,tiles,"3,0").today,[]);
  assert.deepEqual(itinerary({...stop,spent:0},tiles,"3,0").today,[{q:2,r:0}]);
  assert.deepEqual(itinerary({...p,mustRest:true},tiles,"3,0").today,[]);
  assert.deepEqual(itinerary({...p,overloaded:"Ada"},tiles,"3,0").today,[]);
  assert.equal(itinerary({...p,walks:false},tiles,"3,0"),null);
  assert.equal(itinerary({...p,encounter:true},tiles,"3,0"),null);
});
test("G9 prefers a mapped ford, avoids sea and marks speculative paths",()=>{
  const tiles={"0,0":{t:"clear"},"1,0":{t:"sea"},"2,0":{t:"clear"},"1,-1":{t:"river",ford:true},"2,-1":{t:"woods",track:true}};
  const route=itinerary(p,tiles,"2,0");
  assert.equal(route.today.length,3);
  assert.equal(route.legs[0].cost,3);
  assert.equal(route.uncertain,false);
  assert.equal(itinerary(p,tiles,"1,0"),null);
  delete tiles["2,-1"];
  assert.equal(itinerary(p,tiles,"2,0"),null);
  assert.equal(itinerary(p,tiles,"2,0",new Set(["2,-1"])).uncertain,true);
  assert.equal(itinerary(p,tiles,"2,-1",new Set(["2,-1"])),null);
});
