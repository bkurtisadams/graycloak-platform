import test from "node:test";
import assert from "node:assert/strict";
import {refereeRole,statistics,mountReferee} from "../../gcc/odd-referee.mjs";

test("game roles come from the campaign authority, not a display label",()=>{
  const g={refereeUid:"a",referees:["b"],people:{c:{role:"creator"}}};
  assert.equal(refereeRole(g,"a"),"creator");
  assert.equal(refereeRole(g,"b"),"referee");
  assert.equal(refereeRole(g,"c"),null);
  const root={innerHTML:"old controls"};
  mountReferee(root,{g,uid:"c"});
  assert.equal(root.innerHTML,"");
});
test("living totals exclude the dead, drafts and banked gold",()=>{
  const p={men:4,members:[{xp:12,coins:{gp:4},strongbox:{gp:200}},{xp:5,retainer:{},coins:{gp:1}}]};
  const {roster}=statistics([p],[{xp:90}],[{coins:{gp:20}}],[]);
  assert.deepEqual(roster,{"Parties":1,"Adventurers":1,"Retainers":1,"Fallen":1,"Drafts":1,"Men-at-arms":4,"Current XP":17,"Carried gp":5});
});
test("held and paged fights count once, including archived awards",()=>{
  const f={id:"one",round:3,archivedAt:1,settled:{result:"Retreat",awards:[{xp:20},{dead:true}]}};
  const {history,results}=statistics([],[],[],[f,{...f},{id:"two",round:1}]);
  assert.equal(history.Battles,2);assert.equal(history.Archived,1);
  assert.equal(history["Rounds played"],4);assert.equal(history["Deaths recorded"],1);
  assert.equal(history["XP awarded"],20);assert.deepEqual(results,[["Retreat",1]]);
});
