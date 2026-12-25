import test from "node:test";
import assert from "node:assert/strict";
import { roadControls, delveHint } from "../player-controls.mjs";

const party = { walks: true, members: [{ name: "Brom" }], feet: 120, left: 30 };
const dungeon = { kind: "dungeon" };

test("travel waits for the leader, encounter and server", () => {
  for (const cue of [
    roadControls({ ...party, walks: false }, dungeon),
    roadControls({ ...party, encounter: {} }, dungeon),
    roadControls(party, dungeon, false, true),
  ]) {
    assert.equal(cue.enter || cue.camp, false);
  }
});
test("overload blocks descent but allows returning to town", () => {
  const heavy = { ...party, overloaded: "Ada" };
  assert.equal(roadControls(heavy, dungeon).enter, false);
  assert.equal(roadControls(heavy, { kind: "village" }).enter, true);
  assert.match(roadControls(party, null, true).hint, /closed/);
});
test("camp risk and guidance distinguish a spent day from mandatory rest", () => {
  const spent = roadControls({ ...party, spent: 3, left: 0 });
  assert.ok(spent.primaryCamp);
  assert.match(spent.risk, /1 encounter/);
  const rest = roadControls({ ...party, mustRest: true });
  assert.ok(rest.primaryCamp);
  assert.match(rest.risk, /2 encounter/);
});
test("rest, encounter and follower instructions override nearby objects", () => {
  for (const state of [{ restDue: true }, { meeting: {} }, { walks: false }, { feet: 0 }, { left: 0 }])
    assert.equal(delveHint({ ...party, stock: true, ...state }, "wait"), "wait");
});
test("door costs, partial turns, treasure and exits", () => {
  const door = { ...party, doors: [{}] };
  assert.match(delveHint(door), /30 ft/);
  assert.match(delveHint({ ...door, left: 20 }), /End/);
  assert.match(delveHint({ ...door, stock: true, spent: 10 }), /before loading/);
  assert.match(delveHint({ ...party, stairs: "up" }), /leave/);
});

test("surfacing with an exhausted march promotes camping over returning",()=>{
  const cue=roadControls({...party,spent:3,left:0,outsideDungeon:"Fosscraig"},dungeon);
  assert.ok(cue.primaryCamp && cue.enter && !cue.primaryEnter && !cue.canTravel);
  assert.match(cue.hint,/No movement remaining/);
  assert.match(cue.campLabel,/end the day/);
});
test("arrival, exit, recovery and overload have distinct priorities",()=>{
  assert.ok(roadControls(party,dungeon).primaryEnter);
  const outside={...party,outsideDungeon:"Fosscraig"};
  const cue=roadControls(outside,dungeon);
  assert.ok(cue.canTravel && cue.outside && !cue.primaryEnter);
  assert.ok(roadControls({...outside,mustRest:true},dungeon).primaryCamp);
  assert.ok(!roadControls({...outside,overloaded:"Mug"},dungeon).canTravel);
  assert.ok(roadControls({...party,left:0,spent:3},{kind:"village"}).primaryEnter);
});

test("skip camp review only after exhausting movement, never for full-day rest",()=>{
  const p={...party,day:42,left:0,spent:3};
  assert.equal(roadControls(p).campNow,true);
  for(const patch of [{spent:0},{left:1},{overloaded:"Brom"},{walks:false},{encounter:true}])
    assert.ok(!roadControls({...p,...patch}).campNow);
  assert.ok(!roadControls(p,null,false,true).campNow);
  assert.equal(roadControls({...p,spent:0,left:3}).travelDay,43);
  assert.equal(roadControls({...p,spent:0,left:3,mustRest:true}).travelDay,42);
  assert.equal(roadControls({...p,spent:1,left:2}).travelDay,42);
});
