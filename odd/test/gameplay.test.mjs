import test from "node:test";
import assert from "node:assert/strict";
import { gameplay } from "../gameplay.mjs";

const hero = (id, extra = {}) => ({
  id,
  status: "ready",
  owner: "bob",
  doing: "town",
  where: "Langstead",
  hp: 5,
  ...extra,
});
const input = (chars, extra = {}) => ({
  cid: "west",
  uid: "bob",
  loaded: true,
  player: true,
  chars,
  mine: chars,
  home: "Langstead",
  ...extra,
});
function session() {
  const data = new Map();
  const store = { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) };
  return () => gameplay(() => store);
}
test("welcome, loading, creation, ready and replacement are distinct stages", () => {
  const game = gameplay();
  assert.equal(game.resolve(input([], { welcome: true, loaded: false })).mode, "welcome");
  assert.equal(game.resolve(input([], { loaded: false })).mode, "loading");
  assert.equal(game.resolve(input([])).mode, "creation");
  const draft = hero("new", { status: "draft", hp: 0 });
  assert.equal(game.resolve(input([draft])).mode, "creation");
  const old = hero("old");
  assert.equal(game.resolve(input([old, draft])).mode, "settlement");
  assert.equal(game.resolve(input([old, draft], { editing: "new" })).actorId, "new");
  assert.equal(game.resolve(input([{ ...old, doing: "dead" }, draft])).mode, "replacement");
  assert.equal(game.resolve(input([hero("new")])).actorId, "new");
});
test("same-scene snapshots keep the shop open, travel drops its controls and follows the party", () => {
  const game = gameplay();
  const actor = hero("pc", { party: "leader" });
  game.resolve(input([actor]));
  game.view.at = "market";
  const valid = game.guard();
  assert.equal(game.resolve(input([{ ...actor, hp: 4 }])).partyId, "leader");
  assert.equal(game.view.at, "market");
  assert.ok(valid());
  actor.doing = "road";
  assert.equal(game.resolve(input([actor])).mode, "wilderness");
  assert.equal(game.view.at, null);
  assert.ok(!valid());
  actor.doing = "encounter";
  assert.equal(game.resolve(input([actor])).screen, "wilderness");
  actor.under = { lid: "l1" };
  assert.equal(game.resolve(input([actor])).screen, "delve");
  actor.doing = "dungeon";
  actor.under.lid = "l2";
  assert.equal(game.resolve(input([actor])).level, "l2");
  assert.equal(game.view.delve, "l2");
  actor.under = null;
  actor.doing = "road";
  assert.equal(game.resolve(input([actor])).mode, "wilderness");
  assert.ok(!game.view.delve);
});
test("reload remembers the selected actor only in this account, campaign and role", () => {
  const make = session(),
    first = make(),
    list = [hero("a"), hero("b")];
  first.resolve(input(list));
  first.select({ id: "b", door: "market" });
  assert.equal(first.resolve(input(list)).actorId, "b");
  const restored = make();
  list[1].under = { lid: "new-level" };
  assert.equal(restored.resolve(input(list)).level, "new-level");
  assert.equal(restored.view.door, undefined);
  for (const change of [{ uid: "ann" }, { cid: "east" }, { player: false }])
    assert.equal(make().resolve(input(list, change)).actorId, "a");
  assert.equal(restored.resolve(input(list, { mine: [list[0]] })).actorId, "a");
});
test("an assignment wins first login and a fallen or removed actor cannot remain active", () => {
  const game = gameplay(() => {
    throw Error("Storage disabled");
  });
  const list = [hero("a"), hero("b")];
  assert.equal(game.resolve(input(list, { assigned: "b" })).actorId, "b");
  const valid = game.guard();
  list[1].hp = 0;
  assert.equal(game.resolve(input(list)).actorId, "a");
  assert.equal(valid(), false);
  assert.equal(game.resolve(input([hero("c")])).actorId, "c");
});
test("live combat owns the screen until settlement, preserving the exploration selection", () => {
  const game = gameplay(),
    list = [hero("a"), hero("b")];
  game.resolve(input(list));
  const pending = game.guard();
  const battle = input(list, { live: "f", combatActor: "b", welcome: true });
  assert.equal(game.resolve(battle).mode, "combat");
  assert.equal(game.current.actorId, "b");
  assert.equal(game.current.fightId, "f");
  assert.ok(!pending());
  assert.equal(game.resolve({ ...battle, over: true }).mode, "aftermath");
  assert.equal(game.resolve(input(list)).actorId, "a");
  assert.equal(game.current.fightId, null);
});
test("referees open their own actor or the overview, and editor state cannot survive demotion", () => {
  const game = gameplay(),
    other = hero("ann", { owner: "ann" });
  const ref = input([other], { player: false });
  assert.equal(game.resolve(ref).mode, "wilderness");
  assert.equal(game.view.kind, "hex");
  game.select({ place: "Langstead" });
  assert.equal(game.resolve(ref).mode, "settlement");
  assert.equal(game.view.kind, "village");
  game.select({ dungeon: "secret" });
  assert.equal(game.resolve(ref).mode, "editor");
  assert.equal(game.resolve(input([hero("a")])).mode, "settlement");
  assert.equal(game.view.dungeon, undefined);
  assert.equal(game.resolve(input([other, hero("a")], { player: false })).actorId, "a");
  game.setup = true;
  assert.equal(game.resolve(ref).mode, "setup");
  assert.equal(game.resolve({ ...ref, live: "f" }).mode, "combat");
  assert.equal(game.setup, false);
});
