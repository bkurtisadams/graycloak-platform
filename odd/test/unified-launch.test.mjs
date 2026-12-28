// odd/test/unified-launch.test.mjs — one table link for every role (pass 11), checked against the code as it stands
// (rewritten Nov 2026: the first version tested a patch that was never merged as written).
import { battleSummary as aftermath } from "../battle-ui.mjs";
import { delveMeetingCard } from "../encounter-ui.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const grid = readFileSync(new URL("../combat-grid.html", import.meta.url), "utf8");
/** The source of one top-level function in combat-grid.html, up to the next top-level function. */
function body(name) {
  const start = grid.search(new RegExp(`\\n(async )?function ${name}\\(`));
  assert.ok(start >= 0, `combat-grid.html has ${name}()`);
  const rest = grid.slice(start + 1), next = rest.slice(1).search(/\n(async )?function [A-Za-z0-9_]+\(/);
  return next < 0 ? rest : rest.slice(0, next + 1);
}
const before = (code, a, b, why) => { const i = code.indexOf(a), j = code.indexOf(b); assert.ok(i >= 0 && j >= 0 && i < j, why); };

test("the lobby sends a first join and a returning member to the same table link", () => {
  assert.match(index, /location\.replace\(`combat-grid\.html\?welcome=1&c=\$\{encodeURIComponent\(cid\)\}/);
  assert.match(index, /location\.replace\(`combat-grid\.html\?c=\$\{encodeURIComponent\(cid\)\}/);
  const launches = index.match(/location\.replace\(`combat-grid\.html[^`]*`/g) ?? [];
  assert.ok(launches.length >= 2 && launches.every((u) => !/[?&]player\b/.test(u)), "no launch goes to a ?player page");
});

test("the table reads the role from the game it opened, before any watcher starts", () => {
  const code = body("startTable");
  before(code, 'api.game("open", table.cid)', "setTableRole(!isRefOf(r.game, uid))", "the game is opened before the role is set");
  before(code, "setTableRole(!isRefOf(r.game, uid))", "startTableWatchers()", "the role is set before the watchers start");
  before(code, "if (!r.ok) { table.started = false;", "setTableRole(", "a refused open sets no role and starts nothing");
  assert.match(body("startTableWatchers"), /\{ all: !PLAYER \}/, "a player watches only the characters he may see");
});

test("a promotion or demotion switches the watchers in place, with no new page", () => {
  assert.match(body("applyGame"), /if \(nowPlayer !== PLAYER\) \{ changeTableRole\(nowPlayer\); return; \}/);
  const change = body("changeTableRole");
  for (const call of ["setTableRole(player)", "startTableWatchers()", "stopLobbyChat()"]) assert.ok(change.includes(call), `changeTableRole calls ${call}`);
  assert.doesNotMatch(change, /location\.(replace|href|assign)/);
  assert.match(body("startTableWatchers"), /^function startTableWatchers\(\) \{\n\s*stopTableWatchers\(\);/, "the old watchers stop first");
});

test("signing out stops the watchers and the presence heartbeat, then goes back to the lobby", () => {
  const stop = body("stopTable");
  for (const part of ["stopTableWatchers()", "stopLobbyChat()", "clearInterval(table.here)", 'removeEventListener("visibilitychange", table.hereFn)']) assert.ok(stop.includes(part), `stopTable: ${part}`);
  assert.match(body("goOnline"), /if \(online\.api\.user\) startTable\(\); else \{ stopTable\(\); location\.replace\(`index\.html\?c=/);
});

test("the referee and the players get the same stage: the scene, with a player's onboarding cards first", () => {
  const code = body("renderLobbyStage");
  before(code,"resolveGameplay()", "renderPlayerOnboarding(el,g,uid)", "resolve campaign navigation before drawing");
  before(code,"renderPlayerOnboarding(el,g,uid)", "renderWorldStage(el,g,uid)", "finish onboarding before drawing a location");
  assert.match(code,/case "editor": renderDungeonStage/);
});

test("the sidebar is five tabs, Fights folded into the Tracker (approved mockup 18 Nov 2026)", () => {
  const tabs = [...grid.matchAll(/class="sb-icon" data-sbtab="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ["chat", "party", "tracker", "scenes", "settings"]);
  for (const id of ["tkFight", "tkNew", "tkEnd", "acSearch", "acRoll", "scSearch", "actorsList"]) assert.ok(grid.includes(`id="${id}"`), id);
  assert.match(body("renderGameSettings"), /"My profile"[\s\S]*"Players and invitations"[\s\S]*"Sign out"/, "Settings is three buttons; the forms are dialogs");
  assert.doesNotMatch(body("renderRoster"), /xp \\u00b7 next|<table/, "one row per character; xp and gp live on the sheet");
});

test("a character underground is shown the level, and the party at the ruin can go down (pass 18)", () => {
  assert.match(body("renderLobbyStage"), /case "delve": renderDelveStage/);
  assert.doesNotMatch(body("renderDelveStage"), /openWorld\(here/,"drawing a level cannot recursively switch scenes");
  assert.match(body("partyBarHtml"), /id="pbEnter"/);
  assert.match(body("sceneAt"), /kind: "dungeon"[\s\S]*kind: "village"/, "a hex's scene: an open dungeon level, or a settlement");
  // v1.572.00: the village's markup lives in village-ui.mjs; the referee looking in leaves by the map's button, a party by the dock's
  const village = readFileSync(new URL("../village-ui.mjs", import.meta.url), "utf8");
  assert.match(village, /export function villageMapHtml[\s\S]*?id="wLeaveScene"/, "a town scene is left by its Leave button");
  assert.match(village, /export function villageDockHtml[\s\S]*?id="wLeaveScene"[\s\S]*?Leave by the road/);
  assert.match(body("hexMapHtml"), /class="w-pt\$\{on \? " on" : ""\}" data-hexk=/, "one Party token to a hex");
});

test("the header shows the page's build, and the server in the repo is new enough for the page", async () => {
  const { SERVER_BUILD } = await import("../functions/world-service.mjs");
  const {compareBuild}=await import("../build-version.mjs");
  const page = /const BUILD = "([^"]+)";/.exec(grid)?.[1], need = /const SERVER_NEEDED = "([^"]+)";/.exec(grid)?.[1];
  assert.ok(compareBuild(need,SERVER_BUILD)<=0 && compareBuild(SERVER_BUILD,page)<=0);
  assert.ok(compareBuild("v1.1038.14.1","v1.1038.14")>0);
  assert.ok(compareBuild("v1.1038.14.10","v1.1038.15")<0);
  assert.throws(()=>compareBuild("v1.2","v1.2.3"));
  assert.ok(grid.includes('<span class="ver" id="ver"></span>'));
});

test("a fight's viewer is the player himself or the referee", () => {
  assert.match(grid, /const viewer = PLAYER \? api\.user\?\.uid : "referee";/);
});

test("a fight the game opened: found by the monster's key, and anyone in it goes back to the dungeon when it is over", () => {
  assert.ok(grid.includes("MONSTERS.find((x) => x.key === e.monsterKey)"));
  assert.ok(grid.includes('function autoOver() { return !!(online.on && online.header?.auto && !online.header?.cancelled && state.phase === "over"); }'));
  assert.ok(grid.includes('if (autoOver()) { finishAutomaticFight(); return; }'));
  assert.ok(delveMeetingCard({meeting:{type:"room",kind:"Rats",feet:30},members:[{name:"Kef"}],walks:true},{player:true}).includes("The fight opens on this part of the level; the game runs the monsters."));
});

test("village-ui.mjs loads on its own and gives the page what it draws the village with (v1.572.00)", async () => {
  const vg = await import("../village-ui.mjs");
  for (const name of ["VILLAGE_SPOTS", "villageSpots", "villageSpotName", "villageSvg", "villageDoorsHtml", "villageMapHtml", "villageTokensHtml", "doorCardHtml", "innPanelHtml", "tradePanelHtml", "villageDockHtml", "VILLAGE_CSS"]) assert.ok(vg[name] != null, `village-ui.mjs exports ${name}`);
  assert.match(vg.villageSvg({ inn: "The Ox and Ford", market: true }), /The Ox and Ford[\s\S]*Market/);
  assert.doesNotMatch(vg.villageSvg({}), /Market<|innkeeper/, "a place with no inn or market is drawn without them");
  assert.match(vg.doorCardHtml("road", {}, "Langstead"), /Leave by the road/);
  assert.match(grid, /import \* as vg from "\.\/village-ui\.mjs(?:\?v=[\d.]+)?";/);
});

test("the inn's hiring box (v1.574.00): the men in service, those who answered, and the notices, from the rules' own numbers", async () => {
  const vg = await import("../village-ui.mjs"), rules = await import("../../packages/odd-chainmail-rules/index.js");
  const c = { id: "c1", name: "Brom", coins: { gp: 342 }, hp: 4, maxHp: 4, items: [], troops: { men: { lightFoot: 3 }, paidTo: 38 }, notice: { place: "Langstead", day: 8, found: { heavyFoot: 5 } } };
  const env = { rs: rules.roster, may: () => true, busy: false, view: { at: "inn" }, heal: rules.wilderness.healingAfter, dayOf: () => 12 };
  const html = vg.innPanelHtml(env, c, [c], { kind: "village", inn: "The Ox and Ford" }, "Langstead");
  assert.match(html, /In his service · 6 gp a month · paid to day 38/); assert.match(html, /data-ma-go="lightFoot"/);
  assert.match(html, /data-ma-hire="heavyFoot"[^>]*>Hire for 13 gp</, "five Heavy Foot for the 26 days left to pay day");
  assert.match(html, /data-ma-type="archer"/); assert.doesNotMatch(html, /data-ma-type="longbow"/, "a village has no Longbowmen");
  assert.match(html, /At 100 gp each type has 50 chances in 100/);
  const late = vg.innPanelHtml({ ...env, dayOf: () => 16 }, c, [c], { kind: "village", inn: "The Ox and Ford" }, "Langstead");
  assert.doesNotMatch(late, /data-ma-hire/, "those who answered wait a week, no longer");
  const grid = readFileSync(new URL("../combat-grid.html", import.meta.url), "utf8");
  for (const op of ['worldOp("notice"', 'put("hire"', 'put("dismiss"']) assert.ok(grid.includes(op), op);
});

test("hired men go into the referee's fights with their master, and morale names them rightly (v1.576.00)", () => {
  const grid = readFileSync(new URL("../combat-grid.html", import.meta.url), "utf8");
  assert.match(grid, /function addMenOf\(c\)/);
  assert.match(grid, /for \(const c of party\) addMenOf\(c\);/, "the fight opened from a meeting on the road");
  assert.match(grid, /for \(const c of add\) addMenOf\(c\);/, "Setup's Add the party");
  assert.ok(grid.includes("esc(e.plural ?? `${e.name}s`)"), "Heavy Foot, not Heavy Foots");
});

test("the inn's retainers box (v1.577.00): those in service, the one who came forward and the offer, or the seeking", async () => {
  const vg = await import("../village-ui.mjs"), rules = await import("../../packages/odd-chainmail-rules/index.js");
  const leal = { id: "c2", name: "Leal", cls: "fighter", level: 1, retainer: { of: "c1", ofName: "Brom", terms: "share" } };
  const c = { id: "c1", name: "Brom", coins: { gp: 342 }, hp: 4, maxHp: 4, items: [], abilities: { cha: 13 }, hirelings: [{ id: "c2", name: "Leal" }], applicant: { place: "Langstead", day: 10, cls: "cleric", name: "Matthew Walker", last: 100 } };
  const env = { rs: rules.roster, may: () => true, busy: false, view: { at: "inn" }, heal: rules.wilderness.healingAfter, dayOf: () => 12 }, place = { kind: "village", inn: "The Ox and Ford" };
  let html = vg.innPanelHtml(env, c, [c, leal], place, "Langstead");
  assert.match(html, /Charisma 13: up to 5 · he has 1/); assert.match(html, /data-rt-release="c2"/); assert.match(html, /wages and a half share of treasure/);
  assert.match(html, /<b>Matthew Walker<\/b><span>a Cleric of the first level/); assert.match(html, /id="rtGp" type="number" min="101" step="50" value="200"/, "he was uncertain at 100: more is wanted");
  assert.match(html, /\+1 for this offer/); assert.match(html, /\+1 for Charisma/); assert.doesNotMatch(html, /id="rtSeek"/);
  html = vg.innPanelHtml(env, { ...c, applicant: null }, [c, leal], place, "Langstead");
  assert.match(html, /id="rtSeek"/); assert.match(html, /Post notices: 10 gp, 7 days/); assert.match(html, /20 chances in 100 that one comes forward in the week/);
  html = vg.innPanelHtml(env, leal, [c, leal], place, "Langstead");
  assert.match(html, /Leal is in Brom’s service/); assert.doesNotMatch(html, /id="rtSeek"/);
  const grid = readFileSync(new URL("../combat-grid.html", import.meta.url), "utf8");
  for (const op of ['worldOp("seek"', 'put("offer"', 'worldOp("release"']) assert.ok(grid.includes(op), op);
  const rui = await import("../roster-ui.mjs"), sheet = (ref) => rui.sheetHtml(rules.roster, { ...leal, owner: "bob", abilities: { str: 10, int: 10, wis: 10, con: 10, dex: 10, cha: 10 }, items: [], ready: {}, coins: { gp: 0 }, hp: 4, maxHp: 4, xp: 0, race: "human", alignment: "law", retainer: { ...leal.retainer, since: 3, offer: 200 } }, { tab: "notes", canEdit: true, ref, people: {}, me: "bob", loyalty: { score: 10, dice: [2, 3, 4], charisma: 1, bonus: 0 } });
  assert.match(sheet(true), /Loyalty<\/span><span>10/); assert.doesNotMatch(sheet(false), /Loyalty/, "a player's sheet never shows it");
  assert.match(sheet(false), /A retainer of Brom since day 3, for 200 gp/);
});

test("explicit order targeting assigns an enemy even when tap-to-target is off", () => {
  const state = { phase: "fight", step: "orders", round: 1, selected: 1 };
  const rowan = { id: 1, name: "Sister Rowan", side: "A", mine: true };
  const ant = { id: 2, name: "Giant Ant 1", side: "B" };
  const calls = [];
  const dragInfo = { textContent: "" };
  const pickerCode = grid.slice(grid.indexOf("function targetPicker()"), grid.indexOf("/* ---------- melee ---------- */"));
  const { beginTargetPick, pickEnemy } = new Function("state", "mineOk", "active", "alive", "present", "byId", "setTarget", "$", "renderActionBar","revealAimMap",
    pickerCode + "\nreturn { beginTargetPick, pickEnemy };")(
    state, (f) => f.mine, Boolean, Boolean, Boolean, () => rowan,
    (...args) => calls.push(args), () => dragInfo, () => {}, () => {}
  );
  beginTargetPick(rowan, { action: "melee", stance: "attack" });
  assert.equal(pickEnemy(null), true);
  assert.equal(pickEnemy(rowan), true);
  assert.equal(calls.length, 0);
  assert.equal(pickEnemy(ant), true);
  assert.deepEqual(calls, [[rowan, ant, { action: "melee", stance: "attack" }]]);
  assert.equal(state.selected, rowan.id);
  assert.equal(pickEnemy(ant), false);
  beginTargetPick(rowan);
  state.round++;
  assert.equal(pickEnemy(ant), false);

  const mapClick = grid.slice(grid.indexOf('$("#map").addEventListener("click"'), grid.indexOf("function emptyClick()"));
  before(mapClick, "if (pickEnemy(f)) return;", '$("#tapTarget").checked', "Explicit selection precedes the optional tap shortcut.");
  before(mapClick, "if (pickEnemy(f)) return;", "if (f) { setGroup([f.id]);", "Explicit selection precedes opening the enemy card.");
});

test("the last fallen character offers a replacement and reuses an existing draft", async () => {
  const mine = [{ id: "rowan", status: "ready", hp: 6 }];
  const figures = [{ charId: "rowan", hp: 0 }];
  const lobby = { view: {}, error: "" };
  const calls = [];
  const online = { header: { auto: true, delve: { lid: "fosscraig-1" } } };
  const flow = new Function("PLAYER", "table", "myChars", "meUid", "myFigs", "alive", "lobby", "backToScene", "rollAnother", "renderLobbyStage", "online",
    body("needsReplacement") + body("backLabel") + body("afterFightLabel") + body("finishAutomaticFight") + "\nreturn { afterFightLabel, finishAutomaticFight };")(
    true, { charsLoaded: true }, () => mine, () => "tester", () => figures,
    (f) => f.hp > 0, lobby, async () => { calls.push("settle"); return true; }, async () => calls.push("roll"), () => calls.push("show draft"), online
  );
  assert.equal(flow.afterFightLabel(), "Roll a replacement");
  await flow.finishAutomaticFight();
  assert.deepEqual(calls, ["settle", "roll"]);
  mine.push({ id: "draft", status: "draft" });
  assert.equal(flow.afterFightLabel(), "Finish replacement");
  await flow.finishAutomaticFight();
  assert.equal(lobby.editing, "draft");
  assert.equal(calls.at(-1), "show draft");
  mine.push({ id: "bren", status: "ready", hp: 4 });
  assert.equal(flow.afterFightLabel(), "Back to the dungeon");
  online.header = { auto: true, wild: { hex: { q: 2, r: -2 } } };
  assert.equal(flow.afterFightLabel(), "Back to the map", "an outdoor fight goes back to the map");
  await flow.finishAutomaticFight();
  assert.equal(calls.at(-1), "settle");
});

test("expedition entry describes the charge for the current party", () => {
  const chars = { bren: { expedition: true }, rowan: { expedition: null } };
  const cost = new Function("charOf", body("expeditionCost") + "\nreturn expeditionCost;")((id) => chars[id]);
  const party = (...ids) => ({ members: ids.map((id) => ({ id })) });
  assert.equal(cost(party("bren")), "Ongoing expedition: no extra days");
  assert.equal(cost(party("rowan")), "New expedition: 1 week");
  assert.equal(cost(party("bren", "rowan")), "New expedition members: 1 week each");
  assert.equal(cost(party("bren", "unseen")), "1 week for any new expedition members");
  assert.equal(cost(party("rowan", "unseen")), "1 week for any new expedition members");
});

test("the Orders card shows the melee bonus on the blow it modifies", () => {
  const odds = grid.slice(grid.indexOf("const frac2d6 ="), grid.indexOf("\n", grid.indexOf("const frac2d6 =")));
  const orderWords = new Function("needsAgainst", "adjacent", "present", "esc", "theName", "WEAPON_LABEL", "FACING_LABEL",
    odds + "\n" + body("orderWords") + "\nreturn orderWords;")(
    () => ({ needs: 9, facing: "front" }), () => true, () => true, String, (f) => f.name, { sword: "Sword" }, {}
  );
  const rowan = { name: "Bren Ironford" }, foe = { name: "Bandit 1" };
  const one = orderWords(rowan, { weaponId: "sword", dice: 1, bonus: 1 }, foe);
  assert.match(one.lines, /42%/);
  assert.doesNotMatch(one.lines, /28%/);
  const two = orderWords(rowan, { weaponId: "sword", dice: 2, bonus: 1 }, foe);
  assert.match(two.lines, /42%.*28%/);
});

test("decorative wilderness overlays leave hexes clickable", () => {
  assert.match(grid, /<g pointer-events="none">\$\{rivers\}\$\{tracks\}\$\{fords\}\$\{realms\}<\/g>/);
});

test("the inn button reaches the facade without moving the village arrival point", async () => {
  const { villageDoorsHtml, VILLAGE_SPOTS } = await import("../village-ui.mjs");
  const markup = villageDoorsHtml({ inn: "The Ox and Ford" }, null, true);
  const inn = /<button[^>]+data-w-spot="inn"[^>]*>/.exec(markup)?.[0];
  assert.ok(inn);
  assert.match(inn, /aria-label="The Ox and Ford"/);
  const hit = /left:([\d.]+)%;top:([\d.]+)%;width:([\d.]+)%;height:([\d.]+)%/.exec(inn);
  assert.ok(hit);
  const [, x, y, width, height] = hit.map(Number);
  assert.ok(Math.abs(365 / 8.6 - x) < width / 2);
  assert.ok(Math.abs(330 / 6.8 - y) < height / 2);
  assert.ok(Math.abs(VILLAGE_SPOTS.inn.x / 8.6 - x) < width / 2);
  assert.ok(Math.abs(VILLAGE_SPOTS.inn.y / 6.8 - y) < height / 2);
});

test("town party includes a companion whose character sheet is unavailable", async () => {
  const bren = { id: "bren", name: "Bren Ironford", doing: "town", where: "Langstead", cls: "fightingMan" };
  const fingol = { id: "fingol", name: "Fingol", doing: "town", where: "Langstead", cls: "fightingMan", hp: 7, maxHp: 7 };
  const summary = { id: bren.id, day: 38, members: [bren, fingol] };
  const townParty = new Function("partyFor", "charOf", "world", body("townParty") + "\nreturn townParty;")(
    () => summary, (id) => id === bren.id ? bren : null, { home: "Langstead" }
  );
  const party = townParty(bren, "Langstead");
  assert.equal(party.leader, bren);
  assert.equal(party.day, 38);
  assert.deepEqual(party.members.map((c) => [c.name, !!c.summaryOnly]), [["Bren Ironford", false], ["Fingol", true]]);
  const { villageDockHtml } = await import("../village-ui.mjs");
  const dock = villageDockHtml({ view: {}, may: (c) => c.id === bren.id, clsAbbr: () => "FM", grip: "" }, bren, party.members, "Langstead");
  assert.match(dock, /Fingol/);
  assert.doesNotMatch(dock, /data-ps-open="fingol"|data-mo="fingol"/);
  assert.match(grid, /const currentTownParty = townParty\(acting,/);
  assert.equal(townParty(bren, "Kingwold"), null);
});

test("the referee’s overview follows their own character into a shared delve", () => {
  const lobby = { view: { id: null }, lastChar: "fingol" }, calls = [];
  const table = { setup: false, game: {} }, online = { api: {} };
  const follow = new Function("lobby", "meUid", "PLAYER", "table", "online", "openDelve",
    body("followRefereeCharacter") + "\nreturn followRefereeCharacter;")(
    lobby, () => "ref", false, table, online, (...args) => calls.push(args)
  );
  const fingol = { id: "fingol", owner: "ref", status: "ready", under: { lid: "fosscraig-1" } };
  const bren = { ...fingol, id: "bren", owner: "tester" };
  assert.equal(follow([], [bren]), false);
  assert.equal(follow([{ ...fingol, under: null }], [bren, fingol]), true);
  assert.deepEqual(calls, [["fosscraig-1", "fingol"]]);
  assert.equal(follow([fingol], [fingol]), false);
  lobby.view = { dungeon: "another-level" };
  assert.equal(follow([], [fingol]), false);
  lobby.view = null;
  table.game.live = { fid: "fight" };
  assert.equal(follow([], [fingol]), false);
});

test("a referee can replace their own fallen character after settlement", () => {
  const replacement = new Function(body("refereeReplacement") + "\nreturn refereeReplacement;")();
  const fingol = { id: "fingol", owner: "ref", status: "ready", doing: "dead", hp: 0 };
  const bren = { ...fingol, id: "bren", owner: "tester" };
  const draft = { id: "draft", owner: "ref", status: "draft" };
  assert.equal(replacement([bren], "ref"), null);
  assert.deepEqual(replacement([bren, fingol, draft], "ref"), { fallen: fingol, draft });
  assert.equal(replacement([fingol, { ...fingol, id: "other", doing: "town", hp: 4 }], "ref"), null);
});

test("a meeting is a dialog over the map, so the party's answer can't be missed (6 Dec 2026)", () => {
  const render = body("renderDelveStage");
  before(render, 'id="dgTip"', '${meeting}</div>', "the meeting sits over the map, inside the stage");
  const meeting=delveMeetingCard({walks:true,meeting:{type:"wandering",kind:"Ogres",number:1,feet:40},members:[{name:"Elar"}]}, {player:true});
  assert.match(meeting, /class="dv-veil"><section class="dv-meeting" role="dialog" aria-modal="true"/);
  assert.match(meeting, /data-dv="stand"/);
  assert.match(body("drawActionBar"), /const after = docked \? \$\("#phaseConfirmation"\) : wrap;/);
  assert.match(body("drawActionBar"), /if \(belowMap && after\.nextElementSibling !== el\) after\.after\(el\)/);
});

test("Actors enables party drops on the kingdom overview without a selected token", () => {
  const roster = body("renderRoster");
  const grouping = roster.slice(roster.indexOf("  const local ="), roster.indexOf("  const partiesHtml"));
  const groups = new Function("hereArea", "areas", "acting", grouping + "\nreturn { here, rest, actionable };");
  const surface = [{ area: "h|0,0", under: false, leader: { id: "alden" } }];
  const dungeon = [{ area: "u|fosscraig-1", under: true, leader: { id: "bren" } }];
  const result = groups(null, new Map([["h|0,0", surface], ["u|fosscraig-1", dungeon]]), null);
  assert.deepEqual(result.actionable, surface);
  assert.deepEqual(result.rest, [dungeon]);
  assert.match(roster, /spotOf\(c\) === spotOf\(pt\.leader\)/);
});

test("shared combat submits a valid End Turn directly and keeps the order warning", () => {
  const figures = [{ id: 1, name: "Alden" }, { id: 2, name: "Anfi", ready: true }];
  const submissions = [];
  const dialogs = [];
  const run = new Function("state", "needsReady", "isReadyFig", "document", "isOrders", "byId",
    "orderCheck", "tableHandoff", "sendReady", "placeReadyBox", "esc", "aloneInFight", "render",
    body("markReady") + "\nreturn markReady;");
  const document = {
    querySelector: () => null,
    createElement: () => ({ setAttribute() {}, querySelectorAll: () => [], querySelector: () => ({}) }),
  };
  const makeTurn = (check) => run({ figures }, () => true, (f) => f.ready, document, () => true,
    (id) => figures.find((f) => f.id === id), check, () => true, (ids) => submissions.push(ids),
    (box) => dialogs.push(box), String, () => false, () => {});
  makeTurn(() => ({ state: "stand" }))([1]);
  assert.deepEqual(submissions, [[1]], "the final valid turn submits without a second confirmation");
  assert.deepEqual(dialogs, []);
  makeTurn(() => ({ state: "decide", text: "Alden needs a target.", fixes: [] }))([1]);
  assert.deepEqual(submissions, [[1]], "the warning alone does not submit a turn");
  assert.match(dialogs[0].innerHTML, /End Turn anyway/);
});

test("the referee returns to the completed fight’s dungeon level", () => {
  const getScene = new Function("alive", body("refereeDelveReturn") + "\nreturn refereeDelveReturn;")((f) => f.hp > 0);
  const header = { phase: "over", delve: { lid: "fosscraig-1" } };
  const anfi = { charId: "anfi", hp: 7 };
  assert.deepEqual(getScene(false, header, {}, { id: null }, [anfi]), { delve: "fosscraig-1", id: "anfi" });
  assert.deepEqual(getScene(false, header, {}, null, [{ ...anfi, hp: 0 }]), { delve: "fosscraig-1", id: null });
  assert.equal(getScene(false, header, {}, { delve: "fosscraig-1" }, [anfi]), null);
  assert.equal(getScene(true, header, {}, null, [anfi]), null);
  assert.equal(getScene(false, { ...header, phase: "fight" }, { phase: "fight" }, null, [anfi]), null);
});

const plan = new Function(body("turnPlan") + "\nreturn turnPlan;")();
const roster = [{id:1,name:"Bren"}, {id:2,name:"Alden"}, {id:3,name:"Fingol"}];
const controlled = new Set([1,2]);

test("End Turn follows the selected actor and distinguishes both movement steps from orders", () => {
  const move = plan(roster, controlled, 2, false, "A","A");
  assert.equal(move.actor.id,2);
  assert.equal(move.select,false);
  assert.equal(move.left,2);
  assert.match(move.hint,/Side B moves next/);
  assert.match(plan(roster,controlled,1,false,"A","B").hint,/Orders next/);
  assert.match(plan(roster,controlled,1,true,null,"A").hint,/Commit this order/);
});

test("inspecting another figure cannot commit a different actor's turn", () => {
  for (const selected of [null,3,1]) {
    const next = plan([{...roster[0],done:true},...roster.slice(1)],controlled,selected,true);
    assert.ok(next.select);
    assert.equal(next.actor.id,2);
  }
});

test("personal completion, watching another side and full readiness have distinct messages", () => {
  const mineDone = roster.map(f=>({...f,done:controlled.has(f.id)}));
  const waiting = plan(mineDone,controlled,2,false,"A","B");
  assert.equal(waiting.actor,undefined);
  assert.match(waiting.label,/Your movement is done/);
  assert.match(waiting.hint,/Waiting for Fingol/);
  assert.equal(plan([roster[2]],controlled,2,false,"B","A").label,"Side B moves");
  assert.match(plan(mineDone.slice(0,2),controlled,2,true).hint,/resolving/);
});

test("saved tracker dimensions stay accessible on smaller screens", () => {
  const bounds = new Function(body("trackerBounds") + "\nreturn trackerBounds;")();
  const saved = {left:850,top:210,width:370,height:550};
  assert.deepEqual(bounds(saved,1366,800),saved);
  assert.deepEqual(bounds(saved,360,540),{left:8,top:8,width:344,height:524});
  assert.equal(bounds({left:-80,width:20},1024,768).width,240);
  assert.equal(bounds({top:"broken"},1024,768).top,8);
});

test("desktop targeting keeps the acting character and respects inspection, allies and spell placement",()=>{
  const actor={id:1,side:"A"}, foe={id:3,side:"B"};
  const state={phase:"fight",selected:1,measure:{on:false}}, calls=[], toggle={checked:true};
  const click = new Function("state","byId","$","active","mineOk","present","dangerArea","setTarget",
    body("clickFoe")+"\nreturn clickFoe;")(state,()=>actor,()=>toggle,Boolean,Boolean,Boolean,()=>actor.area,(a,t)=>calls.push([a.id,t.id]));
  assert.equal(click(foe),true);
  assert.equal(state.selected,1);
  assert.equal(click(actor),false);
  actor.area={}; click(foe);
  toggle.checked=false; actor.area=null; assert.equal(click(foe),false);
  assert.deepEqual(calls,[[1,3]]);
});

test("round recap distinguishes zero public health from a sleeping survivor",()=>{
  const alive=f=>f.hp>0, helpless=f=>alive(f)&&f.status==="asleep";
  const report=new Function("present","alive","helpless",body("roundReport")+"\nreturn roundReport;")(alive,alive,helpless);
  const before=[{id:1,hp:7},{id:2,hp:100},{id:3,hp:100}];
  const after=[{id:1,name:"Bren",hp:3},{id:2,name:"Goblin",hpFrac:0,status:"asleep"},{id:3,hpFrac:1,status:"asleep"}];
  assert.equal(report(3,before,after),"Round 3 · Bren −4 HP · Goblin down · 1 helpless");
});

test("an aimed Sleep keeps the friendly fire warning until the order is committed",()=>{
  const state={}, f={id:1,name:"Fingol",action:"cast:sleep",castAim:{x:25,y:14},side:"A"};
  const caught=[f,{name:"Bren",side:"A"},{name:"Goblin",side:"B"}];
  const decide=new Function("state","isOrders","AREA_SPELLS","areaOf",body("dangerArea")+body("decisionFor")+"\nreturn decisionFor;")(
    state,()=>true,["sleep"],()=>({caught}));
  assert.equal(decide(f)[0],"Confirm Risk");
  assert.match(decide(f)[1],/Fingol, Bren/);
  caught.splice(0,2);
  assert.equal(decide(f)[0],"Confirm Spell");
});

test("touch aiming names endangered allies before placement",()=>{
  const state={cast:{id:"sleep",aim:{x:25,y:14}}}, caster={id:2,name:"Fingol",side:"A"};
  const caught=[caster,{name:"Bren",side:"A"},{name:"Goblin",side:"B"}];
  const decide=new Function("state","isOrders","AREA_SPELLS","areaOf",body("decisionFor")+"\nreturn decisionFor;")(
    state,()=>true,["sleep"],()=>({caught}));
  assert.equal(decide(caster)[0],"Place Spell");
  assert.match(decide(caster)[1],/Fingol, Bren/);
  state.cast.aim=null;
  assert.equal(decide(caster)[0],"Aim spell");
});
test("targeting brings the battle map into view on small screens only",()=>{
  let phone=true,top=-120,scrolls=0;
  const map={getBoundingClientRect:()=>({top}),scrollIntoView(){scrolls++;}};
  const reveal=new Function("phoneTracker","trackerFloating","$",body("revealAimMap")+"\nreturn revealAimMap;")(
    ()=>phone,()=>false,()=>map);
  reveal(); top=10; reveal(); phone=false; top=-100; reveal();
  assert.equal(scrolls,1);
});

const phonePrompt = new Function(body("phonePrompt")+"\nreturn phonePrompt;")();
test("phone inspection keeps a downed enemy separate from the next movement decision",()=>{
  const figures=[{id:6,name:"Giant Rat",done:true},{id:9,name:"Kef"}, ...roster];
  const turn=plan(figures,new Set([9,1,2,3]),6,false,"A","A");
  assert.equal(turn.select,true);
  assert.deepEqual(phonePrompt(turn,false),{label:"Move Kef",select:"Select Kef",count:"4 figures left to move"});
  const selected=plan(figures,new Set([9,1,2,3]),9,false,"A","A");
  assert.equal(selected.select,false);
  assert.equal(selected.left,turn.left);
});
test("phone orders, last figure and waiting prompts are distinct",()=>{
  const turn=plan(roster,new Set([1]),1,true,null,"A");
  assert.equal(phonePrompt(turn,true).count,"Last figure to order");
  assert.equal(phonePrompt(turn,true).label,"Orders · Bren");
  assert.equal(phonePrompt(plan(roster,new Set(),null,false,"B","A"),false),null);
});


test("a partial victory keeps Kef active and names casualties separately from carriers",()=>{
  const heroes=["Wag","Kef","Brod","Doran","Aren"].map((name,i)=>({
    id:name,name,status:"ready",doing:i===3?"dead":"dungeon",hp:[5,1,5,0,5][i],maxHp:i===1?3:5,
    lastBattle:{fid:"rats",dead:i===3,casualties:1}
  }));
  heroes.push({...heroes[0],id:"other",lastBattle:{fid:"old"}});
  const view=aftermath(heroes,"rats","Kef");
  assert.deepEqual(view.alerts,["Doran slain","Kef 1/3 HP"]);
  assert.deepEqual(view.carriers.map(c=>c.id),["Wag","Kef","Brod","Aren"]);
  assert.equal(view.active.name,"Kef");
  assert.equal(aftermath(heroes,"rats","Doran").active.name,"Wag");
  assert.equal(aftermath([heroes[3]],"rats","Doran").active,undefined);
  assert.deepEqual(aftermath([heroes[0]],"rats","Wag").alerts,["1 slain"]);
  assert.equal(aftermath(heroes,null,"Wag").recent.length,0);
});
test("Back to dungeon restores the saved survivor ahead of the first party member",()=>{
  const lobby={},delve={lid:"level"}, storage={getItem:()=>JSON.stringify({id:"Kef",lid:"level"}),removeItem(){}};
  const back=new Function("sessionStorage","table","meUid","lobby","delve","PLAYER","alive","charOf",
    body("returnScene")+"\nreturn returnScene;")(storage,{cid:"c",game:{lastCancelledFid:"cancelled"}},()=>"bob",lobby,delve,true,f=>f.hp>0,()=>({under:{lid:"level"}}));
  const figs=[{charId:"Wag",hp:5},{charId:"Kef",hp:1},{charId:"Doran",hp:0}];
  assert.deepEqual(back("rats",figs),{id:"Kef",delve:"level"});
  assert.equal(lobby.afterFid,"rats");
  figs[1].hp=0;
  assert.equal(back("rats",figs).id,"Wag");
  assert.equal(back("cancelled",figs).id,"Kef");
  assert.equal(lobby.afterFid,null);
});

test("ordinary board clicks never become heir IDs and an explicit heir is preserved", async () => {
  const requests = [], table = { cid: "test", chars: [] }, lobby = {};
  const online = { api: { character: async (op, cid, data) => {
    requests.push(data);
    return { ok: true, character: { id: "new" } };
  } } };
  const roll = new Function("online","table","lobby","renderLobbyStage","sbTab",
    body("rollAnother") + "\nreturn rollAnother;")(online,table,lobby,()=>{},"");
  const line = grid.split("\n").find(line => line.includes('$("#lsRoll")?.addEventListener'));
  let click;
  new Function("$","rollAnother",line)(() => ({addEventListener: (_,fn) => click=fn}),roll);
  await click({type:"click"});
  await roll("ancestor");
  assert.deepEqual(requests,[{}, {heirOf:"ancestor"}]);
});

test("first-roll errors offer a retry and block extra clicks while busy", () => {
  let button, attempts = 0;
  const lobby = {error:"Connection interrupted"};
  const el = {querySelector:()=>({append:b=>button=b})};
  const render = new Function("connection","lobby","table","myChars","document","esc","rollAnother",
    body("renderPlayerOnboarding")+"\nreturn renderPlayerOnboarding;")(
    {},lobby,{charsLoaded:true},()=>[],{createElement:()=>({})},String,()=>{ attempts++; lobby.busy=true; });
  render(el,{}, "pc");
  assert.equal(attempts,0);
  button.onclick();
  button.onclick();
  assert.equal(attempts,1);
});

test("restoring a smaller combat board blocks the unused canvas margins",()=>{
  const state={group:new Set()};
  const code=body("adoptView").split("/* ---------- the table")[0];
  const adopt=new Function("state","W","H","$","PLAYER",code+"\nreturn adoptView;")(state,54,30,()=>null,false);
  adopt({width:30,height:10,walls:Array(10).fill(".".repeat(30)),figures:[]});
  assert.equal(state.walls[9][29],false);
  assert.equal(state.walls[9][30],true);
  assert.equal(state.walls[29][53],true);
  assert.equal(state.width,30);
});

test("P5.1 ranks respect the formation and keep a rear leader independent of order",()=>{
  const {orderedParty,rankName}=new Function(body("orderedParty")+body("rankName")+"return {orderedParty,rankName}")();
  const members=["leader","guard","scout","cleric"].map(id=>({id}));
  const order=["guard","scout","cleric","leader"];
  assert.deepEqual(orderedParty({members,order}).map(m=>m.id),order);
  assert.equal(members[0].id,"leader");
  assert.deepEqual([0,1,2,3].map(i=>rankName(i,2)),["Front rank","Front rank","Second rank","Second rank"]);
  assert.equal(rankName(3,1),"Fourth rank");
  assert.equal(rankName(2,3),"Front rank");
  assert.equal(rankName(5,1),"Rank 6");
  assert.equal(rankName(3,undefined),"Second rank");
});
