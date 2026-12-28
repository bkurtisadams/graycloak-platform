// Campaign regression tests. Uses the in-memory Fosscraig fixture from delve-service.test.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as rules from "../../../packages/odd-chainmail-rules/index.js";
import { createCharacterService } from "../character-service.mjs";
import { createWorldService, worldPaths } from "../world-service.mjs";
import { dungeonPath } from "../dungeon-service.mjs";
import { delvePath } from "../delve-service.mjs";
import { createFightService, fightPaths } from "../fight-service.mjs";

function memoryStore() {
  const docs = new Map(), copy = (v) => structuredClone(v);
  return {
    docs,
    async run(fn) {
      const staged = new Map(); let wrote = false;
      const tx = {
        get: async (p) => { assert.equal(wrote, false, "Firestore: every read before any write"); return docs.has(p) ? copy(docs.get(p)) : null; },
        list: async (path) => { assert.equal(wrote, false, "Firestore: every read before any write"); return [...docs.entries()].filter(([k]) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes("/")).map(([, v]) => copy(v)); },
        set: (p, d) => { wrote = true; assert.equal(JSON.stringify(d).includes("undefined"), false); staged.set(p, copy(d)); }
      };
      const out = await fn(tx);
      for (const [p, d] of staged) docs.set(p, d);
      return out;
    }
  };
}
// stairs up in R1; a passage east to a door into R2 (goblins); a side passage south with a trap; a secret door north of the passage
const LEVEL = () => ({ id: "fosscraig-1", name: "Fosscraig · Level 1", place: "Fosscraig", level: 1, status: "open", width: 12, height: 6, cells: [
  "############",
  "#rr..s..+rr#".replace("s", "."),
  "#rr#.####rr#",
  "####.#######",
  "####.#######",
  "############"], rooms: [{ id: "R1", kind: "room", x: 1, y: 1, w: 2, h: 2, area: 400, start: true }, { id: "R2", kind: "room", x: 9, y: 1, w: 2, h: 2, area: 400 }],
  stairs: [{ x: 1, y: 1, dir: "up" }], traps: [{ x: 4, y: 3, roll: 8, text: "Pit, 10' deep" }],
  stock: { R1: { monster: null, treasure: null }, R2: { monster: { table: 1, name: "Goblins", key: "goblin" }, treasure: null } }, notes: {}, nextRoom: 3, undo: [] });

async function game({ level = LEVEL(), ambientLight=true } = {}) {
  const store = memoryStore();
  store.docs.set("oddCampaigns/c1", { ambientLight, refereeUid: "kurt", referees: [], members: ["kurt", "bob", "ann"], people: { kurt: { name: "Kurt" }, bob: { name: "Bob" }, ann: { name: "Ann" } }, day: 1 });
  let n = 0, dice = [], i = 0;
  const rollDie = (sides) => { const v = dice[i++]; return v == null ? Math.min(3, sides) : Math.min(v, sides); };
  const roster = createCharacterService({ rules, store, now: () => 1000 + n, rollDie: () => 4, newId: () => `ch${++n}` });
  const fights = createFightService({ rules, store, now: () => 2000, newSeed: () => 7 });
  const world = createWorldService({ rules, store, now: () => 2000, rollDie, fights });
  const rcall = (uid, data) => roster.handle({ uid, data: { cid: "c1", ...data } });
  const call = (uid, data) => world.handle({ uid, data: { cid: "c1", lid: "fosscraig-1", ...data } });
  const setDice = (...v) => { dice = v; i = 0; };
  const p = worldPaths("c1"), at = rules.westmark.PLACES.Fosscraig;
  const make = async (uid, name, extra = {}) => {
    const id = (await rcall(uid, { op: "roll" })).character.id;
    await rcall(uid, { op: "basics", id, name }); await rcall(uid, { op: "buy", id, key: "sword" });
    const f = await rcall(uid, { op: "finish", id }); assert.equal(f.ok, true, f.error);
    store.docs.set(p.character(id), { ...store.docs.get(p.character(id)), hex: { q: at.q, r: at.r }, where: "Fosscraig", doing: "road", ...extra });
    return id;
  };
  if (level) store.docs.set(dungeonPath("c1", "fosscraig-1"), level);
  const ch = (id) => store.docs.get(p.character(id));
  return { store, call, rcall, setDice, make, ch, p, fights };
}
const down = async (g, ...ids) => { if (ids.length > 1) await g.call("kurt", { op: "party", lid: undefined, ids }); const r = await g.call("kurt", { op: "delveEnter", id: ids[0] }); assert.equal(r.ok, true, r.error); return r; };

import {ammoItem,firePreview,fireVolley} from "../../../packages/odd-chainmail-rules/src/missiles.mjs";

async function outcome(winner, mage=false, reserves=0, adjust=null) {
  const g = await game(); const brom = await g.make("bob", "Brom"), ann = await g.make("ann", "Ansel"); await down(g, brom, ann);
  const ch0 = g.ch(brom);
  const kit = mage ? {cls:"magic-user",items:[{key:"dagger",qty:1}],ready:{weapon:"dagger"},remembered:["sleep"]}
    : {xp:1999,items:[...ch0.items,{key:"shortbow",qty:1},{key:"quiver20",qty:1}],ready:{weapon:"sword",missile:"shortbow"}};
  g.store.docs.set(g.p.character(brom),{...ch0,...kit});
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 7, y: 1 } });
  g.setDice(2); await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
  g.setDice(4, 4, 4); await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
  const s = await g.call("bob", { op: "delveStand", id: brom });
  assert.equal(s.ok, true, s.error); assert.ok(s.fid);
  assert.equal(g.store.docs.get("oddCampaigns/c1").live.fid, s.fid, "every page is pulled into it");
  const p = fightPaths("c1", s.fid), h = g.store.docs.get(p.fight);
  assert.equal(h.auto, true); assert.deepEqual(h.delve, { lid: "fosscraig-1", room: "R2" }); assert.deepEqual(h.players, ["ann", "bob"]);
  const st = rules.fightStore.fromStored(g.store.docs.get(p.state));
  const pcs = st.figures.filter((f) => f.side === "A"), mons = st.figures.filter((f) => f.side === "B");
  assert.equal(pcs.length, 2); assert.ok(mons.length >= 1 && mons.every((m) => m.monsterKey === "goblin" && m.placed && m.hp >= 1));
  assert.ok(st.figures.every((f) => f.placed && !st.walls[f.y][f.x]), "everyone on the level's floor");
  assert.ok(st.walls.some((r) => r.some(Boolean)), "the level's walls are the fight's");
  assert.ok(mons.every((m) => st.control[m.id] === "game") && st.control[pcs[0].id] === "bob" && st.control[pcs[1].id] === "ann");
  const act = (uid, action) => g.fights.act({ uid, data: { cid: "c1", fid: s.fid, rev: g.store.docs.get(p.fight).rev, rules: rules.fightStore.RULES_VERSION, action } });
  assert.match((await act("bob", { type: "settle" })).error, /isn't over/);
  // As in the upstream test, inject the final state to isolate settlement.
  const raw=g.store.docs.get(p.state);
  raw.phase="over";
  raw.winner=winner;
  for(const f of raw.figures) {
    if(f.side!==winner) f.hp=0;
    if(f.charId!==brom) continue;
    if(mage){ f.remembered=[]; f.slotsLeft=[0]; }
    else f.inv.items.find(i=>i.kind==="ammo").qty=18;
  }
  if (adjust) adjust({g,raw,brom,ann});
  g.store.docs.set(p.state,raw);
  if (reserves) {
    const doc = g.store.docs.get(delvePath("c1","fosscraig-1"));
    doc.numbers.R2 = mons.length + reserves;
  }
  const out=await act("bob",{type:"settle"});
  assert.equal(out.ok,true,out.error);
  return {g,ch:g.ch(brom),ann,brom,act,p,fid:s.fid};
}
test("living goblins keep R2 when they defeat the party",async()=>{
  const {g}=await outcome("B");
  await down(g,await g.make("bob","Jon"));
  assert.ok(!g.store.docs.get(delvePath("c1","fosscraig-1")).cleared.R2);
});
test("fighter crossing 2000 XP advances",async()=>{
  const {ch}=await outcome("A");
  assert.ok(ch.xp>=2000);
  assert.equal(ch.level,2);
  assert.equal(ch.expeditionLevel,1);
  assert.ok(ch.maxHp>=5);
});
test("18 arrows remain on the sheet",async()=>{
  const {ch}=await outcome("A");
  assert.equal(rules.roster.sheetFor(ch).arrows,18);
});
test("spent Sleep stays spent for a second fight on the same day",async()=>{
  const {ch}=await outcome("A",true);
  assert.ok(!rules.roster.toFigure(ch).remembered.includes("sleep"));
});
test("overloaded party cannot walk underground",async()=>{
  const g=await game(),id=await g.make("bob","Heavy",{coins:{gp:3500}});
  assert.equal(rules.roster.sheetFor(g.ch(id)).move,0);
  const entry=await g.call("bob",{op:"delveEnter",id});
  if(!entry.ok) { assert.match(entry.error,/overloaded/i); return; }
  const move=await g.call("bob",{op:"delveMove",id,to:{x:3,y:1}});
  assert.ok(!move.ok, "received "+entry.delve.parties[0].feet+" feet and walked");
});
async function town(extra={}) {
  const g=await game(),id=await g.make("bob","Tester",{hex:{q:0,r:0},where:"Langstead",doing:"town",hp:1,maxHp:6,coins:{gp:100},...extra});
  return {g,id};
}
test("overloaded walker cannot leave town on foot",async()=>{
  const {g,id}=await town({coins:{gp:3500}});
  const move=await g.call("bob",{op:"move",id,dir:"NE"});
  assert.ok(!move.ok);
});
test("one full day of rest leaves half a day owed after three hexes of pursuit",async()=>{
  const {g,id}=await town({restOwed:1.5});
  assert.ok((await g.call("bob",{op:"camp",id})).ok);
  assert.equal(g.ch(id).restOwed,0.5);
});
test("continuous rest gives the same healing split across inn visits",async()=>{
  async function rest(ds){
    const {g,id}=await town();
    for(const days of ds) assert.ok((await g.call("bob",{op:"rest",id,days})).ok);
    return [g.ch(id).day,g.ch(id).hp];
  }
  assert.deepEqual(await rest([1,1]),await rest([2]));
});
test("second sword adds 50 weight minus coins paid",async()=>{
  const {g,id}=await town(),c=g.ch(id),rs=rules.roster;
  const next=rs.buy(c,"sword",{town:true}).ch;
  assert.equal(rs.sheetFor(next).load,rs.sheetFor(c).load+50-(c.coins.gp-next.coins.gp));
});
test("selling the only weapon does not equip a free dagger",async()=>{
  const {g,id}=await town(),rs=rules.roster;
  const sold=rs.sell(g.ch(id),0,{town:true});
  assert.ok(sold.ok,sold.error);
  assert.equal(rs.toFigure(sold.ch).weaponId,null);
});
test("one remaining arrow limits preview as well as resolution",()=>{
  { const a = { id: 1, side: "A", kind: "pc", name: "Archer", cls: "fighter", level: 1, missile: "shortbow", x: 2, y: 5, placed: true, hp: 6, maxHp: 6, dex: 10, moved: 0, inv: { coins: { cp: 0, sp: 0, gp: 0 }, items: [ammoItem("arrow", 1)] } };
    const b = { id: 2, side: "B", kind: "monster", monsterKey: "orc", name: "Orc", x: 10, y: 5, placed: true, hp: 99, maxHp: 99, ac: 6 };
    const s = { phase: "fight", round: 1, width: 30, height: 10, walls: Array.from({ length: 10 }, () => Array(30).fill(false)), figures: [a, b], contacts: new Map() };
    const preview=firePreview(s,a,b);
    assert.equal(preview.shots,fireVolley(s,a,b,()=>0.5).shots);
  }
});

test("unplaced enemies remain in the room after winning the first wave", async () => {
  const {g,ch} = await outcome("A", false, 3);
  const doc = g.store.docs.get(delvePath("c1","fosscraig-1"));
  assert.equal(doc.numbers.R2, 3);
  assert.ok(!doc.cleared.R2 && !ch.roomSettled);
});

test("rest restores the original spell selection, editing cannot refill it early", async () => {
  const {ch} = await outcome("A", true);
  const {g,id} = await town({cls:"magic-user", remembered:ch.remembered, spellsSpent:ch.spellsSpent});
  const prepare = () => g.rcall("bob",{op:"remember",id,spells:["sleep"]});
  assert.equal((await prepare()).ok,false);
  assert.ok((await g.call("bob",{op:"rest",id,days:1})).ok);
  assert.deepEqual(g.ch(id).remembered,["sleep"]);
  assert.equal((await prepare()).ok,true);
});

test("partial quiver survives storage and gifts without merging into fresh stock", async () => {
  const {g,id} = await town({items:[{key:"sword",qty:1},{key:"quiver20",qty:1,units:7}]});
  const to = await g.make("ann","Other",{hex:{q:0,r:0},where:"Langstead",doing:"town"});
  const send = async data => {
    const r = await g.call("bob",{id,...data});
    assert.ok(r.ok,r.error);
  };
  await send({op:"stow",item:1});
  await send({op:"shop",buy:"quiver20"});
  await send({op:"fetch",item:0});
  assert.equal(rules.roster.sheetFor(g.ch(id)).arrows,27);
  await send({op:"give",item:2,to});
  assert.equal(rules.roster.sheetFor(g.ch(to)).arrows,7);
  assert.equal(rules.roster.sheetFor(g.ch(id)).arrows,20);
});

test("a spent case of bolts stays empty without consuming arrows",async()=>{
  const {g,id} = await town({items:[{key:"quarrels30",qty:1},{key:"arrows20",qty:2}]});
  const c = g.ch(id), f = rules.roster.toFigure(c);
  f.inv.items = [ammoItem("arrow",40)];
  assert.deepEqual(rules.roster.settleAmmo(c,f),[{key:"arrows20",qty:2}]);
});

test("half-day pursuit debt uses half the march on the first leg only",async()=>{
  const {g,id} = await town({restOwed:0.5});
  g.setDice(6);
  const walk = await g.call("bob",{op:"move",id,dir:"NE"});
  assert.ok(walk.ok,walk.error);
  assert.equal(walk.path.length,1);
  assert.equal(walk.spent,2.5);
  assert.equal(g.ch(id).restOwed,0);
  assert.equal((await g.call("bob",{op:"move",id,dir:"NE"})).ok,false);
});

test("empty hands grant no blows, even against a sleeping opponent",async()=>{
  const {g,id} = await town({items:[],ready:{weapon:null}});
  const hero = {...rules.roster.toFigure(g.ch(id),{id:1}),placed:true,x:1,y:1,target:2};
  const foe = {...hero,id:2,side:"B",x:2,weaponId:"sword",target:1,hp:10,status:"asleep"};
  const state = {phase:"fight",round:1,step:"melee",firstSide:"A",width:5,height:5,
    walls:Array.from({length:5},()=>Array(5).fill(false)),contacts:new Map(),figures:[hero,foe]};
  rules.melee.resolveMeleeRound(state,()=>0.99);
  assert.equal(foe.hp,10);
  assert.equal(rules.melee.combatant(hero,"front").held,0);
});

test("an overloaded companion stops both the map preview and the party",async()=>{
  const {g,id} = await town();
  const other = await g.make("bob","Heavy",{hex:{q:0,r:0},where:"Langstead",doing:"town",coins:{gp:3500}});
  assert.ok((await g.call("bob",{op:"party",ids:[id,other]})).ok);
  const pt = (await g.call("bob",{op:"map"})).parties.find(p=>p.members.some(c=>c.id===id));
  assert.equal(pt.left,0);
  assert.equal(pt.overloaded,"Heavy");
  assert.match((await g.call("bob",{op:"move",id,dir:"NE"})).error,/Heavy is overloaded/);
});

test("a load acquired below the stairs cannot grant full movement",async()=>{
  const g = await game(), id = await g.make("bob","Brom");
  await down(g,id);
  g.store.docs.set(g.p.character(id),{...g.ch(id),coins:{gp:3500}});
  const r = await g.call("bob",{op:"delveMove",id,to:{x:3,y:1}});
  assert.match(r.error,/overloaded/);
  assert.equal(g.ch(id).under.x,1);
});

test("sheet, gear, market and inn reflect saved counts and the next day of healing",async()=>{
  const {sheetHtml} = await import("../../roster-ui.mjs");
  const {tradePanelHtml, innPanelHtml} = await import("../../village-ui.mjs");
  const {g,id} = await town({items:[{key:"sword",qty:1},{key:"shortbow",qty:1},{key:"quiver20",qty:1,units:7}],
    ready:{weapon:"sword",missile:"shortbow"}});
  assert.ok((await g.call("bob",{op:"rest",id,days:1})).ok);
  const c=g.ch(id), rs=rules.roster;
  const env={rs,people:{},may:()=>true,view:{restDays:1},dayOf:x=>x.day,
    heal:(x,n)=>rules.wilderness.innRecovery(x,x.day,n).healed};
  assert.match(sheetHtml(rs,c,{canEdit:true,people:{}}),/7 arrows/);
  assert.match(sheetHtml(rs,c,{canEdit:true,people:{},tab:"gear"}),/7 left/);
  assert.match(tradePanelHtml(env,c,[c],"Langstead"),/7 left.*sells for 1 gp/);
  assert.match(innPanelHtml(env,c,[c],rules.westmark.PLACES.Langstead,"Langstead"),/heals 1/);
});

import {battlePack,restoreDefenders,defendRoom,drainedRecord} from "../aftermath.mjs";

test("a wounded defender keeps its hit points through a wipe and the reserve survives",async()=>{
  const {g,act,p}=await outcome("B",false,2,({raw})=>{
    const enemies=raw.figures.filter(f=>f.side==="B");
    enemies[0].maxHp=5; enemies[0].hp=1;
  });
  const doc=g.store.docs.get(delvePath("c1","fosscraig-1"));
  assert.equal(doc.wounds.R2[0].hp,1);
  assert.equal(doc.numbers.R2,doc.wounds.R2.length+2);
  const enemy={id:1,side:"B",monsterKey:"goblin",kind:"monster",placed:true};
  restoreDefenders(doc,"R2",[enemy]);
  assert.equal(enemy.hpSet,true);
  assert.equal(enemy.maxHp,5);
  assert.equal(enemy.hp,1);
  assert.equal(defendRoom(doc,"R2",[{...enemy,hp:0}],f=>f.hp<=0).length,doc.wounds.R2.length-1);
  assert.equal(g.store.docs.get(p.fight).settled.result,"Party lost");
  assert.equal((await act("kurt",{type:"undo"})).code,"settled");
});

test("settlement is final, credits survivors once and records a persistent journal",async()=>{
  const {g,act,ch,ann}=await outcome("A",false,0,({raw,ann})=>{
    raw.figures.find(f=>f.charId===ann).hp=0;
  });
  assert.equal(g.ch(ann).lastBattle.xp,0);
  assert.equal(ch.lastBattle.result,"Victory");
  const before=structuredClone(g.store.docs);
  assert.equal((await act("bob",{type:"settle"})).code,"settled");
  assert.deepEqual(g.store.docs,before);
  const journal=[...g.store.docs.entries()].filter(([k,v])=>k.includes("/chat/bob/") && v.kind==="fight" && v.text.includes("Victory"));
  assert.equal(journal.length,1);
  assert.match(journal[0][1].text,/room cleared.*Ansel: slain/);
});

test("drain precedes awards, caps HP and removes excess spells from the rest list",async()=>{
  const {ch}=await outcome("A",false,0,({g,raw,brom})=>{
    const f=raw.figures.find(f=>f.charId===brom);
    Object.assign(g.ch(brom),{level:4,xp:10400,hp:15,maxHp:16});
    Object.assign(f,{baseLevel:4,level:3,hp:14,maxHp:9});
  });
  assert.equal(ch.level,3);
  assert.equal(ch.xp,4000+ch.lastBattle.xp);
  assert.equal(ch.hp,9);
  assert.equal(ch.maxHp,9);
  assert.equal(ch.lastBattle.lost,1);
  const reduced=drainedRecord(rules,{...ch,cls:"magic-user",spellsSpent:["sleep","light"],remembered:["light"]},{baseLevel:3,level:1,maxHp:3});
  assert.deepEqual(reduced.spellsSpent,["sleep"]);
});

test("weapon swaps, breakage, loose ammunition and searched remains persist without duplicates",async()=>{
  const {ch}=await outcome("A",false,0,({raw,brom})=>{
    const f=raw.figures.find(f=>f.charId===brom);
    f.weaponId="mace"; f.inv.items.push({kind:"weapon",weaponId:"sword",name:"Sword",weight:50},ammoItem("bolt",4));
  });
  assert.equal(ch.ready.weapon,"mace");
  assert.equal(ch.items.filter(i=>i.key==="sword").length,1);
  assert.equal(ch.items.find(i=>i.key==="quarrels30").units,4);
  const f=rules.roster.toFigure(ch,{id:1}); f.weaponBroken=true;
  const broken=battlePack(rules,ch,f,"battle");
  assert.equal(broken.ready.weapon,null);
  assert.ok(!broken.items.some(i=>i.key==="mace"));
  f.hp=0;
  const remains=rules.looting.remainsOf(f);
  remains.items=remains.items.filter(i=>i.weaponId!=="sword");
  remains.coins.gp=3;
  const body=battlePack(rules,ch,f,"battle");
  assert.equal(body.coins.gp,3);
  assert.ok(!body.items.some(i=>i.key==="sword"));
  assert.ok(body.items.some(i=>i.key==="shortbow"));
});

test("battle magic stays hidden until referee identification",async()=>{
  const {g,brom,ch}=await outcome("A",false,0,({raw,brom})=>{
    raw.figures.find(f=>f.charId===brom).inv.items.push({kind:"potion",identified:false,name:"Potion of Healing",unidName:"a potion",weight:30});
  });
  assert.ok(!JSON.stringify(ch).includes("Healing"));
  const request={op:"battleIdentify",id:brom,item:ch.valuables[0].id};
  assert.equal((await g.call("bob",request)).ok,false);
  const result=await g.call("kurt",request);
  assert.ok(result.ok,result.error);
  assert.equal(g.ch(brom).valuables[0].name,"Potion of Healing");
});

test("recover only nearby, reject excess load and stale transfers, and keep uncredited haul separate",async()=>{
  const {g,brom,ann}=await outcome("A",false,0,({raw,ann,g})=>{
    raw.figures.find(f=>f.charId===ann).hp=0;
    g.ch(ann).haul=[{room:"R1",coins:{gp:10,sp:0},items:[],opposition:1}];
    g.ch(ann).strongbox={Langstead:{gp:400,items:[]}};
  });
  const xp=g.ch(brom).xp;
  const list={op:"fallen",id:brom};
  assert.equal((await g.call("ann",list)).code,"forbidden");
  const b=(await g.call("bob",list)).bodies[0];
  assert.equal(b.id,ann);
  assert.ok(!JSON.stringify(b).includes("Langstead"));
  const req={op:"recoverPack",id:brom,body:ann,revision:b.revision,picks:{"haul-0":1,gp:1}};
  g.ch(brom).under.x++;
  assert.equal((await g.call("bob",req)).ok,false);
  g.ch(brom).under.x--;
  const old=g.ch(brom).coins.gp;
  g.ch(brom).coins.gp=2999;
  assert.match((await g.call("bob",req)).error,/heavy/);
  g.ch(brom).coins.gp=old;
  const r=await g.call("bob",req); assert.ok(r.ok,r.error);
  assert.equal(g.ch(brom).xp,xp);
  assert.equal(g.ch(brom).coins.gp,old+1);
  assert.equal(g.ch(brom).haul.length,1);
  assert.equal(g.ch(ann).haul.length,0);
  assert.equal(g.ch(ann).strongbox.Langstead.gp,400);
  assert.equal((await g.call("bob",req)).code,"stale");
});

test("only the named heir's finished draft receives the strongbox once",async()=>{
  const g=await game();
  const id=await g.make("bob","Bren",{hp:0,doing:"dead",heir:{name:"Arlen"},strongbox:{Langstead:{gp:110,items:[{key:"sword",qty:1}]}}});
  const ask={op:"roll",heirOf:id};
  assert.equal((await g.rcall("ann",ask)).ok,false);
  const {character:d}=await g.rcall("bob",ask);
  assert.equal(d.name,"Arlen");
  assert.equal(g.ch(id).strongbox.Langstead.gp,110);
  await g.rcall("bob",{op:"buy",id:d.id,key:"sword"});
  const result=await g.rcall("bob",{op:"finish",id:d.id});
  assert.ok(result.ok,result.error);
  assert.equal(result.character.strongbox.Langstead.gp,99);
  assert.equal(result.character.strongbox.Langstead.items[0].key,"sword");
  assert.equal(result.character.level,1);
  assert.equal(g.ch(id).inheritedBy,d.id);
  assert.deepEqual(g.ch(id).strongbox,{});
  assert.equal((await g.rcall("bob",ask)).ok,false);
});

test("a fresh party fights the same wounded defender after the original party is wiped out",async()=>{
  const {g,fid}=await outcome("B",false,0,({raw})=>{
    const f=raw.figures.find(f=>f.side==="B");
    f.hp=1; f.maxHp=5;
  });
  const id=await g.make("bob","Jon"); await down(g,id);
  for (const x of [4,7]) {
    const r=await g.call("bob",{op:"delveMove",id,to:{x,y:1}});
    assert.ok(r.ok,r.error);
  }
  g.setDice(2); const door=await g.call("bob",{op:"delveDoor",id,at:{x:8,y:1},act:"force"});
  assert.ok(door.ok,door.error); g.setDice(4,4,4);
  const enter=await g.call("bob",{op:"delveMove",id,to:{x:10,y:2}});
  assert.ok(enter.ok,enter.error);
  g.setDice(13);
  const r=await g.call("bob",{op:"delveStand",id});
  assert.ok(r.ok,r.error);
  assert.notEqual(r.fid,fid);
  const enemy=g.store.docs.get(fightPaths("c1",r.fid).state).figures.find(f=>f.side==="B");
  assert.equal(enemy.hp,1);
  assert.equal(enemy.maxHp,5);
});

test("withdrawal retains room defenders, the surviving party and its exploration position",async()=>{
  const {g,ch}=await outcome("B",false,0,({raw})=>{
    for (const f of raw.figures.filter(f=>f.side==="A")) Object.assign(f,{hp:1,status:"withdrew"});
  });
  assert.equal(ch.lastBattle.result,"Retreat");
  assert.equal(ch.encounter,null);
  assert.ok(ch.hp>0 && ch.under.lid==="fosscraig-1");
  const view=await g.call("bob",{op:"delve"});
  assert.deepEqual(view.delve.parties[0].at,{x:ch.under.x,y:ch.under.y});
  assert.equal(g.store.docs.get(delvePath("c1","fosscraig-1")).cleared.R2,false);
});

test("each ordinary shop item survives an unchanged pack round trip",()=>{
  for (const e of rules.roster.SHOP) {
    const c={...rules.roster.rollCharacter(()=>4),items:[{key:e.key,qty:1}],hp:5,maxHp:5};
    const f=rules.roster.toFigure(c);
    const p=battlePack(rules,c,f,"test");
    assert.deepEqual(p.items,c.items,e.key);
  }
});

// Reproduce the seeded two-owner browser playtest through real fight actions.
for (const choice of ["dispatch","bind","leave"]) test("Fosscraig helpless defenders · "+choice, async () => {
  const g=await game();
  const bren=await g.make("bob","Bren",{items:["sword","mail","shield","shortbow","quiver20"].map(key=>({key,qty:1})),ready:{weapon:"sword",missile:"shortbow"},hp:7,maxHp:7});
  const fingol=await g.make("ann","Fingol",{cls:"magic-user",items:[{key:"dagger",qty:1}],ready:{weapon:"dagger"},remembered:["sleep"],hp:4,maxHp:4});
  await down(g,bren,fingol);
  for (const x of [4,7]) await g.call("bob",{op:"delveMove",id:bren,to:{x,y:1}});
  g.setDice(2);
  await g.call("bob",{op:"delveDoor",id:bren,at:{x:8,y:1},act:"force"});
  g.setDice(4,4,4);
  await g.call("bob",{op:"delveMove",id:bren,to:{x:10,y:2}});
  const {fid}=await g.call("bob",{op:"delveStand",id:bren});
  const paths=fightPaths("c1",fid), header=()=>g.store.docs.get(paths.fight);
  const act=(uid,action,rev=header().rev)=>g.fights.act({uid,data:{cid:"c1",fid,rev,rules:rules.fightStore.RULES_VERSION,action}});
  const send=async (uid,action)=>{const r=await act(uid,action);assert.ok(r.ok,r.error);};
  const pair=async()=>{await send("bob",{type:"ready",ids:[1]});await send("ann",{type:"ready",ids:[2]});};
  const decide={type:"aftermath",choice};
  assert.equal((await act("bob",decide)).ok,false);
  await pair();
  await send("ann",{type:"orders",id:2,action:"cast:sleep",castAim:{x:29,y:16}});
  await send("bob",{type:"orders",id:1,target:5});
  await pair();
  for (const round of [2,3]) {
    await send("bob",{type:"elect",side:"A",choice:"move"});
    await pair();
    if (round===2) await send("ann",{type:"orders",id:2,target:5});
    await pair();
  }
  assert.deepEqual(header().aftermath,{caller:"bob",count:3,bind:true,dispatch:true});
  assert.equal((await act("ann",decide)).ok,false);
  assert.equal((await act("bob",decide,1)).code,"stale");
  await send("bob",decide);
  assert.equal(header().phase,"over");
  assert.equal(header().round,choice==="leave"?4:5);
  assert.equal((await act("bob",decide)).ok,false);
  await send("bob",{type:"settle"});
  const room=g.store.docs.get(delvePath("c1","fosscraig-1"));
  assert.equal(room.cleared.R2,choice!=="leave");
  assert.equal(room.numbers.R2,choice==="leave"?3:0);
  assert.equal(room.prisoners?.R2?.length??0,choice==="bind"?3:0);
  assert.equal(g.ch(bren).hp,3);
  assert.equal(g.ch(fingol).lastBattle.spent,1);
  for (const id of [bren,fingol]) assert.equal(g.ch(id).lastBattle.xp,choice==="dispatch"?200:50);
  assert.equal((await act("bob",{type:"settle"})).code,"settled");
});

test("escape settlement keeps different destinations, no victory XP and wounded room occupants",async()=>{
  const {g,ch,ann,act}=await outcome("B",false,0,({raw})=>{
    raw.winner="escape";
    for(const f of raw.figures){
      if(f.side==="A")Object.assign(f,{hp:2,status:"withdrew",escapeAt:{x:f.id===1?7:6,y:1}});
      else f.hp=f.id===3?0:1;
    }
  });
  assert.equal(ch.under.x,7);assert.equal(g.ch(ann).under.x,6);
  assert.deepEqual(ch.under.trail.at(-1),[7,1]);assert.ok(ch.under.fled);
  assert.equal(ch.lastBattle.result,"Retreat");assert.equal(ch.lastBattle.xp,0);
  assert.equal(ch.hp,2);assert.equal(ch.xp,1999);
  const doc=g.store.docs.get(delvePath("c1","fosscraig-1"));
  assert.equal(doc.cleared.R2,false);assert.equal(doc.wounds.R2[0].hp,1);
  assert.equal((await act("bob",{type:"settle"})).ok,false);
});

test("wounded wanderers return on their square with the survivor count and actual HP",async()=>{
  const g=await game(),id=await g.make("bob","Brod");await down(g,id);
  const lid="fosscraig-1",path=delvePath("c1",lid);
  await g.call("bob",{op:"delveMove",id,to:{x:4,y:1}});
  const ch=g.ch(id);
  ch.encounter={underground:true,lid,kind:"Goblins",monsterKey:"goblin",room:null,type:"wandering",number:3,feet:20};
  const r=await g.call("bob",{op:"delveStand",id});
  assert.ok(r.fid,r.error);
  const p=fightPaths("c1",r.fid),state=g.store.docs.get(p.state);
  state.phase="over";state.winner="escape";
  const [pc,first,second]=state.figures;
  Object.assign(pc,{status:"withdrew",escapeAt:{x:2,y:1}});
  first.hp=0;second.hp=1;second.maxHp=6;
  const out=await g.fights.act({uid:"bob",data:{cid:"c1",fid:r.fid,rev:g.store.docs.get(p.fight).rev,rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  assert.ok(out.ok,out.error);assert.equal(g.store.docs.get(path).roam["4,1"].number,2);
  const back=await g.call("bob",{op:"delveMove",id,to:{x:4,y:1}});
  assert.ok(back.ok,back.error);assert.equal(g.ch(id).encounter.number,2);
  const again=await g.call("bob",{op:"delveStand",id});assert.ok(again.fid,again.error);
  const foes=g.store.docs.get(fightPaths("c1",again.fid).state).figures.filter(f=>f.side==="B");
  assert.equal(foes.length,2);assert.equal(foes[0].hp,1);assert.equal(foes[0].maxHp,6);
});

test("Elar drops one gp, returns to the stairs and leaves the wandering ogre behind",async()=>{
  const g=await game(), id=await g.make("bob","Elar");
  await down(g,id);
  await g.call("bob",{op:"delveMove",id,to:{x:4,y:1}});
  const ch=g.ch(id), gold=ch.coins.gp, turn=ch.under.turn;
  ch.delveLight={source:"torch",remaining:3};
  ch.encounter={underground:true,lid:"fosscraig-1",kind:"Ogres",monsterKey:"ogre",type:"wandering",number:1,feet:20};
  const r=await g.call("bob",{op:"delveStand",id});
  const p=fightPaths("c1",r.fid), state=rules.fightStore.fromStored(g.store.docs.get(p.state));
  Object.assign(state,{step:"move-A",phase:"fight",round:1,firstSide:"A"});
  const pc=state.figures.find(f=>f.charId===id);
  const result=rules.fightRunner.apply(state,{type:"retreat",mode:"run",id:pc.id,ids:[pc.id],drop:"treasure"},()=>.055);
  assert.ok(result.ok,result.error);
  assert.equal(state.winner,"escape");
  assert.deepEqual(pc.escapeAt,{x:1,y:1});
  g.store.docs.set(p.state,rules.fightStore.toStored(state));
  const settle=()=>g.fights.act({uid:"bob",data:{cid:"c1",fid:r.fid,rev:g.store.docs.get(p.fight).rev,rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  const saved=await settle();
  assert.ok(saved.ok,saved.error);
  assert.equal((await settle()).code,"settled");
  const after=g.ch(id);
  assert.equal(after.coins.gp,gold-1);
  assert.equal(after.delveLight.remaining,2);
  assert.equal(after.under.turn,turn+1);
  assert.deepEqual(after.under.trail,[[1,1]]);
  assert.equal(after.encounter,null);
  assert.match(after.lastBattle.escapeNote,/1 gp.*2 turns/);
  const doc=g.store.docs.get(delvePath("c1","fosscraig-1"));
  assert.equal(doc.roam["4,1"].number,1);
  const view=await g.call("bob",{op:"delve"});
  assert.equal(view.delve.parties[0].stairs,"up");
  assert.equal(view.delve.parties[0].restTurns,2);
});
