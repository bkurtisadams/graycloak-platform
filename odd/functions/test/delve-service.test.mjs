// odd/functions/test/delve-service.test.mjs — pass 18: exploring a dungeon level (oddWorld's delve ops).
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
  return { store, call, setDice, make, ch, p, fights };
}
const down = async (g, ...ids) => { if (ids.length > 1) await g.call("kurt", { op: "party", lid: undefined, ids }); const r = await g.call("kurt", { op: "delveEnter", id: ids[0] }); assert.equal(r.ok, true, r.error); return r; };

test("going down: only an open level, only from the ruin, and the party leaves the kingdom map", async () => {
  const g = await game({ level: { ...LEVEL(), status: "draft" } });
  const brom = await g.make("bob", "Brom");
  assert.equal((await g.call("bob", { op: "delveEnter", id: brom })).code, "not-found");
  g.store.docs.set(dungeonPath("c1", "fosscraig-1"), LEVEL());
  const away = await g.make("ann", "Wyn", { hex: { q: 0, r: 0 }, where: "Langstead", doing: "town" });
  assert.match((await g.call("ann", { op: "delveEnter", id: away })).error, /stairs are at Fosscraig/);
  assert.equal((await g.call("ann", { op: "delveEnter", id: brom })).code, "forbidden");
  const r = await g.call("bob", { op: "delveEnter", id: brom });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.delve.parties[0].at, { x: 1, y: 1 }); assert.equal(r.delve.parties[0].feet, 240); assert.equal(r.delve.parties[0].stairs, "up");
  assert.equal(g.ch(brom).doing, "dungeon"); assert.equal(g.ch(brom).where, "Fosscraig · Level 1");
  const map = await g.call("bob", { op: "map" });
  assert.equal(map.parties.some((pt) => pt.members.some((m) => m.id === brom)), false, "off the kingdom map");
  assert.equal(map.dungeons["fosscraig-1"].status, "open");
  assert.match((await g.call("bob", { op: "move", id: brom, dir: "E" })).error, /underground/);
});

test("the players' map: what the party has seen, and nothing to a player with no one below", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  const v = (await g.call("bob", { op: "delve" })).delve;
  assert.equal(v.cells[1].slice(0, 4), " rr."); assert.equal(v.cells[1][5], " "); assert.equal(v.full, false); assert.equal(v.seen, undefined);
  assert.equal((await g.call("ann", { op: "delve" })).delve.cells, null);
  const ref = (await g.call("kurt", { op: "delve" })).delve;
  assert.equal(ref.cells[1], "#rr.....+rr#"); assert.equal(ref.seen[1][1], "1");
});

test("walking: over known squares, within the turn's feet, the leader's player only", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"), wyn = await g.make("ann", "Wyn"); await down(g, brom, wyn);
  assert.equal((await g.call("ann", { op: "delveMove", id: wyn, to: { x: 3, y: 1 } })).code, "forbidden");
  assert.match((await g.call("bob", { op: "delveMove", id: brom, to: { x: 6, y: 1 } })).error, /can't walk there/);
  const a = await g.call("bob", { op: "delveMove", id: brom, to: { x: 3, y: 1 } });
  assert.equal(a.ok, true, a.error); assert.equal(a.moved, 20); assert.deepEqual(a.delve.parties[0].at, { x: 3, y: 1 }); assert.equal(a.delve.parties[0].left, 220);
  assert.equal(g.ch(wyn).under.x, 3, "the whole party moves");
  assert.equal(a.delve.cells[1][4], ".", "the next square shows");
  assert.match((await g.call("bob", { op: "delveMove", id: brom, to: { x: 8, y: 1 } })).error, /can't walk there/, "a door is not walked through");
  // a party in plate: 6" = 120 feet a turn
  const slow = await game(); const leal = await slow.make("bob", "Leal");
  slow.store.docs.set(slow.p.character(leal), { ...slow.ch(leal), items: [...slow.ch(leal).items, { key: "plate", name: "Plate Mail", weight: 750, qty: 1 }, { key: "load", name: "Load", weight: 400, qty: 1 }] });
  const d = await down(slow, leal);
  assert.ok(d.delve.parties[0].feet <= 240 && d.delve.parties[0].feet === d.delve.parties[0].rate * 20, "rate x 20 feet");
});

test("the turn: it ends on a wandering check, and the sixth turn is rest", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  for (let t = 1; t <= 5; t++) { g.setDice(3); const e = await g.call("bob", { op: "delveEnd", id: brom }); assert.equal(e.ok, true, e.error); assert.equal(e.wandering, false); assert.equal(e.delve.parties[0].turn, t + 1); }
  const v = (await g.call("kurt", { op: "delve" })).delve.parties[0];
  assert.equal(v.restDue, true); assert.equal(v.checks.length, 5);
  assert.match((await g.call("bob", { op: "delveMove", id: brom, to: { x: 3, y: 1 } })).error, /must rest/);
  g.setDice(3); const r = await g.call("bob", { op: "delveRest", id: brom });
  assert.equal(r.delve.parties[0].restDue, false); assert.equal(r.delve.parties[0].sinceRest, 0);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 3, y: 1 } });
  assert.match((await g.call("bob", { op: "delveRest", id: brom })).error, /whole turn/);
});

test("a 6 at the turn's end brings wandering monsters; the party answers before anything else", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  g.setDice(6, 1, 1, 4, 5, 5); // the check; rng for the table; ...
  const e = await g.call("bob", { op: "delveEnd", id: brom });
  assert.equal(e.wandering, true);
  const m = e.delve.parties[0].meeting;
  assert.equal(m.type, "wandering"); assert.ok(m.kind && m.number >= 1 && m.feet >= 10);
  assert.match((await g.call("bob", { op: "delveMove", id: brom, to: { x: 3, y: 1 } })).error, /answered first/);
  assert.equal((await g.call("bob", { op: "delveAdjust", id: brom, number: 2 })).code, "forbidden");
  for (const number of ["",null,-1,1.5,501]) assert.equal((await g.call("kurt",{op:"delveAdjust",id:brom,number})).code,"bad-request");
  assert.equal((await g.call("kurt", { op: "delveAdjust", id: brom, number: 2 })).delve.parties[0].meeting.number, 2);
  const s = await g.call("bob", { op: "delveStand", id: brom });
  assert.equal(s.delve.parties[0].meeting.choice, "stand");
  assert.ok(s.fid, "the game opens the fight itself");
  assert.match((await g.call("kurt",{op:"delveResolve",id:brom})).error,/fight is on already/);
  const h=g.store.docs.get(fightPaths("c1",s.fid).fight);
  const cancel=await g.fights.act({uid:"kurt",data:{cid:"c1",fid:s.fid,rev:h.rev,rules:rules.fightStore.RULES_VERSION,action:{type:"cancel"}}});
  assert.ok(cancel.ok,cancel.error);
  assert.equal(g.ch(brom).encounter,null);
  assert.equal((await g.call("bob", { op: "delveMove", id: brom, to: { x: 3, y: 1 } })).ok, true);
});

test("a door: listen once a turn, force it on a 1 or 2, and the room's monsters meet the party", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 7, y: 1 } });
  const v = (await g.call("bob", { op: "delve" })).delve.parties[0];
  assert.deepEqual(v.doors.map((d) => [d.x, d.y, d.side]), [[8, 1, "east"]]);
  g.setDice(1); const l = await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "listen" });
  assert.equal(l.heard, true); assert.match(l.text, /Brom hears something/);
  assert.match((await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "listen" })).error, /listened/);
  // v1.564.00: listening and each try at the door are a quarter turn, opened or not
  const q = v.quarter; assert.equal(q, v.feet / 4); assert.equal(l.delve.parties[0].spent, v.spent + q);
  g.setDice(3); const no = await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
  assert.equal(no.open, false); assert.deepEqual(no.delve.parties[0].at, { x: 7, y: 1 }); assert.equal(no.delve.parties[0].spent, v.spent + 2 * q, "a failed try costs its quarter turn");
  if (no.delve.parties[0].left < q) {
    assert.match((await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" })).error, /quarter turn/, "no trying on with the turn used up");
    g.setDice(1); assert.equal((await g.call("bob", { op: "delveEnd", id: brom })).ok, true);
  }
  g.setDice(2); const yes = await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
  assert.equal(yes.open, true); assert.deepEqual(yes.delve.parties[0].at, { x: 8, y: 1 }); assert.equal(yes.delve.parties[0].onDoor, true);
  assert.equal(yes.delve.cells[1][9], "r");
  assert.equal(yes.delve.parties[0].left, 0, "the walk, the listening and two tries have used the turn");
  g.setDice(1); assert.equal((await g.call("bob", { op: "delveEnd", id: brom })).ok, true);
  g.setDice(4, 4, 1); const into = await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
  assert.equal(into.ok, true, into.error);
  const m = into.delve.parties[0].meeting;
  assert.deepEqual(into.delve.parties[0].at, { x: 9, y: 1 }, "the walk stops at the room's edge");
  assert.equal(m.type, "room"); assert.equal(m.kind, "Goblins"); assert.equal(m.room, "R2"); assert.ok(m.feet <= 20);
  assert.equal(m.surprise, null, "he forced the door himself: their surprise is no use to him (v1.567.00)");
  // the referee settles it as dealt with: the room is clear from then on
  await g.call("kurt", { op: "delveResolve", id: brom, cleared: true });
  const on = await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
  assert.equal(on.delve.parties[0].meeting, null); assert.deepEqual(on.delve.parties[0].at, { x: 10, y: 2 });
  assert.equal(g.store.docs.get(delvePath("c1", "fosscraig-1")).cleared.R2, true);
});

test("standing opens the fight on the level, the game runs the monsters, and a player settles it when it is over", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"), ann = await g.make("ann", "Ansel"); await down(g, brom, ann);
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
  const raw = g.store.docs.get(p.state); g.store.docs.set(p.state, { ...raw, phase: "over", winner: "A", figures: raw.figures.map((f) => (f.side === "B" ? { ...f, hp: 0 } : f)) });
  const out = await act("bob", { type: "settle" });
  assert.equal(out.ok, true, out.error);
  assert.equal(g.store.docs.get("oddCampaigns/c1").live, null, "the fight closes itself");
  assert.equal(g.ch(brom).encounter ?? null, null); assert.deepEqual(g.ch(brom).roomSettled, { lid: "fosscraig-1", room: "R2" });
  const on = await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
  assert.equal(on.ok, true, on.error); assert.equal(on.delve.parties[0].meeting, null);
});

test("a player-led delve leaves the referee’s character under referee control", async () => {
  const g = await game();
  const bren = await g.make("bob", "Bren"), fingol = await g.make("kurt", "Fingol");
  await down(g, bren, fingol);
  await g.call("bob", { op: "delveMove", id: bren, to: { x: 4, y: 1 } });
  await g.call("bob", { op: "delveMove", id: bren, to: { x: 7, y: 1 } });
  g.setDice(2);
  await g.call("bob", { op: "delveDoor", id: bren, at: { x: 8, y: 1 }, act: "force" });
  g.setDice(4, 4, 4);
  await g.call("bob", { op: "delveMove", id: bren, to: { x: 10, y: 2 } });
  const r = await g.call("bob", { op: "delveStand", id: bren });
  assert.equal(r.ok, true, r.error);
  assert.ok(r.fid);
  const paths = fightPaths("c1", r.fid);
  const fight = rules.fightStore.fromStored(g.store.docs.get(paths.state));
  const controller = (id) => fight.control[fight.figures.find((f) => f.charId === id).id];
  assert.equal(controller(bren), "bob");
  assert.equal(controller(fingol), "referee");
  assert.deepEqual(g.store.docs.get(paths.fight).players, ["bob"]);
});

test("a meeting stood before the game opened fights itself can be stood again, and a monster without statistics says why", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  g.setDice(6, 1, 1, 4, 5, 5); await g.call("bob", { op: "delveEnd", id: brom });
  const path = g.p.character(brom), old = g.store.docs.get(path);
  g.store.docs.set(path, { ...old, encounter: { ...old.encounter, kind: "Lizards", monsterKey: "lizard-giant", number: 1, choice: "stand", outcome: "stand" } });
  const s = await g.call("bob", { op: "delveStand", id: brom });
  assert.equal(s.ok, true, s.error); assert.ok(s.fid, s.text);
  const st = rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1", s.fid).state));
  assert.deepEqual(st.figures.filter((f) => f.side === "B").map((f) => [f.monsterKey, f.placed]), [["lizard-giant", true]]);
  assert.match((await g.call("bob", { op: "delveStand", id: brom })).error, /already/);
  const h = await game(); const b2 = await h.make("bob", "Brom"); await down(h, b2);
  h.setDice(6, 1, 1, 4, 5, 5); await h.call("bob", { op: "delveEnd", id: b2 });
  // a meeting whose row names several kinds but carries no pick (older data) is diced for when it comes to blows
  const k = await game(); const b3 = await k.make("bob", "Brom"); await down(k, b3);
  k.setDice(6, 1, 1, 4, 5, 5); await k.call("bob", { op: "delveEnd", id: b3 });
  const p3 = k.p.character(b3); k.store.docs.set(p3, { ...k.store.docs.get(p3), encounter: { ...k.store.docs.get(p3).encounter, kind: "Lizards", monsterKey: null, number: 1, choice: "stand" } });
  k.setDice(2); const lz = await k.call("bob", { op: "delveStand", id: b3 });
  assert.ok(lz.fid, lz.text);
  assert.match(rules.fightStore.fromStored(k.store.docs.get(fightPaths("c1", lz.fid).state)).figures.find((f) => f.side === "B").monsterKey, /^lizard-(giant|subterranean)$/);
  const p2 = h.p.character(b2); h.store.docs.set(p2, { ...h.store.docs.get(p2), encounter: { ...h.store.docs.get(p2).encounter, kind: "Unknown beasts", monsterKey: null } });
  const t = await h.call("bob", { op: "delveStand", id: b2 });
  assert.equal(t.fid, null); assert.match(t.text, /Unknown beasts have no fighting statistics yet/);
  // v1.563.00: stood again with nothing changed, the chat isn't told again; one man stands, he doesn't "stand"
  assert.equal((await h.call("bob", { op: "delveStand", id: b2 })).fid, null);
  const said = [...h.store.docs.entries()].filter(([k2]) => k2.startsWith("oddCampaigns/c1/chat/referee/")).map(([, v]) => v).filter((e) => /to meet the Unknown beasts/.test(e.text));
  assert.equal(said.length, 1, said.map((e) => e.text).join(" | ")); assert.match(said[0].text, /^\S+ stands to meet/); assert.equal(said[0].kind, "meeting");
});

test("a hail: hostile is a fight, friendly lets the party be, between leaves run or stand", async () => {
  for (const [dice, outcome] of [[[1, 1], "attacked"], [[6, 6], "friendly"], [[3, 4], "wary"]]) {
    const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
    await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 7, y: 1 } });
    g.setDice(2); await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
    g.setDice(4, 4, 4); await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
    g.setDice(...dice); const r = await g.call("bob", { op: "delveParley", id: brom });
    assert.equal(r.ok, true, r.error); assert.equal(r.outcome, outcome, r.text);
    if (outcome === "attacked") assert.ok(r.fid && g.store.docs.get("oddCampaigns/c1").live);
    if (outcome === "friendly") { assert.equal(r.delve.parties[0].meeting, null); const on = await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } }); assert.equal(on.delve.parties[0].meeting, null, "they stay friendly"); }
    if (outcome === "wary") { assert.match((await g.call("bob", { op: "delveParley", id: brom })).error, /hailed/); assert.ok((await g.call("bob", { op: "delveStand", id: brom })).fid); }
  }
});

test("a trap springs on a 1 or 2 and stops the walk; a search finds a secret door on a 1 or 2", async () => {
  const lvl = LEVEL(); lvl.cells[0] = "#####s######"; lvl.cells[0] = "############"; lvl.cells[2] = "#rr#.s###rr#";
  const g = await game({ level: lvl }); const brom = await g.make("bob", "Brom"); await down(g, brom);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 2 } });
  g.setDice(2); const t = await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 3 } });
  assert.match(t.events[0], /A trap springs: Pit/); assert.deepEqual(t.delve.sprung.map((s) => [s.x, s.y]), [[4, 3]]);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 2 } });
  assert.match((await g.call("bob", { op: "delveSearch", id: brom })).error, /whole turn/);
  g.setDice(3); await g.call("bob", { op: "delveEnd", id: brom });
  assert.equal((await g.call("bob", { op: "delve" })).delve.cells[2][5], " ", "unfound, it is not on the map");
  g.setDice(2, 3); const s = await g.call("bob", { op: "delveSearch", id: brom });
  assert.match(s.events[0], /secret door, to the east/); assert.equal(s.delve.cells[2][5], "s"); assert.equal(s.delve.parties[0].turn, 3);
  assert.equal((await g.call("bob", { op: "delveMove", id: brom, to: { x: 5, y: 2 } })).ok, true);
});

test("evading: the trail run back, corners diced, and a doubled rest after", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 4 } });
  g.setDice(6, 1, 1, 4, 5, 5); await g.call("bob", { op: "delveEnd", id: brom });
  g.setDice(5); // past the corner: they give up
  const e = await g.call("bob", { op: "delveEvade", id: brom });
  assert.equal(e.outcome, "escaped", JSON.stringify(e.log)); assert.deepEqual(e.delve.parties[0].at, { x: 1, y: 1 }); assert.equal(e.delve.parties[0].meeting, null);
  assert.equal(g.ch(brom).under.fled, true);
  // caught: surprised within 20 feet
  const h = await game(); const leal = await h.make("bob", "Leal"); await down(h, leal);
  h.store.docs.set(h.p.character(leal), { ...h.ch(leal), encounter: { underground: true, lid: "fosscraig-1", kind: "Goblins", monsterKey: "goblin", number: 4, feet: 20, surprise: "party", monsterMove: 6 } });
  const c = await h.call("bob", { op: "delveEvade", id: leal });
  assert.equal(c.outcome, "caught"); assert.equal(c.delve.parties[0].meeting.outcome, "caught");
});

test("splitting underground, and climbing out", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"), wyn = await g.make("ann", "Wyn"); await down(g, brom, wyn);
  const s = await g.call("ann", { op: "delveParty", ids: [wyn] });
  assert.equal(s.ok, true, s.error); assert.equal(s.delve.parties.length, 2);
  await g.call("ann", { op: "delveMove", id: wyn, to: { x: 3, y: 1 } });
  assert.equal(g.ch(brom).under.x, 1, "Brom stays");
  assert.match((await g.call("ann", { op: "delveLeave", id: wyn })).error, /isn't on the stairs/);
  const out = await g.call("bob", { op: "delveLeave", id: brom });
  assert.equal(out.left, true); assert.equal(g.ch(brom).under, null); assert.equal(g.ch(brom).doing, "road"); assert.equal(g.ch(brom).where, "Fosscraig");
  const map = await g.call("bob", { op: "map" });
  assert.equal(map.parties.some((pt) => pt.members.some((m) => m.id === brom)), true, "back on the kingdom map");
});

test("a dungeon expedition is a week, charged on going down, and covers every descent until an inn rest (v1.565.00)", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom");
  const d = await down(g, brom);
  assert.equal(g.ch(brom).day, 8, "day 1 and a week"); assert.equal(g.ch(brom).expedition, true); assert.equal(d.delve.parties[0].day, 8);
  const told = () => [...g.store.docs.entries()].filter(([k]) => k.startsWith("oddCampaigns/c1/chat/referee/")).map(([, v]) => v.text).filter((t) => /went down the stairs/.test(t));
  assert.match(told()[0], /The expedition takes a week: it is day 8\./);
  assert.equal((await g.call("bob", { op: "delveLeave", id: brom })).ok, true); assert.equal(g.ch(brom).day, 8);
  await down(g, brom);
  assert.equal(g.ch(brom).day, 8, "the same expedition: no second week"); assert.ok(told().some((t) => !/takes a week/.test(t)));
  await g.call("bob", { op: "delveLeave", id: brom });
  assert.deepEqual(g.ch(brom).returnsLog.map(x=>[x.descent,x.value,x.treasureXp]),[[2,0,0],[1,0,0]]);
  // a night at the inn in Langstead ends the expedition
  const home = rules.westmark.PLACES.Langstead, at = rules.westmark.PLACES.Fosscraig;
  g.store.docs.set(g.p.character(brom), { ...g.ch(brom), hex: { q: home.q, r: home.r }, where: "Langstead", doing: "town" });
  const r = await g.call("bob", { op: "rest", id: brom, days: 1 }); assert.equal(r.ok, true, r.error); assert.equal(r.day, 9); assert.ok(!g.ch(brom).expedition);
  g.store.docs.set(g.p.character(brom), { ...g.ch(brom), hex: { q: at.q, r: at.r }, where: "Fosscraig", doing: "road" });
  await down(g, brom); assert.equal(g.ch(brom).day, 16, "a new expedition, a new week");
  assert.equal(g.ch(brom).activeDescent.number,2);
  assert.equal(g.ch(brom).activeDescent.descent,1);
  assert.equal(g.ch(brom).returnsLog.length,2);
});

test("those who force a door get nothing from surprise; what is behind it can still be surprised (v1.567.00)", async () => {
  const go = async (names, dice) => {
    const g = await game(); const ids = []; for (const n of names) ids.push(await g.make("bob", n)); await down(g, ...ids);
    await g.call("bob", { op: "delveMove", id: ids[0], to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: ids[0], to: { x: 7, y: 1 } });
    g.setDice(2, 2, 2); const yes = await g.call("bob", { op: "delveDoor", id: ids[0], at: { x: 8, y: 1 }, act: "force" });
    assert.equal(yes.open, true, yes.error);
    g.setDice(...dice); const into = await g.call("bob", { op: "delveMove", id: ids[0], to: { x: 10, y: 2 } });
    assert.equal(into.ok, true, into.error); return { m: into.delve.parties[0].meeting, ids };
  };
  const alone = await go(["Brom"], [4, 4, 1]);
  assert.equal(alone.m.surprise, null, "he was at the door: their surprise is no use to him"); assert.deepEqual(alone.m.forcers, alone.ids);
  assert.equal((await go(["Brom"], [4, 1, 4])).m.surprise, "party", "those at the door can still be caught off guard");
  const four = await go(["Brom", "Leal", "Aeld", "Wyn"], [4, 4, 1]); // small room, 1d4 goblins, then both surprise dice
  assert.equal(four.m.number,4);
  assert.equal(four.m.surprise, "monsters", "coming through a door they can be surprised, and the fourth man gains by it"); assert.deepEqual(four.m.forcers, four.ids.slice(0, 3));
});

test("the marching order: the leader's player sets it, the view lists the party by rank, the front rank forces the door (v1.568.00)", async () => {
  const g = await game(); const ids = []; for (const n of ["Brom", "Leal", "Aeld", "Wyn"]) ids.push(await g.make("bob", n)); await down(g, ...ids);
  const [brom, leal, aeld, wyn] = ids;
  let v = (await g.call("bob", { op: "delve" })).delve.parties[0];
  assert.deepEqual(v.members.map((m) => [m.name, m.rank]), [["Brom", 0], ["Leal", 0], ["Aeld", 0], ["Wyn", 1]]); assert.equal(v.leader, brom);
  assert.match((await g.call("ann", { op: "delveMarch", id: brom, order: [wyn] })).error, /leader/);
  const r = await g.call("bob", { op: "delveMarch", id: brom, order: [wyn, aeld] }); assert.equal(r.ok, true, r.error);
  assert.deepEqual(r.order, [wyn, aeld, brom, leal], "those not named keep their order behind");
  v = r.delve.parties[0];
  assert.deepEqual(v.members.map((m) => [m.name, m.rank]), [["Wyn", 0], ["Aeld", 0], ["Brom", 0], ["Leal", 1]]); assert.equal(v.leader, brom, "the leader need not walk in front");
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 7, y: 1 } });
  assert.deepEqual((await g.call("bob", { op: "delve" })).delve.parties[0].trail.slice(-2), [[6, 1], [7, 1]], "the last squares walked: the column trails back along them");
  g.setDice(5, 5, 5); const no = await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
  assert.match(no.text, /holds \(Wyn 5, Aeld 5, Brom 5\)/, "the front rank is at the door, not Leal");
});

test("hired men stand in the dungeon fight as normal men, and the dead come off the roll (v1.575.00)", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom", { troops: { men: { lightFoot: 2, archer: 1 }, paidTo: 40 } }), ann = await g.make("ann", "Ansel"); await down(g, brom, ann);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 7, y: 1 } });
  g.setDice(2); await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
  g.setDice(4, 4, 4); await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
  const s = await g.call("bob", { op: "delveStand", id: brom });
  assert.equal(s.ok, true, s.error);
  const p = fightPaths("c1", s.fid), st = rules.fightStore.fromStored(g.store.docs.get(p.state));
  const men = st.figures.filter((f) => f.hiredBy);
  assert.deepEqual(men.map((f) => f.name), ["Light Footman 1", "Light Footman 2", "Archer 1"]);
  assert.ok(men.every((f) => f.side === "A" && f.kind === "pc" && f.cls === "man" && f.hiredBy === brom && !f.charId && st.control[f.id] === "bob"), "Brom's player moves them");
  assert.ok(men.filter((f) => f.placed).every((f) => f.hp >= 1 && f.hp <= 6), "one hit die each, rolled as the fight opens");
  assert.equal(men[0].ac, 6); assert.equal(men[0].weaponId, "spear"); assert.equal(men[2].missile, "shortbow");
  assert.equal(rules.melee.combatProfile(men[0]).fcLabel, "Man"); assert.equal(rules.melee.combatProfile(st.figures.find((f) => f.charId === brom)).bonus, 1, "a Veteran is Man +1; a soldier is not");
  const act = (uid, action) => g.fights.act({ uid, data: { cid: "c1", fid: s.fid, rev: g.store.docs.get(p.fight).rev, rules: rules.fightStore.RULES_VERSION, action } });
  const raw = g.store.docs.get(p.state), fell = new Set([men[0].id, men[2].id]);
  g.store.docs.set(p.state, { ...raw, phase: "over", winner: "A", figures: raw.figures.map((f) => (f.side === "B" || fell.has(f.id) ? { ...f, hp: 0 } : f)) });
  const out = await act("bob", { type: "settle" });
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(g.ch(brom).troops, { men: { lightFoot: 1 }, paidTo: 40 }, "a Light Footman and the Archer fell");
  assert.equal(g.ch(ann).troops ?? null, null);
  const said = [...g.store.docs.entries()].filter(([k]) => k.startsWith("oddCampaigns/c1/chat/bob/")).map(([, v]) => v.text).join(" ");
  assert.match(said, /Brom: hp \d+\/\d+(, \+\d+ xp)?, 2 of his men-at-arms slain/);
});

test("a man met by his title fights as a character of his class and level; Magic-Users fight with daggers (v1.581.00)", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"); await down(g, brom);
  g.setDice(6, 1, 1, 4, 5, 5); await g.call("bob", { op: "delveEnd", id: brom });
  const path = g.p.character(brom), old = g.store.docs.get(path);
  assert.ok(old.encounter, "a wandering monster came");
  g.store.docs.set(path, { ...old, encounter: { ...old.encounter, kind: "Swashbucklers", monsterKey: null, number: 1, choice: null, outcome: null } });
  g.setDice(); const s = await g.call("bob", { op: "delveStand", id: brom });
  assert.equal(s.ok, true, s.error); assert.ok(s.fid, s.text);
  const fp = fightPaths("c1", s.fid), st = rules.fightStore.fromStored(g.store.docs.get(fp.state));
  const foes = st.figures.filter((f) => f.side === "B");
  assert.equal(foes.length, 1);
  const sw = foes[0];
  assert.deepEqual([sw.kind, sw.cls, sw.level, sw.name, sw.charId, sw.npc, sw.weaponId, sw.placed], ["pc", "fighter", 5, "Swashbuckler", null, true, "sword", true]);
  assert.equal(sw.ac, 2, "plate and shield"); assert.ok(sw.hp >= 5 && sw.hp === sw.maxHp, "five hit dice rolled");
  assert.deepEqual(sw.magic, ["armour", "shield", "sword"], "the test's dice are low: 5% a level for each kind");
  assert.equal(st.control[sw.id], "game", "the game runs him");
  const told = [...g.store.docs.entries()].filter(([k]) => k.startsWith("oddCampaigns/c1/chat/referee/")).map(([, v]) => v).filter((e) => /has magic/.test(e.text));
  assert.equal(told.length, 1); assert.match(told[0].text, /Swashbuckler \(Fighting-Man 5\) has magic: armour, shield, sword/);
  assert.equal([...g.store.docs.keys()].some((k) => k.startsWith("oddCampaigns/c1/chat/bob/") && /has magic/.test(g.store.docs.get(k).text)), false, "the players aren't told");
  // the game plays him: a round runs without a referee
  const act = (uid, action) => g.fights.act({ uid, data: { cid: "c1", fid: s.fid, rev: g.store.docs.get(fp.fight).rev, rules: rules.fightStore.RULES_VERSION, action } });
  const pc = st.figures.find((f) => f.side === "A");
  const rd = await act("bob", { type: "ready", ids: [pc.id] });
  assert.ok(rd.ok || /ready|step|turn|elect/i.test(rd.error ?? ""), rd.error);
  // beaten, he is worth a monster of his level
  const raw = g.store.docs.get(fp.state); g.store.docs.set(fp.state, { ...raw, phase: "over", winner: "A", figures: raw.figures.map((f) => (f.side === "B" ? { ...f, hp: 0 } : f.side === "A" ? { ...f, hp: Math.max(1, f.hp ?? 1) } : f)) });
  const before = g.ch(brom).xp ?? 0, out = await act("bob", { type: "settle" });
  assert.equal(out.ok, true, out.error); assert.ok((g.ch(brom).xp ?? 0) > before, "experience for a 5th-level man");
  // Evil Priests fight (a cleric); Conjurers use their class kit
  for (const [kind, want] of [["Evil Priests", "cleric"], ["Conjurers", "magic-user"]]) {
    const h = await game(); const b = await h.make("bob", "Brom"); await down(h, b);
    h.setDice(6, 1, 1, 4, 5, 5); await h.call("bob", { op: "delveEnd", id: b });
    const pb = h.p.character(b); h.store.docs.set(pb, { ...h.store.docs.get(pb), encounter: { ...h.store.docs.get(pb).encounter, kind, monsterKey: null, number: 1, choice: null, outcome: null } });
    h.setDice(); const r = await h.call("bob", { op: "delveStand", id: b });
    assert.ok(r.fid,r.text);
    const f=rules.fightStore.fromStored(h.store.docs.get(fightPaths("c1",r.fid).state)).figures.find(x=>x.side==="B");
    assert.deepEqual([f.cls,f.level,f.alignment,f.weaponId],want==="cleric" ? [want,4,"chaos","mace"] : [want,3,"neutral","dagger"]);
  }
});

// Treasure recovery uses the same service and transaction fixture as movement and fights.
const treasure = () => ({gp:100,sp:200,gems:[50],jewelry:[300],magic:[
  {kind:"potion",name:"Potion of Healing",unidName:"a potion",weight:30,identified:false}
]});
async function recoveryGame(opts={}) {
  const level = LEVEL();
  level.stock.R1.treasure=opts.t ?? treasure();
  if (opts.guarded) level.stock.R1.monster=level.stock.R2.monster;
  const g=await game({level}), id=await g.make("bob","Brom",opts.ch ?? {});
  const ids=[id];
  if (opts.companion) ids.push(await g.make("ann","Ada",opts.companion));
  const entry=await down(g,...ids);
  const act=(op,data={},uid="bob")=>g.call(uid,{op,id,...data});
  const search=()=>act("delveSearch");
  const take=(extra={},uid="bob")=>act("delveTake",{room:"R1",revision:1,...extra},uid);
  return {...g,id,ids,entry,act,search,take};
}

test("a hidden cache must be searched, guarded rooms require clearance",async()=>{
  const g=await recoveryGame({guarded:true});
  assert.ok(!g.entry.delve.parties[0].stock);
  assert.ok(!(await g.search()).delve.parties[0].stock);
  assert.equal((await g.take({gp:1})).ok,false);
  g.store.docs.get(delvePath("c1","fosscraig-1")).cleared.R1=true;
  const v=(await g.search()).delve.parties[0];
  assert.equal(v.stock.coins.gp,100);
  assert.equal(v.stock.items[2].name,"a potion");
  assert.ok(!JSON.stringify(v).includes("Potion of Healing"));
  assert.ok(!(await g.act("delve",{},"ann")).delve.parties[0].stock);
  assert.equal((await g.take({gp:1},"ann")).code,"forbidden");
});

test("partial pickup consumes time, survives reload and cannot be replayed",async()=>{
  const g=await recoveryGame({ch:{xp:1999}});
  const start=g.ch(g.id), load=rules.roster.sheetFor(start).load;
  await g.search();
  const r=await g.take({gp:32,sp:20,items:[0,2]});
  assert.ok(r.ok,r.error);
  assert.equal(r.delve.parties[0].turn,3);
  assert.equal(g.ch(g.id).xp,1999);
  assert.deepEqual(g.ch(g.id).coins,start.coins);
  assert.equal(rules.roster.sheetFor(g.ch(g.id)).load,load+83);
  assert.equal((await g.take({gp:32})).code,"stale");
  const left=(await g.act("delve")).delve.parties[0].stock;
  assert.equal(left.coins.gp,68);
  assert.equal(left.items[0].valueGp,300);
  assert.equal(left.items.length,1);
  g.setDice(4);
  const out=await g.act("delveLeave"), c=g.ch(g.id);
  assert.equal(out.awards[0].gained,84);
  assert.equal(c.returnsLog[0].treasureXp,84);
  assert.equal(c.returnsLog[0].gp,32);
  assert.equal(c.returnsLog[0].sp,20);
  assert.equal(c.returnsLog[0].level,2);
  assert.equal(c.level,2);
  assert.equal(c.hp,start.hp+3);
  assert.equal(c.coins.gp,start.coins.gp+32);
  assert.equal(c.coins.sp,20);
  assert.equal(rules.roster.sheetFor(c).load,load+83);
  assert.equal(c.valuables.length,2);
  assert.ok(!JSON.stringify(c).includes("Potion of Healing"));
  assert.equal((await g.act("delveLeave")).ok,false);
  assert.equal(g.ch(g.id).xp,2083);
  assert.equal(g.ch(g.id).returnsLog.length,1);
  const back=await down(g,g.id);
  assert.deepEqual(back.delve.parties[0].stock,left);
  assert.ok((await g.take({revision:left.revision,gp:68,sp:180,items:[0]})).ok);
  assert.equal(g.store.docs.get(dungeonPath("c1","fosscraig-1")).stock.R1.treasure,null);
  assert.equal((await g.act("delveLeave")).awards[0].gained,193);
  assert.deepEqual(g.ch(g.id).returnsLog.map(x=>[x.number,x.descent,x.treasureXp]),[[1,2,193],[1,1,84]]);
  assert.ok(!(await down(g,g.id)).delve.parties[0].stock);
});

test("an overloaded or invalid request leaves the stock, turn and packs untouched",async()=>{
  const g=await recoveryGame({ch:{coins:{gp:2860}}});
  await g.search();
  for (const req of [{gp:11},{gp:-1},{gp:0.1},{gp:101},{sp:201},{items:[0,0]},{items:[7]},{carrier:"absent",gp:2},{}]) {
    const r=await g.take(req);
    assert.equal(r.ok,false,JSON.stringify(req));
  }
  assert.equal(g.ch(g.id).under.turn,2);
  assert.equal(g.ch(g.id).haul,undefined);
  assert.ok((await g.take({gp:10})).ok);
  assert.equal(rules.roster.sheetFor(g.ch(g.id)).load,3000);
});

test("carrier choice affects load, XP follows the exiting party with retainer half shares",async()=>{
  const g=await recoveryGame({companion:{retainer:{of:"ch1"}}});
  await g.search();
  assert.ok((await g.take({gp:90,carrier:g.ids[1]})).ok);
  assert.equal(g.ch(g.id).haul,undefined);
  assert.equal(g.ch(g.ids[1]).haul[0].coins.gp,90);
  const out=await g.act("delveLeave");
  assert.deepEqual(out.awards.map(a=>a.gained).sort((a,b)=>a-b),[30,60]);
});

test("load split, party separation and two independent exits settle only what each carries",async()=>{
  const g=await recoveryGame({companion:{}});
  await g.search();
  assert.ok((await g.take({gp:100})).ok);
  for (const id of g.ids) assert.equal(g.ch(id).haul[0].coins.gp,50);
  const split=await g.act("delveParty",{ids:[g.ids[1]]},"ann");
  assert.ok(split.ok,split.error);
  assert.equal((await g.act("delveLeave")).awards[0].gained,50);
  assert.equal(g.ch(g.ids[1]).xp,0);
  assert.equal((await g.act("delveLeave",{id:g.ids[1]},"ann")).awards[0].gained,50);
});

test("wandering encounter after loading interrupts departure, not the transfer",async()=>{
  const g=await recoveryGame();
  await g.search(); g.setDice(6,1,1,3,3,3,3);
  const r=await g.take({gp:20});
  assert.equal(r.wandering,true);
  assert.equal(g.ch(g.id).haul[0].coins.gp,20);
  assert.equal((await g.act("delveLeave")).ok,false);
  assert.equal(g.ch(g.id).xp,0);
});

test("referee revelation and resale never create another XP award",async()=>{
  const g=await recoveryGame();
  await g.search(); await g.take({items:[0,2]}); await g.act("delveLeave");
  const c=g.ch(g.id), [gem,magic]=c.valuables.sort((a,b)=>a.kind.localeCompare(b.kind));
  assert.equal(c.xp,50);
  assert.equal((await g.act("delveIdentify",{item:magic.id})).code,"forbidden");
  const r=await g.act("delveIdentify",{item:magic.id},"kurt");
  assert.ok(r.ok,r.error);
  assert.equal(r.character.valuables.find(i=>i.kind==="magic").name,"Potion of Healing");
  g.store.docs.set(g.p.character(g.id),{...g.ch(g.id),hex:{q:0,r:0},where:"Langstead",doing:"town"});
  const sell=()=>g.act("shop",{valuable:gem.id});
  assert.ok((await sell()).ok);
  assert.equal((await sell()).ok,false);
  assert.equal(g.ch(g.id).coins.gp,c.coins.gp+50);
  assert.equal(g.ch(g.id).xp,50);
});

test("high value treasure respects the one-level ceiling over repeat descents",async()=>{
  const g=await recoveryGame({t:{gp:0,sp:0,gems:[5000,5000],magic:[],jewelry:[]}});
  await g.search(); await g.take({items:[0]}); await g.act("delveLeave");
  assert.equal(g.ch(g.id).level,2);
  assert.equal(g.ch(g.id).xp,3999);
  const back=await down(g,g.id);
  await g.take({items:[0],revision:back.delve.parties[0].stock.revision});
  const out=await g.act("delveLeave");
  assert.equal(out.awards[0].gained,0);
  assert.ok(out.awards[0].limited);
  assert.equal(g.ch(g.id).level,2);
});

test("the market deposits large jewellery proceeds in the local strongbox once",async()=>{
  const g=await recoveryGame({t:{gp:0,sp:0,jewelry:[6000],gems:[],magic:[]}});
  await g.search(); await g.take({items:[0]}); await g.act("delveLeave");
  const c=g.ch(g.id);
  g.store.docs.set(g.p.character(g.id),{...c,hex:{q:0,r:0},where:"Langstead",doing:"town"});
  const sell=()=>g.act("shop",{valuable:c.valuables[0].id});
  const r=await sell();
  assert.ok(r.ok,r.error);
  assert.equal(g.ch(g.id).strongbox.Langstead.gp,6000);
  assert.equal(g.ch(g.id).coins.gp,c.coins.gp);
  assert.equal((await sell()).ok,false);
});

test("prime bonus and opposition apply once and the staircase forecast matches the award",async()=>{
  const g=await recoveryGame({ch:{level:2,xp:2000,abilities:{str:16,dex:12,int:12,wis:12,cha:12,con:12}}});
  await g.search();
  const r=await g.take({gp:100});
  assert.equal(r.delve.parties[0].carriers[0].projected.gained,55);
  assert.equal((await g.act("delveLeave")).awards[0].gained,55);
});

test("guarded room treasure is credited only after the return to the stairs",async()=>{
  const level=LEVEL(); level.stock.R2.treasure=treasure();
  const g=await game({level}), id=await g.make("bob","Brom");
  await down(g,id);
  const act=(op,extra={})=>g.call("bob",{op,id,...extra});
  const step=async (x,y=1)=>{
    const r=await act("delveMove",{to:{x,y}});
    assert.ok(r.ok,r.error);
  };
  await step(4); await step(7);
  g.setDice(2); await act("delveDoor",{act:"force",at:{x:8,y:1}});
  g.setDice(4,4,4); await step(10,2);
  assert.equal((await act("delveSearch")).ok,false);
  const {fid}=await act("delveStand"), path=fightPaths("c1",fid);
  const state=g.store.docs.get(path.state);
  for (const f of state.figures) if(f.side==="B") f.hp=0;
  Object.assign(state,{phase:"over",winner:"A"});
  const result=await g.fights.act({uid:"bob",data:{cid:"c1",fid,rev:g.store.docs.get(path.fight).rev,rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  assert.ok(result.ok,result.error);
  const before=g.ch(id).xp;
  await act("delveEnd");
  const s=await act("delveSearch");
  assert.equal(s.delve.parties[0].stock.room,"R2");
  const pickup=await act("delveTake",{room:"R2",revision:s.delve.parties[0].stock.revision,gp:100});
  assert.ok(pickup.ok,pickup.error);
  assert.equal(g.ch(id).xp,before);
  g.setDice(2,2,2,2);
  await act("delveDoor",{act:"force",at:{x:8,y:1}});
  await step(1);
  const exit=await act("delveLeave");
  assert.ok(exit.ok,exit.error);
  assert.equal(g.ch(id).xp,before+100);
});

test("a loaded pack slows a fight figure, and selling between visits does not renew the XP cap",async()=>{
  const g=await recoveryGame({t:{gp:750,sp:0,gems:[4000],jewelry:[],magic:[]}});
  await g.search();
  const r=await g.take({gp:750,items:[0]});
  const c=g.ch(g.id), fig=rules.roster.toFigure(c,{id:1});
  assert.equal(fig.cargoWeight,751);
  assert.equal(rules.movement.moveInches(fig),rules.roster.sheetFor(c).move);
  assert.equal(r.delve.parties[0].rate,9);
  assert.equal(r.delve.parties[0].carriers[0].projected.gained,3999);
  await g.act("delveLeave");
  const back=g.ch(g.id);
  g.store.docs.set(g.p.character(g.id),{...back,hex:{q:0,r:0},where:"Langstead",doing:"town"});
  assert.ok((await g.act("shop",{valuable:back.valuables[0].id})).ok);
  assert.equal(g.ch(g.id).expeditionLevel,1);
  assert.equal(rules.recovery.forecast(g.ch(g.id),100,back.hp).gained,0);
  assert.ok((await g.act("rest",{days:1})).ok);
  assert.equal(rules.recovery.forecast(g.ch(g.id),100,back.hp).gained,100);
});

test("a room revision cannot be used at a distance or after a party member dies",async()=>{
  const g=await recoveryGame({companion:{}});
  await g.search();
  await g.act("delveMove",{to:{x:4,y:1}});
  await g.act("delveEnd");
  assert.equal((await g.take({gp:1})).ok,false);
  await g.act("delveMove",{to:{x:1,y:1}});
  await g.act("delveEnd");
  const companion=g.ids[1];
  g.store.docs.set(g.p.character(companion),{...g.ch(companion),hp:0,doing:"dead"});
  assert.equal((await g.take({gp:1,carrier:companion})).ok,false);
  assert.ok((await g.take({gp:10})).ok);
  assert.equal((await g.act("delveLeave")).awards[0].gained,10);
  assert.equal(g.ch(companion).xp,0);
});

test("a route is bound to the previewed path, position, order and turn", async()=>{
  const {snapshot,boardFor,routeOn}=await import("../../exploration-ui.mjs");
  const g=await game(),id=await g.make("bob","Brom");
  const v=(await down(g,id)).delve, pt=v.parties[0],to={x:4,y:1};
  const cmd={op:"delveMove",id,to,expected:snapshot(pt),route:routeOn(boardFor(v),pt,to).path};
  assert.equal((await g.call("bob",{...cmd,route:[]})).code,"stale");
  assert.equal((await g.call("bob",{...cmd,expected:{...cmd.expected,order:[]}})).code,"stale");
  const move=await g.call("bob",cmd);
  assert.equal(move.ok,true,move.error);
  assert.equal(move.delve.parties[0].spent,30);
  assert.equal((await g.call("bob",cmd)).code,"stale");
  const end={op:"delveEnd",id,expected:snapshot(move.delve.parties[0])};
  g.setDice(3);
  assert.ok((await g.call("bob",end)).ok);
  assert.equal((await g.call("bob",end)).code,"stale");
});

test("rest blocks door actions, and a reordered front rank enters combat under its own player",async()=>{
  const g=await game(),id=await g.make("bob","Brom"),wyn=await g.make("ann","Wyn");
  await down(g,id,wyn);
  const act=(op,data={})=>g.call("bob",{op,id,...data});
  const pt=(await act("delveMarch",{order:[wyn,id]})).delve.parties[0];
  assert.equal(pt.members[0].id,wyn); assert.equal(pt.leader,id);
  for (const x of [4,7]) assert.ok((await act("delveMove",{to:{x,y:1}})).ok);
  for(let i=0;i<5;i++){g.setDice(3);await act("delveEnd");}
  const at={x:8,y:1};
  for(const choice of ["listen","force"]) assert.match((await act("delveDoor",{at,act:choice})).error,/must rest/);
  g.setDice(3);assert.ok((await act("delveRest")).ok);
  g.setDice(2);assert.ok((await act("delveDoor",{at,act:"force"})).ok);
  g.setDice(4,4,4);await act("delveMove",{to:{x:10,y:2}});
  assert.match((await act("delveMarch",{order:[id,wyn]})).error,/encounter/);
  const s=await act("delveStand");
  assert.ok(s.fid,s.error);
  const st=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",s.fid).state));
  const pcs=st.figures.filter(f=>f.side==="A");
  assert.deepEqual(pcs.map(f=>f.charId),[wyn,id]);
  assert.deepEqual(pcs.map(f=>st.control[f.id]),["ann","bob"]);
});

test("a slain member stays recoverable without appearing on the map or slowing the party",async()=>{
  const g=await game(),ids=[];
  assert.ok((await g.call("kurt",{op:"companyLimit",limit:5})).ok);
  for (const name of ["Wag","Kef","Brod","Doran","Aren"]) ids.push(await g.make("bob",name));
  await down(g,...ids);
  const id=ids[0], doran=ids[3];
  const read=async()=> (await g.call("bob",{op:"delve"})).delve.parties[0];
  const before=await read();
  g.store.docs.set(g.p.character(doran),{...g.ch(doran),doing:"dead",hp:0,coins:{gp:2600,sp:0}});
  const pt=await read();
  assert.deepEqual(pt.members.map(m=>m.name),["Wag","Kef","Brod","Aren"]);
  assert.equal(pt.feet,before.feet);
  const {columnsSvg}=await import("../../dungeon-map.mjs");
  const svg=columnsSvg([pt]);
  assert.equal(svg.match(/<circle /g).length,4);
  assert.doesNotMatch(svg,/Doran/);
  const packs=await g.call("bob",{op:"fallen",id});
  assert.equal(packs.bodies[0].id,doran);
});

test("O8: wary dungeon passage preserves dice and cannot take unaffordable gold",async()=>{
  const g=await game(),id=await g.make("bob","Brom");
  await down(g,id);
  const path=g.p.character(id);
  const enc={underground:true,lid:"fosscraig-1",kind:"Goblins",monsterKey:"goblin",number:2,feet:30,surprise:null};
  g.store.docs.set(path,{...g.ch(id),coins:{gp:19},encounter:enc});
  g.setDice(4,4);
  const r=await g.call("bob",{op:"delveParley",id});
  assert.equal(r.outcome,"wary");
  const offer=r.delve.parties[0].meeting.terms;
  assert.equal(offer.gp,20);
  assert.equal((await g.call("bob",{op:"delveParley",id,offer})).ok,false);
  assert.equal(g.ch(id).coins.gp,19);
  g.store.docs.set(path,{...g.ch(id),coins:{gp:20}});
  const paid=await g.call("bob",{op:"delveParley",id,offer});
  assert.equal(paid.outcome,"friendly");
  assert.equal(g.ch(id).coins.gp,0);
  assert.deepEqual(g.ch(id).lastEncounter.reaction.dice,[4,4]);
  assert.equal(paid.delve.parties[0].meeting,null);
});

test("O8: the pursuit leash is over 90 feet, and a pursuer can catch before a corner",async()=>{
  const {chase}=await import("../meeting.mjs");
  const at={x:4,y:1},path=[{x:3,y:1},{x:2,y:1},{x:1,y:1}];
  const run=(feet,speed,route=path)=>chase(route,at,{feet,monsterMove:speed},12,rules.delve,rules.underworld,LEVEL(),()=>assert.fail("unexpected obstacle roll"));
  assert.equal(run(80,6,path.slice(0,2)).caught,true);
  assert.equal(run(80,6).caught,false);
  const caught=run(10,24,[path[0],{x:3,y:2}]);
  assert.equal(caught.caught,true);
  assert.deepEqual(caught.end,path[0]);
});

import {snapshot} from "../../exploration-ui.mjs";
import {battlePack} from "../aftermath.mjs";

test("torch bundles retain weight and units through combat, expire and cannot be double spent",async()=>{
  const g=await game(), id=await g.make("bob","Brom",{items:[{key:"torches",qty:2}]});
  const before=(await down(g,id)).delve.parties[0];
  const req={op:"delveLight",id,source:"torch",expected:snapshot(before)};
  const lit=await g.call("bob",req);
  assert.ok(lit.ok,lit.error);
  const pack=lit.delve.parties[0].members[0].pack;
  assert.equal(pack.torches,11);
  assert.equal(pack.load,before.members[0].pack.load-5);
  assert.equal((await g.call("bob",req)).code,"stale");
  const ch=g.ch(id), fig=rules.roster.toFigure(ch,{id:1});
  const recovered=battlePack(rules,ch,{...fig,invSet:true},"f1");
  assert.equal(recovered.items.filter(i=>i.key==="torches").reduce((s,i)=>s+i.qty*(i.units??6),0),11);
  for(const op of ["delveSearch","delveEnd","delveRest","delveEnd","delveEnd","delveEnd"]){
    const r=await g.call("bob",{op,id});
    assert.ok(r.ok,r.error);
  }
  assert.equal(g.ch(id).delveLight,null);
  assert.equal((await g.call("bob",req)).code,"stale");
  assert.deepEqual(g.ch(id).items,ch.items);
});

test("a follower controls their lantern, oil requires a lantern, surfacing ends the light",async()=>{
  const g=await game(), id=await g.make("bob","Brom",{items:[{key:"oil",qty:1}]});
  const other=await g.make("ann","Ada",{items:[{key:"lantern",qty:1},{key:"oil",qty:2}]});
  const pt=(await down(g,id,other)).delve.parties[0];
  const req={op:"delveLight",source:"lantern",expected:snapshot(pt)};
  assert.equal((await g.call("bob",{...req,id})).code,"bad-request");
  assert.equal((await g.call("bob",{...req,id:other})).code,"forbidden");
  const r=await g.call("ann",{...req,id:other});
  assert.ok(r.ok,r.error);
  assert.equal(g.ch(other).delveLight.remaining,24);
  assert.equal(g.ch(other).items.find(i=>i.key==="oil").qty,1);
  assert.ok((await g.call("bob",{op:"delveLeave",id})).ok);
  assert.equal(g.ch(other).delveLight,null);
});

test("O13 underground splits respect ownership and current position",async()=>{
  const g=await game(), b=await g.make("bob","Brom"), a=await g.make("ann","Wyn");
  const start=await down(g,b,a);
  const old=start.delve.parties[0].membership;
  assert.equal((await g.call("ann",{op:"delveParty",ids:[b]})).code,"forbidden");
  const moved=await g.call("bob",{op:"delveMove",id:b,to:{x:3,y:1}});
  assert.equal((await g.call("ann",{op:"delveParty",ids:[a],groups:{[a]:old}})).code,"stale");
  const current=moved.delve.parties[0].membership;
  assert.ok((await g.call("ann",{op:"delveParty",ids:[a],groups:{[a]:current}})).ok);
  assert.equal(g.ch(a).party,a);
  assert.equal(g.ch(a).under.spent,g.ch(b).under.spent);
});

test("O14.1 surfacing preserves a spent march through camp and clears the exit on travel",async()=>{
  const g=await game(), id=await g.make("bob","Mug",{dayMoved:3});
  await down(g,id);
  const act=(op,data={})=>g.call("bob",{op,id,...data});
  assert.ok((await act("delveLeave")).ok);
  const outside=(await act("map")).parties.find(p=>p.id===id);
  assert.equal(g.ch(id).outsideDungeon,"Fosscraig");
  assert.equal(outside.outsideDungeon,"Fosscraig");
  assert.equal(outside.left,0);
  assert.equal((await act("move",{dir:"SW"})).ok,false);
  g.setDice(1,1);
  const camp=await act("camp");
  assert.ok(camp.ok && !camp.encounter);
  assert.equal(camp.parties[0].outsideDungeon,"Fosscraig");
  assert.equal(camp.parties[0].left,3);
  const move=await act("move",{path:[{q:1,r:-1}]});
  assert.ok(move.ok,move.error);
  assert.equal(move.parties[0].outsideDungeon,null);
});

test("O14.1 an expedition already outside Fosscraig before the update retains return guidance",async()=>{
  const g=await game(), id=await g.make("bob","Mug",{dayMoved:3,expedition:true});
  const map=await g.call("bob",{op:"map"});
  assert.equal(map.parties.find(p=>p.id===id).outsideDungeon,"Fosscraig");
});

test("Fosscraig stairs preserve Level 1 and return the whole party to its own stair",async()=>{
  const level=LEVEL();
  level.stairs.push({x:2,y:1,dir:"down"},{x:3,y:1,dir:"down"});
  level.notes.R1="Keep this note";
  const original=structuredClone(level),g=await game({level});
  const id=await g.make("bob","Brom"),other=await g.make("ann","Wyn");
  await down(g,id,other);
  const path=n=>dungeonPath("c1","fosscraig-"+n);
  const step={op:"delveStairs",id,dir:"down"};
  assert.equal((await g.call("bob",step)).ok,false);
  assert.ok((await g.call("bob",{op:"delveMove",id,to:{x:3,y:1}})).ok);
  const before=structuredClone(g.ch(id));
  assert.equal((await g.call("ann",step)).code,"forbidden");
  assert.equal((await g.call("bob",{...step,expected:{}})).code,"stale");
  assert.equal(g.store.docs.has(path(2)),false);
  const lower=await g.call("bob",step);
  assert.equal(lower.ok,true,lower.error);
  const map=structuredClone(g.store.docs.get(path(2)));
  assert.equal(map.level,2);
  assert.equal(map.status,"open");
  assert.deepEqual(g.store.docs.get(path(1)),original);
  assert.equal(g.ch(id).under.spent,before.under.spent+10);
  assert.equal(g.ch(id).day,before.day);
  assert.equal(g.ch(other).under.lid,lower.lid);
  assert.equal((await g.call("bob",step)).ok,false);
  const lid=lower.lid;
  const view=(await g.call("ann",{op:"delve",lid})).delve;
  assert.equal(view.parties[0].stairs,"up");
  assert.equal(view.full,false);
  assert.notDeepEqual(view.cells,map.cells);
  assert.equal((await g.call("bob",{op:"delveLeave",id,lid})).ok,false);
  const back=await g.call("bob",{...step,lid,dir:"up"});
  assert.equal(back.ok,true,back.error);
  assert.deepEqual(g.ch(id).under.trail,[[3,1]]);
  assert.equal(g.ch(other).under.lid,"fosscraig-1");
  assert.equal(g.ch(id).xp,before.xp);
  assert.equal((await g.call("bob",step)).ok,true);
  assert.deepEqual(g.store.docs.get(path(2)),map);
  assert.deepEqual(g.store.docs.get(path(1)),original);
});

test("a lower draft blocks descent and cannot be entered directly from the ruin",async()=>{
  const level=LEVEL();
  level.stairs.push({x:2,y:1,dir:"down"});
  const g=await game({level}),id=await g.make("bob","Brom"),lid="fosscraig-2";
  const made=await g.call("kurt",{op:"dungeonMake",lid,opts:{seed:93}});
  assert.equal(made.ok,true,made.error);
  await down(g,id);
  await g.call("bob",{op:"delveMove",id,to:{x:2,y:1}});
  const step={op:"delveStairs",id,dir:"down"};
  assert.match((await g.call("bob",step)).error,/not opened/);
  assert.equal(g.ch(id).under.lid,"fosscraig-1");
  await g.call("kurt",{op:"dungeonOpen",lid});
  const newcomer=await g.make("ann","Wyn");
  assert.equal((await g.call("ann",{op:"delveEnter",id:newcomer,lid})).ok,false);
  assert.equal((await g.call("bob",step)).ok,true);
  assert.equal(g.store.docs.get(dungeonPath("c1",lid)).seed,93);
});

test("six levels keep separate exploration and carry treasure, light and rest back up",async()=>{
  const g=await recoveryGame();
  await g.search();
  assert.ok((await g.take({gp:20})).ok);
  const ch=g.ch(g.id),path=n=>dungeonPath("c1","fosscraig-"+n);
  g.store.docs.set(g.p.character(g.id),{...ch,delveLight:{kind:"torch",remaining:3}});
  for(let n=1;n<=6;n++){
    if(n>1)g.store.docs.set(path(n),{...LEVEL(),id:"fosscraig-"+n,level:n,name:"Fosscraig · Level "+n});
    if(n<6)g.store.docs.get(path(n)).stairs.push({x:2,y:1,dir:"down"});
  }
  const original=structuredClone(g.store.docs.get(path(1)));
  const step=async(n,dir)=>{
    const r=await g.act("delveStairs",{lid:"fosscraig-"+n,dir});
    assert.ok(r.ok,r.error);
    assert.equal(g.ch(g.id).under.lid,"fosscraig-"+(n+(dir==="down"?1:-1)));
  };
  for(let n=1;n<6;n++){
    assert.ok((await g.act("delveMove",{lid:"fosscraig-"+n,to:{x:2,y:1}})).ok);
    await step(n,"down");
  }
  for(let n=6;n>1;n--){
    assert.ok(g.store.docs.has(delvePath("c1","fosscraig-"+n)));
    if(n<6)assert.ok((await g.act("delveMove",{lid:"fosscraig-"+n,to:{x:1,y:1}})).ok);
    await step(n,"up");
  }
  const back=g.ch(g.id);
  assert.deepEqual(back.under.returns,{});
  assert.equal(back.under.turn,ch.under.turn);
  assert.equal(back.under.sinceRest,ch.under.sinceRest);
  assert.equal(back.under.spent,190);
  assert.equal(back.delveLight.remaining,3);
  assert.deepEqual(back.haul,ch.haul);
  assert.equal(back.xp,ch.xp);
  assert.equal(back.day,ch.day);
  assert.deepEqual(g.store.docs.get(path(1)),original);
  assert.ok((await g.act("delveMove",{to:{x:1,y:1}})).ok);
  assert.ok((await g.act("delveLeave")).ok);
  assert.equal(g.ch(g.id).coins.gp,ch.coins.gp+20);
});

test("stairs cannot bypass rest, encounters or exhausted movement",async()=>{
  const level=LEVEL();
  level.stairs.push({x:2,y:1,dir:"down"});
  const g=await game({level}),id=await g.make("bob","Brom");
  await down(g,id);
  await g.call("bob",{op:"delveMove",id,to:{x:2,y:1}});
  const ch=g.ch(id);
  for(const patch of [{under:{...ch.under,sinceRest:5}},{under:{...ch.under,spent:240}},{encounter:{underground:true,kind:"Orcs"}}]){
    g.store.docs.set(g.p.character(id),{...ch,...patch});
    assert.equal((await g.call("bob",{op:"delveStairs",id,dir:"down"})).ok,false);
    assert.equal(g.store.docs.has(dungeonPath("c1","fosscraig-2")),false);
  }
});

test("Forgotten Barracks is connected without secret doors and seals unlock one persistent payroll",async()=>{
  const g=await game(),id=await g.make("bob","Brom"),lid="fosscraig-2";
  const draft=await g.call("kurt",{op:"dungeonMake",lid,opts:{barracks:true}});
  assert.equal(draft.level.rooms.length,45);
  assert.ok((await g.call("kurt",{op:"dungeonOpen",lid})).ok);
  const L=g.store.docs.get(dungeonPath("c1",lid));
  const seen=new Set(),todo=[rules.delve.entrance(L)];
  for(const {x,y} of todo){
    if(seen.has(x+","+y)||!["r",".","+"].includes(L.cells[y]?.[x]))continue;
    seen.add(x+","+y);
    todo.push({x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1});
  }
  for(const {x,y} of [...L.rooms,...L.stairs,...L.traps])assert.ok(seen.has(x+","+y));
  assert.equal(L.stairs.filter(s=>s.dir==="down").length,2);
  await down(g,id);
  const search=async n=>{
    const c=g.ch(id),{x,y}=L.rooms[n-1];
    g.store.docs.set(g.p.character(id),{...c,under:{...c.under,lid,x,y,sinceRest:0}});
    const r=await g.call("bob",{op:"delveSearch",lid,id});
    assert.ok(r.ok,r.error);
    return r.delve.parties[0];
  };
  assert.ok(!(await search(41)).stock);
  assert.deepEqual((await search(3)).barracks.found,["Bell"]);
  assert.deepEqual((await search(3)).barracks.found,["Bell"]);
  await search(31);
  assert.ok(!(await search(41)).stock);
  assert.equal((await search(16)).barracks.found.length,3);
  const chest=await search(41);
  assert.ok(chest.stock);
  assert.deepEqual((await search(41)).stock,chest.stock);
  assert.ok(!(await g.call("ann",{op:"delve",lid})).delve.parties[0].barracks);
});

for(const [n,theme,previous,count,landing,hidden] of [
  [3,"warrens","barracks",50,"Split Stair","Chief’s Hall"],
  [4,"ossuary","warrens",55,"Hushed Landing","Marble Yard"]
])test(`${theme} connects all ${count} rooms and returns to both upper stairs`,async()=>{
  const g=await game(), id=await g.make("bob","Brom"), lid="fosscraig-"+n, above="fosscraig-"+(n-1);
  await down(g,id);
  const {level}=await g.call("kurt",{op:"dungeonMake",lid:above,opts:{[previous]:true}});
  await g.call("kurt",{op:"dungeonOpen",lid:above});
  for(const {x,y} of level.stairs.filter(s=>s.dir==="down")){
    const c=g.ch(id);
    g.store.docs.set(g.p.character(id),{...c,under:{...c.under,lid:above,x,y}});
    const enter=await g.call("bob",{op:"delveStairs",lid:above,id,dir:"down"});
    assert.ok(enter.ok,enter.error);
    const view=(await g.call("bob",{op:"delve",lid})).delve;
    assert.equal(view.parties[0][theme].title,landing);
    assert.ok(!JSON.stringify(view).includes(hidden));
    assert.ok((await g.call("bob",{op:"delveStairs",lid,id,dir:"up"})).ok);
    assert.deepEqual([g.ch(id).under.x,g.ch(id).under.y],[x,y]);
  }
  const L=g.store.docs.get(dungeonPath("c1",lid));
  assert.equal(L.rooms.length,count);
  assert.equal(L.stairs.filter(s=>s.dir==="down").length,2);
  const seen=new Set(),todo=[rules.delve.entrance(L)];
  for(const {x,y} of todo){
    if(seen.has(x+","+y)||!["r",".","+"].includes(L.cells[y]?.[x]))continue;
    seen.add(x+","+y);
    todo.push({x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1});
  }
  for(const {x,y} of [...L.rooms,...L.stairs,...L.traps])assert.ok(seen.has(x+","+y),x+","+y);
});

test("Warrens drains persist, reveal both shortcuts and unlock one shared coffer",async()=>{
  const g=await game(), id=await g.make("bob","Brom"), lid="fosscraig-3";
  await down(g,id);
  const {level}=await g.call("kurt",{op:"dungeonMake",lid,opts:{warrens:true}});
  assert.ok((await g.call("kurt",{op:"dungeonOpen",lid})).ok);
  const search=async n=>{
    const c=g.ch(id),{x,y}=level.rooms[n-1];
    g.store.docs.set(g.p.character(id),{...c,under:{...c.under,lid,x,y,sinceRest:0}});
    const r=await g.call("bob",{op:"delveSearch",lid,id});
    assert.ok(r.ok,r.error);
    return r.delve.parties[0];
  };
  assert.ok(!(await search(45)).stock);
  assert.deepEqual((await search(29)).warrens.released,["East winch"]);
  assert.deepEqual((await search(29)).warrens.released,["East winch"]);
  assert.ok(!(await search(45)).stock);
  assert.equal((await search(12)).warrens.released.length,2);
  const saved=g.store.docs.get(delvePath("c1",lid));
  for(const [x,y] of [[15,20],[85,30]]){
    assert.ok(saved.found.includes(rules.delve.key(x,y)));
    assert.ok(rules.delve.isSeen(saved.seen,x,y));
  }
  const chest=await search(45);
  assert.ok(chest.stock);
  assert.deepEqual((await search(45)).stock,chest.stock);
  assert.ok(!(await g.call("ann",{op:"delve",lid})).delve.parties[0].warrens);
});

test("Ossuary bells restart after discord and preserve the unlocked reliquary",async()=>{
  const g=await game(),id=await g.make("bob","Brom"),lid="fosscraig-4";
  await down(g,id);
  const {level}=await g.call("kurt",{op:"dungeonMake",lid,opts:{ossuary:true}});
  assert.ok((await g.call("kurt",{op:"dungeonOpen",lid})).ok);
  const search=async n=>{
    const c=g.ch(id),{x,y}=level.rooms[n-1];
    g.store.docs.set(g.p.character(id),{...c,under:{...c.under,lid,x,y,sinceRest:0}});
    const r=await g.call("bob",{op:"delveSearch",lid,id});
    assert.ok(r.ok,r.error);
    return r.delve.parties[0];
  };
  assert.ok(!(await search(50)).stock);
  assert.deepEqual((await search(14)).ossuary.notes,["Oar"]);
  assert.deepEqual((await search(42)).ossuary.notes,[]);
  await search(14);
  assert.deepEqual((await search(20)).ossuary.notes,["Oar","Veil"]);
  assert.ok(!(await search(50)).stock);
  await search(42);
  assert.deepEqual((await search(14)).ossuary.notes,["Oar","Veil","Crown"]);
  const chest=await search(50);
  assert.ok(chest.stock);
  assert.deepEqual((await search(50)).stock,chest.stock);
  assert.ok(!(await g.call("ann",{op:"delve",lid})).delve.parties[0].ossuary);
});

test("one player retains combat control of four distinct adventurers", async()=>{
  const g=await game(),ids=[];
  for(const name of ["Brom","Ansel","Kef","Doran"])ids.push(await g.make("bob",name));
  await down(g,...ids);
  const act=(op,data={})=>g.call("bob",{op,id:ids[0],...data});
  for(const x of [4,7])await act("delveMove",{to:{x,y:1}});
  g.setDice(2);
  await act("delveDoor",{at:{x:8,y:1},act:"force"});
  g.setDice(4,4,4);
  await act("delveMove",{to:{x:10,y:2}});
  const r=await act("delveStand");
  assert.ok(r.ok,r.error);
  const p=fightPaths("c1",r.fid);
  const st=rules.fightStore.fromStored(g.store.docs.get(p.state));
  assert.deepEqual(g.store.docs.get(p.fight).players,["bob"]);
  for(const id of ids){
    const figure=st.figures.find(f=>f.charId===id);
    assert.ok(figure?.placed);
    assert.equal(st.control[figure.id],"bob");
  }
});

test("recovered coin follows retainer terms independently of XP and carrier",async()=>{
  for(const terms of ["wages","share"]){
    const g=await recoveryGame({companion:{retainer:{of:"ch1",terms}}});
    await g.search();
    assert.ok((await g.take({gp:90,carrier:g.ids[1]})).ok);
    const before=g.ids.map(id=>g.ch(id).coins.gp);
    const out=await g.act("delveLeave");
    assert.deepEqual(out.awards.map(a=>a.gained).sort((a,b)=>a-b),[30,60]);
    assert.deepEqual(g.ids.map((id,i)=>g.ch(id).coins.gp-before[i]),terms==="wages"?[90,0]:[60,30]);
    assert.equal(g.ch(g.ids[1]).shareIncome.gp,terms==="wages"?0:30);
  }
});
test("cancel dungeon combat releases the party without applying results", async () => {
  const g = await game(); const brom = await g.make("bob", "Brom"), ann = await g.make("ann", "Ansel"); await down(g, brom, ann);
  await g.call("bob", { op: "delveMove", id: brom, to: { x: 4, y: 1 } }); await g.call("bob", { op: "delveMove", id: brom, to: { x: 7, y: 1 } });
  g.setDice(2); await g.call("bob", { op: "delveDoor", id: brom, at: { x: 8, y: 1 }, act: "force" });
  g.setDice(4, 4, 4); await g.call("bob", { op: "delveMove", id: brom, to: { x: 10, y: 2 } });
  const s = await g.call("bob", { op: "delveStand", id: brom });
  assert.equal(s.ok, true, s.error); assert.ok(s.fid);
  assert.equal(g.store.docs.get("oddCampaigns/c1").live.fid, s.fid, "every page is pulled into it");
  const p = fightPaths("c1", s.fid), h = g.store.docs.get(p.fight);
  const before=[brom,ann].map(id=>structuredClone(g.ch(id)));
  const r=await g.fights.act({uid:"kurt",data:{cid:"c1",fid:s.fid,rev:h.rev,rules:rules.fightStore.RULES_VERSION,action:{type:"cancel"}}});
  assert.ok(r.ok,r.error);
  for(const [i,id] of [brom,ann].entries()){
    assert.equal(g.ch(id).encounter,null);
    for(const key of ["under","hp","xp","gp","gear"]) assert.deepEqual(g.ch(id)[key],before[i][key]);
  }
  assert.equal(g.store.docs.get("oddCampaigns/c1").live,null);
});

test("P5 pairs keep the leader behind the two door forcers",async()=>{
  const g=await game(), ids=[];
  for(const n of ["Brom","Leal","Aeld","Wyn"])ids.push(await g.make("bob",n));
  await down(g,...ids);
  const id=ids[0],change={op:"delveMarch",id,order:[...ids].reverse(),abreast:2};
  assert.equal((await g.call("bob",{...change,abreast:0})).ok,false);
  const r=await g.call("bob",change),pt=r.delve.parties[0];
  assert.deepEqual(pt.members.map(m=>m.rank),[0,0,1,1]);
  assert.equal(pt.leader,id);
  for(const x of [4,7])await g.call("bob",{op:"delveMove",id,to:{x,y:1}});
  g.setDice(5,5,5);
  const result=await g.call("bob",{op:"delveDoor",id,at:{x:8,y:1},act:"force"});
  assert.match(result.text,/holds \(Wyn 5, Aeld 5\)/);
});

test("P5 ranked openings follow the trail in rooms and corridors without stacking",()=>{
  const L=LEVEL();
  for(const abreast of [1,2,3])for(const room of [null,L.rooms[1]]){
    const grid=rules.delve.fightSetup(L,{at:{x:6,y:1},trail:[3,4,5,6].map(x=>({x,y:1})),room,
      party:[1,1,1,1],monsters:[1],abreast});
    const spots=[...grid.party,...grid.monsters];
    assert.ok(spots.every(s=>s&&!grid.walls[s.y][s.x]));
    assert.equal(new Set(spots.map(s=>[s.x,s.y].join())).size,spots.length);
    assert.deepEqual(grid.party.map(s=>grid.party[0].x-s.x),[0,1,2,3].map(i=>Math.floor(i/abreast)*2));
  }
});

test("P5.2 the first step on the zombie seed is clear and wandering checks still work",async()=>{
  const g=await game({level:null}),id=await g.make("bob","Harl");
  await g.call("kurt",{op:"dungeonMake",opts:{seed:155562014}});
  await g.call("kurt",{op:"dungeonOpen"});
  await down(g,id);
  assert.deepEqual([g.ch(id).under.x,g.ch(id).under.y],[39,30]);
  const move=await g.call("bob",{op:"delveMove",id,to:{x:40,y:30}});
  assert.equal(move.moved,10,move.error);
  assert.equal(g.ch(id).encounter,null);
  g.setDice(6,3,3,3,3,3,3);
  const end=await g.call("bob",{op:"delveEnd",id});
  assert.ok(end.wandering,end.error);
  assert.equal(g.ch(id).encounter.type,"wandering");
});

test("P5.2 an existing entrance encounter must be resolved before cleanup",async()=>{
  const level=LEVEL();
  level.updatedAt=123;
  level.stock.R1.monster={name:"Zombies",key:"zombie",table:2};
  const g=await game({level}),id=await g.make("bob","Harl");
  await down(g,id);
  await g.call("bob",{op:"delveMove",id,to:{x:2,y:1}});
  assert.equal(g.ch(id).encounter.room,"R1");
  const r=await g.call("kurt",{op:"dungeonClearEntrance",room:"R1",updatedAt:123});
  assert.match(r.error,/Resolve the entrance encounter/);
  assert.equal(g.ch(id).encounter.monsterKey,"zombie");
});

test("P5.3 · four adventurers can shake zombies on the entrance landing without a trail",async()=>{
  const g=await game(), ids=[];
  for(const name of ["Brom","Elar","Wyn","Mug"])ids.push(await g.make("bob",name));
  const [id]=ids;
  await down(g,...ids);
  for(const i of ids)g.ch(i).encounter={underground:true,lid:"fosscraig-1",type:"wandering",kind:"Zombies",monsterKey:"zombie",number:2,feet:40};
  const act={op:"delveEvade",id,viaStairs:true};
  g.setDice(3);
  const r=await g.call("bob",act);
  assert.equal(r.outcome,"escaped",r.error);
  assert.match(r.log.join(" "),/Stairs · d6 3/);
  for(const i of ids){
    assert.equal(g.ch(i).encounter,null);
    assert.deepEqual(g.ch(i).under.trail,[[1,1]]);
    assert.equal(g.ch(i).under.turn,2);
    assert.equal(g.ch(i).under.fled,true);
  }
  assert.equal((await g.call("bob",act)).ok,false);
  assert.ok((await g.call("bob",{op:"delveLeave",id})).ok);
  for(const i of ids)assert.equal(g.ch(i).under,null);
});

test("P5.3 · failed stair pursuit opens combat and a failed breakout spends movement",async()=>{
  const g=await game(),id=await g.make("bob","Elar");
  await down(g,id);
  g.ch(id).encounter={underground:true,lid:"fosscraig-1",type:"wandering",kind:"Zombies",monsterKey:"zombie",number:1,feet:40};
  g.setDice(2);
  const r=await g.call("bob",{op:"delveEvade",id,viaStairs:true});
  assert.equal(r.outcome,"caught");
  assert.ok(r.fid);
  const state=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",r.fid).state));
  Object.assign(state,{step:"move-A",phase:"fight",round:1,firstSide:"A"});
  const pc=state.figures.find(f=>f.charId===id);
  const act={type:"retreat",mode:"stairs",id:pc.id,ids:[pc.id]};
  const success=structuredClone(state), blocked=structuredClone(state);
  blocked.terrain.stairs=[];
  const apply=(s,n)=>rules.fightRunner.apply(s,act,()=>n);
  assert.equal(apply(blocked,.99).ok,false);
  assert.ok(apply(state,.01).ok);
  assert.equal(pc.flightRound,1);
  assert.equal(apply(state,.99).ok,false);
  assert.ok(apply(success,.99).ok);
  assert.equal(success.winner,"escape");
  assert.deepEqual(success.figures.find(f=>f.id===pc.id).escapeAt,{x:1,y:1});
});

test("P5.3 · escape on Level 2 retains the party's original return stair",async()=>{
  const level=LEVEL();
  level.stairs.push({x:3,y:1,dir:"down"});
  const g=await game({level}),id=await g.make("bob","Brom");
  await down(g,id);
  await g.call("bob",{op:"delveMove",id,to:{x:3,y:1}});
  const {lid}=await g.call("bob",{op:"delveStairs",id,dir:"down"});
  g.ch(id).encounter={underground:true,lid,type:"wandering",kind:"Goblins",number:1,feet:50};
  g.setDice(6);
  assert.equal((await g.call("bob",{op:"delveEvade",id,lid,viaStairs:true})).outcome,"escaped");
  assert.ok((await g.call("bob",{op:"delveStairs",id,lid,dir:"up"})).ok);
  assert.deepEqual(g.ch(id).under.trail,[[3,1]]);
});

test("M1 · Level 1 profiles, depth, independent group dice and classic compatibility",()=>{
  const count=(key,partySize,depth=1,mode="referee",roll=n=>n)=>rules.delve.dungeonNumber({key,partySize,depth,mode},roll);
  for(const [key,solo,four] of [
    ["kobold",6,12],["giant-rat",6,12],["orc",4,8],["goblin",4,8],["skeleton",4,8],
    ["zombie",3,6],["hobgoblin",3,6],["gnoll",2,3],["ghoul",1,2],
    ["wight",1,1],["ogre",1,1],["wraith",1,1],["ochre-jelly",1,1]
  ]){
    assert.equal(count(key,3),solo,key);
    assert.equal(count(key,4),four,key);
    assert.ok(count(key,4,1,"small")<=four);
  }
  assert.equal(count("zombie",4,2),8);
  assert.equal(count("goblin",4,3),12);
  assert.equal(count("ogre",4,4),4);
  assert.equal(count("ochre-jelly",12,4),1);
  assert.equal(count("goblin",4,1,"small"),2);
  const sequence=[1,4];
  assert.equal(count("orc",4,1,"referee",()=>sequence.shift()),5);
  for(const hd of [1,2,4])for(let partySize=1;partySize<=12;partySize++){
    const args={key:"ogre",hd,partySize,mode:"classic"};
    assert.equal(rules.delve.dungeonNumber(args,n=>n),rules.delve.wanderingNumber(args,n=>n));
  }
});

test("M1 · only the referee changes campaign size rules and existing meetings stay fixed",async()=>{
  const g=await game(), id=await g.make("bob","Mug");
  await down(g,id);
  const set=(uid,mode,previous="referee")=>g.call(uid,{op:"delveMode",mode,previous});
  assert.equal((await set("bob","classic")).code,"forbidden");
  assert.equal((await set("kurt","bogus")).code,"bad-request");
  assert.equal((await set("kurt","small")).delve.dungeonMode,"small");
  assert.equal((await set("kurt","classic")).code,"stale");
  g.setDice(6,1,1,6,5,5);
  const r=await g.call("bob",{op:"delveEnd",id});
  assert.equal(r.delve.dungeonMode,undefined);
  assert.equal(g.ch(id).encounter.kind,"Kobolds");
  assert.equal(g.ch(id).encounter.number,3);
  assert.equal((await set("kurt","classic","small")).ok,true);
  assert.equal(g.ch(id).encounter.number,3);
  assert.equal(g.store.docs.get(g.p.campaign).dungeonMode,"classic");
  await g.call("kurt",{op:"delveResolve",id});
  g.setDice(6,1,1,6,5,5);
  await g.call("bob",{op:"delveEnd",id});
  assert.equal(g.ch(id).encounter.number,6);
});

test("M1 · a saved room population survives a campaign mode change",async()=>{
  const g=await game(),id=await g.make("bob","Brom");
  await down(g,id);
  const path=delvePath("c1","fosscraig-1");
  g.store.docs.get(path).numbers.R2=9;
  await g.call("kurt",{op:"delveMode",mode:"small",previous:"referee"});
  for(const x of [4,7])await g.call("bob",{op:"delveMove",id,to:{x,y:1}});
  g.setDice(1);
  await g.call("bob",{op:"delveDoor",id,at:{x:8,y:1},act:"force"});
  await g.call("bob",{op:"delveMove",id,to:{x:9,y:1}});
  assert.equal(g.ch(id).encounter.number,9);
});

test("M2 · every Book III dungeon table row and subtype can open a game-controlled fight",async()=>{
  for(const t of Object.values(rules.underworld.MONSTER_LEVEL_TABLES)){
    for(const row of t.rows)for(const key of row.options??[row.key]){
      const g=await game(),id=await g.make("bob","Brom");
      await down(g,id);
      const enc={underground:true,lid:"fosscraig-1",type:"wandering",kind:row.name,
        monsterKey:key??null,number:1,feet:40};
      if(row.heads)enc.heads=row.heads[1];
      g.ch(id).encounter=enc;
      const r=await g.call("bob",{op:"delveStand",id});
      assert.ok(r.fid,row.name+" "+key+" "+r.text);
      const st=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",r.fid).state));
      const f=st.figures.find(x=>x.side==="B");
      assert.equal(st.control[f.id],"game");
      assert.ok(f.hp>0 && f.placed,row.name);
      if(row.npc)assert.deepEqual([f.cls,f.level],[row.npc.cls,row.npc.level]);
      else assert.equal(f.monsterKey,key);
      if(row.heads){
        assert.equal(f.maxHp,6*enc.heads);
        assert.equal(rules.melee.hdOf(f),enc.heads);
        assert.equal(rules.melee.combatProfile({...f,hp:f.hp-6}).dice,enc.heads-1);
      }
    }
  }
});

test("M2 · old pending Thouls resume without a referee and only living wounded Thouls heal",async()=>{
  const g=await game(),id=await g.make("bob","Mug");
  await down(g,id);
  g.ch(id).encounter={underground:true,lid:"fosscraig-1",type:"wandering",kind:"Thouls",
    monsterKey:null,choice:"stand",fid:null,number:1,feet:40};
  const r=await g.call("bob",{op:"delveStand",id});
  assert.ok(r.fid,r.text);
  const state=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",r.fid).state));
  const f=state.figures.find(x=>x.side==="B");
  assert.equal(f.monsterKey,"thoul");
  f.hp=f.maxHp-2;
  rules.melee.regenerate(state);
  assert.equal(f.hp,f.maxHp-1);
  f.hp=0;
  rules.melee.regenerate(state);
  assert.equal(f.hp,0);
});

test("M2 · hostile parley and failed evasion open automatic fights for formerly blocked opponents",async()=>{
  for(const [kind,op,outcome] of [["Thouls","delveParley","attacked"],["Wizards","delveEvade","caught"]]){
    const g=await game(),id=await g.make("bob","Brom");
    await down(g,id);
    g.ch(id).encounter={underground:true,lid:"fosscraig-1",type:"wandering",kind,
      monsterKey:null,number:1,feet:10,surprise:"party"};
    g.setDice(1,1);
    const r=await g.call("bob",{op,id});
    assert.equal(r.outcome,outcome,r.text);
    assert.ok(r.fid);
    assert.equal(g.ch(id).encounter.fid,r.fid);
    assert.equal(g.store.docs.get(g.p.campaign).live.fid,r.fid);
  }
});

test("M2 · a wandering hydra retains the table roll on the way into battle",async()=>{
  const level=LEVEL();
  level.level=2;
  const g=await game({level}),id=await g.make("bob","Mug");
  await down(g,id);
  // Check, Level 2 matrix (6), Table 5 (11), 6–8 heads (2).
  g.setDice(6,990000,850000,500000,6,6);
  await g.call("bob",{op:"delveEnd",id});
  assert.equal(g.ch(id).encounter.heads,7);
  const r=await g.call("bob",{op:"delveStand",id});
  const st=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",r.fid).state));
  assert.equal(st.figures.find(f=>f.side==="B").hp,42);
});

async function m3Encounter(index,apprentices=1,guards=1){
  const level=LEVEL();
  level.level=3;
  const g=await game({level}),id=await g.make("bob","Brom");
  await down(g,id);
  g.setDice(6,990000,Math.floor((index-.5)*1000000/12),apprentices,guards,...Array(guards).fill(2),6,6,900000,900000);
  const met=await g.call("bob",{op:"delveEnd",id});
  const enc=met.delve.parties[0].meeting;
  const r=await g.call("bob",{op:"delveStand",id});
  assert.ok(r.fid,r.text);
  const p=fightPaths("c1",r.fid);
  const st=rules.fightStore.fromStored(g.store.docs.get(p.state));
  return {g,id,p,st,enc,fid:r.fid};
}

test("M3 · Wizards and Evil High Priests bring their own apprentices and level 4–6 guards",async()=>{
  for(const [index,n,m,cls,level] of [[10,4,6,"magic-user",7],[11,1,1,"cleric",4]]){
    const {st,enc}=await m3Encounter(index,n,m);
    assert.equal(enc.number,1+n+m);
    assert.equal(enc.escort.filter(x=>x.role==="guard" && x.level===5).length,m);
    assert.equal(enc.escort.filter(x=>x.role==="apprentice" && x.cls===cls && x.level===level).length,n);
    const foes=st.figures.filter(x=>x.side==="B");
    assert.equal(foes.length,enc.number);
    for(const f of foes){
      assert.equal(st.control[f.id],"game");
      assert.equal(!!f.hostileCaster,f.cls!== "fighter");
      if(f.hostileCaster)assert.ok(f.remembered.length);
    }
  }
});

test("M3 · automatic orders cast through the missile step, spend a spell and protect allies",async()=>{
  for(const [index,spell] of [[10,"sleep"],[11,"holdPerson"]]){
    const {st}=await m3Encounter(index);
    const f=st.figures.find(x=>x.escortRole==="leader"),pc=st.figures.find(x=>x.side==="A");
    st.figures=[f,pc];
    st.walls=st.walls.map(row=>row.map(()=>false));
    Object.assign(f,{x:3,y:5,moved:0,charging:false});
    Object.assign(pc,{x:18,y:5,action:"hold"});
    const before=f.remembered.length;
    rules.behaviour.behave(st,"B");
    assert.equal(f.action,"cast:"+spell);
    const r=rules.missileStep.resolveMissileStep(st,()=>0.01);
    assert.ok(r.hits.some(x=>x.extra?.startsWith("cast ")));
    assert.equal(f.remembered.length,before-1);
    assert.equal(pc.status,index===10?"asleep":"held");
    pc.status=null;
    f.moved=1;
    assert.equal(rules.behaviour.hostileOrder(st,f),null);
    f.moved=0;
    if(index===10){
      const ally={...f,id:90,x:18,y:6,hostileCaster:false};
      st.figures.push(ally);
      f.remembered=["fireBall","sleep"];
      assert.equal(rules.behaviour.hostileOrder(st,f),null);
      st.figures.pop();
      f.remembered=["fireBall"];
      assert.equal(rules.behaviour.hostileOrder(st,f).action,"cast:fireBall");
      st.figures.push(ally);
      rules.behaviour.refreshHostileOrders(st);
      assert.equal(f.action,"melee");
    }
  }
});

test("M3 · retreat keeps escort casualties, wounds and spent spells on the wandering band",async()=>{
  const {g,id,st,p,fid}=await m3Encounter(10);
  const leader=st.figures.find(f=>f.escortRole==="leader");
  leader.hp--; leader.slotsLeft[0]--; leader.remembered.shift();
  st.figures.find(f=>f.escortRole==="guard").hp=0;
  Object.assign(st.figures.find(f=>f.side==="A"),{status:"withdrew",escapeAt:{x:2,y:1}});
  Object.assign(st,{phase:"over",winner:"escape"});
  g.store.docs.set(p.state,rules.fightStore.toStored(st));
  const done=await g.fights.act({uid:"bob",data:{cid:"c1",fid,rev:g.store.docs.get(p.fight).rev,rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  assert.ok(done.ok,done.error);
  await g.call("bob",{op:"delveMove",id,to:{x:1,y:1}});
  assert.deepEqual(g.ch(id).encounter.escort.map(x=>x.role),["leader","apprentice"]);
  g.setDice(...Array(100).fill(4));
  const fight=await g.call("bob",{op:"delveStand",id});
  assert.ok(fight.fid,fight.text);
  const again=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",fight.fid).state));
  const saved=again.figures.find(f=>f.escortRole==="leader");
  assert.deepEqual(saved.remembered,leader.remembered);
  assert.equal(saved.hp,leader.hp);
  assert.deepEqual(saved.slotsLeft,leader.slotsLeft);
});

test("M4 · one chance per mapped approach, including the rear, never through doors or rock",()=>{
  const D=rules.delve, at={x:3,y:3},trail=[[2,3],[3,3]];
  const L={cells:["#######","###.###","###.###","#.....#","###.###","###.###","#######"]};
  const seen=L.cells.map(row=>"1111111");
  const directions=new Set();
  for(let n=1;n<=4;n++){
    const a=D.rollApproach(L,at,80,seen,new Set(),trail,count=>{assert.equal(count,4);return n});
    directions.add(a.direction);
    assert.equal(a.feet,20);
    assert.equal(a.rear,a.direction==="west");
    const b=D.fightSetup(L,{at,seen,trail:[{x:2,y:3},at],feet:a.feet,approach:a});
    assert.deepEqual(b.from,{x:a.x,y:a.y});
    assert.equal(Math.floor(b.monsters[0].x/3)+b.ox,a.x);
    assert.equal(Math.floor(b.monsters[0].y/3)+b.oy,a.y);
  }
  assert.equal(directions.size,4);
  L.cells[3]="#.+.s.#";
  seen[2]="1110111";
  assert.deepEqual(D.approaches(L,at,80,seen).map(c=>c.direction),["south"]);
  assert.equal(D.approaches(L,at,80,seen,new Set(["4,3"])).length,2);
});

test("M4 · light expires before the turn check and a saved approach survives reload and combat",async()=>{
  for(const remaining of [0,1,2]){
    const g=await game(),id=await g.make("bob","Mug");
    await down(g,id);
    await g.call("bob",{op:"delveMove",id,to:{x:4,y:1}});
    if(remaining)g.ch(id).delveLight={source:"torch",remaining};
    g.setDice(6,1,1,1,5,1,990000,remaining===2?990000:2,2);
    const r=await g.call("bob",{op:"delveEnd",id});
    const enc=r.delve.parties[0].meeting;
    assert.equal(enc.detection.lit,remaining===2);
    assert.equal(enc.surprise,remaining===2?null:"monsters");
    assert.equal(enc.approach.rear,true);
    assert.equal(enc.feet,30);
    assert.deepEqual((await g.call("bob",{op:"delve"})).delve.parties[0].meeting,enc);
    const fight=await g.call("bob",{op:"delveStand",id});
    const st=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",fight.fid).state));
    assert.deepEqual(st.terrain.approach,enc.approach);
    if(remaining===2){assert.equal(st.round,1);continue;}
    assert.equal(st.round,0);
    assert.equal(st.step,"move-A");
    const ready=rules.session.applyAs(st,{uid:"bob"},{type:"ready",ids:rules.readiness.unreadyIds(st)},rules.fightStore.rngOf(st));
    assert.ok(ready.ok,ready.error);
    assert.equal(st.round,1);
    assert.equal(ready.events.filter(e=>e.type==="initiative").length,1);
  }
});

test("M4 · failed forcing alerts the room, a clean entry grants only non-forcers a surprise move",async()=>{
  for(const noisy of [false,true]){
    const g=await game(),ids=[];
    for(const name of ["Brom","Elar","Mug","Wyn"])ids.push(await g.make("bob",name));
    const id=ids[0];await down(g,...ids);
    for(const x of [4,7])await g.call("bob",{op:"delveMove",id,to:{x,y:1}});
    const force=()=>g.call("bob",{op:"delveDoor",id,at:{x:8,y:1},act:"force"});
    if(noisy){g.setDice(6,6,6);assert.equal((await force()).open,false);}
    g.setDice(1,1,1);
    assert.equal((await force()).open,true);
    g.setDice(2,5,1,5,5);
    await g.call("bob",{op:"delveMove",id,to:{x:9,y:1}});
    const enc=g.ch(id).encounter;
    assert.equal(enc.detection.noisy,noisy);
    assert.equal(enc.surprise,noisy?null:"monsters");
    const fight=await g.call("bob",{op:"delveStand",id});
    const st=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",fight.fid).state));
    if(noisy){assert.equal(st.round,1);continue;}
    assert.equal(st.step,"move-A");
    assert.deepEqual(rules.readiness.needsReady(st).map(f=>f.charId),[ids[3]]);
    assert.equal(rules.movement.canMoveNow(st,st.figures[0]),false);
  }
});

test("M4 · monsters take their free move automatically before initiative, without a second opening",async()=>{
  const g=await game(),id=await g.make("bob","Brom");
  await down(g,id);
  g.setDice(6,1,1,1,1,6,990000,1);
  const r=await g.call("bob",{op:"delveEnd",id});
  assert.equal(r.delve.parties[0].meeting.surprise,"party");
  const fight=await g.call("bob",{op:"delveStand",id});
  const state=rules.fightStore.fromStored(g.store.docs.get(fightPaths("c1",fight.fid).state));
  assert.equal(state.terrain.opening.side,"B");
  assert.equal(state.terrain.opening.used,true);
  assert.equal(state.round,1);
  const step=state.step;
  rules.fightRunner.openSurprise(state);
  assert.equal(state.step,step);
});

test("M5 · one patrol survives a party defeat, stale answers refresh and the census stays private",async()=>{
  const g=await game(),id=await g.make("bob","Brom"),other=await g.make("ann","Wyn");
  await down(g,id);await down(g,other);
  for(const [uid,char] of [["bob",id],["ann",other]]){
    g.setDice(6,1,1,3,5,5);
    const r=await g.call(uid,{op:"delveEnd",id:char});
    assert.ok(r.ok,r.error);
    assert.equal(r.delve.populations,undefined);
  }
  assert.equal(g.ch(other).encounter.type,"returning");
  assert.equal(g.ch(other).encounter.bandId,g.ch(id).encounter.bandId);
  assert.equal(g.ch(id).encounter.number,3);
  const r=await g.call("bob",{op:"delveStand",id});
  assert.ok(r.fid,r.error);
  assert.match((await g.call("ann",{op:"delveStand",id:other})).error,/fight is on/);
  const p=fightPaths("c1",r.fid),state=g.store.docs.get(p.state);
  state.phase="over";state.winner="B";
  const [pc,first,second]=state.figures;
  pc.hp=0;first.hp=0;second.hp=1;second.maxHp=6;
  const out=await g.fights.act({uid:"bob",data:{cid:"c1",fid:r.fid,rev:g.store.docs.get(p.fight).rev,rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  assert.ok(out.ok,out.error);
  assert.ok((await g.call("ann",{op:"delveStand",id:other})).refreshed);
  assert.equal(g.ch(other).encounter.number,2);
  const census=(await g.call("kurt",{op:"delve"})).delve.populations;
  assert.equal(census.find(p=>p.site==="1,1").number,2);
  assert.equal(census.find(p=>p.site==="R2").number,null);
  const doc=g.store.docs.get(delvePath("c1","fosscraig-1"));
  assert.equal(doc.roam["1,1"].wounds[0].hp,1);
  await g.call("kurt",{op:"delveResolve",id:other,cleared:true});
  assert.deepEqual(g.store.docs.get(delvePath("c1","fosscraig-1")).roam,{});
});

test("M5 · caught pursuit keeps the home room even on a stair landing",async()=>{
  const g=await game(),id=await g.make("bob","Brom");
  await down(g,id);
  const lid="fosscraig-1";
  g.store.docs.get(delvePath("c1",lid)).numbers.R2=1;
  g.ch(id).encounter={underground:true,lid,type:"room",room:"R2",kind:"Goblins",monsterKey:"goblin",number:1,feet:40};
  g.setDice(2);
  const r=await g.call("bob",{op:"delveEvade",id,viaStairs:true});
  assert.ok(r.fid,r.error);
  const p=fightPaths("c1",r.fid),h=g.store.docs.get(p.fight),state=g.store.docs.get(p.state);
  assert.equal(h.delve.room,"R2");
  state.phase="over";state.winner="A";state.figures[1].hp=0;
  const out=await g.fights.act({uid:"bob",data:{cid:"c1",fid:r.fid,rev:h.rev,rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  assert.ok(out.ok,out.error);
  const doc=g.store.docs.get(delvePath("c1",lid));
  assert.equal(doc.numbers.R2,0);
  assert.equal(doc.cleared.R2,true);
  assert.equal(doc.roam,undefined);
});

test("M8 · patrol settings apply to new rolls, reports remain private and isolated by level",async()=>{
  const g=await game(),id=await g.make("bob","Brom");await down(g,id);
  const save={op:"encounterSave",revision:0,previous:"referee",mode:"referee",percent:100,shift:0,faces:0,regional:false};
  assert.ok((await g.call("kurt",save)).ok);
  g.setDice(6);
  assert.equal((await g.call("bob",{op:"delveEnd",id})).wandering,false);
  assert.ok((await g.call("kurt",{...save,revision:1,faces:2})).ok);
  g.setDice(5,1,1,3,5,5);
  const r=await g.call("bob",{op:"delveEnd",id});
  assert.equal(r.wandering,true);
  assert.equal(r.delve.generation,undefined);
  assert.equal(r.delve.parties[0].checkFaces,2);
  const get={op:"encounterDesk",scope:"fosscraig-1"};
  const {reports}=await g.call("kurt",get);
  assert.deepEqual(reports.map(r=>r.threshold),[5,7]);
  assert.equal(reports[0].number,3);
  assert.deepEqual(reports[0].tableDice,["d6=1","d8=1"]);
  assert.deepEqual(reports[0].surpriseDice,[5,5]);
  assert.equal((await g.call("bob",get)).code,"forbidden");
  assert.deepEqual((await g.call("kurt",{...get,scope:"fosscraig-2"})).reports,[]);
});

test("G2: landing only, relight, cautious return without new mapping or search",async()=>{
  const g=await game({ambientLight:false});
  const id=await g.make("bob","Brom",{items:[{key:"torches",qty:1}]});
  await down(g,id);
  const act=(op,data={})=>g.call("bob",{op,id,...data});
  const v=(await act("delve")).delve;
  assert.equal(v.cells.join("").trim(),"r");
  assert.equal(v.parties[0].dark,true);
  for (const op of ["delveSearch","delveTake"]) assert.match((await act(op)).error,/Light/);
  assert.equal((await act("delveMove",{to:{x:3,y:1}})).ok,false);
  const lit=await act("delveLight",{source:"torch",expected:snapshot(v.parties[0])});
  assert.equal(lit.delve.parties[0].dark,false);
  const moved=await act("delveMove",{to:{x:4,y:1}});
  const pt=moved.delve.parties[0];
  const out=await act("delveLight",{source:"extinguish",started:g.ch(id).delveLight.started,expected:snapshot(pt)});
  assert.equal(out.delve.parties[0].dark,true);
  assert.equal((await act("delveMove",{to:{x:1,y:1},expected:snapshot(pt)})).code,"stale");
  const back=await act("delveMove",{to:{x:1,y:1}});
  assert.equal(back.moved,60);
  assert.deepEqual(back.delve.cells,moved.delve.cells);
  assert.equal((await act("delveLeave")).ok,true);
});

test("G2: one torch passes between controlled characters, expires, then search is blocked",async()=>{
  const g=await game({ambientLight:false});
  const id=await g.make("bob","Brom",{items:[{key:"torches",qty:1}]});
  const target=await g.make("bob","Ada"), other=await g.make("ann","Tim");
  const entry=await down(g,id,target,other);
  const lit=await g.call("bob",{id,op:"delveLight",source:"torch",expected:snapshot(entry.delve.parties[0])});
  const torch=g.ch(id).delveLight;
  const cmd={op:"delveLight",source:"pass",id,target,started:torch.started,expected:snapshot(lit.delve.parties[0])};
  assert.equal((await g.call("bob",{...cmd,target:other})).code,"forbidden");
  assert.ok((await g.call("bob",cmd)).ok);
  assert.equal(g.ch(id).delveLight,null);
  assert.deepEqual(g.ch(target).delveLight,torch);
  assert.equal((await g.call("bob",cmd)).code,"stale");
  for(const op of ["delveEnd","delveEnd","delveRest","delveEnd","delveEnd","delveEnd"])
    assert.ok((await g.call("bob",{op,id})).ok);
  assert.equal(g.ch(target).delveLight,null);
  assert.match((await g.call("bob",{op:"delveSearch",id})).error,/Light/);
});

test("G7 keeps the latest 12 descents and never credits an unrecovered pack on death",()=>{
  const c={name:"Brom",hp:4,maxHp:4,xp:0,level:1,expedition:true,haul:[{items:[{kind:"magic",name:"Secret"}]}]};
  for(let day=1;day<=13;day++){
    const t=rules.recovery.beginDescent(c,"Fosscraig",day,1,[c.name]);
    const next={...c,hp:day===13?0:4};
    rules.recovery.recordDescent(c,next,t,{day,turns:3,fallen:!next.hp});
    Object.assign(c,next);
  }
  assert.equal(c.returnsLog.length,12);
  assert.equal(c.returnsLog[0].descent,13);
  assert.equal(c.returnsLog[0].fallen,true);
  assert.equal(c.returnsLog[0].goods.magic,0);
  assert.equal(c.returnsLog[1].goods.magic,1);
  assert.equal(c.returnsLog.at(-1).descent,2);
  assert.ok(!JSON.stringify(c.returnsLog).includes("Secret"));
});

test("G7 saves a partial return for an adventurer already underground before the update",async()=>{
  const g=await game(),id=await g.make("bob","Brom");
  await down(g,id);
  const old={...g.ch(id)};
  delete old.activeDescent;
  g.store.docs.set(g.p.character(id),old);
  const out=await g.call("bob",{op:"delveLeave",id});
  assert.ok(out.ok,out.error);
  const record=g.ch(id).returnsLog[0];
  assert.equal(record.partial,true);
  assert.equal(record.treasureXp,0);
  assert.equal(record.xpIn,undefined);
});

test("G8 · a wounded band investigates a failed door, makes contact once and stays pinned",async()=>{
  const g=await game(),id=await g.make("bob","Brom"),other=await g.make("ann","Ada");
  await down(g,id);await down(g,other);
  const path=delvePath("c1","fosscraig-1"),doc=()=>g.store.docs.get(path);
  const act=(op,data={})=>g.call("bob",{op,id,...data});
  assert.ok((await act("delveMove",{to:{x:4,y:1}})).ok);
  assert.ok((await act("delveMove",{to:{x:7,y:1}})).ok);
  doc().roam={"5,1":{kind:"Goblins",monsterKey:"goblin",fid:"old",number:2,wounds:[{hp:1,maxHp:4}]}};
  g.setDice(6);
  const force=await act("delveDoor",{act:"force",at:{x:8,y:1}});
  assert.equal(force.open,false);
  assert.equal(force.delve.alarms,undefined);
  assert.ok(force.delve.parties.find(p=>p.id===id).noiseNearby);
  const census=async()=>(await g.call("kurt",{op:"delve"})).delve;
  assert.equal((await census()).populations.find(p=>p.site==="R2").alert,"Battering a door");
  assert.equal((await census()).patrolTurn,0);
  g.setDice(1,1,5,1);
  assert.equal((await act("delveEnd")).wandering,false);
  assert.equal(doc().roam["6,1"].wounds[0].hp,1);
  assert.equal((await act("delveEnd")).wandering,true);
  const encounter=g.ch(id).encounter;
  assert.equal(encounter.bandId,"old");
  assert.equal(encounter.approach.direction,"west");
  assert.equal(encounter.feet,10);
  assert.equal(encounter.number,2);
  assert.equal(encounter.detection.alerted,true);
  assert.notEqual(encounter.surprise,"monsters");
  assert.deepEqual(Object.keys(doc().roam),["7,1"]);
  g.setDice(1,1);
  for(let i=0;i<2;i++)assert.ok((await g.call("ann",{op:"delveEnd",id:other})).ok);
  assert.equal(doc().roam["7,1"].fid,"old");
  assert.equal((await census()).alarms.length,0);
  assert.equal((await census()).populations.find(p=>p.site==="R2").alert,null);
});

test("G8 · walls, doors and secret passages block sound and patrols respect protected sites",()=>{
  const D=rules.delve,L=LEVEL(),doc={roam:{"3,1":{number:1,fid:"a"},"4,1":{number:3,fid:"b"}}};
  D.soundAlarm(doc,"7,1","Battle");
  const field=D.hearing(L,doc);
  assert.ok(field.has("4,3"));
  assert.ok(!field.has("9,1"));
  assert.ok(!field.has("1,2"));
  L.cells[1]=L.cells[1].replace("....","..s.");
  assert.ok(!D.hearing(L,doc).has("3,1"));
  for(let i=0;i<12;i++){
    D.advancePatrols(L,doc,[],{x:7,y:1},false);
    assert.deepEqual(Object.values(doc.roam).map(b=>b.fid).sort(),["a","b"]);
    for(const k of Object.keys(doc.roam)){
      const [x,y]=k.split(",").map(Number);
      assert.equal(D.cellAt(L,x,y),".");
      assert.ok(x<=4);
    }
  }
});
