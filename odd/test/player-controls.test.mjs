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

import {actionGuide, townGuide, journeyGuide, dungeonGuide, encounterGuide, combatGuide} from "../player-controls.mjs";

test("town prioritizes the leader, then load, recovery and departure",()=>{
  const travel={id:"b",members:[{name:"Ada"},{id:"b",name:"Brom"}],overloaded:"Ada",walks:false};
  const env={travel,place:{market:true,inn:true}}, c={hp:1,maxHp:5};
  assert.match(townGuide(env,c).hint,/Brom leads/);
  assert.equal(townGuide(env,c).primary,null);
  travel.walks=true;
  assert.equal(townGuide(env,c).primary,"market");
  delete travel.overloaded;
  assert.equal(townGuide(env,c).primary,"inn");
  assert.equal(townGuide(env,{hp:5,maxHp:5}).primary,"leave");
  assert.equal(townGuide({...env,busy:true},c).primary,null);
});

test("wilderness recommends one available action when several options compete",()=>{
  const p={...party,outsideDungeon:"Fosscraig",day:42,spent:1};
  const guide=(state,options)=>journeyGuide(state,roadControls(state,dungeon),options);
  assert.equal(guide(p,{town:"Langstead"}).primary,"town");
  assert.equal(guide(p,{noRoute:true}).primary,"camp");
  assert.equal(guide({...p,overloaded:"Ada"},{gear:true}).primary,"gear");
  assert.equal(guide({...p,walks:false},{town:"Langstead"}).primary,null);
});

test("partial turns must end before mandatory rest, followers cannot commit",()=>{
  const p={...party,restDue:true,spent:10};
  assert.equal(dungeonGuide(p,false,"End first").primary,"end");
  assert.equal(dungeonGuide({...p,spent:0},false,"Rest").primary,"rest");
  assert.equal(dungeonGuide({...p,walks:false},false,"Wait").primary,null);
  assert.equal(dungeonGuide(p,true,"End first").mode,"busy");
});

test("encounter instructions respect surprise, payment and control",()=>{
  assert.doesNotMatch(encounterGuide({canTalk:false},"Ada",true,false).hint,/hail/i);
  assert.match(encounterGuide({terms:{gp:10}},"Ada",true,false).hint,/price/);
  assert.match(encounterGuide({},"Ada",true,false,false).hint,/close range/);
  const html=actionGuide("encounter",encounterGuide({},"<Brom>",false,false));
  assert.match(html,/&lt;Brom&gt;/);
  assert.doesNotMatch(html,/<Brom>/);
});

test("combat selection, confirmation and connection status supersede movement",()=>{
  const p={actor:{name:"Ada"},select:true,hint:"Orders"};
  assert.match(combatGuide(p).hint,/Select Ada/);
  assert.equal(combatGuide({...p,warn:true}).mode,"blocked");
  assert.equal(combatGuide({...p,pending:true,warn:true}).mode,"busy");
  assert.equal(combatGuide({...p,actor:null}).mode,"wait");
  assert.equal(combatGuide({...p,orders:true,select:false}).hint,"Orders");
});

test("a referee controlling a party sees the same recovery suggestion as its leader",async()=>{
  const {villageDockHtml}=await import("../village-ui.mjs");
  const c={id:"b",name:"Brom",hp:2,maxHp:5};
  const env={view:{},place:{inn:"The Oak"},dayOf:()=>4,clsAbbr:()=>"FM",travel:{id:"b",members:[c],walks:true}};
  const draw=player=>villageDockHtml({...env,player},c,[c],"Langstead");
  assert.equal(draw(false),draw(true));
  assert.match(draw(false),/data-visit="inn" class="done"/);
  assert.equal(draw(false).match(/class="done"/g).length,1);
});

test("G3: partial torch bundles, same-pack oil and first-level spell slots",async()=>{
  const {readiness}=await import("../village-ui.mjs");
  const rs={sheetFor:m=>({slots:m.slots,remembered:[],move:9,weapon:"Dagger"})};
  const a={id:"a",name:"Ada",hp:3,maxHp:4,abilities:{},slots:[1],items:[{key:"torches",qty:1,units:2},{key:"oil",qty:2}]};
  const b={id:"b",name:"Brom",abilities:{},slots:[],items:[{key:"lantern",qty:1}]};
  const r=readiness([a,b],{},rs);
  assert.equal(r.torches,2);
  assert.equal(r.oil,0);
  assert.match(r.warnings.join(" "),/Ada · wounded, oil needs a lantern in this pack, prepare spells/);
  assert.ok(!r.warnings.some(w=>w.includes("Brom")));
  b.items.push({key:"oil",qty:1});
  assert.equal(readiness([a,b],{},rs).oil,1);
});

test("G3: private packs are unknown and followers have no group departure button",async()=>{
  const {readiness,preparationHtml}=await import("../village-ui.mjs");
  const report=readiness([{id:"other",summaryOnly:true,name:"<Ann>"}],{},null);
  assert.equal(report.unknown,1);
  assert.doesNotMatch(report.warnings.join(" "),/No usable light|Less than/);
  const html=preparationHtml(report,{walks:false},{},"Langstead",()=>false);
  assert.doesNotMatch(html,/data-prep="road"|data-prep-sheet|<Ann>/);
  assert.match(html,/&lt;Ann&gt;/);
});

test("G4: status tracks time, darkness, last light and recovery",async()=>{
  const {expeditionStatus,statusStrip,turnActions}=await import("../exploration-ui.mjs");
  const p={walks:true,day:12,level:2,turn:4,feet:120,left:60,spent:60,abreast:2,restIn:1,
    members:[{pack:{light:{remaining:1}}}],checkFaces:3};
  assert.equal(expeditionStatus(p).minutes,35);
  assert.match(statusStrip(p,String),/Last light/);
  assert.equal(expeditionStatus({...p,dark:true,left:50}).movement,20);
  assert.match(turnActions(p)[0][2],/3 in 6/);
  const keys=state=>turnActions({...p,spent:0,...state}).map(a=>a[0]);
  assert.deepEqual(keys({}),["search","rest","end"]);
  assert.deepEqual(keys({dark:true}),["rest","end"]);
  assert.deepEqual(keys({restDue:true,restTurns:2}),["rest"]);
  assert.deepEqual(keys({restDue:true,spent:10}),["end"]);
  assert.deepEqual(keys({meeting:{}}),[]);
  assert.deepEqual(keys({walks:false}),[]);
});

test("G4: door guidance respects attempts, remaining movement and dark stairs",()=>{
  const p={walks:true,feet:120,left:30,quarter:30,doors:[{listened:true}]};
  assert.match(dungeonGuide(p,false,"").hint,/Already listened/);
  assert.equal(dungeonGuide({...p,left:20},false,"").primary,"end");
  assert.match(dungeonGuide({...p,dark:true,stairs:"up",level:1},false,"").hint,/climb out/);
  assert.match(dungeonGuide({...p,dark:true,stairs:"down"},false,"").hint,/before descending/);
});
