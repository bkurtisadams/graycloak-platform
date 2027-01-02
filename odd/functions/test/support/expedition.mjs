import {scopedStore} from "./scoped-store.mjs";
import {snapshot} from "../../../exploration-ui.mjs";
// Stand-ins for Firebase transport, time and dice. Gameplay runs in the real
// services. Only the level key is preloaded. Never prepopulate player state.
import assert from "node:assert/strict";
import * as rules from "../../../../packages/odd-chainmail-rules/index.js";
import { createCampaignService } from "../../campaign-service.mjs";
import { createCharacterService } from "../../character-service.mjs";
import { createWorldService } from "../../world-service.mjs";
import { createFightService } from "../../fight-service.mjs";
import { dungeonPath } from "../../dungeon-service.mjs";
import { onlineClient } from "../../../online.mjs";

export const cid = "expedition",
  lid = "fosscraig-1",
  version = rules.fightStore.RULES_VERSION;
export const root = "oddCampaigns/" + cid;
const level = {
  id: lid,
  name: "Fosscraig · Level 1",
  place: "Fosscraig",
  level: 1,
  status: "open",
  width: 12,
  height: 5,
  cells: ["############", "#rr.....+rr#", "#rr######rr#", "############", "############"],
  rooms: [
    { id: "R1", kind: "room", x: 1, y: 1, w: 2, h: 2, area: 400, start: true },
    { id: "R2", kind: "room", x: 9, y: 1, w: 2, h: 2, area: 400 },
  ],
  stairs: [{ x: 1, y: 1, dir: "up" },{ x: 3, y: 1, dir: "down" }],
  traps: [],
  notes: {},
  nextRoom: 3,
  undo: [],
  stock: {
    R1: { monster: null, treasure: { gp: 40, sp: 0, gems: [], jewelry: [], magic: [] } },
    R2: { monster: { table: 1, name: "Goblins", key: "goblin" }, treasure: null },
  },
};
const copy = (x) => JSON.parse(JSON.stringify(x));
export function campaign({ seed = 7, saved, trace=()=>{} } = {}) {
  const docs = new Map(saved?.docs ?? [[dungeonPath(cid, lid), copy(level)]]);
  const read = (path) => (docs.has(path) ? copy(docs.get(path)) : null);
  const list = (path) =>
    [...docs.keys()].filter((k) => k.startsWith(path + "/") && !k.slice(path.length + 1).includes("/"));
  let tail = Promise.resolve();
  const store = {
    run(fn) {
      // Serialize concurrent requests like committed transactions, with no
      // partially visible writes, and enforce Firestore's read-before-write rule.
      const next = tail.then(async () => {
        const writes = new Map();
        const result = await fn({
          ...scopedStore(docs,writes,trace),
          get: async (path) => {
            assert.equal(writes.size, 0);
            trace({path,get:true});return read(path);
          },
          fightPage: async (path,field,cursor,size,uid) => list(path)
            .map(k=>({...read(k),fid:k.split("/").at(-1)})).filter(h=>h[field]!=null && (!uid || h.players?.includes(uid)))
            .sort((a,b)=>b[field]-a[field]||(a.fid<b.fid?1:-1))
            .filter(h=>!cursor || h[field]<cursor.time || h[field]===cursor.time && (!cursor.id || h.fid<cursor.id)).slice(cursor?.skip??0,(cursor?.skip??0)+size),
          list: async (path) => {
            assert.equal(writes.size, 0);
            trace({path,list:true});return list(path).map(read);
          },
          set: (path, data) => writes.set(path, copy(data)),
        });
        for (const [key, value] of writes) docs.set(key, value);
        return result;
      });
      tail = next.catch(() => {});
      return next;
    },
  };
  let clock = saved?.clock ?? 10000,
    serial = saved?.serial ?? 0,
    dice = [];
  const now = () => ++clock;
  const rollDie = (n) => Math.min(n, dice.shift() ?? 3);
  const fights = createFightService({ rules, store, now, newSeed: () => seed });
  const game = createCampaignService({
    store,
    now,
    newCode: () => "TESTCODE",
    palette: rules.fightView.PLAYER_COLOURS,
    refereeColour: rules.fightView.REFEREE_COLOUR,
  });
  const chars = createCharacterService({
    rules,
    store,
    now,
    rollDie: (n) => Math.min(n, 6),
    newId: () => "pc" + ++serial,
  });
  const world = createWorldService({ rules, store, now, rollDie, fights });
  const services = {
    oddCampaign: game.handle,
    oddCharacter: chars.handle,
    oddWorld: world.handle,
    oddAction: fights.act,
    oddCreateFight: fights.create,
  };
  async function request(uid, name, data) {
    assert.ok(services[name], name);
    return services[name]({ uid, email: uid + "@example.test", name: uid, data: copy(data) });
  }
  function client(uid) {
    const listeners = new Map();
    let drop = false,
      last;
    const api = onlineClient({
      appSdk: { getApps: () => [], initializeApp: () => ({}) },
      authSdk: { getAuth: () => ({ currentUser: { uid } }) },
      fnSdk: {
        getFunctions: () => ({}),
        httpsCallable: (_, name) => async (data) => {
          const value = await request(uid, name, data);
          if (name === "oddAction") {
            last = value;
            if (drop) {
              drop = false;
              throw Object.assign(Error("Lost reply"), { code: "functions/unavailable" });
            }
            if (value.ok) flush();
          }
          return { data: value };
        },
      },
      fsSdk: {
        getFirestore: () => ({}),
        doc: (_, ...p) => p.join("/"),
        collection: (_, p) => p,
        limitToLast: n=>n, orderBy: () => null,
        query: (p) => p,
        onSnapshot(path, ...args) {
          listeners.set(path, args.at(-2));
          return () => listeners.delete(path);
        },
      },
    });
    function flush() {
      for (const [path, notify] of listeners) {
        const data = read(path);
        notify({
          metadata: { fromCache: false },
          exists: () => data !== null,
          data: () => data,
          docChanges: () => list(path).map((k) => ({ type: "added", doc: { data: () => read(k) } })),
        });
      }
    }
    let view, header;
    const log = [];
    function connect(fid) {
      api.openFight({
        cid,
        fid,
        viewer: uid,
        onView: (v) => (view = v),
        onHeader: (h) => (header = h),
        onEntry: (e) => log.push(e.rev),
      });
      flush();
    }
    return {
      uid,
      api,
      connect,
      flush,
      log,
      loseReply() {
        drop = true;
      },
      get last() {
        return last;
      },
      get header() {
        return header;
      },
      get view() {
        return view;
      },
      send: (a) => api.send(a, version),
    };
  }
  return {
    client,
    request,
    read,
    save: () => copy({ docs: [...docs], clock, serial }),
    setDice: (...rolls) => {
      dice = rolls;
    },
  };
}

export async function ok(label, request) {
  const result = await request;
  assert.equal(result.ok, true, label + ": " + (result.error ?? result.code));
  return result;
}
export async function arrive({ multi, seed, defeat = false, torches = false }) {
  const g = campaign({ seed }),
    ref = g.client("ref"),
    bob = g.client("bob"),
    ann = g.client("ann");
  const players = multi ? [bob, ann] : [bob];
  const { game } = await ok("open", ref.api.game("open", cid, { name: "Westmark" }));
  const ch = (p) => g.read(root + "/characters/" + p.id);
  const world = (p, op, extra = {}) =>
    p.api.world(op, cid, { id: p.id, ...(op.startsWith("delve") ? { lid } : {}), ...extra });
  const go = (op, extra) => ok(op, world(bob, op, extra));
  for (const p of players) {
    await ok("join", p.api.game("join", cid, { code: game.joinCode }));
    const draft = await ok("roll", p.api.character("roll", cid));
    p.id = draft.character.id;
    for (const [op, args] of [
      ["basics", { name: p === bob ? "Brom" : "Ada" }],
      ["buy", { key: "sword" }],
      ["buy",{key:"torches"}],
      ["finish", {}],
    ])
      await ok(op, p.api.character(op, cid, { id: p.id, ...args }));
    assert.equal(ch(p).where, "Langstead");
    const gold = ch(p).coins.gp;
    await ok("market", world(p, "shop", { buy: "dagger" }));
    assert.equal(ch(p).coins.gp, gold - 3);
  }
  g.setDice(1, 1);
  await go("notice", { gp: 100, types: ["lightFoot"] });
  await go("hire", { type: "lightFoot", n: 1 });
  assert.equal(ch(bob).troops.men.lightFoot, 1);
  if (multi) {
    await ok("join party", world(ann, "party", { ids: [ann.id], with: bob.id }));
    assert.equal((await world(ann, "move", { path: [{ q: 1, r: -1 }] })).code, "forbidden");
  }
  await go("enter", { place: "road" });
  await go("move", { dir: "NE" });
  for (const p of players) assert.equal(ch(p).where, "Fosscraig");
  g.setDice(1);
  await go("camp");
  const entry=await go("delveEnter");
  assert.equal(entry.delve.parties[0].dark,true);
  await go("delveLight",{source:"torch",expected:snapshot(entry.delve.parties[0])});
  const walk = (x, y = 1) => go("delveMove", { to: { x, y } });
  await walk(4);
  await walk(7);
  g.setDice(2);
  await go("delveDoor", { at: { x: 8, y: 1 }, act: "force" });
  g.setDice(defeat ? 4 : 1, 4, 4);
  await walk(10, 2);
  const { fid } = await go("delveStand");
  assert.ok(fid);
  return { g, bob, ann, players, ch, go, world, walk, fid };
}

// Drive a battle using only each participant's visible figures and legal commands.
export async function playBattle({ players, bob, fid, interrupt = false }) {
  for (const p of players) p.connect(fid);
  const sync = () => players.forEach((p) => p.flush());
  const send = async (p, action) => {
    await ok(p.uid + " " + JSON.stringify(action), p.send(action));
    sync();
  };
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
    if (interrupt && !interrupted) {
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
  assert.equal(interrupted, interrupt);
}
