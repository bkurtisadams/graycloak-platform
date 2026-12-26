import test from "node:test";
import assert from "node:assert/strict";
import {calendar,show} from "../../gcc/odd-overview.mjs";

test("campaign calendar follows the game clock rather than the leading party",()=>{
  assert.equal(calendar({day:31}),31);
  assert.equal(calendar({day:31,clock:{day:31,at:5}},86400005),32);
  assert.equal(calendar({clock:{day:31,at:5}},0),31);
});

function dashboard(player) {
  const nodes={}, row={querySelectorAll:()=>[]};
  const doc=globalThis.document;
  globalThis.document={getElementById:id=>nodes[id]??={},querySelector:()=>nodes.tab??={}};
  const c={id:"mage",owner:"other",name:"Mug <b>",hp:4,maxHp:4,xp:0,coins:{gp:81},hex:{q:0,r:0}};
  try {
    show({row,player,parties:[{leader:c,members:[c],day:43,doing:"town"}],
      fallen:[],fallenHtml:"",draftsHtml:"",needHtml:"",user:{uid:"me"},people:{},members:[],
      refs:new Set(),day:31,summary:"",game:"odd/index.html?c=west",base:"odd/",where:()=>"Langstead",
      doing:{town:"in town"},cls:()=>"Magic-User",men:()=>({count:0}),live:[],idle:[],over:[],
      events:[{uid:"world",text:"Day 42 · <img onerror=bad>"}]});
    return {...nodes,html:row.innerHTML};
  } finally {if(doc)globalThis.document=doc;else delete globalThis.document;}
}
test("overview uses OD&D character counts, separates dates and escapes event text",()=>{
  const v=dashboard(false);
  assert.equal(v.tab.textContent,"Characters (1)");
  assert.match(v["oc-clock"].innerHTML,/Campaign day 31/);
  assert.match(v.html,/Party day 43/);
  assert.match(v.html,/81 gp/);
  assert.match(v.html,/Mug &lt;b&gt;/);
  assert.doesNotMatch(v.html,/<img onerror/);
});
test("another player's visible figure does not expose private stats or a Play link",()=>{
  const v=dashboard(true);
  assert.doesNotMatch(v.html,/81 gp|play=mage|Invite players/);
  assert.match(v.html,/Mug &lt;b&gt;/);
});
