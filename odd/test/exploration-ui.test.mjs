import {test} from "node:test";
import assert from "node:assert/strict";
import {boardFor,routeOn,guidance,stairsRoute} from "../exploration-ui.mjs";
import {packingPreview} from "../treasure-ui.mjs";

test("route costs count known squares and stop at unseen sections and doors",()=>{
  const p={at:{x:1,y:1},left:25}, to={x:3,y:2};
  const board=c=>boardFor({cells:["#####","#."+c+".#","###.#","#####"]});
  const r=routeOn(board("."),p,to);
  assert.equal(r.cost,30);
  assert.equal(r.left,-5);
  for (const c of [" ","#","+"]) assert.equal(routeOn(board(c),p,to),null);
});
test("instructions distinguish leader, rest, meeting and a spent turn",()=>{
  const p={leader:"a",members:[{id:"a",name:"Bren"}],feet:180,left:5};
  assert.match(guidance(p),/Bren/);
  p.walks=true;
  assert.match(guidance(p),/end the turn/);
  p.restDue=true;p.restTurns=2;
  assert.match(guidance(p),/2 turns/);
  assert.equal(guidance({...p,meeting:{}}),"");
});
test("coin fit reserves whole items, respects carrier selection and takes gold first",()=>{
  const pool=[{id:"a",load:940},{id:"b",load:210}],coins={gp:7000,sp:50};
  assert.deepEqual(packingPreview(pool,"",[],coins),{gp:4850,sp:0,room:4850});
  assert.deepEqual(packingPreview(pool,"a",[{weight:2025}],{gp:10,sp:50}),{gp:10,sp:25,room:35});
  assert.equal(packingPreview(pool,"",[{weight:2800,name:"Statue"}],coins).blocked,"Statue");
  assert.equal(packingPreview(pool,"",[{weight:1000},{weight:2700}],coins).room,1150);
});

test("stairs preview stays on known floor and stops before doors and turn limits",()=>{
  const p={at:{x:1,y:1},walks:true,feet:100,left:100};
  const plan=(row,changes={})=>stairsRoute({cells:["#######",row,"#######"],stairs:[{x:5,y:1,dir:"up"}]},{...p,...changes});
  assert.deepEqual(plan("#..+..#").to,{x:2,y:1});
  assert.deepEqual(plan("#.....#",{left:25}).to,{x:3,y:1});
  assert.equal(plan("#.. ..#").to,undefined);
  assert.equal(plan("#..s..#").to,undefined);
  assert.equal(plan("#.....#",{restDue:true}).to,undefined);
  assert.match(plan("#.+...#").message,/east/);
});
