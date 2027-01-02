// M1 extends the four-party M0 fixture with concurrent encounters.
import test from "node:test";
import assert from "node:assert/strict";
import { campaign, cid, lid, root, ok, playBattle } from "../functions/test/support/expedition.mjs";
import {
  lower,
  record,
  fight,
  call,
  act,
  stand,
  createPC,
  setup,
} from "../functions/test/support/multiplayer.mjs";

function checkFight(g, pair, fid) {
  assert.ok(fid);
  const header = g.read(fight(fid));
  assert.deepEqual(header.players, pair.map((p) => p.uid).sort());
  for (const p of pair) {
    assert.equal(record(g, p).encounter.fid, fid);
    assert.ok(g.read(fight(fid) + "/views/" + p.uid));
  }
}

function active(g) {
  const camp = g.read(root);
  return [camp.live, ...camp.parallel]
    .filter(Boolean)
    .map((b) => b.fid)
    .sort();
}
async function referee(g, fid, type) {
  const { rev, rules } = g.read(fight(fid));
  return ok(type, g.request("ref", "oddAction", { cid, fid, rev, rules, action: { type } }));
}

test("M1 | three simultaneous encounters, lost response, settlement and reload", async (t) => {
  const { g, A, B, C, D } = await setup();
  const { fid } = await stand(A[0], lid);
  checkFight(g, A, fid);
  const initial = g.read(fight(fid) + "/server/state");
  const [below, road] = await Promise.all([stand(B[0], lower), stand(C[0])]);
  checkFight(g, B, below.fid);
  checkFight(g, C, road.fid);
  assert.equal(new Set([fid, below.fid, road.fid]).size, 3);
  assert.deepEqual(active(g), [fid, below.fid, road.fid].sort());
  for (const [p, level] of [
    [A[0], lid],
    [B[0], lower],
    [C[0], null],
  ]) {
    const again = await call(p, level ? "delveStand" : "stand", { lid: level });
    assert.equal(again.ok, false);
  }
  const boards = () => [below, road].map((b) => g.read(fight(b.fid) + "/server/state"));
  const unchanged = boards();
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
  assert.deepEqual(boards(), unchanged);
  const reload = campaign({ saved: g.save() });
  assert.deepEqual(active(reload), [below.fid, road.fid].sort());
  checkFight(reload, B, below.fid);
  checkFight(reload, C, road.fid);
  const clients = B.map((p) => reload.client(p.uid));
  t.after(() => clients.forEach((p) => p.api.closeFight()));
  await playBattle({ players: clients, bob: clients[0], fid: below.fid });
  await ok("second settlement", clients[0].send({ type: "settle" }));
  assert.deepEqual(active(reload), [road.fid]);
  assert.deepEqual(reload.read(fight(road.fid) + "/server/state"), unchanged[1]);
  const roadPlayers = C.map((p) => reload.client(p.uid));
  t.after(() => roadPlayers.forEach((p) => p.api.closeFight()));
  await playBattle({ players: roadPlayers, bob: roadPlayers[0], fid: road.fid });
  await ok("road settlement", roadPlayers[0].send({ type: "settle" }));
  assert.deepEqual(active(reload), []);
  for (const p of [...B, ...C]) assert.equal(record(reload, p).encounter, null);
  assert.deepEqual(
    A.map((p) => record(reload, p)),
    paid,
  );
});

test("M1 | wilderness first, restart and cancel secondary fight independently", async () => {
  const { g, A, B, C } = await setup();
  // The memory store commits in submission order.
  const [road, up, down] = await Promise.all([stand(C[0]), stand(A[0], lid), stand(B[0], lower)]);
  checkFight(g, C, road.fid);
  checkFight(g, A, up.fid);
  checkFight(g, B, down.fid);
  const other = () => [road, up].map((r) => g.read(fight(r.fid)));
  const before = other();
  await referee(g, down.fid, "restart");
  await referee(g, down.fid, "cancel");
  assert.deepEqual(other(), before);
  assert.deepEqual(active(g), [road.fid, up.fid].sort());
  for (const p of B) assert.equal(record(g, p).encounter, null);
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

test("M1 | another party's combat allows a valid company save", async () => {
  const { g, A, D } = await setup();
  const p = D[0];
  const id = await createPC(p, "Reserve");
  const { company } = await act(p, "companyRead");
  const args = { stamp: company.stamp, ids: [id], name: "Reserves" };
  const control = campaign({ saved: g.save() });
  await act(control.client(p.uid), "companySave", args);
  await stand(A[0], lid);
  const result = await call(p, "companySave", args);
  assert.ok(result.ok, result.error);
  assert.deepEqual(
    (await act(p, "companyRead")).company,
    (await act(control.client(p.uid), "companyRead")).company,
  );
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

test("M1 | Level 2 opens first and retains control through reload", async (t) => {
  const { g, A, B, C } = await setup();
  const { fid } = await stand(B[0], lower);
  checkFight(g, B, fid);
  checkFight(g, A, (await stand(A[0], lid)).fid);
  checkFight(g, C, (await stand(C[0])).fid);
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

test("M1 | two parties cannot start separate battles with the same occupants", async () => {
  const { g, A, B, C } = await setup({ sameLevel: true });
  const road = await stand(C[0]);
  const first = await stand(A[0], lid);
  const second = await call(B[0], "delveStand", { lid });
  assert.equal(second.ok, false);
  assert.match(second.error, /fight is on already/);
  assert.deepEqual(active(g), [road.fid, first.fid].sort());
  checkFight(g, A, first.fid);
});

test("M1 | unrelated players cannot act in a different party's live fight", async () => {
  const { g, A, B, C } = await setup();
  const ids = await Promise.all([stand(A[0], lid), stand(B[0], lower), stand(C[0])]);
  const headers = () => ids.map((r) => g.read(fight(r.fid)));
  const before = headers();
  const { rev, rules } = before[1];
  const denied = await g.request(A[0].uid, "oddAction", {
    cid,
    fid: ids[1].fid,
    rev,
    rules,
    action: { type: "ready", ids: [1] },
  });
  assert.equal(denied.code, "forbidden");
  assert.deepEqual(headers(), before);
  await Promise.all(ids.map((r) => referee(g, r.fid, "restart")));
  assert.deepEqual(
    headers().map((h) => h.rev),
    before.map((h) => h.rev + 1),
  );
  await Promise.all(ids.map((r) => referee(g, r.fid, "cancel")));
  assert.deepEqual(active(g), []);
  for (const p of [...A, ...B, ...C]) assert.equal(record(g, p).encounter, null);
});

import {manual} from "../functions/test/support/manual.mjs";

test("M1.1 | manual and automatic boards reserve only participating characters",async()=>{
  const {g,A,B,C,D}=await setup();
  const [first,duplicate]=await Promise.all([manual(g,"one",D[0]),manual(g,"two",D[0])]);
  assert.equal(first.ok,true,first.error);
  assert.equal(duplicate.code,"live");
  assert.equal(g.read(fight("two")),null);
  const before=record(g,D[0]);
  assert.equal((await call(D[0],"shop",{buy:"dagger"})).code,"live");
  assert.deepEqual(record(g,D[0]),before);
  await act(D[1],"shop",{buy:"dagger"});
  const up=await stand(A[0],lid);
  const down=await stand(B[0],lower);
  const road=await stand(C[0]);
  assert.equal((await manual(g,"duplicate",B[1])).code,"live");
  await ok("another PC under the same controller",manual(g,"extra",D[1],D[0].uid));
  assert.equal(active(g).length,5);
  for(const [fid,source,owner] of [["one","manual","ref"],[up.fid,"dungeon",A[0].uid],
    [down.fid,"dungeon",B[0].uid],[road.fid,"wilderness",C[0].uid]]){
    const membership=g.read(fight(fid)+"/server/participation");
    assert.equal(membership.source,source);
    assert.equal(membership.ownerUid,owner);
    assert.ok(membership.participants.some(p=>p.charId));
    assert.equal(g.read(fight(fid)).ownerUid,owner);
  }
  assert.equal((await g.request("ref","oddCampaign",{op:"remove",uid:D[0].uid,cid})).code,"live");
  assert.equal((await g.request("ref","oddCharacter",{op:"delete",id:D[0].id,cid})).code,"live");
  await referee(g,"one","cancel");
  await act(D[0],"shop",{buy:"dagger"});
  assert.equal((await call(D[1],"shop",{buy:"dagger"})).code,"live");
  await referee(g,"extra","settle");
  await act(D[1],"shop",{buy:"dagger"});
  assert.equal(active(g).length,3);
});

test("M1.1 | a manual reservation prevents a second automatic fight and releases on cancel",async()=>{
  const {g,A}=await setup();
  await ok("manual",manual(g,"patrol",A[1]));
  const before=g.save().docs;
  assert.equal((await call(A[0],"delveStand",{lid})).code,"live");
  assert.deepEqual(g.save().docs,before);
  await referee(g,"patrol","cancel");
  checkFight(g,A,(await stand(A[0],lid)).fid);
});
