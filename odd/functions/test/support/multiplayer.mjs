import assert from "node:assert/strict";
import { campaign, cid, lid, root, ok } from "./expedition.mjs";
import { dungeonPath } from "../../dungeon-service.mjs";
import { snapshot } from "../../../exploration-ui.mjs";

const lower = "fosscraig-2";
const record = (g, p) => g.read(root + "/characters/" + p.id);
const fight = (fid) => root + "/fights/" + fid;
const call = (p, op, args = {}) => p.api.world(op, cid, { id: p.id, ...args });
const act = (p, op, args) => ok(p.uid + " " + op, call(p, op, args));
const stand = (p, level) => (level ? act(p, "delveStand", { lid: level }) : act(p, "stand"));

async function createPC(p, name) {
  const character = (op, args) => ok(name + " " + op, p.api.character(op, cid, args));
  const {
    character: { id },
  } = await character("roll");
  await character("basics", { id, name });
  for (const key of ["sword", "torches"]) await character("buy", { id, key });
  await character("finish", { id });
  return id;
}

async function setup({ sharedRoom = false, sameLevel = false } = {}) {
  // Preload only the maps. Each level has its own copy of the same two rooms.
  const saved = campaign().save();
  const level = structuredClone(new Map(saved.docs).get(dungeonPath(cid, lid)));
  saved.docs.push([
    dungeonPath(cid, lower),
    { ...level, id: lower, level: 2, name: "Fosscraig · Level 2" },
  ]);
  const g = campaign({ saved, seed: 7 });
  const { game } = await ok("open", g.client("ref").api.game("open", cid, { name: "Westmark" }));
  const teams = [];
  for (const letter of "ABCD") {
    const pair = [];
    for (const n of [1, 2]) {
      const p = g.client(letter + n);
      await ok("join", p.api.game("join", cid, { code: game.joinCode }));
      p.id = await createPC(p, "Hero " + p.uid);
      pair.push(p);
    }
    const [leader, follower] = pair;
    await act(follower, "party", { ids: [follower.id], with: leader.id });
    assert.equal(record(g, follower).party, leader.id);
    teams.push(pair);
  }
  const [A, B, C, D] = teams;
  assert.equal(new Set(teams.flat().map((p) => record(g, p).owner)).size, 8);
  for (const [p] of [A, B, C]) {
    await act(p, "enter", { place: "road" });
    await act(p, "move", { dir: "NE" });
    if (p === C[0]) {
      g.setDice(6, 3, 2, 5, 5, 1, 2, 3, 4, 3, 4, 5, 6);
      await act(p, "camp");
      assert.equal(record(g, p).encounter.kind, "Goblins");
      await ok("adjust", g.request("ref", "oddWorld", { cid, op: "adjust", id: p.id, number: 1 }));
      continue;
    }
    g.setDice(1);
    await act(p, "camp");
    const { delve } = await act(p, "delveEnter", { lid });
    const party = delve.parties.find((x) => x.id === p.id);
    await act(p, "delveLight", { lid, source: "torch", expected: snapshot(party) });
    if (sharedRoom) continue;
    if (!sameLevel && p === B[0]) {
      await act(p, "delveMove", { lid, to: { x: 3, y: 1 } });
      await act(p, "delveStairs", { lid, dir: "down" });
    }
    const level = record(g, p).under.lid;
    assert.equal(level, sameLevel || p === A[0] ? lid : lower);
    const walk = (x, y = 1) => act(p, "delveMove", { lid: level, to: { x, y } });
    await walk(4);
    await walk(7);
    g.setDice(2);
    await act(p, "delveDoor", { lid: level, at: { x: 8, y: 1 }, act: "force" });
    g.setDice(1, 4, 4);
    await walk(10, 2);
    assert.equal(record(g, p).encounter.lid, level);
  }
  return { g, A, B, C, D };
}

export { lower, record, fight, call, act, stand, createPC, setup };
