import test from "node:test";
import assert from "node:assert/strict";
import { campaign, cid, lid, root, arrive, ok } from "./support/expedition.mjs";

async function expedition(t, { multi, seed, defeat = false }) {
  const { g, bob, players, ch, go, world, walk, fid } = await arrive({ multi, seed, defeat });
  t.after(() => players.forEach((p) => p.api.closeFight()));
  for (const p of players) p.connect(fid);
  const sync = () => players.forEach((p) => p.flush());
  const send = async (p, action) => {
    await ok(p.uid + " " + JSON.stringify(action), p.send(action));
    sync();
  };
  const before = players.map(ch);
  let interrupted = false;
  for (let i = 0; i < 80 && bob.header.phase !== "over"; i++) {
    const h = bob.header,
      p = players.find((p) => h.waitingOn.includes(p.uid));
    assert.ok(p, JSON.stringify([h.step, h.waitingOn, h.aftermath]));
    const v = p.view;
    if (h.step === "elect") {
      await send(p, { type: "elect", side: v.init.winner, choice: "move" });
      continue;
    }
    const ids = v.mine.filter((id) => v.needIds.includes(id) && !v.readyIds.includes(id));
    assert.ok(ids.length);
    for (const id of ids) {
      const actor = p.view.figures.find((f) => f.id === id);
      const distance = (f) => Math.hypot(actor.x - f.x, actor.y - f.y);
      const enemy = p.view.figures
        .filter((f) => f.side === "B" && f.placed && f.hpFrac > 0)
        .sort((a, b) => distance(a) - distance(b))[0];
      if (!enemy) continue;
      if (h.step === "orders") await send(p, { type: "orders", id, target: enemy.id });
      else if (distance(enemy) > 1.5)
        await send(p, { type: "close-on", id, targetId: enemy.id, charge: false });
    }
    if (multi && !interrupted) {
      const other = players.find((x) => x !== p);
      const rev = p.view.rev;
      // Commit Ready but lose its HTTP response. The other player's older
      // view should be rejected, not silently rebased onto this command.
      p.loseReply();
      assert.equal((await p.send({ type: "ready", ids })).code, "functions/unavailable");
      assert.equal(p.last.ok, true);
      assert.equal(p.api.fight.ready, false);
      assert.equal((await other.send({ type: "ready", ids: other.view.mine })).code, "stale");
      assert.equal(other.api.fight.ready, false);
      p.api.reconnectFight();
      sync();
      for (const client of players) {
        assert.equal(client.api.fight.rev, rev + 1);
        assert.equal(client.api.fight.ready, true);
        assert.equal(new Set(client.log).size, client.log.length);
      }
      interrupted = true;
    } else await send(p, { type: "ready", ids });
  }
  assert.equal(bob.header.phase, "over");
  assert.equal(interrupted, multi);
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
