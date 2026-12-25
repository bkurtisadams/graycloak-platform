import test from "node:test";
import assert from "node:assert/strict";
import { campaign, cid, lid, root, arrive, ok, playBattle } from "./support/expedition.mjs";

async function expedition(t, { multi, seed, defeat = false }) {
  const { g, bob, players, ch, go, world, walk, fid } = await arrive({ multi, seed, defeat });
  t.after(() => players.forEach((p) => p.api.closeFight()));
  const before = players.map(ch);
  await playBattle({ players, bob, fid, interrupt: multi });
  assert.equal(bob.header.winner, defeat ? "B" : "A");
  const settlements = await Promise.all(players.map((p) => p.send({ type: "settle" })));
  assert.deepEqual(settlements.map((r) => (r.ok ? "ok" : r.code)).sort(), multi ? ["ok", "settled"] : ["ok"]);
  assert.equal(g.read(root).live, null);
  const settled = players.map(ch);
  assert.equal((await bob.send({ type: "settle" })).code, "settled");
  assert.deepEqual(players.map(ch), settled);
  players.forEach((p) => p.api.closeFight());
  if (defeat) {
    assert.equal(ch(bob).doing, "dead");
    assert.equal(ch(bob).xp, 0);
    const replacement = await ok("roll replacement", bob.api.character("roll", cid));
    assert.notEqual(replacement.character.id, bob.id);
    assert.equal(ch(bob).doing, "dead");
    return;
  }
  for (const [index, p] of players.entries()) {
    assert.equal(ch(p).xp, 110 / players.length);
    assert.equal(ch(p).hp, before[index].hp);
    assert.equal(ch(p).under.lid, lid);
    assert.ok(!ch(p).encounter);
  }
  assert.deepEqual(ch(bob).troops, before[0].troops);
  await go("delveEnd");
  g.setDice(2);
  await go("delveDoor", { at: { x: 8, y: 1 }, act: "force" });
  await walk(1);
  await go("delveEnd");
  const search = await go("delveSearch");
  const cache = search.delve.parties[0].stock;
  assert.equal(cache.coins.gp, 40);
  const carrier = players.at(-1);
  const take = { room: "R1", revision: cache.revision, gp: 40, carrier: carrier.id };
  await go("delveTake", take);
  assert.equal((await world(bob, "delveTake", take)).code, "stale");
  assert.equal(ch(carrier).haul[0].coins.gp, 40);
  assert.deepEqual(
    players.map((p) => ch(p).xp),
    settled.map((c) => c.xp),
  );
  const exit = await go("delveLeave");
  assert.equal(exit.awards.length, players.length);
  assert.equal(
    exit.awards.reduce((sum, a) => sum + a.gained, 0),
    44,
  );
  assert.equal((await world(bob, "delveLeave")).ok, false);
  await go("move", {
    path: [
      { q: 1, r: -1 },
      { q: 0, r: 0 },
    ],
  });
  await go("enter", { place: "Langstead" });
  for (const [index, p] of players.entries()) {
    const current = ch(p);
    assert.equal(current.doing, "town");
    assert.ok(current.day > before[index].day);
    assert.equal(current.hp, before[index].hp);
    assert.deepEqual(current.troops ?? null, before[index].troops ?? null);
    assert.deepEqual(current.hex, { q: 0, r: 0 });
    assert.equal(current.where, "Langstead");
    assert.ok(!current.under && !current.haul?.length);
    assert.equal(current.coins.gp, before[index].coins.gp + (p === carrier ? 40 : 0));
    assert.deepEqual(current.items, before[index].items);
    assert.equal(current.xp, settled[index].xp + 44 / players.length);
  }
  const restored = campaign({ saved: g.save() });
  for (const p of players) {
    const login = restored.client(p.uid);
    const session = await ok("reopen", login.api.game("open", cid));
    assert.equal(session.game.live, null);
    const map = await ok("reload map", login.api.world("map", cid));
    assert.ok(map.parties.some((group) => group.members.some((m) => m.id === p.id)));
    assert.deepEqual(restored.read(root + "/characters/" + p.id), ch(p));
  }
}
for (const multi of [false, true])
  test(
    multi
      ? "two players recover a lost Ready reply, settle once and bring treasure home"
      : "solo fighter recruits, fights, recovers treasure and returns to Langstead",
    async (t) => expedition(t, { multi, seed: 7 }),
  );
test("defeat persists the fallen fighter and allows a new character", (t) =>
  expedition(t, { multi: false, seed: 7, defeat: true }));
