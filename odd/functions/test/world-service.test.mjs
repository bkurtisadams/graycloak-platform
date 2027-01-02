import {scopedStore} from "./support/scoped-store.mjs";
// odd/functions/test/world-service.test.mjs — pass 7: the map (oddWorld).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as rules from "../../../packages/odd-chainmail-rules/index.js";
import { createCharacterService } from "../character-service.mjs";
import { createWorldService, worldPaths } from "../world-service.mjs";
import { createFightService, fightPaths } from "../fight-service.mjs";

function memoryStore() {
  const docs = new Map(), copy = (v) => structuredClone(v);
  return {
    docs,
    async run(fn) {
      const staged = new Map(); let wrote = false;
      const tx = {
        ...scopedStore(docs,staged),
        get: async (p) => { assert.equal(wrote, false, "Firestore: every read before any write"); return docs.has(p) ? copy(docs.get(p)) : null; },
        list: async (path) => [...docs.entries()].filter(([k]) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes("/")).map(([, v]) => copy(v)),
        set: (p, d) => { wrote = true; assert.equal(JSON.stringify(d).includes("undefined"), false); staged.set(p, copy(d)); }
      };
      const out = await fn(tx);
      for (const [p, d] of staged) docs.set(p, d);
      return out;
    }
  };
}

/** A game with Kurt refereeing, Bob and Ann playing, Bob's Brom finished; dice are scripted per call. */
function game({ dice = [], withFights = false } = {}) {
  const store = memoryStore();
  store.docs.set("oddCampaigns/c1", { refereeUid: "kurt", referees: [], members: ["kurt", "bob", "ann"], people: { kurt: { name: "Kurt" }, bob: { name: "Bob" }, ann: { name: "Ann" } }, day: 1 });
  let n = 0, i = 0;
  const rollDie = (sides) => { const v = dice[i++]; return v == null ? Math.min(4, sides) : Math.min(v, sides); };
  const roster = createCharacterService({ rules, store, now: () => 1000, rollDie: () => 4, newId: () => `ch${++n}` });
  const fights = withFights ? createFightService({ rules, store, newSeed: () => 7, resolveUser: async () => null, rollDie }) : null;
  const world = createWorldService({ rules, store, now: () => 1000, rollDie, fights });
  const rcall = (uid, data) => roster.handle({ uid, data: { cid: "c1", ...data } });
  const call = (uid, data) => world.handle({ uid, data: { cid: "c1", ...data } });
  const setDice = (...v) => { dice = v; i = 0; };
  return { store, fights, call, rcall, setDice, p: worldPaths("c1") };
}
async function brom(g, uid = "bob", name = "Brom") {
  const id = (await g.rcall(uid, { op: "roll" })).character.id;
  await g.rcall(uid, { op: "basics", id, name }); await g.rcall(uid, { op: "buy", id, key: "sword" });
  const f = await g.rcall(uid, { op: "finish", id }); assert.equal(f.ok, true, f.error);
  return id;
}
/** A day on the road: the walk (its first step rolls for lost), then camp (the day's wandering-monster check). */
async function walkDay(g, uid, id, how, moveDice = [1], campDice = [1]) {
  g.setDice(...moveDice); const m = await g.call(uid, { op: "move", id, ...how });
  if (!m.ok) return { m, c: null };
  g.setDice(...campDice); const c = await g.call(uid, { op: "camp", id });
  return { m, c };
}
const chat = (store, who) => [...store.docs.entries()].filter(([k]) => k.startsWith(`oddCampaigns/c1/chat/${who}/`)).map(([, v]) => v);

test("the map: players know the home village and its ring; the referee sees the whole key", async () => {
  const g = game();
  const m = await g.call("bob", { op: "map" });
  assert.equal(m.ok, true); assert.equal(m.home, "Langstead"); assert.equal(Object.keys(m.hexes).length, 7); assert.equal(m.hexes["0,0"].place, "Langstead"); assert.equal(m.full, false);
  const r = await g.call("kurt", { op: "map" });
  assert.equal(r.full, true); assert.equal(r.hexes["2,-2"].place, "Fosscraig"); assert.ok(Object.keys(r.hexes).length > 60);
  assert.equal((await g.call("eve", { op: "map" })).code, "forbidden");
  assert.ok(g.store.docs.has(g.p.map) && g.store.docs.has(g.p.known), "seeded on first use");
});

test("sight: walking shows the six hexes around each step; a hidden place shows only from its own hex", async () => {
  const g = game(); const id = await brom(g);
  assert.equal((await g.call("kurt", { op: "paint", q: 3, r: -3, place: "Wolf Den", kind: "ruin", hidden: true })).ok, true);
  assert.equal((await g.call("kurt", { op: "paint", q: 2, r: -3, place: "Old Cairn", kind: "ruin" })).ok, true);
  g.setDice(1);
  const r = await g.call("bob", { op: "move", ids: [id], dir: "NE" });
  assert.equal(r.ok, true, r.error); assert.equal(r.place, "Fosscraig");
  let known = g.store.docs.get(g.p.known).hexes;
  assert.ok(known["3,-3"]?.far && !known["3,-3"].place, "a hidden place doesn't show from the next hex");
  assert.equal(known["2,-3"]?.place, "Old Cairn", "an open place shows from the next hex");
  g.setDice(1);
  assert.equal((await g.call("bob", { op: "camp", id })).ok, true);
  g.setDice(1, 1, 1, 1);
  const r2 = await g.call("bob", { op: "move", ids: [id], path: [{ q: 3, r: -3 }] });
  assert.equal(r2.ok, true, r2.error);
  known = g.store.docs.get(g.p.known).hexes;
  assert.equal(known["3,-3"].place, "Wolf Den", "entering its hex finds it"); assert.ok(!known["3,-3"].far);
});

test("walking: a day toward Fosscraig by the track arrives; the hexes become known; the end-of-day check can bring a monster", async () => {
  const g = game(); const id = await brom(g);
  g.setDice(1); // lost? (on a mapped track)
  const r = await g.call("bob", { op: "move", ids: [id], to: { q: 2, r: -2 } });
  assert.equal(r.code, "bad-request", "nobody knows the way to a hex off the players' map");
  const r2 = await g.call("bob", { op: "move", ids: [id], dir: "NE" });
  assert.equal(r2.ok, true, r2.error); assert.equal(r2.day, 2); assert.equal(r2.path.length, 2); assert.equal(r2.place, "Fosscraig"); assert.equal(r2.lost, false);
  assert.equal(r2.spent, 3); assert.equal(r2.left, 0);
  let ch = g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  assert.deepEqual(ch.hex, { q: 2, r: -2 }); assert.equal(ch.where, "Fosscraig"); assert.equal(ch.doing, "road"); assert.equal(ch.day, 2); assert.equal(ch.dayMoved, 3);
  assert.equal((await g.call("bob", { op: "move", ids: [id], dir: "N" })).code, "bad-request", "the day's march is done");
  g.setDice(6, 1, 3); // the day's end: encounter d6=6 on mountains: yes · d8=1 men · d12=3 Brigands (mountain column)
  const c = await g.call("bob", { op: "camp", id });
  assert.equal(c.ok, true, c.error); assert.equal(c.day, 2); assert.equal(c.encounter.type, "men"); assert.equal(c.encounter.kind, "Brigands");
  ch = g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  assert.equal(ch.doing, "encounter"); assert.equal(ch.daysWalked, 1); assert.equal(ch.dayMoved, 0);
  const known = g.store.docs.get(g.p.known).hexes;
  assert.equal(known["1,-1"].t, "clear"); assert.equal(known["2,-2"].place, "Fosscraig"); assert.ok(known["3,-3"]?.far, "the party sees the six hexes around where it stands");
  assert.equal((await g.call("bob", { op: "move", ids: [id], dir: "N" })).code, "bad-request", "an encounter waits on the referee");
  assert.equal((await g.call("bob", { op: "resolve", id })).code, "forbidden");
  assert.equal((await g.call("kurt", { op: "resolve", id })).ok, true);
  assert.equal(g.store.docs.get(`oddCampaigns/c1/characters/${id}`).doing, "road");
  const lines = chat(g.store, "referee").map((e) => e.text);
  assert.ok(lines.some((t) => /Day 2\. Brom walked NE .*reached Fosscraig/.test(t)) && lines.some((t) => /Brigands/.test(t)), lines.join(" | "));
  assert.ok(chat(g.store, "ann").length >= 1, "every player reads the day's line");
  // v1.563.00: the lines are sorted for the chat's chips, and the referee's own say stays in his chat
  const walk = chat(g.store, "ann").find((e) => /walked NE/.test(e.text));
  assert.equal(walk.kind, "travel"); assert.equal(walk.arrive, "Fosscraig"); assert.deepEqual(walk.owners, ["bob"]); assert.doesNotMatch(walk.text, /spent|make camp/);
  assert.equal(chat(g.store, "ann").find((e) => /Brigands/.test(e.text)).kind, "meeting");
  assert.equal(chat(g.store, "referee").find((e) => /The referee let Brom go on/.test(e.text)).kind, "ruling");
  assert.ok(!chat(g.store, "ann").some((e) => /The referee let/.test(e.text)), "a ruling is the referee's own");
});

test("starting a march on a mapped track skips the lost roll", async () => {
  const g = game(), id = await brom(g);
  const { m, c } = await walkDay(g, "bob", id, { dir: "NE" });
  assert.equal(m.place, "Fosscraig");
  assert.equal(c.ok, true, c.error);
  g.setDice(1, 4); // would send a party starting in trackless mountains south
  const back = await g.call("bob", { op: "move", id, path: [{ q: 1, r: -1 }] });
  assert.equal(back.ok, true, back.error);
  assert.equal(back.lost, false);
  assert.deepEqual(back.end, { q: 1, r: -1 });
});

test("lost in the woods: the die picks the direction; six days then rest; camp rolls twice", async () => {
  const g = game(); const id = await brom(g);
  let { m: r, c } = await walkDay(g, "bob", id, { dir: "NW" }); assert.equal(r.ok, true, r.error); assert.equal(c.ok, true, c.error); // lost (on a mapped track); the night's d6=1: nothing
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  assert.equal(r.path.length, 2, "the clear hex and Kingwold by its track (1 + 1), the next wood (2) is too far");
  assert.equal(ch().where, "Kingwold"); assert.equal(ch().doing, "town", "a village: he's in town");
  assert.ok(g.store.docs.get(g.p.known).hexes["-3,0"], "a village teaches its ring");
  const untracked = await g.call("kurt", { op: "paint", q: -2, r: 0, track: false });
  assert.equal(untracked.ok, true, untracked.error);
  ({ m: r, c } = await walkDay(g, "bob", id, { dir: "NE" }, [1, 4])); // starting on woods: lost on a 1 → direction die 4 = S
  assert.equal(r.ok, true, r.error); assert.equal(r.lost, true); assert.equal(r.end.r, 1, "went S instead"); assert.equal(r.left, 0, "a lost party's day is spent");
  for (let d = 0; d < 4; d++) { ({ m: r, c } = await walkDay(g, "bob", id, { dir: "SE" }, [6])); assert.equal(r.ok, true, r.error); assert.equal(c.ok, true, c.error); }
  assert.equal(ch().daysWalked, 6);
  assert.equal((await g.call("bob", { op: "move", ids: [id], dir: "N" })).code, "bad-request", "six days: rest first");
  g.setDice(1, 6, 1, 1); // camp: first check no, second yes → men, Bandits
  r = await g.call("bob", { op: "camp", ids: [id] });
  assert.equal(r.ok, true, r.error); assert.equal(r.encounter.kind, "Bandits"); assert.equal(ch().daysWalked, 0);
});

test("the inn: rest heals Book III's way and moves his clock; the rounds buy a rumour that marks the map", async () => {
  const g = game(); const id = await brom(g);
  g.store.docs.set(`oddCampaigns/c1/characters/${id}`, { ...g.store.docs.get(`oddCampaigns/c1/characters/${id}`), hp: 1 });
  let r = await g.call("bob", { op: "rest", id, days: 1 }); assert.equal(r.ok, true, r.error); assert.equal(r.healed, 0, "nothing the first day");
  r = await g.call("bob", { op: "rest", id, days: 5 }); assert.equal(r.healed, 3, "six consecutive days at the inn"); assert.equal(r.day, 7);
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  assert.equal(ch().hp, 4); assert.equal(ch().day, 7); assert.equal(ch().doing, "town");
  g.setDice(2, 3, 1); // 2d.. cost 2*10+3 = 23 gp; pick rumour 1 of 5
  const gp = ch().coins.gp;
  r = await g.call("bob", { op: "rumour", id }); assert.equal(r.ok, true, r.error); assert.equal(r.cost, 23); assert.match(r.text, /crag/);
  assert.equal(ch().coins.gp, gp - 23);
  const k = g.store.docs.get(g.p.known).hexes["2,-2"]; assert.equal(k.place, "Fosscraig"); assert.equal(k.rumoured, true, "heard of, not seen");
  const rum = (who) => chat(g.store, who).filter((e) => e.rumour);
  assert.equal(rum("bob").length, 1); assert.equal(rum("ann").length, 0, "a rumour is his alone (and the referee's)");
  assert.equal(rum("referee")[0].rumour.truth, true, "the referee sees the flag");
  g.setDice(1, 1, 1); r = await g.call("bob", { op: "rumour", id }); assert.equal(r.ok, true); assert.doesNotMatch(r.text, /crag/, "a fresh one while any are left");
  // the referee writes Kingwold's list
  r = await g.call("kurt", { op: "rumours", place: "Kingwold", list: [{ text: "Wolves.", truth: true }] }); assert.equal(r.count, 1);
  assert.equal((await g.call("bob", { op: "rumours", place: "Kingwold", list: [] })).code, "forbidden");
});

test("the market: a finished character buys at cost and sells at half, only where there is one", async () => {
  const g = game(); const id = await brom(g);
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  const gp = ch().coins.gp;
  let r = await g.call("bob", { op: "shop", id, buy: "dagger" }); assert.equal(r.ok, true, r.error); assert.equal(r.character.coins.gp, gp - 3);
  const i = ch().items.findIndex((x) => x.key === "sword");
  r = await g.call("bob", { op: "shop", id, sell: i }); assert.equal(r.ok, true, r.error); assert.equal(ch().coins.gp, gp - 3 + 5);
  assert.equal((await g.call("ann", { op: "shop", id, buy: "dagger" })).code, "forbidden");
  g.store.docs.set(`oddCampaigns/c1/characters/${id}`, { ...ch(), hex: { q: 2, r: -2 }, where: "Fosscraig" });
  assert.equal((await g.call("bob", { op: "shop", id, buy: "dagger" })).code, "bad-request", "no market on the crag");
  assert.equal((await g.call("bob", { op: "rest", id, days: 2 })).code, "bad-request", "no inn either");
  r = await g.call("bob", { op: "enter", id, place: "road" }); assert.equal(r.ok, true); assert.equal(ch().doing, "road");
});

const MEET = [6, 3, 2, 5, 5, 1, 2, 3, 4, 3, 4, 5, 6];
test("the meeting (pass 9): the day's end rolls how many, surprise and the distance; evade uses Book III's table, then pursuit", async () => {
  const g = game(); const id = await brom(g);
  // walk NE: lost no (on a mapped track); camp: encounter d6=6 on mountains · d8=3 giant · d12=2 Goblins · surprise 5,5 none · sighting 4d6: 1,2,3,4 = 100 yards · number 4d10: 3,4,5,6 = 18 x 10
  const { m, c: r } = await walkDay(g, "bob", id, { dir: "NE" }, [1], MEET);
  assert.equal(m.ok, true, m.error); assert.equal(r.ok, true, r.error); assert.equal(r.encounter.kind, "Goblins");
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  const e = ch().encounter;
  assert.equal(e.number, 180); assert.equal(e.max, 400); assert.equal(e.yards, 100); assert.equal(e.surprise, null); assert.equal(e.monsterKey, "goblin");
  assert.equal(e.speed, "faster", "Brom at 12 against goblins at 6");
  assert.equal((await g.call("bob", { op: "adjust", id, number: 8 })).code, "forbidden");
  assert.equal((await g.call("kurt", { op: "adjust", id, number: 8 })).ok, true); assert.equal(ch().encounter.number, 8);
  // evade: party of 1, 8 of 400 = 2% (<=25%): 50, +25 faster = 75; rolled 40: slipped
  g.setDice(40);
  const ev = await g.call("bob", { op: "evade", id });
  assert.equal(ev.ok, true, JSON.stringify(ev)); assert.equal(ev.outcome, "evaded"); assert.equal(ev.chance, 75);
  assert.equal(ch().doing, "road"); assert.equal(ch().encounter, null); assert.equal(ch().lastEncounter.outcome, "evaded");
  assert.ok(chat(g.store, "ann").some((x) => /evaded the Goblins/.test(x.text)));
});

test("the meeting: a failed evasion is pursued; parley rolls the reaction; stand waits on the referee", async () => {
  const g = game(); const id = await brom(g);
  await walkDay(g, "bob", id, { dir: "NE" }, [1], MEET);
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  // evade: 180/400 = 45%: 70 base +25 faster = 95; rolled 99: fails. pursuit: dir d6=4 (S), goblins not faster so never caught; on d6=5: give up
  g.setDice(99, 4, 50, 5);
  const ev = await g.call("bob", { op: "evade", ids: [id] });
  assert.equal(ev.ok, true, JSON.stringify(ev)); assert.equal(ev.outcome, "escaped"); assert.equal(ev.restOwed, 0.5);
  assert.deepEqual(ch().hex, { q: 2, r: -1 }, "ran a hex S from the crag"); assert.equal(ch().doing, "road");
  // The next northern hex costs more than a half day. Recover before marching.
  g.setDice(1, 1);
  assert.equal((await g.call("bob", { op: "camp", id })).rested, true);
  assert.equal(ch().restOwed, 0);
  // another meeting, this time parley: reaction 2d6 = 4 + 5 = 9 positive
  let r = (await walkDay(g, "bob", id, { dir: "N" }, [6], MEET)).c; assert.equal(r?.encounter?.kind, "Goblins", r?.error);
  g.setDice(4, 5);
  r = await g.call("bob", { op: "parley", id }); assert.equal(r.ok, true, r.error); assert.equal(r.reaction, "positive"); assert.equal(r.outcome, "friendly");
  assert.equal(ch().doing, "road", "friendly: they let the party go on"); assert.equal(ch().encounter, null); assert.equal(ch().lastEncounter.outcome, "friendly");
  // stand
  r = (await walkDay(g, "bob", id, { dir: "N" }, [6], MEET)).c; assert.equal(r?.encounter?.kind, "Goblins", r?.error);
  r = await g.call("bob", { op: "stand", id }); assert.equal(r.outcome, "stand"); assert.equal(ch().encounter.choice, "stand");
  assert.equal(r.fid, null, "no fight service here"); assert.match(ch().encounter.waits, /fight service/);
});

test("the meeting outdoors (6 Dec 2026): a hostile hail opens the fight; wary leaves run or stand; stand opens it", async () => {
  const g = game({ withFights: true }); const id = await brom(g); const ann = await brom(g, "bob", "Ann");
  assert.equal((await g.call("bob", { op: "party", ids: [id, ann] })).ok, true);
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  let r = (await walkDay(g, "bob", id, { dir: "NE" }, [1], MEET)).c; assert.equal(r?.encounter?.kind, "Goblins", r?.error);
  g.setDice(1, 2); // 2d6 = 3: negative
  r = await g.call("bob", { op: "parley", id }); assert.equal(r.ok, true, r.error); assert.equal(r.reaction, "negative"); assert.equal(r.outcome, "attacked");
  assert.ok(r.fid, "the game opened the fight"); assert.equal(g.store.docs.get("oddCampaigns/c1").live.fid, r.fid);
  const st = g.store.docs.get(`oddCampaigns/c1/fights/${r.fid}/server/state`);
  assert.ok(st, "the fight's state is stored");
  const figs = st.state?.figures ?? st.figures;
  assert.equal(figs.filter((f) => f.side === "A").length, 2, "both of the party"); assert.ok(figs.some((f) => f.side === "B" && f.monsterKey === "goblin"), "the goblins");
  assert.ok(figs.filter((f) => f.side === "A").every((f) => f.placed && f.x < figs.find((b) => b.side === "B").x), "the party to the west of them");
  assert.equal(ch().encounter.fid, r.fid); assert.equal((await g.call("bob", { op: "stand", id })).code, "bad-request", "the fight is on already");
  // a fresh game: wary, then stand
  const g2 = game({ withFights: true }); const id2 = await brom(g2);
  r = (await walkDay(g2, "bob", id2, { dir: "NE" }, [1], MEET)).c; assert.equal(r?.encounter?.kind, "Goblins");
  g2.setDice(3, 4); // 7: uncertain
  r = await g2.call("bob", { op: "parley", id: id2 }); assert.equal(r.outcome, "wary");
  assert.equal((await g2.call("bob", { op: "parley", id: id2 })).code, "bad-request", "one hail");
  r = await g2.call("bob", { op: "stand", id: id2 }); assert.equal(r.ok, true, r.error); assert.ok(r.fid, "standing opens the fight");
  // an encounter left by the old code (hailed, waiting on the referee, no fight) may be stood again
  const g3 = game({ withFights: true }); const id3 = await brom(g3);
  r = (await walkDay(g3, "bob", id3, { dir: "NE" }, [1], MEET)).c; assert.equal(r?.encounter?.kind, "Goblins");
  const k3 = `oddCampaigns/c1/characters/${id3}`, old3 = g3.store.docs.get(k3);
  g3.store.docs.set(k3, { ...old3, encounter: { ...old3.encounter, choice: "parley", outcome: "parley", reaction: { result: "negative" } } });
  r = await g3.call("bob", { op: "stand", id: id3 }); assert.equal(r.ok, true, r.error); assert.ok(r.fid, "the old hailed encounter opens its fight");
});

test("Book III's animals are the giant ones: Scorpions at Fosscraig are giant scorpions, rolled, and the fight opens (v1.714.00)", async () => {
  const g = game({ withFights: true }); const id = await brom(g); const ann = await brom(g, "bob", "Ann");
  assert.equal((await g.call("bob", { op: "party", ids: [id, ann] })).ok, true);
  const k = `oddCampaigns/c1/characters/${id}`, ch = () => g.store.docs.get(k);
  const pt=(await g.call("bob",{op:"parties"})).parties.find(p=>p.id===id);
  const change={op:"formation",id,order:[ann,id],abreast:1,membership:pt.membership};
  assert.equal((await g.call("ann",change)).code,"forbidden");
  assert.equal((await g.call("bob",{...change,abreast:4})).ok,false);
  assert.equal((await g.call("bob",{...change,order:[ann,ann]})).ok,false);
  const formed=await g.call("bob",change);
  assert.ok(formed.ok,formed.error);
  assert.equal((await g.call("bob",change)).code,"stale");
  // camp: encounter 6 · mountains d8=5 animals · d12=9 Scorpions · surprise 5,5 · sighting 1,2,3,4 · No. Appearing 2d8 = 2
  const r = (await walkDay(g, "bob", id, { dir: "NE" }, [1], [6, 5, 9, 5, 5, 1, 2, 3, 4, 1, 1])).c;
  assert.equal(r?.encounter?.kind, "Scorpions", r?.error);
  assert.equal(ch().encounter.monsterKey, "giant-scorpion"); assert.equal(ch().encounter.number, 2); assert.equal(ch().encounter.dice, "2d8");
  const s = await g.call("bob", { op: "stand", id }); assert.equal(s.ok, true, s.error); assert.ok(s.fid, "the fight opens");
  const st = g.store.docs.get(`oddCampaigns/c1/fights/${s.fid}/server/state`), figs = st.state?.figures ?? st.figures;
  assert.deepEqual(figs.filter((f) => f.side === "B").map((f) => f.monsterKey), ["giant-scorpion", "giant-scorpion"]);
  const ours=figs.filter(f=>f.side==="A");
  assert.deepEqual(ours.map(f=>f.charId),[ann,id]);
  assert.ok(ours[0].x>ours[1].x && ours[0].y===ours[1].y);
  assert.equal((st.state ?? st).outdoors, true, "an outdoor fight: no underworld pursuit leash");
  // a meeting left by v1.713 (no record, no number, the fight refused): stood again, it rolls the number and opens
  const g2 = game({ withFights: true }); const id2 = await brom(g2), k2 = `oddCampaigns/c1/characters/${id2}`;
  await walkDay(g2, "bob", id2, { dir: "NE" }, [1], [6, 5, 9, 5, 5, 1, 2, 3, 4, 2]);
  g2.store.docs.set(k2, { ...g2.store.docs.get(k2), encounter: { ...g2.store.docs.get(k2).encounter, monsterKey: null, number: null, max: null, dice: null, choice: "stand", outcome: "stand", fid: null, waits: "Scorpions have no fighting statistics yet" } });
  g2.setDice(1,2); const s2 = await g2.call("bob", { op: "stand", id: id2 });
  assert.equal(s2.ok, true, s2.error); assert.ok(s2.fid, "the old meeting opens its fight");
  assert.equal(g2.store.docs.get(k2).encounter.monsterKey, "giant-scorpion"); assert.equal(g2.store.docs.get(k2).encounter.number, 3);
  // legacy toads now load a profile and roll a group
  const g3 = game({ withFights: true }); const id3 = await brom(g3), k3 = `oddCampaigns/c1/characters/${id3}`;
  await walkDay(g3, "bob", id3, { dir: "NE" }, [1], [6, 5, 9, 5, 5, 1, 2, 3, 4, 2]);
  g3.store.docs.set(k3, { ...g3.store.docs.get(k3), encounter: { ...g3.store.docs.get(k3).encounter, kind: "Toads", monsterKey: null, number: null } });
  const s3 = await g3.call("bob", { op: "stand", id: id3 });
  assert.ok(s3.fid,s3.error); assert.equal(g3.store.docs.get(k3).encounter.monsterKey,"giant-toad");
});

test("a titled man on the road (Book III): the Lord's band is rolled at the meeting and waits for the fight", async () => {
  const g = game(); const id = await brom(g);
  // walk NE: lost no · encounter d6=6 on mountains · d8=1 men · d12=4 Lord (mountain column) · then the band's dice (defaults to 3s: 2d6 men = 6, levels, hp...)
  const { m, c: r } = await walkDay(g, "bob", id, { dir: "NE" }, [1], [6, 1, 4]);
  assert.equal(m.ok, true, m.error); assert.equal(r.ok, true, r.error); assert.equal(r.encounter.kind, "Lord");
  const e = g.store.docs.get(`oddCampaigns/c1/characters/${id}`).encounter;
  assert.ok(e.band, "a band"); assert.equal(e.band.leader.level, 9); assert.equal(e.band.leader.cls, "fighter"); assert.equal(e.band.mounted, true);
  assert.ok(e.band.men.length >= 2 && e.band.men.length <= 12 && e.band.men.every((m) => m.level >= 1 && m.level <= 4), "2-12 men of 1st-4th");
  assert.equal(e.number, 1 + e.band.men.length); assert.equal(e.max, 13); assert.equal(e.speed, "even", "Brom afoot at 12 against horse at 18: not twice");
  assert.ok(e.band.leader.items.some((i) => i.key === "plate") && e.band.leader.ready.weapon === "sword", "plate and sword");
  assert.ok(chat(g.store, "referee").some((x) => /a Lord, with \d+ men, mounted/.test(x.text)), chat(g.store, "referee").map((x) => x.text).join(" | "));
  const fig = rules.roster.toFigure(e.band.leader, { id: 1, side: "B" });
  assert.equal(fig.level, 9); assert.equal(fig.ac, 2, "plate and shield"); assert.ok(fig.hp >= 9, "9 hit dice");
});

test("paint (pass 10): the referee edits the key in place; a hex the players know follows", async () => {
  const g = game(); await g.call("bob", { op: "map" });
  assert.equal((await g.call("bob", { op: "paint", q: 1, r: -1, t: "woods" })).code, "forbidden");
  let r = await g.call("kurt", { op: "paint", q: 1, r: -1, t: "woods", track: false }); assert.equal(r.ok, true, r.error); assert.equal(r.hex.t, "woods"); assert.equal(r.hex.track, undefined);
  assert.equal((await g.call("bob", { op: "map" })).hexes["1,-1"].t, "woods", "known already: the players see it");
  r = await g.call("kurt", { op: "paint", q: 3, r: -3, place: "Hoarfell", kind: "castle" }); assert.equal(r.ok, true, r.error);
  const m = await g.call("kurt", { op: "map" }); assert.equal(m.hexes["3,-3"].place, "Hoarfell"); assert.equal(m.places.Hoarfell.kind, "castle");
  assert.equal((await g.call("bob", { op: "map" })).hexes["3,-3"], undefined, "not known: nothing to the players");
  assert.equal((await g.call("kurt", { op: "paint", q: 3, r: -3, t: "lava" })).code, "bad-request");
});

/* ---------- pass 17: parties ---------- */
test("parties (pass 17): a company forms, walks a hex at a time on its leader's say, and splits", async () => {
  const g = game(); const brm = await brom(g), bera = await brom(g, "bob", "Bera"), ada = await brom(g, "ann", "Ada");
  const ch = (id) => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  let m = await g.call("ann", { op: "map" });
  assert.equal(m.parties.length, 3, "everyone in Langstead, each a party of one; Ann sees those in her hex");
  assert.equal((await g.call("ann", { op: "party", ids: [brm] })).code, "forbidden", "nobody conscripts another's character");
  let r = await g.call("bob", { op: "party", ids: [brm, bera] }); assert.equal(r.ok, true, r.error); assert.equal(r.party, brm);
  r = await g.call("ann", { op: "party", ids: [ada], with: bera }); assert.equal(r.ok, true, r.error); assert.equal(r.party, brm, "she joins under their leader");
  assert.equal(r.parties.length, 1); assert.deepEqual(r.parties[0].members.map((x) => x.name), ["Brom", "Bera", "Ada"]); assert.equal(r.parties[0].walks, false, "Ann doesn't lead it");
  assert.equal((await g.call("ann", { op: "move", id: ada, path: [{ q: 1, r: -1 }] })).code, "forbidden", "the leader's player walks the party");
  g.setDice(1);
  r = await g.call("bob", { op: "move", id: bera, path: [{ q: 1, r: -1 }] }); assert.equal(r.ok, true, r.error);
  assert.equal(r.day, 2); assert.equal(r.spent, 1); assert.equal(r.left, 2);
  for (const id of [brm, bera, ada]) { assert.deepEqual(ch(id).hex, { q: 1, r: -1 }); assert.equal(ch(id).dayMoved, 1); assert.equal(ch(id).party, brm); assert.equal(ch(id).day, 2); }
  r = await g.call("bob", { op: "move", id: brm, path: [{ q: 0, r: -1 }, { q: 1, r: -2 }] });
  assert.equal(r.ok, true, r.error); assert.equal(r.day, 2, "the same day"); assert.equal(r.path.length, 2); assert.equal(r.left, 0);
  const day2 = chat(g.store, "ann").filter((e) => e.kind === "travel" && /^Day 2\./.test(e.text));
  assert.equal(day2.length, 1, "the day's walk is one line, added to as the party goes on"); assert.equal((day2[0].text.match(/clear|woods|mountains|hills|swamp/g) ?? []).length, 3, day2[0].text);
  assert.equal((await g.call("bob", { op: "move", id: brm, path: [{ q: 1, r: -1 }] })).code, "bad-request", "the day's march is done");
  // Ann takes Ada her own way: the day she has walked goes with her
  r = await g.call("ann", { op: "party", ids: [ada] }); assert.equal(r.ok, true, r.error); assert.equal(ch(ada).party, ada);
  assert.equal(r.parties.find((x) => x.id === ada).left, 0);
  assert.equal((await g.call("ann", { op: "move", id: ada, path: [{ q: 1, r: -1 }] })).code, "bad-request");
  g.setDice(1); r = await g.call("ann", { op: "camp", id: ada }); assert.equal(r.ok, true, r.error); assert.equal(r.rested, false); assert.equal(ch(ada).daysWalked, 1);
  assert.equal(ch(brm).dayMoved, 3, "the others have not camped yet");
  g.setDice(1); r = await g.call("ann", { op: "move", id: ada, path: [{ q: 1, r: -1 }] }); assert.equal(r.ok, true, r.error); assert.equal(r.day, 3);
  assert.equal((await g.call("ann", { op: "party", ids: [ada], with: brm })).code, "bad-request", "a party forms in one hex");
  // the lead passes; a leader who dies is replaced by the eldest
  assert.equal((await g.call("ann", { op: "lead", id: bera })).code, "forbidden");
  r = await g.call("bob", { op: "lead", id: bera }); assert.equal(r.ok, true, r.error); assert.equal(ch(brm).party, bera);
  g.store.docs.set(`oddCampaigns/c1/characters/${bera}`, { ...ch(bera), doing: "dead" });
  r = await g.call("bob", { op: "parties" });
  const left = r.parties.find((x) => x.members.some((y) => y.id === brm)); assert.equal(left.id, brm); assert.equal(left.members.length, 1);
  assert.ok(chat(g.store, "referee").some((x) => /Ada joined Brom's party/.test(x.text)) && chat(g.store, "referee").some((x) => /Ada went his own way|Ada went/.test(x.text)));
});

test("parties: the walk stops where the day runs out; a path goes hex to hex; strangers elsewhere stay unseen", async () => {
  const g = game(); const brm = await brom(g), ada = await brom(g, "ann", "Ada");
  const ch = (id) => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  g.setDice(1);
  assert.equal((await g.call("bob", { op: "move", id: brm, path: [{ q: 2, r: -2 }] })).code, "bad-request", "not a neighbour");
  // NE (clear, 1), then N of that into what the map really holds: whatever it costs, the walk never overruns the day
  const r = await g.call("bob", { op: "move", id: brm, path: [{ q: 1, r: -1 }, { q: 2, r: -2 }, { q: 3, r: -3 }, { q: 4, r: -4 }] });
  assert.equal(r.ok, true, r.error); assert.ok(r.spent <= 3 && r.path.length < 4 && r.reason !== "arrived", JSON.stringify(r));
  assert.equal(ch(brm).dayMoved, r.spent);
  const seen = (await g.call("ann", { op: "parties" })).parties;
  assert.equal(seen.length, 1, "Ann sees only her own: Brom is over the hill and not hers to see"); assert.equal(seen[0].id, ada);
  assert.equal((await g.call("kurt", { op: "parties" })).parties.length, 2, "the referee sees every party");
});

test("parties: the leader takes the party into the village and out; an encounter is the whole party's, answered by its leader", async () => {
  const g = game(); const brm = await brom(g), ada = await brom(g, "ann", "Ada");
  const ch = (id) => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  await g.call("ann", { op: "party", ids: [ada], with: brm });
  let r = await g.call("bob", { op: "enter", id: brm, place: "road" }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(brm).doing, "road"); assert.equal(ch(ada).doing, "road", "the party goes with its leader");
  r = await g.call("ann", { op: "enter", id: ada, place: "Langstead" }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(ada).doing, "town"); assert.equal(ch(brm).doing, "road", "a member moves only himself");
  assert.equal(ch(ada).party, ada, "entering town separately ends automatic following");
  assert.equal((await g.call("ann",{op:"party",ids:[ada],with:brm})).ok,false);
  await g.call("ann",{op:"enter",id:ada,place:"road"});
  assert.equal((await g.call("ann",{op:"party",ids:[ada],with:brm})).ok,true);
  g.setDice(1); r = await g.call("bob", { op: "move", id: brm, path: [{ q: 1, r: -1 }] }); assert.equal(r.ok, true, r.error);
  g.setDice(...MEET); r = await g.call("bob", { op: "camp", id: brm }); assert.equal(r.encounter?.kind, "Goblins", r.error);
  assert.equal(ch(ada).doing, "encounter"); assert.equal(ch(brm).doing, "encounter");
  assert.equal((await g.call("ann", { op: "evade", id: ada })).code, "forbidden", "the leader answers for the party");
  assert.equal((await g.call("ann", { op: "party", ids: [ada] })).code, "bad-request", "nobody slips off while an encounter waits");
  r = await g.call("bob", { op: "stand", id: brm }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(ada).encounter.choice, "stand");
  r = await g.call("kurt", { op: "resolve", id: ada }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(brm).doing, "road"); assert.equal(ch(ada).doing, "road", "resolved for the whole party");
});

test("the campaign day runs by the calendar: those in town are carried on, a party out in the wilderness keeps its own days (v1.565.00)", async () => {
  const g = game(); const id = await brom(g); const DAY = 86400000, ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  const camp = () => g.store.docs.get("oddCampaigns/c1"), clock = (daysAgo) => g.store.docs.set("oddCampaigns/c1", { ...camp(), clock: { day: 1, at: 1000 - daysAgo * DAY } });
  clock(3); // three days of actual time since the clock started: it is day 4
  g.setDice(1); let r = await g.call("bob", { op: "move", ids: [id], dir: "NE" });
  assert.equal(r.ok, true, r.error); assert.equal(r.day, 5, "he set out from town on the campaign's day 4: his first day's walk is day 5");
  g.setDice(1); await g.call("bob", { op: "camp", id });
  assert.equal(ch().doing, "road");
  clock(10); // a week more goes by at home
  g.setDice(1); r = await g.call("bob", { op: "move", ids: [id], to: { q: 0, r: 0 } });
  assert.equal(r.ok, true, r.error); assert.equal(r.day, 6, "out in the wilderness his own days count, not the calendar's");
  g.store.docs.set(`oddCampaigns/c1/characters/${id}`, { ...ch(), hex: { q: 0, r: 0 }, where: "Langstead", doing: "town" });
  const m = await g.call("bob", { op: "map" });
  assert.equal(m.parties.find((x) => x.members.some((y) => y.id === id)).day, 11, "back in town, the campaign day carries him on");
});

test("giving: an item or gold passes to a character standing with him, by the shop's rules for what he may carry (v1.569.00)", async () => {
  const g = game(); const brom_ = brom, bromId = await brom_(g, "bob", "Brom"), leal = await brom_(g, "bob", "Leal"), ada = await brom_(g, "ann", "Ada");
  const ch = (id) => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  const gold0 = ch(bromId).coins.gp, i = ch(bromId).items.findIndex((x) => x.key === "sword"); assert.ok(i >= 0);
  let r = await g.call("bob", { op: "give", id: bromId, to: leal, gp: 5 });
  assert.equal(r.ok, true, r.error); assert.equal(ch(bromId).coins.gp, gold0 - 5); assert.equal(r.other.coins.gp, ch(leal).coins.gp);
  assert.match((await g.call("bob", { op: "give", id: bromId, to: leal, gp: 99999 })).error, /he has/);
  const had = ch(leal).items.filter((x) => x.key === "sword").length;
  r = await g.call("bob", { op: "give", id: bromId, to: leal, item: i });
  assert.equal(r.ok, true, r.error); assert.equal(r.gave, "Sword"); assert.ok(!ch(bromId).items.some((x) => x.key === "sword")); assert.equal(ch(leal).items.filter((x) => x.key === "sword").length, had + 1);
  assert.equal(ch(bromId).coins.gp, gold0 - 5, "no gold changes hands for a gift"); assert.notEqual(ch(bromId).ready?.weapon, "sword");
  assert.match((await g.call("ann", { op: "give", id: bromId, to: ada, gp: 1 })).error, /not your character/);
  r = await g.call("bob", { op: "give", id: bromId, to: ada, gp: 1 }); assert.equal(r.ok, true, r.error);
  assert.ok([...g.store.docs.entries()].some(([k, v]) => k.includes("/chat/ann/") && /Brom gave Ada 1 gp/.test(v.text)), "a gift between players is told");
  // out on the road, only his own party
  g.store.docs.set(`oddCampaigns/c1/characters/${leal}`, { ...ch(leal), doing: "road", hex: { q: 1, r: -1 }, where: "clear" });
  assert.match((await g.call("bob", { op: "give", id: bromId, to: leal, gp: 1 })).error, /isn't with him/);
});

test("the marching order in a village: each player places his own, and two days' rest heals a point (v1.570.00)", async () => {
  const g = game(); const a = await brom(g, "bob", "Brom"), b = await brom(g, "bob", "Leal"), c = await brom(g, "ann", "Ada");
  const ch = (id) => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  let r = await g.call("bob", { op: "march", id: a, order: [b, a] });
  assert.equal(r.ok, true, r.error); assert.equal(ch(b).march, 0); assert.equal(ch(a).march, 1);
  assert.match((await g.call("bob", { op: "march", id: a, order: [c, a] })).error, /not your character/);
  assert.equal((await g.call("kurt", { op: "march", id: a, order: [c, a, b] })).ok, true, "the referee places anyone");
  g.store.docs.set(`oddCampaigns/c1/characters/${a}`, { ...ch(a), hp: 1, maxHp: 6 });
  r = await g.call("bob", { op: "rest", id: a, days: 2 }); assert.equal(r.healed, 1, "one point after the second day");
});

test("meeting: whoever is behind is moved up to the other's day; the company's tokens move together or not at all (v1.571.00)", async () => {
  const g = game(); const a = await brom(g, "bob", "Brom"), b = await brom(g, "bob", "Leal"), c = await brom(g, "ann", "Ada");
  const ch = (id) => g.store.docs.get(`oddCampaigns/c1/characters/${id}`), set = (id, more) => g.store.docs.set(`oddCampaigns/c1/characters/${id}`, { ...ch(id), ...more });
  set(a, { day: 12 }); set(b, { day: 19 });
  let r = await g.call("bob", { op: "give", id: a, to: b, gp: 1 }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(a).day, 19, "the giver was behind: he is moved up"); assert.equal(ch(b).day, 19);
  set(c, { day: 30 });
  r = await g.call("ann", { op: "party", ids: [c], with: a }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(a).day, 30, "joined by one who is ahead, the party goes on from her day"); assert.equal(ch(c).day, 30);
  assert.equal(ch(b).day, 19, "Leal is no part of that party: his day stands");
  r = await g.call("bob", { op: "spots", id: a, spots: [{ id: a, x: 100, y: 120 }, { id: b, x: 126, y: 120 }] }); assert.equal(r.ok, true, r.error);
  assert.deepEqual([ch(a).spot, ch(b).spot], [{ x: 100, y: 120 }, { x: 126, y: 120 }]);
  r = await g.call("bob", { op: "spots", id: a, spots: [{ id: a, x: 300, y: 300 }, { id: c, x: 326, y: 300 }] });
  assert.match(r.error, /not your character/); assert.deepEqual(ch(a).spot, { x: 100, y: 120 }, "one refused: nobody moved");
});

test("the strongbox at the inn, and the heir: what is put away isn't carried, and comes out again (v1.573.00)", async () => {
  const g = game(); const id = await brom(g, "bob", "Brom"), ann = await brom(g, "ann", "Ada");
  const ch = () => g.store.docs.get(`oddCampaigns/c1/characters/${id}`);
  const gold = ch().coins.gp, i = ch().items.findIndex((x) => x.key === "sword");
  let r = await g.call("bob", { op: "stow", id, gp: 5 }); assert.equal(r.ok, true, r.error);
  assert.equal(ch().coins.gp, gold - 5); assert.deepEqual(ch().strongbox, { Langstead: { gp: 5, items: [] } });
  r = await g.call("bob", { op: "stow", id, item: i }); assert.equal(r.ok, true, r.error); assert.equal(r.what, "Sword");
  assert.ok(!ch().items.some((x) => x.key === "sword")); assert.deepEqual(ch().strongbox.Langstead.items, [{ key: "sword", qty: 1 }]); assert.equal(ch().coins.gp, gold - 5, "no gold changes hands");
  assert.match((await g.call("bob", { op: "fetch", id, gp: 99 })).error, /5 gp in the strongbox/);
  assert.match((await g.call("ann", { op: "fetch", id, gp: 1 })).error, /not your character/);
  r = await g.call("bob", { op: "fetch", id, item: 0 }); assert.equal(r.ok, true, r.error); assert.ok(ch().items.some((x) => x.key === "sword"));
  r = await g.call("bob", { op: "fetch", id, gp: 5 }); assert.equal(r.ok, true, r.error); assert.equal(ch().coins.gp, gold); assert.deepEqual(ch().strongbox, {}, "an empty box is no box");
  r = await g.call("bob", { op: "heir", id, name: "  Brand ", relation: "his brother" }); assert.equal(r.ok, true, r.error); assert.deepEqual(ch().heir, { name: "Brand", relation: "his brother" });
  r = await g.call("bob", { op: "heir", id, name: "" }); assert.equal(ch().heir ?? null, null, "no name: no heir");
  // no inn, no strongbox
  g.store.docs.set(`oddCampaigns/c1/characters/${id}`, { ...ch(), doing: "road", hex: { q: 1, r: -1 }, where: "clear" });
  assert.match((await g.call("bob", { op: "stow", id, gp: 1 })).error, /no inn here/);
});

test("men-at-arms (v1.574.00): a week of notices at the inn, the men who answer hired, paid by the month, and gone when unpaid", async () => {
  const g = game(); const id = await brom(g), path = `oddCampaigns/c1/characters/${id}`;
  const ch = () => g.store.docs.get(path), set = (o) => g.store.docs.set(path, { ...ch(), ...o });
  set({ coins: { ...ch().coins, gp: 50 }, doing: "town" });
  assert.equal((await g.call("bob", { op: "notice", id, gp: 100, types: ["lightFoot"] })).code, "bad-request", "100 gp at the least");
  assert.equal((await g.call("bob", { op: "hire", id, type: "lightFoot", n: 1 })).code, "bad-request", "nobody is waiting until notices are posted");
  set({ coins: { ...ch().coins, gp: 400 }, hp: 1, maxHp: 6 });
  assert.equal((await g.call("bob", { op: "notice", id, gp: 300, types: ["longbow"] })).code, "bad-request", "a village has no Longbowmen");
  assert.equal((await g.call("ann", { op: "notice", id, gp: 300, types: ["archer"] })).code, "forbidden");
  // 300 gp in a village: 60%. Light Foot d%=60 (they come), 1d6=4; Heavy Foot d%=61 (they don't); Archers d%=10, 1d6=2
  g.setDice(60, 4, 61, 10, 2);
  let r = await g.call("bob", { op: "notice", id, gp: 300, types: ["lightFoot", "heavyFoot", "archer", "longbow"] });
  assert.equal(r.ok, true, r.error); assert.deepEqual(r.found, { lightFoot: 4, archer: 2 }); assert.equal(r.day, 8, "the week passes");
  assert.equal(ch().coins.gp, 100); assert.equal(ch().day, 8); assert.equal(ch().hp, 4, "a week at the inn is a week's rest"); assert.equal(ch().notice.place, "Langstead");
  assert.ok(chat(g.store, "bob").some((e) => /posted notices at The Ox and Ford for a week \(300 gp\)\. 4 Light Foot, 2 Archers answered; no Heavy Foot\./.test(e.text) && e.kind === "travel"));
  assert.equal(chat(g.store, "ann").some((e) => /posted notices/.test(e.text)), false, "his own business");
  assert.equal((await g.call("bob", { op: "hire", id, type: "lightFoot", n: 5 })).code, "bad-request", "only four answered");
  assert.equal((await g.call("bob", { op: "hire", id, type: "heavyFoot", n: 1 })).code, "bad-request");
  r = await g.call("bob", { op: "hire", id, type: "lightFoot", n: 3 });
  assert.equal(r.ok, true, r.error); assert.equal(r.cost, 6); assert.deepEqual(ch().troops, { men: { lightFoot: 3 }, paidTo: 38 }); assert.equal(ch().coins.gp, 94); assert.deepEqual(ch().notice.found, { lightFoot: 1, archer: 2 });
  r = await g.call("bob", { op: "hire", id, type: "archer", n: 2 });
  assert.equal(r.cost, 10); assert.deepEqual(ch().troops, { men: { lightFoot: 3, archer: 2 }, paidTo: 38 }); assert.equal(ch().coins.gp, 84);
  // pay day: 16 gp a month. Resting 30 days brings day 38 and one month due
  r = await g.call("bob", { op: "rest", id, days: 30 });
  assert.equal(r.day, 38); assert.equal(ch().coins.gp, 68); assert.equal(ch().troops.paidTo, 68);
  assert.ok(chat(g.store, "bob").some((e) => /Brom paid his men-at-arms 16 gp; they are paid to day 68\./.test(e.text)));
  assert.equal((await g.call("bob", { op: "hire", id, type: "lightFoot", n: 1 })).code, "bad-request", "those who answered don't wait more than a week");
  r = await g.call("bob", { op: "dismiss", id, type: "archer", n: 1 });
  assert.equal(r.ok, true, r.error); assert.deepEqual(ch().troops.men, { lightFoot: 3, archer: 1 });
  // the month he cannot pay, they go
  set({ coins: { ...ch().coins, gp: 5 } });
  r = await g.call("bob", { op: "rest", id, days: 30 });
  assert.equal(ch().troops, null); assert.equal(ch().coins.gp, 5);
  assert.ok(chat(g.store, "bob").some((e) => /could not pay his men-at-arms \(3 Light Foot, 1 Archer; 11 gp a month\) and they left his service/.test(e.text)));
  // nothing written when the notice is refused for want of gold
  const lines = chat(g.store, "bob").length;
  assert.equal((await g.call("bob", { op: "notice", id, gp: 100, types: ["archer"] })).code, "bad-request"); assert.equal(chat(g.store, "bob").length, lines);
});

test("retainers (v1.577.00): sought at the inn, hired on Book I's two dice, loyalty kept from the players, and released", async () => {
  const g = game(); const id = await brom(g), path = (x) => `oddCampaigns/c1/characters/${x}`;
  const ch = (x = id) => g.store.docs.get(path(x)), set = (o) => g.store.docs.set(path(id), { ...ch(), ...o });
  set({ coins: { ...ch().coins, gp: 500 }, doing: "town", abilities: { ...ch().abilities, cha: 13 } });
  assert.equal((await g.call("bob", { op: "offer", id, gp: 100 })).code, "bad-request", "nobody waits until one is sought");
  assert.equal((await g.call("bob", { op: "seek", id, cls: "paladin", method: "notices" })).code, "bad-request");
  assert.equal((await g.call("ann", { op: "seek", id, cls: "fighter", method: "notices" })).code, "forbidden");
  // the round of the inns in a village, 20 in 100 a day: day one 1d6=3 (30 gp), d%=50, nobody; day two 1d6=2 (20 gp), d%=20, one comes
  g.setDice(3, 50, 2, 20);
  let r = await g.call("bob", { op: "seek", id, cls: "fighter", method: "inns", days: 5 });
  assert.equal(r.ok, true, r.error); assert.equal(r.found, true); assert.equal(r.days, 2); assert.equal(r.spent, 50); assert.equal(ch().coins.gp, 450); assert.equal(ch().day, 3);
  const name = ch().applicant.name; assert.ok(name && ch().applicant.cls === "fighter");
  assert.equal((await g.call("bob", { op: "offer", id, gp: 50 })).code, "bad-request", "100 gp at the least");
  // 100 gp, Charisma 13 (+1): 3+4+1 = 8, uncertain; he stays, and wants more
  g.setDice(3, 4);
  r = await g.call("bob", { op: "offer", id, gp: 100, terms: "share" });
  assert.equal(r.ok, true, r.error); assert.equal(r.result, "Uncertain"); assert.equal(r.accepted, false); assert.equal(ch().coins.gp, 450, "no gold changes hands"); assert.equal(ch().applicant.last, 100);
  assert.equal((await g.call("bob", { op: "offer", id, gp: 100 })).code, "bad-request", "a better offer, not the same one");
  // 200 gp: 3+4 +1 offer +1 Charisma = 9, accepts. Then his own dice: 18 for abilities, 3 for gold, 1 for hit points; loyalty 3d6 = 2,3,4 +1 = 10
  g.setDice(3, 4, ...Array(18).fill(3), 4, 4, 4, 5, 7, 2, 3, 4); // (the 7 goes to his record's id)
  r = await g.call("bob", { op: "offer", id, gp: 200, terms: "share" });
  assert.equal(r.ok, true, r.error); assert.equal(r.accepted, true); assert.equal(ch().coins.gp, 250); assert.equal(ch().applicant, null);
  const rid = r.retainer.id, ret = ch(rid);
  assert.equal(ret.name, name); assert.equal(ret.cls, "fighter"); assert.equal(ret.level, 1); assert.equal(ret.status, "ready"); assert.equal(ret.owner, "bob"); assert.equal(ret.doing, "town");
  assert.deepEqual(ret.retainer, { of: id, ofName: "Brom", terms: "share", offer: 200, since: 3, place: "Langstead" });
  assert.ok(ret.items.some((i) => i.key === "sword") && ret.items.some((i) => i.key === "mail"), "equipped from his own 120 gp");
  assert.equal(ret.party, ch().party ?? id, "he travels with his master"); assert.deepEqual(ch().hirelings, [{ id: rid, name }]);
  assert.equal(JSON.stringify(ret).includes("loyal"), false, "nothing of his loyalty is on the record a player can read");
  assert.deepEqual(g.store.docs.get(g.p.loyalty).of[rid], { score: 10, dice: [2, 3, 4], charisma: 1, bonus: 0, hirer: id, day: 3 });
  assert.ok(chat(g.store, "referee").some((e) => /loyalty to Brom: 3d6 \[2,3,4\] \+1 Charisma = 10: average/.test(e.text) && e.kind === "ruling"));
  assert.equal(chat(g.store, "bob").some((e) => /loyalty/.test(e.text)), false, "the player is not told");
  assert.ok(chat(g.store, "bob").some((e) => /2d6 \[3,4\] \+1 for the offer \+1 for Charisma = 9\. He accepts, and enters Brom's service\./.test(e.text)));
  assert.equal((await g.call("kurt", { op: "map" })).loyalty[rid].score, 10, "the referee's map request carries it");
  assert.equal((await g.call("bob", { op: "map" })).loyalty, undefined);
  assert.equal((await g.call("bob", { op: "seek", id: rid, cls: "fighter", method: "notices" })).code, "bad-request", "a retainer hires nobody");
  // released: he is the referee's again
  r = await g.call("bob", { op: "release", id: rid });
  assert.equal(r.ok, true, r.error); assert.equal(ch(rid).retainer, null); assert.equal(ch(rid).owner ?? null, null); assert.deepEqual(ch(rid).viewers, []); assert.deepEqual(ch().hirelings, []);
  assert.equal(g.store.docs.get(g.p.loyalty).of[rid], undefined);
  // the Charisma limit
  set({ abilities: { ...ch().abilities, cha: 3 } });
  g.store.docs.set(path("x1"), { ...ch(rid), id: "x1", retainer: { of: id } });
  assert.match((await g.call("bob", { op: "seek", id, cls: "cleric", method: "notices" })).error, /Charisma 3: he may keep 1 and has 1/);
});

test("the referee's hand (6 Dec 2026): abilities, hit points, experience, coin, gear, death and life, where he stands", async () => {
  const g = game(); const id = await brom(g); const ann = await brom(g, "bob", "Ann");
  assert.equal((await g.call("bob", { op: "party", ids: [id, ann] })).ok, true);
  const ch = (x = id) => g.store.docs.get(`oddCampaigns/c1/characters/${x}`);
  assert.equal((await g.call("bob", { op: "gm", id, set: { hp: 1 } })).code, "forbidden", "players can't");
  let r = await g.call("kurt", { op: "gm", id, set: { abilities: { str: 18, cha: 25 }, maxHp: 12, hp: 9, coins: { gp: 500 } } });
  assert.equal(r.ok, true, r.error);
  assert.equal(ch().abilities.str, 18); assert.equal(ch().abilities.cha, 18, "3 to 18"); assert.equal(ch().maxHp, 12); assert.equal(ch().hp, 9); assert.equal(ch().coins.gp, 500);
  r = await g.call("kurt", { op: "gm", id, set: { xp: 4000 } }); assert.equal(ch().xp, 4000); assert.equal(ch().level, rules.levelForXp("fighter", 4000));
  r = await g.call("kurt", { op: "gm", id, set: { level: 1 } }); assert.equal(ch().level, 1); assert.equal(ch().xp, 0, "xp brought into the level's range");
  r = await g.call("kurt", { op: "gm", id, set: { give: { key: "plate" } } }); assert.equal(r.ok, true, r.error); assert.ok(ch().items.some((i) => i.key === "plate"));
  const swordAt = ch().items.findIndex((i) => i.key === "sword");
  r = await g.call("kurt", { op: "gm", id, set: { take: swordAt } }); assert.ok(!ch().items.some((i) => i.key === "sword")); assert.equal(ch().ready?.weapon ?? null, null, "a weapon taken is no longer in hand");
  r = await g.call("kurt", { op: "gm", id, set: { alive: false } }); assert.equal(ch().doing, "dead"); assert.equal(ch().hp, 0);
  assert.ok(Number.isFinite(ch().death.at));
  r = await g.call("kurt", { op: "gm", id, set: { alive: true } }); assert.notEqual(ch().doing, "dead"); assert.equal(ch().hp, 12); assert.equal(ch().diedIn, undefined); assert.equal(ch().death, undefined);
  r = await g.call("kurt", { op: "gm", id, set: { hex: { q: 2, r: -2 } } }); assert.equal(r.ok, true, r.error);
  assert.deepEqual(ch().hex, { q: 2, r: -2 }); assert.deepEqual(ch(ann).hex, { q: 2, r: -2 }, "his party goes with him"); assert.equal(ch().where, "Fosscraig"); assert.equal(ch().doing, "road", "a ruin is not a town");
  r = await g.call("kurt", { op: "gm", id: ann, set: { place: "Langstead", alone: true } }); assert.equal(r.ok, true, r.error);
  assert.equal(ch(ann).where, "Langstead"); assert.equal(ch(ann).doing, "town"); assert.equal(ch(ann).party, ann, "taken out of the party"); assert.deepEqual(ch().hex, { q: 2, r: -2 }, "Brom stays");
  assert.equal((await g.call("kurt", { op: "gm", id, set: {} })).code, "bad-request", "nothing to change");
  assert.ok(chat(g.store, "referee").some((e) => /The referee changed Brom: .*dead/.test(e.text))); assert.ok(!chat(g.store, "bob").some((e) => /The referee changed/.test(e.text)), "the referee's own line");
});

test("the world bible's places (6 Dec 2026): the hamlets are on the map; a rumour finds the dragon's hidden lair", async () => {
  const g = game(); const id = await brom(g);
  const ref = await g.call("kurt", { op: "map" });
  for (const v of ["Highcote", "Delvham", "Oxley", "Ashford", "The Old Delving", "Sceatha's lair"]) assert.ok(ref.places[v], `${v} is a place`);
  assert.equal(ref.hexes["2,-5"].hidden, true, "the lair is hidden");
  const known = () => g.store.docs.get(g.p.known).hexes;
  assert.ok(!known()["2,-5"], "the players don't know it");
  g.setDice(1, 1, 7); // the round: 10 + 1 gp; the seventh rumour, about Sceatha
  const r = await g.call("bob", { op: "rumour", id }); assert.equal(r.ok, true, r.error); assert.match(r.text, /Sceatha/);
  assert.equal(known()["2,-5"].place, "Sceatha's lair", "the rumour names the place, hidden or not"); assert.ok(known()["2,-5"].rumoured);
});

test("O8: a cautious band accepts only the server quote, once, from the leader", async () => {
  const g=game(), id=await brom(g);
  await walkDay(g,"bob",id,{dir:"NE"},[1],MEET);
  const path="oddCampaigns/c1/characters/"+id, ch=()=>g.store.docs.get(path);
  g.store.docs.set(path,{...ch(),coins:{gp:50,sp:7},encounter:{...ch().encounter,number:2}});
  g.setDice(3,4);
  const hail=await g.call("bob",{op:"parley",id});
  assert.equal(hail.outcome,"wary");
  const offer=ch().encounter.terms;
  assert.equal(offer.gp,40);
  assert.equal((await g.call("ann",{op:"parley",id,offer})).ok,false);
  assert.equal((await g.call("bob",{op:"parley",id,offer:{...offer,gp:1}})).ok,false);
  assert.equal(ch().coins.gp,50);
  assert.equal((await g.call("bob",{op:"parley",id,offer})).outcome,"friendly");
  assert.deepEqual(ch().coins,{gp:10,sp:7});
  assert.equal(ch().lastEncounter.reaction.total,9);
  assert.equal((await g.call("bob",{op:"parley",id,offer})).ok,false);
  assert.equal(ch().coins.gp,10);
});

test("O8: surprised in woods starts at ten, speed modifiers still apply",()=>{
  const ev=speed=>rules.wilderness.evasionChance({partySize:3,woods:true,surprise:"monsters",speed}).chance;
  assert.equal(ev("even"),10);
  assert.equal(ev("faster"),35);
  assert.equal(ev("slower"),0);
});

test("O8: pursuit can exceed three hexes, and a faster pursuer can catch before double speed",async()=>{
  const g=game({withFights:true}),id=await brom(g);
  await walkDay(g,"bob",id,{dir:"NE"},[1],MEET);
  const path="oddCampaigns/c1/characters/"+id, c=g.store.docs.get(path);
  g.store.docs.set(path,{...c,encounter:{...c.encounter,partyMove:12,monsterMove:15,speed:"even"}});
  g.setDice(100, 4,99,1, 1,99,1, 4,99,1, 1,99,1, 4,1,6);
  const ev=await g.call("bob",{op:"evade",id});
  assert.equal(ev.outcome,"caught",JSON.stringify(ev.log));
  assert.equal(ev.restOwed,2.5);
  assert.deepEqual(ev.end,{q:2,r:-1});
  assert.deepEqual(g.store.docs.get("oddCampaigns/c1/fights/"+ev.fid).wild.hex,ev.end);
});

import { roadSnapshot } from "../../travel-plan.mjs";
test("a second tab cannot replay a confirmed march or camp", async () => {
  const g = game(), id = await brom(g);
  const send = data => g.call("bob", {id,...data});
  await send({op:"enter",place:"road"});
  const snapshot = async () => roadSnapshot((await g.call("bob",{op:"parties"})).parties.find(p=>p.id===id));
  g.setDice(1,1);
  for(const action of [{op:"move",path:[{q:1,r:-1}]},{op:"camp"}]){
    const request = {...action,expected:await snapshot()};
    const result = await send(request);
    assert.equal(result.ok,true,result.error);
    const after = await snapshot();
    assert.equal((await send(request)).code,"stale");
    assert.deepEqual(await snapshot(),after);
  }
});

for (const stay of [false,true]) test("O13 follower " + (stay?"stays in town":"takes the road alone") + " and remains independent", async () => {
  const g=game(), b=await brom(g), a=await brom(g,"ann","Ada");
  const ch=id=>g.store.docs.get(g.p.character(id));
  const joined=await g.call("ann",{op:"party",ids:[a],with:b});
  const stamp=joined.parties.find(p=>p.id===b).membership;
  const leave=stay?{op:"party",ids:[a]}:{op:"enter",id:a,place:"road",alone:true};
  assert.equal((await g.call("bob",leave)).code,"forbidden");
  assert.ok((await g.call("ann",{...leave,groups:{[a]:stamp}})).ok);
  assert.equal(ch(a).party,a);
  assert.equal(ch(a).doing,stay?"town":"road");
  const saved=structuredClone(ch(a));
  const depart={op:"enter",id:b,place:"road"};
  assert.equal((await g.call("bob",{...depart,groups:{[b]:stamp}})).code,"stale");
  assert.equal(ch(b).doing,"town");
  assert.ok((await g.call("bob",depart)).ok);
  g.setDice(1);
  assert.ok((await g.call("bob",{op:"move",id:b,path:[{q:1,r:-1}]})).ok);
  assert.deepEqual(ch(a),saved);
  const fresh=await g.call("ann",{op:"parties"});
  assert.equal(fresh.parties.find(p=>p.id===a).walks,true);
});

test("O13 transfer survives reconnect, blocks stale actions and permits referee recovery", async()=>{
  const g=game(), b=await brom(g), a=await brom(g,"ann","Ada");
  const joined=await g.call("ann",{op:"party",ids:[a],with:b});
  const stamp=joined.parties.find(p=>p.id===b).membership;
  assert.equal((await g.call("ann",{op:"lead",id:a})).code,"forbidden");
  assert.ok((await g.call("bob",{op:"lead",id:a,groups:{[a]:stamp}})).ok);
  assert.equal((await g.call("bob",{op:"camp",id:b})).code,"forbidden");
  assert.equal((await g.call("ann",{op:"party",ids:[a],groups:{[a]:stamp}})).code,"stale");
  const refresh=await g.call("ann",{op:"parties"});
  assert.ok(refresh.parties.find(p=>p.id===a).walks);
  assert.ok((await g.call("kurt",{op:"lead",id:b})).ok);
  assert.ok((await g.call("bob",{op:"party",ids:[b]})).ok);
  assert.equal(g.store.docs.get(g.p.character(a)).party,a);
});

test("a saved company survives a split, resumes with the chosen leader and never moves another player's PC", async()=>{
  const g=game(), a=await brom(g), b=await brom(g,"bob","Brin"), other=await brom(g,"ann","Ada");
  const read=async(uid="bob")=>(await g.call(uid,{op:"companyRead"})).company;
  const start=await read(), save={op:"companySave",name:"The Watch",ids:[b,a],stamp:start.stamp};
  assert.equal((await g.call("bob",{...save,ids:[a,other]})).code,"forbidden");
  const r=await g.call("bob",save);
  assert.ok(r.ok,r.error);assert.equal(r.party,b);
  assert.deepEqual((await read()).ids,[b,a]);
  assert.equal((await read("ann")).name,"");
  assert.equal((await g.call("bob",save)).code,"stale");
  assert.ok((await g.call("bob",{op:"party",ids:[a]})).ok);
  const split=await read();
  assert.equal(split.name,"The Watch");
  assert.deepEqual(split.ids,[b,a]);
  assert.equal(new Set(split.members.map(m=>m.party)).size,2);
  assert.ok((await g.call("bob",{...save,stamp:split.stamp})).ok);
  assert.ok((await g.call("bob",{op:"enter",id:b,place:"road"})).ok);
  for(const id of [a,b])assert.equal(g.store.docs.get(g.p.character(id)).doing,"road");
  assert.equal(g.store.docs.get(g.p.character(other)).doing,"town");
  assert.equal((await g.call("bob",{...save,stamp:(await read()).stamp})).ok,false);
  assert.ok((await g.call("bob",{op:"companyForget",stamp:(await read()).stamp})).ok);
  assert.equal((await read()).name,"");
  assert.equal(g.store.docs.get(g.p.character(a)).party,b);
});

test("company limit is per player, referee configured and enforced on ordinary joins", async()=>{
  const g=game(),ids=[];
  for(const name of ["One","Two","Three","Four","Five"])ids.push(await brom(g,"bob",name));
  const other=await brom(g,"ann","Ada");
  const read=async()=> (await g.call("bob",{op:"companyRead"})).company;
  const save={op:"companySave",ids,name:"Five",stamp:(await read()).stamp};
  assert.equal((await read()).limit,4);
  assert.equal((await g.call("bob",save)).ok,false);
  for(const op of ["party","move","camp"])assert.equal((await g.call("bob",{op,ids})).code,"full");
  assert.ok((await g.call("bob",{...save,ids:ids.slice(0,4)})).ok);
  assert.ok((await g.call("ann",{op:"party",ids:[other],with:ids[0]})).ok);
  assert.equal((await g.call("bob",{op:"party",ids:[ids[4]],with:ids[0]})).code,"full");
  assert.equal((await g.call("bob",{op:"companyLimit",limit:5})).code,"forbidden");
  assert.ok((await g.call("kurt",{op:"companyLimit",limit:5})).ok);
  assert.equal((await read()).limit,5);
  assert.ok((await g.call("bob",{op:"party",ids:[ids[4]],with:ids[0]})).ok);
});

test("company formation persists independently of leadership and rejects invalid orders atomically",async()=>{
  const g=game(),a=await brom(g),b=await brom(g,"bob","Kef"),other=await brom(g,"ann","Ada");
  const read=async()=> (await g.call("bob",{op:"companyRead"})).company;
  const save={op:"companySave",stamp:(await read()).stamp,name:"Foxes",ids:[a,b]};
  for(const order of [[a],[b,b],[other,a],[b,a,a],"other"]){
    assert.equal((await g.call("bob",{...save,order})).ok,false);
    assert.deepEqual((await read()).ids,[]);
  }
  assert.ok((await g.call("bob",{...save,order:[b,a]})).ok);
  const after=await read();
  assert.deepEqual(after.ids,[a,b]);
  assert.deepEqual(after.order,[b,a]);
  assert.equal(g.store.docs.get(g.p.character(b)).party,a);
  assert.equal(g.store.docs.get(g.p.character(b)).march,0);
  assert.equal(g.store.docs.get(g.p.character(a)).march,1);
  assert.equal((await g.call("bob",{...save,order:[a,b]})).code,"stale");
});

test("weekly inn recruits are shared, hired once with advertised stats, and leave private applicants intact",async()=>{
  const g=game(),id=await brom(g),other=await brom(g,"ann","Ada");
  const ch=id=>g.store.docs.get(g.p.character(id));
  const applicant={place:"Langstead",name:"Giles",cls:"cleric",day:1,last:0};
  for(const key of [id,other])g.store.docs.set(g.p.character(key),{...ch(key),coins:{gp:600},applicant});
  const list=()=>g.call("bob",{op:"recruits",id});
  assert.equal((await g.call("ann",{op:"recruits",id})).code,"forbidden");
  const first=await list();
  assert.ok(first.ok,first.error);
  assert.equal(first.candidates.length,2);
  assert.deepEqual((await g.call("ann",{op:"recruits",id:other})).candidates,first.candidates);
  const c=first.candidates[0],offer={op:"recruit",id,candidate:c.id,gp:100,terms:"share"};
  assert.equal((await g.call("bob",{...offer,gp:99})).ok,false);
  assert.equal((await g.call("bob",{...offer,gp:700})).ok,false);
  g.setDice(3,4);
  assert.ok((await g.call("bob",offer)).open);
  assert.equal((await list()).candidates[0].minimum,101);
  assert.equal((await g.call("bob",offer)).ok,false);
  assert.equal(ch(id).coins.gp,600);
  g.setDice(6,6);
  const hire=await g.call("bob",{...offer,gp:150});
  assert.ok(hire.accepted,hire.error);
  assert.equal(hire.retainer.name,c.name);
  assert.equal(hire.retainer.hp,c.hp);
  assert.deepEqual(hire.retainer.items.map(i=>i.key),c.kit);
  assert.equal(hire.retainer.party,id);
  assert.equal(ch(id).coins.gp,450);
  assert.deepEqual(ch(id).applicant,applicant);
  assert.equal((await g.call("ann",{...offer,id:other})).code,"stale");
  assert.equal(ch(other).coins.gp,600);
  assert.equal((await list()).candidates.length,1);
  assert.ok(!JSON.stringify(await list()).includes("loyalty"));
  g.store.docs.set(g.p.campaign,{...g.store.docs.get(g.p.campaign),day:8});
  assert.equal((await g.call("bob",{...offer,candidate:first.candidates[1].id})).code,"stale");
  assert.equal((await list()).week,2);
  assert.equal((await list()).candidates.length,2);
});

test("recruitment depends on settlement size, available Charisma and the individual hirer's reaction",async()=>{
  const g=game(),id=await brom(g),other=await brom(g,"ann","Ada");
  function place(who,where){
    const {q,r}=rules.westmark.PLACES[where],p=g.p.character(who);
    g.store.docs.set(p,{...g.store.docs.get(p),hex:{q,r},where,coins:{gp:500}});
  }
  const list=()=>g.call("bob",{op:"recruits",id});
  place(id,"Brantham");
  assert.equal((await list()).candidates.length,3);
  place(id,"Aldburgh");place(other,"Aldburgh");
  const board=await list();
  assert.equal(board.candidates.length,4);
  assert.equal(new Set(board.candidates.map(c=>c.cls)).size,4);
  const offer={op:"recruit",id,candidate:board.candidates[0].id,gp:100,terms:"wages"};
  g.setDice(1,1);
  assert.equal((await g.call("bob",offer)).accepted,false);
  assert.equal((await list()).candidates[0].declined,true);
  assert.equal((await g.call("bob",offer)).ok,false);
  assert.equal((await g.call("ann",{op:"recruits",id:other})).candidates[0].declined,false);
  const who=g.store.docs.get(g.p.character(other));
  g.store.docs.set(g.p.character(other),{...who,abilities:{...who.abilities,cha:3}});
  g.setDice(6,6);
  assert.ok((await g.call("ann",{...offer,id:other})).accepted);
  assert.equal((await g.call("ann",{...offer,id:other,candidate:board.candidates[1].id})).ok,false);
  assert.ok((await g.call("bob",{op:"enter",id,place:"road"})).ok);
  assert.equal((await list()).ok,false);
});

test("contract payroll charges only completed months and prevents stale, unauthorized or unpaid release",async()=>{
  const g=game(),id=await brom(g),get=k=>g.store.docs.get(g.p.character(k));
  const set=(k,patch)=>g.store.docs.set(g.p.character(k),{...get(k),...patch});
  set(id,{coins:{gp:200}});
  const board=await g.call("bob",{op:"recruits",id});
  const offer={op:"recruit",id,candidate:board.candidates[0].id,gp:100,terms:"share",rate:15};
  assert.equal((await g.call("bob",{...offer,rate:0})).ok,false);
  g.setDice(6,6);
  const r=(await g.call("bob",offer)).retainer.id;
  const ledger=async()=> (await g.call("bob",{op:"companyRead"})).company.contracts[0];
  assert.equal((await ledger()).next,31);
  set(id,{day:30});
  assert.equal((await ledger()).due,0);
  set(id,{day:62});
  assert.equal((await ledger()).due,30);
  assert.equal((await g.call("bob",{op:"release",id:r})).ok,false);
  const pay={op:"contractPay",id:r,due:30,paidThrough:1};
  assert.equal((await g.call("ann",pay)).code,"forbidden");
  const before=get(r).coins.gp;
  set(id,{coins:{gp:29}});
  assert.equal((await g.call("bob",pay)).ok,false);
  assert.equal(get(r).coins.gp,before);
  set(id,{coins:{gp:100}});
  assert.ok((await g.call("bob",pay)).ok);
  assert.equal(get(id).coins.gp,70);
  assert.equal(get(r).coins.gp,before+30);
  assert.equal((await ledger()).next,91);
  assert.equal((await g.call("bob",pay)).code,"stale");
  assert.equal(get(id).coins.gp,70);
  assert.ok((await g.call("bob",{op:"release",id:r})).ok);
  assert.equal(get(r).served.contract.paid,30);
});

test("legacy wage agreements begin on activation without retroactive charges",async()=>{
  const g=game(),id=await brom(g),r=await brom(g,"bob","Jen");
  const path=g.p.character(r);
  g.store.docs.set(path,{...g.store.docs.get(path),day:130,retainer:{of:id,terms:"wages",since:1}});
  const start={op:"contractStart",id:r,rate:12};
  const result=await g.call("bob",start);
  assert.equal(result.contract.paidThrough,130);
  assert.equal(result.paid,0);
  assert.equal((await g.call("bob",start)).ok,false);
});

test("P5.1 handing travel leadership to a new member preserves formation and positions",async()=>{
  const g=game(),a=await brom(g),b=await brom(g,"bob","Kef"),c=await brom(g,"ann","Ada");
  const stamp=(await g.call("bob",{op:"companyRead"})).company.stamp;
  assert.ok((await g.call("bob",{op:"companySave",name:"Watch",ids:[a,b],order:[b,a],abreast:2,stamp})).ok);
  const joined=await g.call("ann",{op:"party",ids:[c],with:a});
  assert.ok(joined.ok,joined.error);
  const result=await g.call("bob",{op:"lead",id:c});
  assert.ok(result.ok,result.error);
  const pt=result.parties.find(p=>p.id===c);
  assert.equal(pt.abreast,2);
  assert.deepEqual(pt.order,[b,a,c]);
  assert.equal(pt.members[0].id,c);
});

test("M6 · all Westmark rows and variants have outdoor counts and combat profiles",()=>{
  const W=rules.wilderness;
  for(const kind of new Set(Object.values({...W.MEN,...W.KINDS}).flat())){
    if(W.LEADERS[kind]) continue;
    for(let i=1;i<=(W.KIND_RECORDS[kind]?.length??1);i++){
      const m=W.wildernessRecord(rules.MONSTERS,kind,()=>i);
      assert.ok(m?.attack && m.hd.count>0,kind);
      const lo=W.outdoorNumber(kind,m,()=>1),hi=W.outdoorNumber(kind,m,n=>n);
      assert.ok(lo.n>0 && lo.n<=hi.n && hi.n===hi.max,kind);
      if(W.KINDS.animals.includes(kind)) assert.deepEqual([lo.n,hi.n],[2,16]);
      assert.equal(W.wildernessRecord(rules.MONSTERS,kind,assert.fail,m.key),m);
    }
  }
});

test("M6 · terrain thresholds and short columns use their exact die sizes",()=>{
  const W=rules.wilderness;
  for(const [terrain,lost,meet] of [["clear",1,1],["woods",2,2],["river",1,2],["swamp",3,3],["mountains",2,3],["desert",3,2],["city",0,1]]){
    const faces=[1,2,3,4,5,6];
    assert.equal(faces.filter(n=>W.isLost(terrain,n)).length,lost);
    assert.equal(faces.filter(n=>W.hasEncounter(terrain,n)).length,meet);
  }
  for(const [terrain,row,dice] of [["city",2,[4,8]],["desert",1,[6,6]],["woods",7,[8,8]],["clear",4,[8,4]]]){
    const seen=[];
    W.wanderingMonster(terrain,n=>{seen.push(n);return seen.length===1?row:n},{optionalAnimals:true});
    assert.deepEqual(seen,dice);
  }
});

test("M6 · both hydra ranges carry the generated head count and HP into battle",async()=>{
  for(const [row,die,heads] of [[11,1,7],[12,3,12]]){
    const g=game({withFights:true}),id=await brom(g);
    const {c}=await walkDay(g,"bob",id,{dir:"NE"},[6],[6,8,row,5,5,1,2,3,4,die]);
    assert.ok(c.encounter);
    const enc=g.store.docs.get(`oddCampaigns/c1/characters/${id}`).encounter;
    assert.equal(enc.heads,heads);
    assert.equal(enc.number,1);
    const r=await g.call("bob",{op:"stand",id});
    assert.ok(r.fid,r.error);
    const st=g.store.docs.get(`oddCampaigns/c1/fights/${r.fid}/server/state`);
    const foe=(st.state??st).figures.find(f=>f.side==="B");
    assert.deepEqual([foe.monsterKey,foe.heads,foe.hp],["hydra",heads,6*heads]);
  }
});

test("M6 · Book II giant frequencies and repeated printed rows",()=>{
  const W=rules.wilderness;
  const giants=Array.from({length:10},(_,i)=>W.recordKeyFor("Giants",n=>{assert.equal(n,10);return i+1;}));
  assert.deepEqual(giants,[...Array(6).fill("giant-hill"),"giant-stone","giant-frost","giant-fire","giant-cloud"]);
  for(const [terrain,type,count] of [["clear","animals",2],["river","swimmer",2],["mountains","dragon",2],["swamp","undead",2]]){
    const types=Array.from({length:8},(_,i)=>W.wanderingMonster(terrain,n=>n===8?i+1:1).type);
    assert.equal(types.filter(x=>x===type).length,count);
  }
});

test("M7 · 180 goblins survive reload, reinforce in waves, and cannot award early victory",async()=>{
  const g=game({withFights:true}),id=await brom(g);
  await walkDay(g,"bob",id,{dir:"NE"},[6],MEET);
  const r=await g.call("bob",{op:"stand",id});
  assert.ok(r.fid,r.error);
  const path=`oddCampaigns/c1/fights/${r.fid}/server/state`;
  const {fromStored,toStored,rngOf}=rules.fightStore;
  const s=fromStored(g.store.docs.get(path));
  assert.equal(s.force.total,180);
  assert.equal(s.force.reserve,156);
  const view=rules.fightView.viewFor(s,{uid:"bob"});
  assert.equal(view.force.reserve,156);
  assert.equal(view.entry,undefined);
  const exit=fromStored(toStored(s));
  exit.figures[0].hp=0;
  rules.fightRunner.checkOver(exit);
  assert.equal(exit.winner,"B");
  const deploy=st=>{
    st.step="init";
    const r=rules.fightRunner.apply(st,{type:"begin-round"},rngOf(st));
    assert.ok(r.ok,r.error);
    return r.events.find(e=>e.type==="reinforcements");
  };
  while(s.force.reserve){
    for(const b of s.figures.filter(f=>f.side==="B")) b.hp=0;
    rules.fightRunner.checkOver(s);
    assert.equal(s.phase,"fight");
    const old=s.force.reserve;
    const replay=fromStored(toStored(s));
    const e=deploy(s);
    assert.equal(e.count,Math.min(8,old));
    assert.equal(s.force.reserve,old-e.count);
    assert.deepEqual(deploy(replay),e);
    assert.deepEqual(toStored(s),toStored(replay));
    const fresh=s.figures.slice(-e.count);
    assert.ok(fresh.every(b=>b.hp>0 && s.control[b.id]==="game" && b.inv));
    assert.equal(new Set(fresh.map(f=>f.x+","+f.y)).size,e.count);
  }
  assert.equal(s.force.arrivals,156);
  assert.equal(new Set(s.figures.map(f=>f.id)).size,181);
  for(const f of s.figures.filter(f=>f.side==="B")) f.hp=0;
  rules.fightRunner.checkOver(s);
  assert.equal(s.winner,"A");
});

test("M7 · hired ranks exchange one simultaneous Chainmail attack per formation",()=>{
  const figures=[];
  for(let i=1;i<=6;i++){
    const a=rules.roster.toFigure(rules.menAtArms.soldier("heavyFoot",i),{id:i,side:"A"});
    figures.push({...a,placed:true,x:3,y:i,facing:0,hiredBy:"bob",troop:"heavyFoot",hpSet:false},
      {id:10+i,placed:true,x:4,y:i,facing:4,side:"B",kind:"monster",monsterKey:"goblin",name:"Goblin "+i,ac:6});
  }
  const s={figures,width:10,height:10,walls:Array.from({length:10},()=>Array(10).fill(false)),chests:[]};
  rules.fightStart.openFight(s,70);
  rules.reserves.muster(s,40);
  s.round=1;
  for(const f of figures) f.target=f.side==="A"?f.id+10:f.id-10;
  const result=rules.melee.resolveMeleeRound(s,()=>0.99);
  assert.equal(s.force.massRounds,1);
  assert.equal(result.cards.length,1);
  assert.match(result.cards[0].title[0].text,/Chainmail mass melee/);
  assert.ok(result.fell.length>0);
  assert.equal(new Set(result.fell).size,result.hits.length);
});

test("M7 · maximum natural force, restart, retreat and one-time settlement",async()=>{
  const g=game({withFights:true}),id=await brom(g);
  await walkDay(g,"bob",id,{dir:"NE"},[6],[...MEET.slice(0,-4),10,10,10,10]);
  const {fid}=await g.call("bob",{op:"stand",id});
  const p=fightPaths("c1",fid),read=k=>g.store.docs.get(p[k]);
  const act=(uid,type)=>g.fights.act({uid,data:{cid:"c1",fid,rev:read("fight").rev,
    rules:rules.fightStore.RULES_VERSION,action:{type}}});
  assert.equal(read("state").force.reserve,376);
  assert.equal((await g.call("kurt",{op:"resolve",id})).ok,false);
  read("state").force.reserve=100;
  assert.ok((await act("kurt","restart")).ok);
  const s=read("state");
  assert.equal(s.force.reserve,376);
  s.figures[0].status="withdrew";
  s.figures[1].hp=0;
  rules.fightRunner.checkOver(s);
  assert.equal(s.phase,"over");
  const result=await act("bob","settle");
  assert.ok(result.ok,result.error);
  const {remaining,force}=read("fight").settled;
  assert.equal(remaining,399);
  assert.equal(force.arrivals,0);
  assert.equal(force.reserve,376);
  assert.equal((await act("bob","settle")).ok,false);
});

test("M8 · restricted settings, stale writes, recorded rolls and scaled evasion maximum",async()=>{
  const g=game(),id=await brom(g);
  const get={op:"encounterDesk"};
  const save={op:"encounterSave",revision:0,previous:"referee",mode:"small",percent:50,shift:1,faces:2,regional:false};
  for(const request of [get,save]) assert.equal((await g.call("bob",request)).code,"forbidden");
  assert.equal((await g.call("kurt",{...get,scope:"../other"})).code,"bad-request");
  for(const bad of [{mode:"fake"},{percent:0},{faces:4},{shift:2},{regional:"false"}])
    assert.equal((await g.call("kurt",{...save,...bad})).code,"bad-request");
  assert.equal((await g.call("kurt",save)).settings.revision,1);
  assert.equal((await g.call("kurt",save)).code,"stale");
  await walkDay(g,"bob",id,{dir:"NE"},[6],[3,...MEET.slice(1)]);
  const read=()=>g.store.docs.get(g.p.character(id)).encounter;
  assert.deepEqual([read().kind,read().number,read().max],["Goblins",90,200]);
  const report=(await g.call("kurt",get)).reports[0];
  assert.deepEqual(report.checks,[3]);
  assert.deepEqual(report.tableDice,["d8=3","d12=2"]);
  assert.deepEqual([report.threshold,report.raw,report.rawMax,report.number,report.max],[3,180,400,90,200]);
  assert.equal((await g.call("kurt",{...save,previous:"small",revision:1,percent:100})).ok,true);
  assert.equal(read().number,90);
  assert.equal(read().generation,undefined);
  assert.equal((await g.call("bob",{op:"map"})).reports,undefined);
});

test("M8 · two quiet rest checks occupy one report and history stays bounded",async()=>{
  const g=game(),id=await brom(g);
  const path=g.p.reports;
  g.store.docs.set(path,{generation:Array.from({length:40},(_,i)=>({day:40-i}))});
  g.setDice(1,1);
  const result=await g.call("bob",{op:"camp",id});
  assert.ok(result.ok,result.error);
  const {reports}=await g.call("kurt",{op:"encounterDesk"});
  assert.equal(reports.length,40);
  assert.deepEqual(reports[0].checks,[1,1]);
  assert.equal(reports.at(-1).day,2);
});

test("G1: adjusted Lord's band shares one roster and deploys the exact count",async()=>{
  const g=game({withFights:true}), id=await brom(g), other=await brom(g,"bob","Ann");
  await g.call("bob",{op:"party",ids:[id,other]});
  await walkDay(g,"bob",id,{dir:"NE"},[1],[6,1,4]);
  const enc=who=>g.store.docs.get("oddCampaigns/c1/characters/"+who).encounter;
  const initial=enc(id), adjust=number=>g.call("kurt",{op:"adjust",id,number});
  assert.equal((await adjust(14)).ok,false);
  assert.equal((await adjust(13)).ok,true);
  assert.equal(enc(id).band.men.length,12);
  assert.deepEqual(enc(id).band.men.slice(0,initial.number-1),initial.band.men);
  assert.deepEqual(enc(other),enc(id));
  assert.equal((await adjust(1)).ok,true);
  assert.deepEqual(enc(id).band.leader,initial.band.leader);
  assert.equal(enc(other).band.men.length,0);
  const r=await g.call("bob",{op:"stand",id});
  assert.ok(r.fid,r.error);
  const state=g.store.docs.get("oddCampaigns/c1/fights/"+r.fid+"/server/state");
  assert.equal((state.state??state).figures.filter(f=>f.side==="B").length,1);
  assert.equal((await adjust(0)).ok,false);
});

test("G1: invalid counts never dismiss, zero releases every member once",async()=>{
  const g=game(), id=await brom(g), other=await brom(g,"bob","Ann");
  await g.call("bob",{op:"party",ids:[id,other]});
  await walkDay(g,"bob",id,{dir:"NE"},[1],[6,5,9,5,5,1,2,3,4,3,3]);
  const ch=who=>g.store.docs.get("oddCampaigns/c1/characters/"+who);
  const adjust=number=>g.call("kurt",{op:"adjust",id,number});
  for(const n of ["",null,-1,1.5,5001]) assert.equal((await adjust(n)).ok,false);
  assert.equal(ch(id).encounter.number,6);
  assert.equal((await g.call("bob",{op:"adjust",id,number:0})).ok,false);
  assert.equal((await adjust(0)).outcome,"dismissed");
  for(const who of [id,other]){
    assert.equal(ch(who).doing,"road");
    assert.equal(ch(who).encounter,null);
  }
  assert.equal((await adjust(0)).ok,false);
});

test("G1: regional swamp animals replace only the second undead result",()=>{
  const W=rules.wilderness;
  for(let face=1;face<=8;face++){
    const sample=optionalAnimals=>{
      const dice=[face,1];
      return W.wanderingMonster("swamp",()=>dice.shift(),{optionalAnimals});
    };
    if(face!==7) assert.deepEqual(sample(true),sample(false));
    else {
      assert.equal(sample(false).type,"undead");
      assert.equal(sample(true).kind,"Tyrannosaurus Rex");
    }
  }
});

test("Headquarters restricts rest to controlled company members and rejects stale purchases",async()=>{
  const g=game(), a=await brom(g), b=await brom(g,"bob","Bera"), guest=await brom(g,"ann","Ada");
  const get=id=>g.store.docs.get(g.p.character(id));
  const send=(ids,days)=>g.call("bob",{op:"companyRest",place:"Langstead",ids,days,expected:ids.map(id=>rules.roster.townSnapshot(get(id)))});
  assert.equal((await send([a,b],2)).ok,false);
  await g.call("bob",{op:"party",ids:[a,b]});
  await g.call("ann",{op:"party",ids:[guest],with:a});
  get(a).hp=1; get(a).spellsSpent=["sleep"];
  assert.equal((await send([a,guest],2)).code,"forbidden");
  assert.equal((await send([a],0)).ok,false);
  assert.equal(get(a).hp,1);
  const r=await send([a,b],2);
  assert.ok(r.ok,r.error);
  assert.equal(get(a).hp,2);assert.equal(get(b).day,3);
  assert.deepEqual(get(a).remembered,["sleep"]);
  const buy={op:"resupply",place:"Langstead",id:a,keys:["torches","oil"],expected:[rules.roster.townSnapshot(get(a))]};
  const before=get(a).coins.gp;
  assert.equal((await g.call("ann",buy)).code,"forbidden");
  assert.equal((await g.call("bob",{...buy,keys:["oil","oil"]})).ok,false);
  const order=await g.call("bob",buy);
  assert.ok(order.ok,order.error);
  assert.equal((await g.call("bob",buy)).code,"stale");
  assert.equal(get(a).coins.gp,before-3);
  get(a).coins.gp=1;
  assert.equal((await g.call("bob",{...buy,expected:[rules.roster.townSnapshot(get(a))]})).ok,false);
  assert.equal(get(a).coins.gp,1);
});

test("Hiro and Skeleton 2 cannot strike or shoot across a blocked diagonal",()=>{
  const s={width:5,height:5,walls:Array.from({length:5},()=>Array(5).fill(false))};
  const a={x:1,y:1},b={x:2,y:2};
  for(const [x,y] of [[1,2],[2,1]]){
    s.walls[y][x]=true;
    for(const [f,t] of [[a,b],[b,a],[{x:0,y:0,size:2},b]]){
      assert.equal(rules.board.meleeContact(s,f,t),false);
      assert.equal(rules.board.lineOfSight(s,f,t),false);
    }
    s.walls[y][x]=false;
  }
  assert.ok(rules.board.meleeContact(s,a,b));
  assert.ok(rules.board.lineOfSight(s,b,a));
});

async function largeBattle(total){
  const g=game({withFights:true}),id=await brom(g);
  await walkDay(g,"bob",id,{dir:"NE"},[6],MEET);
  const {fid}=await g.call("bob",{op:"stand",id});
  const paths=fightPaths("c1",fid),read=k=>g.store.docs.get(paths[k]);
  const s=rules.fightStore.fromStored(read("state"));
  rules.reserves.muster(s,total);
  return {s,g,id,paths,fid,read};
}

test("G10 · full-force morale checks once per threshold, surviving waves slow and replay",async()=>{
  const {s}=await largeBattle(36);
  const line=s.figures.filter(f=>f.side==="B");
  const check=(st,dice)=>rules.fightRunner.moralePass(st,()=>dice);
  for(const f of line.slice(0,11))f.hp=0;
  assert.deepEqual(check(s,0),[]);
  line[11].hp=0;
  const first=check(s,0.99);
  assert.equal(first[0].sideTotal,36);
  assert.equal(first[0].holds,true);
  assert.equal(s.force.wave,4);
  assert.deepEqual(check(s,0),[]);
  for(const f of line)f.hp=0;
  const copy=rules.fightStore.fromStored(rules.fightStore.toStored(s));
  const routed=check(s,0);
  assert.equal(routed[0].threshold,2);
  assert.equal(routed.at(-1).reason,"rout");
  assert.equal(s.force.stoodDown,12);
  assert.equal(s.force.reserve,0);
  rules.fightRunner.checkOver(s);
  assert.equal(s.winner,"A");
  assert.equal(check(copy,.99)[0].holds,true);
  assert.equal(copy.force.wave,2);
  copy.round++;
  const events=[];
  rules.reserves.reinforce(copy,()=>.2,events);
  rules.reserves.reinforce(copy,()=>.2,events);
  assert.equal(events.length,1);
  assert.equal(events[0].count,2);
  assert.deepEqual(check(copy,0),[]);
});

test("G10 · a wiped front can rout reserves without converting them to kills or XP",async()=>{
  const {s,g,paths,fid,read,id}=await largeBattle(72);
  const ch=g.store.docs.get(g.p.character(id));
  const monster=rules.MONSTERS.find(m=>m.key===s.entry.key);
  const kills=rules.settleEncounter({monsters:Array(24).fill(monster.hd),members:[{id,level:ch.level,fought:true,lootCut:1}]});
  const expected=rules.recovery.forecast(ch,kills.members[0].award,ch.hp);
  for(const f of s.figures)if(f.side==="B")f.hp=0;
  rules.fightRunner.moralePass(s,()=>0);
  rules.fightRunner.checkOver(s);
  assert.equal(s.force.stoodDown,48);
  g.store.docs.set(paths.state,rules.fightStore.toStored(s));
  const r=await g.fights.act({uid:"bob",data:{cid:"c1",fid,rev:read("fight").rev,
    rules:rules.fightStore.RULES_VERSION,action:{type:"settle"}}});
  assert.ok(r.ok,r.error);
  const settled=read("fight").settled;
  assert.equal(settled.remaining,48);
  assert.equal(settled.awards[0].xp,expected.gained);
  assert.match(g.store.docs.get(g.p.character(id)).lastBattle.forceSummary,/48 reserves routed/);
  assert.equal(settled.result,"Field held");
  assert.equal(settled.force.withdrawal,"rout");
});

test("G10 · morale exemptions and occupied entry lanes protect live troops",async()=>{
  const {s}=await largeBattle(30);
  const line=s.figures.filter(f=>f.side==="B");
  for(const f of line)f.monsterKey="troll";
  s.entry.key="troll";
  for(const f of line.slice(0,12))f.hp=0;
  assert.deepEqual(rules.fightRunner.moralePass(s,()=>0),[]);
  s.entry.cells=[{x:line[12].x,y:line[12].y,facing:4}];
  s.round++;
  rules.reserves.reinforce(s,()=>0,[]);
  assert.equal(s.force.blocked,true);
  assert.equal(s.force.reserve,6);
  line[12].hp=0;
  s.round++;
  rules.reserves.reinforce(s,()=>0,[]);
  assert.equal(s.force.blocked,false);
  assert.equal(s.force.arrivals,1);
});

test("G10 · 500 opponents retain unique identities and bounded deployments and documents",async()=>{
  const {s}=await largeBattle(500);
  assert.equal(s.entry.cells,null);
  for(let i=0;i<65 && s.force.reserve;i++){
    for(const f of s.figures)if(f.side==="B")f.hp=0;
    s.round++;
    const events=[];
    rules.reserves.reinforce(s,()=>0.5,events);
    assert.ok(events[0].count>0 && events[0].count<=8);
    assert.equal(s.force.reserve+s.figures.length-1,500);
  }
  assert.equal(s.force.arrivals,476);
  assert.equal(new Set(s.figures.map(f=>f.id)).size,501);
  const stored=rules.fightStore.toStored(s),view=rules.fightView.viewFor(s,{uid:"bob"});
  assert.ok(Buffer.byteLength(JSON.stringify(stored))<800000);
  assert.ok(Buffer.byteLength(JSON.stringify(view))<400000);
  assert.ok(!view.entry && !view.rngState);
});

test("Inn party rest heals each wound independently and leaves unrelated guests alone",async()=>{
  const g=game(), a=await brom(g), b=await brom(g,"bob","Bera"), other=await brom(g,"bob","Cal");
  const get=id=>g.store.docs.get(g.p.character(id));
  const ids=[a,b];
  assert.ok((await g.call("bob",{op:"party",ids})).ok);
  Object.assign(get(a),{hp:2,maxHp:3});
  Object.assign(get(b),{hp:1,maxHp:4,restDays:1,restThrough:1});
  const before=structuredClone(get(other));
  const request={op:"companyRest",place:"Langstead",ids,days:5,expected:ids.map(id=>rules.roster.restSnapshot(get(id)))};
  const r=await g.call("bob",request);
  assert.ok(r.ok,r.error);
  assert.deepEqual(ids.map(id=>[get(id).hp,get(id).day]),[[3,6],[4,6]]);
  assert.equal((await g.call("bob",request)).code,"stale");
  assert.deepEqual(get(other),before);
});
