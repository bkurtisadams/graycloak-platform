/**
 * OD&D — the round in one click: what a page sends for its own figures
 * odd-chainmail-rules · src/autoplay.mjs
 *
 * Kurt, Dec 2026. Fight on / Fight it out run before contact too: each figure
 * on a melee order with no enemy in contact closes on his target, or on the
 * nearest enemy. A figure with no one in reach simply stands, unless he has
 * another way to attack (a shot he could take now, or a combat spell): then
 * the player is asked once, and may let him stand.
 */
import { present, active, meleeContact, distIn } from "./board.mjs";
import { firePreview } from "./missiles.mjs";
import { combatSpellsFor } from "./casting.mjs";

const foesOf = (state, f) => state.figures.filter((e) => e.side !== f.side && e.placed !== false && present(e));
const nearestFirst = (f) => (a, b) => distIn(f, a) - distIn(f, b) || a.id - b.id;

/** The enemies in contact with a figure. */
export const inContact = (state, f) => foesOf(state, f).filter((e) => meleeContact(state,e, f));

/** Another way to attack for a figure with no one in reach: { fire: id } (the nearest enemy he can shoot now), { cast: true }, or null. */
export function otherAttack(state, f) {
  if (f.missile) {
    const shot = foesOf(state, f).filter((e) => firePreview(state, f, e).ok).sort(nearestFirst(f))[0];
    if (shot) return { fire: shot.id };
  }
  if (f.kind === "pc" && combatSpellsFor(f.cls, f.slotsLeft ?? [], f.remembered).length) return { cast: true };
  return null;
}

/**
 * The close-on moves for these figures in their side's move step: [{ id, targetId }].
 * Left where they are: figures already in contact, already moved this step, parrying,
 * on any order but melee (fire, a spell, Hold, pass-through fire), carrying a missile
 * weapon, or Magic-Users: one click never walks an archer or a Magic-User into melee.
 */
export function closeOrders(state, ids) {
  const out = [];
  for (const id of ids) {
    const f = state.figures.find((e) => e.id === id);
    if (!f || !active(f) || f.placed === false) continue;
    if ((f.action ?? "melee") !== "melee" || f.stance === "parry" || (f.moved ?? 0) > 0) continue;
    if (f.missile || String(f.cls ?? "").toLowerCase() === "magic-user") continue;
    const foes = foesOf(state, f);
    if (!foes.length || foes.some((e) => meleeContact(state,e, f))) continue;
    const own = foes.find((e) => e.id === f.target);
    out.push({ id: f.id, targetId: (own ?? foes.sort(nearestFirst(f))[0]).id });
  }
  return out;
}

/* ------------------------------------------------------------------ tests */
function runSelfTests() {
  let pass = 0;
  const ok = (c, l) => { if (!c) throw new Error(`FAIL: ${l}`); pass++; };
  const open = (w, h) => Array.from({ length: h }, () => Array(w).fill(false));
  const pc = (id, x, extra) => ({ id, side: "A", name: `PC ${id}`, kind: "pc", cls: "fighter", level: 1, ac: 4, dex: 10, x, y: 5, placed: true, hp: 6, maxHp: 6, slotsLeft: [], action: "melee", stance: "attack", ...extra });
  const orc = (id, x, y = 5, extra) => ({ id, side: "B", name: `Orc ${id}`, kind: "monster", monsterKey: "orc", ac: 6, x, y, placed: true, hp: 5, maxHp: 5, ...extra });
  const st = (figs) => ({ phase: "fight", round: 1, step: "move-A", width: 60, height: 12, walls: open(60, 12), figures: figs, contacts: new Map() });

  {
    const s = st([pc(1, 5), pc(2, 5, { y: 7, target: 11 }), pc(3, 19), pc(4, 5, { y: 9, action: "fire", missile: "shortbow" }), pc(5, 5, { y: 3, moved: 4 }), pc(6, 5, { y: 1, stance: "parry" }), pc(7, 5, { y: 11, hp: 0 }), pc(8, 7, { missile: "sling" }), pc(9, 9, { cls: "magic-user" }), orc(10, 20), orc(11, 30, 7)]);
    const c = closeOrders(s, [1, 2, 3, 4, 5, 6, 7, 8, 9, 99]);
    ok(c.length === 2, "only melee figures out of contact, not yet moved, not parrying, alive; no archer, no Magic-User");
    ok(c[0].id === 1 && c[0].targetId === 10, "no target: the nearest enemy");
    ok(c[1].id === 2 && c[1].targetId === 11, "his own target comes first, though another is nearer");
    ok(inContact(s, s.figures[2]).map((e) => e.id).join() === "10", "the figure beside the orc is in contact");
    s.figures.find((f) => f.id === 11).hp = 0;
    ok(closeOrders(s, [2])[0].targetId === 10, "a target that is down: the nearest enemy standing");
    for (const f of s.figures) if (f.side === "B") f.hp = 0;
    ok(closeOrders(s, [1, 2]).length === 0, "no enemy standing: nobody moves");
  }
  {
    const s = st([pc(1, 5), pc(2, 5, { y: 7, missile: "shortbow", ammo: 20 }), pc(3, 5, { y: 9, cls: "magic-user", slotsLeft: [1, 0, 0, 0, 0, 0] }), orc(10, 30)]);
    ok(otherAttack(s, s.figures[0]) === null, "a swordsman with no one in reach has no other attack: he stands");
    const shot = otherAttack(s, s.figures[1]);
    ok(shot === null || shot.fire === 10, "an archer: the orc if it is in range and sight");
    s.figures[3].x = 12;
    ok(otherAttack(s, s.figures[1])?.fire === 10, "an archer with the orc in range could fire at it");
    ok(otherAttack(s, s.figures[2])?.cast === true, "a magic-user with a spell left could cast");
    s.figures[2].slotsLeft = [0, 0, 0, 0, 0, 0];
    ok(otherAttack(s, s.figures[2]) === null, "no spell left: he stands");
  }
  console.log(`autoplay.mjs — all self-tests passed (${pass} assertions).`);
}
if (typeof process !== "undefined" && process.argv?.[1]) {
  const norm = (p) => decodeURIComponent(p).replace(/\\/g, "/").replace(/^\/(?=[A-Za-z]:)/, "").toLowerCase();
  if (norm(new URL(import.meta.url).pathname) === norm(process.argv[1])) runSelfTests();
}
