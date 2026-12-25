// Campaign navigation. The roster owns locations. Session storage remembers
// only a preferred actor, never a position, pending command or hidden map.
import { living } from "./actor-directory.mjs?v=1.1000.13";

export function gameplay(storage) {
  let key,
    preferred = null,
    view = null,
    current = null,
    generation = 0,
    setup = false;
  function scope(cid, uid, player) {
    const next = "odd.scene." + JSON.stringify([cid, uid, player ? "player" : "referee"]);
    if (key === next) return;
    key = next;
    current = view = preferred = null;
    setup = false;
    ++generation;
    try {
      preferred = storage()?.getItem(key) || null;
    } catch {}
  }
  function prefer(id) {
    if (!id || preferred === id) return;
    preferred = id;
    try {
      if (key) storage()?.setItem(key, id);
    } catch {}
  }
  function select(next) {
    if (next !== view) ++generation;
    view = next;
    prefer(next?.id);
  }
  function resolve({
    cid,
    uid,
    player,
    loaded,
    chars,
    mine,
    assigned,
    live,
    welcome,
    editing,
    home,
    combatActor,
    over,
  }) {
    scope(cid, uid, player);
    const previous = current;
    function commit(mode, actor = null, level = null, place = null) {
      const actorId = actor?.id ?? null;
      const partyId = actor?.party || actorId;
      const screen = mode === "encounter" ? (level ? "delve" : "wilderness") : mode;
      const fightId = live || null;
      const identity = JSON.stringify([mode, actorId, partyId, level, place, fightId]);
      if (view && ["settlement", "wilderness"].includes(screen)) view.kind = place ? "village" : "hex";
      if (previous?.identity !== identity) ++generation;
      current = Object.freeze({ identity, mode, screen, actorId, partyId, level, place, fightId });
      return current;
    }
    const owned = player ? mine : chars.filter((c) => c.owner === uid);
    if (live) {
      setup = false;
      const actor = owned.find((c) => c.id === combatActor) ?? owned.find((c) => c.id === view?.id);
      return commit(over ? "aftermath" : "combat", actor, actor?.under?.lid ?? null);
    }
    if (setup && !player) return commit("setup");
    if (player && welcome) return commit("welcome");
    if (!loaded) return commit("loading");
    if (player && (view?.dungeon || (view && !view.id))) select(null);
    const drafts = owned.filter((c) => c.status === "draft");
    if (player && (!owned.length || drafts.length === owned.length || drafts.some((c) => c.id === editing)))
      return commit("creation", drafts.find((c) => c.id === editing) ?? drafts[0]);
    if (!player && view?.dungeon) return commit("editor", null, view.dungeon);
    if (!player && view && !view.id) {
      if (view.delve) return commit("delve", null, view.delve);
      return commit(view.place ? "settlement" : "wilderness", null, null, view.place ?? null);
    }
    const available = owned.filter(living);
    const actor =
      (player ? available : chars.filter(living)).find((c) => c.id === view?.id) ??
      available.find((c) => c.id === preferred) ??
      available.find((c) => c.id === assigned) ??
      available[0];
    if (!actor) {
      if (view) select(null);
      if (player) return commit(owned.some((c) => c.doing === "dead") ? "replacement" : "board");
      select({ id: null, at: null, dest: null, who: null });
      return commit("wilderness");
    }
    const level = actor.under?.lid ?? null;
    const place = !level && actor.doing === "town" ? (actor.where ?? home) : null;
    const mode =
      actor.encounter || actor.doing === "encounter"
        ? "encounter"
        : level
          ? "delve"
          : place
            ? "settlement"
            : "wilderness";
    // Keep an open shop through same-scene roster updates. Discard its
    // transient controls on a real change of location or level.
    if (
      view?.id !== actor.id ||
      (view?.delve ?? null) !== level ||
      (previous?.actorId === actor.id &&
        previous.place !== place &&
        ["settlement", "wilderness"].includes(previous.screen) &&
        view?.kind)
    ) {
      select(level ? { id: actor.id, delve: level } : { id: actor.id, at: null, dest: null, who: null });
    }

    return commit(mode, actor, level, place);
  }
  return {
    scope,
    resolve,
    select,
    prefer,
    get current() {
      return current;
    },
    get view() {
      return view;
    },
    get preferred() {
      return preferred;
    },
    get setup() {
      return setup;
    },
    set setup(value) {
      if (setup !== value) ++generation;
      setup = value;
    },
    guard() {
      const token = generation;
      return () => generation === token;
    },
  };
}
