// odd/functions/test/character-service.test.mjs — slice 5 pass 4: the roster (oddCharacter).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as rules from "../../../packages/odd-chainmail-rules/index.js";
import { createCharacterService, characterPaths } from "../character-service.mjs";
import { createFightService, fightPaths } from "../fight-service.mjs";

const { fightStore } = rules;

function hasUndefined(v) {
  if (v === undefined) return true;
  if (Array.isArray(v)) return v.some(hasUndefined);
  if (v && typeof v === "object") return Object.values(v).some(hasUndefined);
  return false;
}
function memoryStore() {
  const docs = new Map();
  const copy = (v) => structuredClone(v);
  return {
    docs,
    async run(fn) {
      const staged = new Map();
      let wrote = false;
      const tx = {
        get: async (p) => { assert.equal(wrote, false, "Firestore: every read before any write"); return docs.has(p) ? copy(docs.get(p)) : null; },
        list: async (path) => { assert.equal(wrote, false, "Firestore: every read before any write"); return [...docs.entries()].filter(([k]) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes("/")).map(([, d]) => copy(d)); },
        set: (p, d) => {
          wrote = true;
          assert.equal(fightStore.nestedArrayPath(d), null, `Firestore: no array inside an array (${p})`);
          assert.equal(hasUndefined(d), false, `Firestore: no undefined (${p})`);
          assert.ok(Buffer.byteLength(JSON.stringify(d)) < 1_000_000, `Firestore: under 1 MiB (${p})`);
          staged.set(p, copy(d));
        }
      };
      const out = await fn(tx);
      for (const [p, d] of staged) docs.set(p, d);
      return out;
    },
    async deleteTree(path) { for (const k of [...docs.keys()]) if (k === path || k.startsWith(`${path}/`)) docs.delete(k); }
  };
}


function game() {
  const store = memoryStore();
  store.docs.set("oddCampaigns/c1", { refereeUid: "kurt", referees: [], members: ["kurt", "bob", "ann"], people: { kurt: { name: "Kurt", role: "creator" }, bob: { name: "Bob", role: "player" }, ann: { name: "Ann", role: "player" } }, live: null });
  let n = 0;
  const svc = createCharacterService({ rules, store, now: () => 1000, rollDie: () => 4, newId: () => `ch${++n}` });
  const call = (uid, data) => svc.handle({ uid, data: { cid: "c1", ...data } });
  return { store, svc, call };
}

test("a player rolls, builds, shops and finishes a character; the server rolls every die", async () => {
  const { store, call } = game();
  assert.equal((await call("eve", { op: "roll" })).code, "forbidden", "not in the game");
  const r = await call("bob", { op: "roll" });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.character.owner, "bob"); assert.equal(r.character.rolled.str, 12); assert.equal(r.character.coins.gp, 120);
  assert.equal((await call("bob", { op: "roll" })).code, "draft", "one unfinished character at a time");
  const id = r.character.id;
  assert.equal((await call("ann", { op: "basics", id, name: "Mine now" })).code, "forbidden", "another player can't touch it");
  let b = await call("bob", { op: "basics", id, name: "Brom", race: "dwarf", cls: "fighter", alignment: "law" });
  assert.equal(b.ok, true, b.error);
  assert.equal((await call("bob", { op: "basics", id, cls: "magic-user" })).ok, false, "a dwarf can't be a magic-user");
  for (const key of ["sword", "mail", "shield"]) assert.equal((await call("bob", { op: "buy", id, key })).ok, true, key);
  assert.equal((await call("bob", { op: "buy", id, key: "warhorseh" })).ok, false, "no mounts yet");
  const f = await call("bob", { op: "finish", id });
  assert.equal(f.ok, true, f.error);
  assert.equal(f.character.status, "ready"); assert.equal(f.character.hp, 5, "1+1 hit dice: 4 + 1");
  assert.deepEqual(store.docs.get(characterPaths("c1").character(id)).hp, 5, "written to the roster");
  assert.equal((await call("bob", { op: "buy", id, key: "dagger" })).ok, false, "finished: no more shopping here");
  assert.equal((await call("kurt", { op: "rename", id, name: "Brom the Bold" })).ok, true, "the referee may change a player's character");
  assert.equal((await call("bob", { op: "notes", id, notes: "Owes the innkeeper 5 gp." })).character.notes, "Owes the innkeeper 5 gp.");
  assert.equal((await call("bob", { op: "roll" })).ok, true, "finished, so he may roll another");
});

test("rerolls are free (ruling, Oct 2026): a player rerolls or throws away his draft; a finished character stands unless the referee says", async () => {
  const { store, svc, call } = game();
  const r0 = await call("bob", { op: "roll" }), id = r0.character.id;
  await call("bob", { op: "basics", id, name: "Brom" }); await call("bob", { op: "buy", id, key: "sword" });
  const rr = await call("bob", { op: "reroll", id });
  assert.equal(rr.ok, true, rr.error); assert.equal(rr.character.id, id, "the same character"); assert.equal(rr.character.name, "Brom", "the name stays");
  assert.deepEqual(rr.character.items, [], "the purchases go back"); assert.equal(rr.character.coins.gp, rr.character.gold, "fresh gold");
  assert.equal((await call("ann", { op: "reroll", id })).code, "forbidden", "not someone else's");
  assert.equal((await call("bob", { op: "delete", id })).ok, true, "his own draft he may throw away");
  assert.equal(store.docs.has(characterPaths("c1").character(id)), false);
  const id2 = (await call("bob", { op: "roll" })).character.id;
  await call("bob", { op: "basics", id: id2, name: "Wyn" }); await call("bob", { op: "buy", id: id2, key: "sword" });
  const fin = await call("bob", { op: "finish", id: id2 }); assert.equal(fin.ok, true, fin.error);
  assert.equal(fin.character.where, "Langstead", "finished: he starts in the home village"); assert.equal(fin.character.doing, "town");
  assert.equal((await call("bob", { op: "reroll", id: id2 })).code, "bad-request", "finished: the dice stand");
  assert.equal((await call("bob", { op: "delete", id: id2 })).code, "forbidden", "finished: only the referee");
  assert.equal((await call("ann", { op: "delete", id: id2 })).code, "forbidden");
  assert.equal((await call("kurt", { op: "delete", id: id2 })).ok, true);
});

test("a roster character opens a fight with his own hit points and pack", async () => {
  const { store, call } = game();
  const id = (await call("bob", { op: "roll" })).character.id;
  await call("bob", { op: "basics", id, name: "Brom", cls: "fighter" });
  for (const key of ["sword", "shortbow", "quiver20"]) await call("bob", { op: "buy", id, key });
  const ch = (await call("bob", { op: "finish", id })).character;
  const fights = createFightService({ rules, store, now: () => 2000, newSeed: () => 7 });
  const walls = Array.from({ length: 10 }, () => Array(20).fill(false));
  const fig = { ...rules.roster.toFigure(ch, { id: 1, side: "A" }), x: 2, y: 5, placed: true };
  const orc = { id: 2, side: "B", kind: "monster", monsterKey: "orc", name: "Orc 1", ac: 6, x: 15, y: 5, placed: true, stance: "attack", target: null, action: "melee" };
  const state = { phase: "setup", width: 20, height: 10, walls, chests: [], figures: [fig, orc], nextId: 3 };
  const res = await fights.create({ uid: "kurt", name: "Kurt", data: { cid: "c1", fid: "f1", rules: fightStore.RULES_VERSION, fight: fightStore.toStored(state), control: { 1: "bob", 2: "referee" } } });
  assert.equal(res.ok, true, res.error);
  const saved = fightStore.fromStored(store.docs.get(fightPaths("c1", "f1").state));
  const brom = saved.figures.find((f) => f.id === 1);
  assert.equal(brom.hp, ch.hp, "his hit points, not a fresh roll"); assert.equal(brom.maxHp, ch.maxHp);
  assert.equal(rules.missiles.ammoLeft(brom), 20, "his own quiver");
  assert.equal(brom.charId, id, "tied to his record");
  const view = store.docs.get(fightPaths("c1", "f1").view("bob"));
  assert.equal(view.figures.find((f) => f.id === 1).charId, id, "the player's page knows which character it is");
});

test("Foundry's way: the referee gives a character to another player; a player is assigned a character he owns", async () => {
  const { store, call } = game();
  const id = (await call("bob", { op: "roll" })).character.id;
  await call("bob", { op: "basics", id, name: "Brom" }); await call("bob", { op: "buy", id, key: "sword" }); await call("bob", { op: "finish", id });
  const { createCampaignService } = await import("../campaign-service.mjs");
  const games = createCampaignService({ palette: rules.fightView.PLAYER_COLOURS, refereeColour: rules.fightView.REFEREE_COLOUR, store, now: () => 1000 });
  const prof = (uid, data) => games.handle({ uid, email: `${uid}@x.test`, name: uid, data: { op: "profile", cid: "c1", ...data } });
  assert.equal((await prof("ann", { character: id })).ok, false, "Ann doesn't own Brom");
  const mine = await prof("bob", { character: id });
  assert.equal(mine.ok, true, mine.error); assert.equal(mine.game.people.bob.character, id);
  assert.equal((await prof("ann", { uid: "bob", character: null })).code, "forbidden", "a player can't change another");
  assert.equal((await prof("kurt", { uid: "bob", character: null })).game.people.bob.character, null, "the referee can");
  assert.equal((await call("bob", { op: "ownership", id, ownership: { default: 1, ann: 3 } })).code, "forbidden", "Configure Ownership is the referee's");
  const moved = await call("kurt", { op: "ownership", id, ownership: { default: 1, ann: 3, bob: 2 } });
  assert.equal(moved.ok, true, moved.error); assert.equal(moved.character.owner, "ann"); assert.deepEqual(moved.character.viewers.sort(), ["*", "ann", "bob"]);
  assert.equal((await call("bob", { op: "notes", id, notes: "x" })).code, "forbidden", "an Observer can't change him");
  assert.equal((await prof("ann", { character: id })).ok, true, "now Ann may take him as her character");
  assert.equal((await call("kurt", { op: "ownership", id, ownership: { eve: 3 } })).ok, false, "only to a member");
});

test("a new character: his maker owns him and nobody else sees him (Foundry's default)", async () => {
  const { call } = game();
  const ch = (await call("bob", { op: "roll" })).character;
  assert.deepEqual(ch.ownership, { default: 0, bob: 3 }); assert.deepEqual(ch.viewers, ["bob"]); assert.equal(ch.folder, null);
});

test("the Actors directory's folders: the referee makes, nests, moves into and removes them", async () => {
  const { store, call } = game();
  assert.equal((await call("bob", { op: "folder-create", name: "PCs" })).code, "forbidden");
  const pcs = (await call("kurt", { op: "folder-create", name: "PCs", color: "#d4a017" })).folder;
  const dead = (await call("kurt", { op: "folder-create", name: "The Dead", parent: pcs.id })).folder;
  assert.equal(dead.parent, pcs.id);
  assert.equal((await call("kurt", { op: "folder-update", folder: pcs.id, parent: dead.id })).ok, false, "not inside itself");
  let d = dead; for (let i = 0; i < 2; i++) d = (await call("kurt", { op: "folder-create", name: `L${i}`, parent: d.id })).folder;
  assert.equal((await call("kurt", { op: "folder-create", name: "too deep", parent: d.id })).ok, false, "four deep at most");
  const id = (await call("bob", { op: "roll" })).character.id;
  assert.equal((await call("bob", { op: "move", id, folder: dead.id })).code, "forbidden");
  assert.equal((await call("kurt", { op: "move", id, folder: dead.id })).character.folder, dead.id);
  const rm = await call("kurt", { op: "folder-delete", folder: dead.id });
  assert.equal(rm.ok, true, rm.error);
  assert.equal(store.docs.get(characterPaths("c1").character(id)).folder, pcs.id, "his character moves up to the parent folder");
  const dup = await call("kurt", { op: "duplicate", id });
  assert.equal(dup.ok, true); assert.match(dup.character.name, /\(Copy\)$/); assert.notEqual(dup.character.id, id);
});

test("settle (pass 8): the fight's outcome goes back to the characters: hp, coins, the dead, and xp with the prime bonus and the cap", async () => {
  const { store, call } = game();
  const mk = async (name, cls) => { const id = (await call("bob", { op: "roll" })).character.id; await call("bob", { op: "basics", id, name, cls }); await call("bob", { op: "buy", id, key: cls === "cleric" ? "mace" : "sword" }); return (await call("bob", { op: "finish", id })).character; };
  const brom = await mk("Brom", "fighter");
  store.docs.set(characterPaths("c1").character(brom.id), { ...store.docs.get(characterPaths("c1").character(brom.id)), doing: "encounter", encounter: { kind: "Goblins" } });
  const fights = createFightService({ rules, store, now: () => 2000, newSeed: () => 7 });
  const walls = Array.from({ length: 10 }, () => Array(20).fill(false));
  const fig = { ...rules.roster.toFigure(brom, { id: 1, side: "A" }), x: 2, y: 5, placed: true };
  const gob = (id, x) => ({ id, side: "B", kind: "monster", monsterKey: "goblin", name: `Goblin ${id}`, ac: 6, x, y: 5, placed: true, stance: "attack", target: null, action: "melee" });
  const state = { phase: "setup", width: 20, height: 10, walls, chests: [], figures: [fig, gob(2, 15), gob(3, 16)], nextId: 4 };
  const res = await fights.create({ uid: "kurt", name: "Kurt", data: { cid: "c1", fid: "f1", title: "Goblins on the track", rules: fightStore.RULES_VERSION, fight: fightStore.toStored(state), control: { 1: "bob", 2: "referee", 3: "referee" } } });
  assert.equal(res.ok, true, res.error);
  // the fight as it stands: Brom hurt, both goblins down, 30 gp picked up
  const p = fightPaths("c1", "f1"), st = fightStore.fromStored(store.docs.get(p.state));
  st.figures[0].hp = 2; st.figures[0].inv.coins.gp = (st.figures[0].inv.coins.gp ?? 0) + 30; st.figures[1].hp = 0; st.figures[2].hp = -2;
  store.docs.set(p.state, fightStore.toStored(st));
  assert.equal((await fights.act({ uid: "bob", data: { cid: "c1", fid: "f1", rev: 1, rules: fightStore.RULES_VERSION, action: { type: "settle" } } })).code, "forbidden");
  const r = await fights.act({ uid: "kurt", data: { cid: "c1", fid: "f1", rev: 1, rules: fightStore.RULES_VERSION, action: { type: "settle" } } });
  assert.equal(r.ok, true, r.error); assert.equal(r.settled.length, 1);
  const after = store.docs.get(characterPaths("c1").character(brom.id));
  assert.equal(after.hp, 2); assert.equal(after.coins.gp, brom.coins.gp + 30); assert.equal(after.doing, "road"); assert.equal(after.encounter, null);
  const expected = rules.settleEncounter({ monsters: [{ count: 1, bonus: -1 }, { count: 1, bonus: -1 }], treasureValue: 30, members: [{ id: brom.id, level: 1 }] }).members[0].award;
  assert.ok(expected > 0 && after.xp === Math.floor(expected * (1 + rules.roster.sheetFor(brom).xpBonus / 100)), `xp ${after.xp} from ${expected}`);
  assert.equal((await fights.act({ uid: "kurt", data: { cid: "c1", fid: "f1", rev: 1, rules: fightStore.RULES_VERSION, action: { type: "settle" } } })).code, "settled", "once");
  assert.ok([...store.docs.keys()].some((k) => k.startsWith("oddCampaigns/c1/chat/bob/")), "the lobby chat hears it");
  // a death
  const wyn = await mk("Wyn", "cleric");
  const st2 = { ...state, figures: [{ ...rules.roster.toFigure(wyn, { id: 1, side: "A" }), x: 2, y: 5, placed: true }, gob(2, 15)] };
  assert.equal((await fights.create({ uid: "kurt", name: "Kurt", data: { cid: "c1", fid: "f2", title: "The cellar", rules: fightStore.RULES_VERSION, fight: fightStore.toStored(st2), control: { 1: "bob", 2: "referee" } } })).ok, true);
  const p2 = fightPaths("c1", "f2"), s2 = fightStore.fromStored(store.docs.get(p2.state)); s2.figures[0].hp = -3; store.docs.set(p2.state, fightStore.toStored(s2));
  assert.equal((await fights.act({ uid: "kurt", data: { cid: "c1", fid: "f2", rev: 1, rules: fightStore.RULES_VERSION, action: { type: "settle" } } })).ok, true);
  const w = store.docs.get(characterPaths("c1").character(wyn.id)); assert.equal(w.hp, 0); assert.equal(w.doing, "dead"); assert.equal(w.diedIn, "The cellar");
  assert.equal(w.death.day, w.lastBattle.day);
  assert.equal(w.death.fid, "f2");
  assert.ok(Number.isFinite(w.death.at)); assert.equal(w.xp, 0, "no kills, no treasure");
});
