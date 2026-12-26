import test from "node:test";
import assert from "node:assert/strict";
import {cameraSubject,battleDrawer} from "../mobile-actions.mjs";

test("focus prioritizes selection, acting figure and owned figure without changing selection",()=>{
  const figures=[{id:0},{id:1,mine:true},{id:2}];
  assert.equal(cameraSubject(figures,0,2),figures[0]);
  assert.equal(cameraSubject(figures,null,2),figures[2]);
  assert.equal(cameraSubject(figures,99),figures[1]);
  assert.equal(cameraSubject([],99),undefined);
});

test("movement drawer survives refresh, opens for orders and releases desktop controls",()=>{
  let folded;
  const bar={classList:{toggle:(_,value)=>folded=value,remove:()=>folded=false},addEventListener(){}};
  const toggle={setAttribute(k,v){this[k]=v;}};
  const sync=battleDrawer(bar,toggle);
  const movement={key:"1-move",moving:true,available:true};
  sync(movement);
  assert.ok(folded);
  toggle.onclick();
  sync(movement);
  assert.equal(toggle["aria-expanded"],"true");
  toggle.onclick();
  sync({key:"1-orders",moving:false,available:true});
  assert.equal(folded,false);
  toggle.onclick();
  sync({available:false});
  assert.equal(folded,false);
  assert.ok(toggle.hidden);
});
