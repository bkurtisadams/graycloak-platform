import test from "node:test";
import assert from "node:assert/strict";
import {position,markers,locations} from "../../gcc/odd-locations.mjs";
import {regionPixel} from "../atlas.mjs";
import {hexNo} from "../world-map.mjs";

test("preview matches wilderness hex numbers and the atlas on both sides of Langstead",()=>{
  for(const [q,r] of [[0,0],[-3,2],[2,-2],[17,-11]]){
    const pos=position({q,r}),{x,y}=regionPixel(q,r);
    assert.equal(pos.number,hexNo(q+","+r));
    assert.deepEqual(pos.region,[x/1995,y/1473]);
  }
  assert.equal(position({q:2,r:-2}).number,"5249");
  assert.equal(position({q:17,r:-11}).local,null);
  assert.equal(position({q:200,r:200}).region,null);
  assert.equal(position({q:null,r:0}),null);
  assert.equal(position(),null);
});
test("shared locations cluster without losing a party and keep selected coordinates",()=>{
  const entries=[0,0,2].map((q,i)=>({i,pos:position({q,r:-q})}));
  assert.deepEqual(markers(entries,"local",entries[0]).map(g=>g.items.length),[2,1]);
  const region=markers(entries,"region",entries[2]);
  assert.equal(region.length,1);
  assert.equal(region[0].x,entries[2].pos.region[0]);
  assert.equal(region[0].items.length,3);
});
test("distant underground party uses player map and escaped labels without room coordinates",()=>{
  const c={name:"<Mug>",where:"Ruins",hex:{q:12,r:-4},under:{x:12345}};
  const {html}=locations({parties:[{leader:c,members:[c],doing:"dungeon",day:12}],where:c=>c.where,doing:{},base:"odd/"});
  assert.match(html,/westmark-region-players.webp/);
  assert.match(html,/Entrance shown/);
  assert.match(html,/&lt;Mug&gt;/);
  assert.doesNotMatch(html,/12345|<Mug>/);
});
