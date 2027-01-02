// M0: a characterization suite. Keep the isolation checks when M1 replaces
// the explicitly labelled single-fight expectations.
import test from "node:test";
import assert from "node:assert/strict";
import { campaign, cid, lid, root, ok, playBattle } from "../functions/test/support/expedition.mjs";
import { dungeonPath } from "../functions/dungeon-service.mjs";
import { snapshot } from "../exploration-ui.mjs";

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

async function setup({ sharedRoom = false } = {}) {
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
    if (p === B[0]) {
      await act(p, "delveMove", { lid, to: { x: 3, y: 1 } });
      await act(p, "delveStairs", { lid, dir: "down" });
    }
    const level = record(g, p).under.lid;
    assert.equal(level, p === A[0] ? lid : lower);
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

function checkFight(g, pair, fid) {
  assert.ok(fid);
  const header = g.read(fight(fid));
  assert.deepEqual(header.players, pair.map((p) => p.uid).sort());
  for (const p of pair) {
    assert.equal(record(g, p).encounter.fid, fid);
    assert.ok(g.read(fight(fid) + "/views/" + p.uid));
  }
}

function checkWait(g, pair, result) {
  assert.equal(result.fid, null);
  for (const p of pair) {
    const e = record(g, p).encounter;
    assert.equal(e.waits, "another fight is under way");
    assert.equal(e.fid, null);
  }
}

test("M0 limitation | Level 1 blocks Level 2 and wilderness, then both can retry", async (t) => {
  const { g, A, B, C, D } = await setup();
  const { fid } = await stand(A[0], lid);
  checkFight(g, A, fid);
  const initial = g.read(fight(fid) + "/server/state");
  const [below, road] = await Promise.all([stand(B[0], lower), stand(C[0])]);
  checkWait(g, B, below);
  checkWait(g, C, road);
  assert.deepEqual(g.read(fight(fid) + "/server/state"), initial);
  const others = () => [...B, ...C, ...D].map((p) => record(g, p));
  const before = others();
  for (const p of [...B, ...C, ...D]) assert.equal(g.read(fight(fid) + "/views/" + p.uid), null);

  // Drops a committed Ready response, checks a stale reply, reconnects and
  // verifies both clients resume at the same revision without duplicate events.
  t.after(() => A.forEach((p) => p.api.closeFight()));
  await playBattle({ players: A, bob: A[0], fid, interrupt: true });
  assert.equal(A[0].header.winner, "A");
  const results = await Promise.all(A.map((p) => p.send({ type: "settle" })));
  assert.deepEqual(results.map((r) => (r.ok ? "ok" : r.code)).sort(), ["ok", "settled"]);
  assert.deepEqual(others(), before);
  const paid = A.map((p) => record(g, p));
  for (const ch of paid) {
    assert.ok(ch.xp > 0);
    assert.equal(ch.lastBattle.fid, fid);
    assert.equal(ch.encounter, null);
  }
  assert.equal((await A[0].send({ type: "settle" })).code, "settled");
  assert.deepEqual(
    A.map((p) => record(g, p)),
    paid,
  );
  // Fork the same post-settlement save so each waiting party retries first.
  for (const [pair, level] of [
    [B, lower],
    [C, null],
  ]) {
    const reload = campaign({ saved: g.save() });
    const p = Object.assign(reload.client(pair[0].uid), { id: pair[0].id });
    const retry = await stand(p, level);
    assert.notEqual(retry.fid, fid);
    checkFight(reload, pair, retry.fid);
    assert.deepEqual(
      A.map((x) => record(reload, x)),
      paid,
    );
  }
});

test("M0 limitation | wilderness wins the opening race, both dungeon parties wait", async () => {
  const { g, A, B, C } = await setup();
  // The memory store commits in submission order.
  const [road, up, down] = await Promise.all([stand(C[0]), stand(A[0], lid), stand(B[0], lower)]);
  checkFight(g, C, road.fid);
  checkWait(g, A, up);
  checkWait(g, B, down);
  assert.equal(g.read(root).live.fid, road.fid);
});

test("M0 | unrelated town shopping, rest and travel continue during combat", async () => {
  const { g, A, B, C, D } = await setup();
  const { fid } = await stand(A[0], lid);
  const state = () => [
    g.read(fight(fid)),
    g.read(fight(fid) + "/server/state"),
    ...[...A, ...B, ...C].map((p) => record(g, p)),
  ];
  const before = state();
  const [p, q] = D;
  const gold = record(g, p).coins.gp;
  await act(p, "shop", { buy: "dagger" });
  assert.equal(record(g, p).coins.gp, gold - 3);
  const day = record(g, q).day ?? 1;
  await act(q, "rest", { days: 1 });
  assert.equal(record(g, q).day, day + 1);
  await act(p, "enter", { place: "road" });
  await act(p, "move", { dir: "NE" });
  for (const member of D) assert.equal(record(g, member).where, "Fosscraig");
  assert.deepEqual(state(), before);
});

test("M0 limitation | another party's combat blocks a valid company save", async () => {
  const { g, A, D } = await setup();
  const p = D[0];
  const id = await createPC(p, "Reserve");
  const { company } = await act(p, "companyRead");
  const args = { stamp: company.stamp, ids: [id], name: "Reserves" };
  const control = campaign({ saved: g.save() });
  await act(control.client(p.uid), "companySave", args);
  await stand(A[0], lid);
  const result = await call(p, "companySave", args);
  assert.equal(result.code, "bad-request");
  assert.match(result.error, /finish the active fight/i);
  assert.deepEqual((await act(p, "companyRead")).company, company);
});

test("M0 | two parties claim one cache during a wilderness battle", async () => {
  const { g, A, B, C } = await setup({ sharedRoom: true });
  const { fid } = await stand(C[0]);
  checkFight(g, C, fid);
  const battle = g.read(fight(fid) + "/server/state");
  const claims = [];
  for (const [leader, carrier] of [A, B]) {
    const { delve } = await act(leader, "delveSearch", { lid });
    const stock = delve.parties.find((p) => p.id === leader.id).stock;
    assert.equal(stock.coins.gp, 40);
    claims.push({ lid, room: stock.room, revision: stock.revision, gp: 40, carrier: carrier.id });
  }
  assert.ok(claims[0].revision);
  assert.equal(claims[0].revision, claims[1].revision);
  const results = await Promise.all([A, B].map(([p], i) => call(p, "delveTake", claims[i])));
  assert.deepEqual(results.map((r) => (r.ok ? "ok" : r.code)).sort(), ["ok", "stale"]);
  const winner = results.findIndex((r) => r.ok);
  assert.equal(record(g, [A, B][winner][1]).haul[0].coins.gp, 40);
  const gold = [...A, ...B]
    .flatMap((p) => record(g, p).haul ?? [])
    .reduce((sum, bag) => sum + bag.coins.gp, 0);
  assert.equal(gold, 40);
  assert.deepEqual(g.read(fight(fid) + "/server/state"), battle);
});

test("M0 limitation | Level 2 opens first and retains control through reload", async (t) => {
  const { g, A, B, C } = await setup();
  const { fid } = await stand(B[0], lower);
  checkFight(g, B, fid);
  checkWait(g, A, await stand(A[0], lid));
  checkWait(g, C, await stand(C[0]));
  const reloaded = campaign({ saved: g.save() });
  const clients = B.map((p) => reloaded.client(p.uid));
  t.after(() => clients.forEach((p) => p.api.closeFight()));
  for (const p of clients) {
    p.connect(fid);
    assert.equal(p.api.fight.ready, true);
    assert.equal(p.view.rev, g.read(fight(fid)).rev);
    assert.ok(p.view.mine.length);
  }
  assert.deepEqual(
    clients[0].view.mine.filter((id) => clients[1].view.mine.includes(id)),
    [],
  );
  checkFight(reloaded, B, fid);
});
