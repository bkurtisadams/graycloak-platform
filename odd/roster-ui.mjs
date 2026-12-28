// ---------------------------------------------------------------------------
// odd/roster-ui.mjs — slice 5, pass 5 (Oct 2026): the roster in the browser.
// Pass 5 (approved mockups 21 Oct 2026): the chargen's shop is one scrolling
// list (item, weight, cost); Reroll everything and Throw this one away.
//
// The Party tab's list of characters, chargen for a rolled character, and the
// character sheet (approved mockup, "the table as a player": a dark title bar
// with name, title, class and level, alignment; Sheet / Gear / Notes tabs; six
// ability boxes; hit points, armour, weapons, saves, XP and move). Everything
// shown is worked out by the rules package (roster.sheetFor); every change is
// a request to oddCharacter, and the page redraws when the roster changes.
// ---------------------------------------------------------------------------
import { baseLoad, MISC_LOAD, ARMOR } from "../packages/odd-chainmail-rules/src/movement.mjs";
import { encumbranceFor, MAX_LOAD } from "../packages/odd-chainmail-rules/src/encumbrance.mjs";
import { EQUIPMENT_BY_KEY } from "../packages/odd-chainmail-rules/src/equipment.mjs";
import { inventoryWeight, coinCount } from "../packages/odd-chainmail-rules/src/inventory.mjs";
import { AMMO_TYPE, ammoLeft } from "../packages/odd-chainmail-rules/src/missiles.mjs";
import { xpThreshold } from "../packages/odd-chainmail-rules/src/advancement.mjs";
import { mustRest } from "../packages/odd-chainmail-rules/src/wilderness.mjs";
import * as M from "../packages/odd-chainmail-rules/src/men-at-arms.mjs";
import * as RT from "../packages/odd-chainmail-rules/src/retainers.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const AB = { str: "STR", int: "INT", wis: "WIS", con: "CON", dex: "DEX", cha: "CHA" };
const AB_NAME = { str: "Strength", int: "Intelligence", wis: "Wisdom", con: "Constitution", dex: "Dexterity", cha: "Charisma" };
const RACE_LABEL = { human: "Human", dwarf: "Dwarf", elf: "Elf", halfling: "Halfling" };
const SAVE_LABEL = [["deathPoison", "Death"], ["wands", "Wands"], ["stone", "Stone"], ["dragon", "Breath"], ["staves", "Spells"]];
const n = (x) => Number(x ?? 0).toLocaleString("en-US");
const signed = (x) => (x > 0 ? `+${x}` : `${x}`);
/** "common" → "Common"; an alignment tongue ("tongue-law") → "Lawful tongue". */
const langName = (l) => { const m = /^tongue-(\w+)$/.exec(l); if (m) return `${{ law: "Lawful", neutral: "Neutral", chaos: "Chaotic" }[m[1]] ?? m[1]} tongue`; return l.replace(/(^|[-\s])(\w)/g, (a, s, c) => `${s === "-" ? " " : s}${c.toUpperCase()}`); };
const opts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(l)}</option>`).join("");

/** "Brom" with his class line for the window's title bar: "Veteran · Fighting-Man 1 · Law". */
export function titleFor(rs, ch) {
  if (ch.status === "draft") return { title: ch.name || "New character", sub: "rolled \u00b7 not finished" };
  const sh = rs.sheetFor(ch);
  return { title: ch.name, sub: `${sh.title} \u00b7 ${sh.raceLabel ? `${sh.raceLabel} ` : ""}${sh.classLabel} ${ch.level ?? 1} \u00b7 ${sh.alignLabel}` };
}

/**
 * The Actors directory, Foundry's way (Kurt, Oct 2026): Create Actor and Create Folder, a search,
 * then folders (coloured bars, nested up to four deep) holding actors; actors outside any folder
 * last. Right-click an actor or a folder for its menu; the referee drags actors and folders into
 * folders. A player sees only actors he may (Limited or better) and the folders that hold them;
 * a Limited actor shows its name only.
 */
export function directoryHtml(rs, { chars, folders = [], me, ref, people, search = "", open = new Set(), sort = "name" }) {
  const q = search.trim().toLowerCase();
  const visible = chars.filter((c) => !q || (c.name || "").toLowerCase().includes(q));
  const order = (a, b) => (sort === "name" ? (a.name || "~").localeCompare(b.name || "~") : (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const kids = (fid) => folders.filter((f) => (f.parent ?? null) === fid).sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : (a.sort ?? 0) - (b.sort ?? 0)));
  const inFolder = (fid) => visible.filter((c) => (c.folder ?? null) === fid && (fid === null || folders.some((f) => f.id === fid))).sort(order);
  const orphan = (c) => c.folder && !folders.some((f) => f.id === c.folder);
  const holds = (fid) => inFolder(fid).length > 0 || kids(fid).some((f) => holds(f.id));
  const initials = (n) => (n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const actor = (c) => {
    const lvl = ref ? 3 : rs.levelOf(c, me), col = people?.[c.owner]?.color ?? "#7b8794";
    const sh = c.status === "draft" || lvl < 2 ? null : rs.sheetFor(c);
    const sub = c.status === "draft" ? "rolling" : sh ? `${sh.classLabel} ${c.level ?? 1} \u00b7 ${c.hp}/${c.maxHp} hp` : "";
    return `<li class="ad-actor" data-actor="${esc(c.id)}" ${ref ? 'draggable="true"' : ""} tabindex="0" title="${lvl < 2 ? "Limited: you see his name only" : "Right-click for more"}">
      <span class="ad-tok" style="border-color:${esc(col)}">${esc(initials(c.name))}</span><span class="ad-name">${esc(c.name || "New character")}${sub ? `<small>${esc(sub)}</small>` : ""}</span>${c.owner === me ? `<span class="ad-mine" title="You own him">\u25cf</span>` : ""}</li>`;
  };
  const folder = (f, depth) => {
    if (!ref && !holds(f.id)) return "";
    if (q && !holds(f.id)) return "";
    const isOpen = q ? true : open.has(f.id);
    const bar = f.color ? `background:${esc(f.color)};color:${contrast(f.color)}` : "";
    return `<li class="ad-folder${isOpen ? " open" : ""}" data-folder="${esc(f.id)}"><div class="ad-fhead" style="${bar}" ${ref ? 'draggable="true"' : ""} data-fhead="${esc(f.id)}" title="${ref ? "Right-click for more; drop actors here" : ""}">
      <span class="ad-ficon">${isOpen ? "\u{1F4C2}" : "\u{1F4C1}"}</span><span class="ad-fname">${esc(f.name)}</span>
      ${ref ? `${depth < 4 ? `<button type="button" class="ad-fbtn" data-fsub="${esc(f.id)}" title="Create a folder inside">+\u{1F4C1}</button>` : ""}<button type="button" class="ad-fbtn" data-fnew="${esc(f.id)}" title="Create an actor in this folder">+\u{1F464}</button>` : ""}</div>
      ${isOpen ? `<ul class="ad-list">${kids(f.id).map((k) => folder(k, depth + 1)).join("")}${inFolder(f.id).map(actor).join("")}</ul>` : ""}</li>`;
  };
  const root = [...visible.filter((c) => !c.folder || orphan(c))].sort(order);
  const tree = kids(null).map((f) => folder(f, 1)).join("") + root.map(actor).join("");
  return `<div class="ad-top"><button type="button" data-ad-create>\u{1F464} Create Actor</button>${ref ? `<button type="button" data-ad-folder>\u{1F4C1} Create Folder</button>` : ""}</div>
    <div class="ad-search"><input type="search" id="adSearch" placeholder="Search Actors" value="${esc(search)}" aria-label="Search actors"><button type="button" data-ad-sort title="${sort === "name" ? "Sorted by name: sort by when made" : "Sorted by when made: sort by name"}">${sort === "name" ? "A\u2193Z" : "1\u21932"}</button><button type="button" data-ad-collapse title="Collapse all folders">\u2296</button></div>
    <ul class="ad-list ad-root" data-folder-root="1">${tree || `<li class="note">${q ? "No actor by that name." : ref ? "No actors yet. Create one, or let the players roll theirs." : "No characters you can see yet. Create Actor rolls yours."}</li>`}</ul>
    ${ref && folders.length ? `<div class="ad-rootdrop" data-folder-root="1">Drop here to take an actor out of its folder</div>` : ""}`;
}
const contrast = (hex) => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 140 ? "#1f2b38" : "#fff"; };

/** The right-click menu for an actor (Foundry's, less the artwork items until portraits come). */
export function actorMenuHtml(rs, ch, { me, ref }) {
  const lvl = ref ? 3 : rs.levelOf(ch, me), items = [];
  if (lvl >= 2) items.push(["edit", lvl >= 3 ? "\u270E Edit" : "\u{1F441} View"]);
  if (ref) items.push(["ownership", "\u{1F465} Configure Ownership"]);
  if (lvl >= 2) items.push(["export", "\u21E9 Export Data"]);
  if (ref && ch.folder) items.push(["clear", "\u{1F4C1} Clear Folder"]);
  if (ref) items.push(["delete", "\u{1F5D1} Delete"], ["duplicate", "\u29C9 Duplicate"]);
  return items.length ? items.map(([k, l]) => `<button type="button" role="menuitem" data-am="${k}">${esc(l)}</button>`).join("") : `<div class="ctx-h">Limited: nothing to open</div>`;
}
export function folderMenuHtml() {
  return [["fedit", "\u270E Edit Folder"], ["fsub", "\u{1F4C1} Create Subfolder"], ["fnew", "\u{1F464} Create Actor here"], ["fremove", "\u{1F5D1} Remove Folder"]].map(([k, l]) => `<button type="button" role="menuitem" data-am="${k}">${esc(l)}</button>`).join("");
}

/** Configure Ownership (Foundry's dialog): All Players, then each user Default / None / Limited / Observer / Owner. */
export function ownershipHtml(rs, ch, { members, people, referees = [], showGm = false }) {
  const o = rs.ownershipOf(ch), L = rs.OWNERSHIP_LABEL;
  const sel = (name, cur, withDefault) => `<select data-own="${esc(name)}">${withDefault ? `<option value="" ${cur == null ? "selected" : ""}>Default</option>` : ""}${L.map((l, v) => `<option value="${v}" ${cur === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  const rows = members.filter((u) => showGm || !referees.includes(u)).map((u) => `<label class="ow-row"><b>${esc(people?.[u]?.name ?? u)}</b>${referees.includes(u) ? ` <span class="note">referee</span>` : ""}${sel(u, Number.isInteger(o[u]) ? o[u] : null, true)}</label>`).join("");
  return `<p class="note">Configure access to ${esc(ch.name || "this character")}, allowing each user a different level. Limited sees his name; Observer opens his sheet; Owner edits him and runs him in fights.</p>
    <label class="ow-gm"><input type="checkbox" id="owShowGm" ${showGm ? "checked" : ""}> Show referees</label>
    <label class="ow-row ow-all"><b>All Players</b>${sel("default", o.default ?? 0, false)}</label>${rows}
    <div class="rs-err" id="owErr"></div><button type="button" class="primary ow-save" data-own-save>\u{1F4BE} Save Changes</button>`;
}

/** Create or edit a folder: its name and colour. */
export const FOLDER_COLOURS = ["#d4a017", "#b45309", "#b91c1c", "#be185d", "#6d28d9", "#1d4ed8", "#0f766e", "#15803d", "#475569"];
export function folderHtml(f) {
  return `<label class="ow-row"><b>Name</b><input id="fdName" maxlength="60" value="${esc(f?.name ?? "New Folder")}"></label>
    <div class="fd-cols"><b>Colour</b><span>${["", ...FOLDER_COLOURS].map((c) => `<button type="button" class="fd-col${(f?.color ?? "") === c ? " on" : ""}" data-fcol="${c}" style="background:${c || "transparent"} !important" title="${c || "none"}">${c ? "" : "\u2205"}</button>`).join("")}</span></div>
    <div class="rs-err" id="fdErr"></div><button type="button" class="primary ow-save" data-fd-save>\u{1F4BE} ${f?.id ? "Update Folder" : "Create Folder"}</button>`;
}

export const DIRECTORY_CSS = `
.ad-top { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.ad-top button { font: inherit; font-size: .85rem; padding: 6px 8px; }
.ad-search { display: flex; gap: 4px; align-items: center; }
.ad-search input { flex: 1; min-width: 0; font: inherit; font-size: .85rem; padding: 4px 8px; border: 1px solid #9fb2c0; border-radius: 4px; }
.ad-search button { font: inherit; font-size: .75rem; padding: 3px 6px; min-height: 0; }
.ad-list { list-style: none; margin: 0; padding: 0; }
.ad-list .ad-list { padding-left: 10px; border-left: 3px solid #d5dbe3; margin-left: 4px; }
.ad-folder { margin: 2px 0; }
.ad-fhead { display: flex; align-items: center; gap: 6px; padding: 4px 6px; background: #e9eef4; border-radius: 4px; cursor: pointer; font-weight: 700; font-size: .88rem; user-select: none; }
.ad-fhead.drop, .ad-root.drop, .ad-rootdrop.drop { outline: 2px dashed var(--ink); outline-offset: -2px; }
.ad-fname { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ad-fbtn { border: 0 !important; background: none !important; color: inherit !important; padding: 0 3px !important; font-size: .8rem !important; min-height: 0 !important; cursor: pointer; opacity: .85; }
.ad-actor { display: flex; align-items: center; gap: 8px; padding: 4px 4px; border-bottom: 1px solid #eef1f4; cursor: pointer; border-radius: 4px; }
.ad-actor:hover, .ad-actor:focus-visible { background: #eef4fb; outline: none; }
.ad-actor.sel { background: #dbe7f5; }
.ad-tok { width: 30px; height: 30px; flex: none; border-radius: 50%; border: 3px solid; display: grid; place-items: center; font-size: .72rem; font-weight: 700; background: #1f2b38; color: #fff; }
.ad-name { flex: 1; min-width: 0; font-size: .9rem; line-height: 1.2; }
.ad-name small { display: block; font-size: .72rem; color: var(--pencil); }
.ad-mine { color: #15803d; font-size: .6rem; }
.ad-rootdrop { margin-top: 6px; padding: 6px; border: 1px dashed #b7c7d2; border-radius: 4px; text-align: center; font-size: .75rem; color: var(--pencil); }
#actorMenu { position: fixed; z-index: 40; background: #fff; border: 1px solid var(--ink); border-radius: 4px; box-shadow: 0 4px 14px rgba(31,43,56,.25); padding: 4px 0; min-width: 200px; }
#actorMenu[hidden] { display: none; }
#actorMenu button { display: block; width: 100%; text-align: left; border: none; border-radius: 0; padding: 6px 12px; font: inherit; font-size: .88rem; background: none; color: inherit; cursor: pointer; }
#actorMenu button:hover, #actorMenu button:focus-visible { background: #e3edf5; }
#actorMenu .ctx-h { padding: 6px 12px; font-size: .8rem; color: var(--pencil); }
.ow-row { display: grid; grid-template-columns: 1fr 10em; gap: 8px; align-items: center; padding: 4px 0; border-bottom: 1px solid #eef1f4; font-size: .88rem; }
.ow-row select, .ow-row input { font: inherit; font-size: .85rem; padding: 3px 6px; }
.ow-all { border-bottom: 2px solid #d5dbe3; }
.ow-gm { display: flex; justify-content: flex-end; gap: 6px; font-size: .8rem; color: var(--pencil); }
.ow-save { width: 100%; margin-top: 10px; font: inherit; padding: 6px; }
.fd-cols { display: grid; grid-template-columns: 1fr 10em; gap: 8px; align-items: center; padding: 6px 0; font-size: .88rem; }
.fd-cols span { display: flex; flex-wrap: wrap; gap: 4px; }
.fd-col { width: 20px; height: 20px; min-height: 0 !important; padding: 0 !important; border-radius: 50%; border: 1px solid #9fb2c0; font-size: .7rem; line-height: 1; cursor: pointer; }
.fd-col.on { outline: 2px solid var(--ink); outline-offset: 1px; }
`;

function abilityBoxes(rs, ch, sh, { rolled = false } = {}) {
  return `<div class="rs-abil">${rs.ABILITIES.map((k) => {
    const v = ch.abilities[k], was = ch.rolled?.[k], fx = [];
    if (!rolled) {
      if (k === sh.prime && sh.xpBonus) fx.push(`${signed(sh.xpBonus)}% XP`);
      if (k === "dex" && sh.missileMod) fx.push(`${signed(sh.missileMod)} missile`);
      if (k === "con" && (v >= 15 || v <= 6)) fx.push(`${v >= 15 ? "+1" : "\u22121"} hp/die`);
      if (k === "int" && v > 10) fx.push(`+${v - 10} lang`);
    }
    const changed = was != null && was !== v;
    return `<div class="rs-box" title="${esc(AB_NAME[k])}${k === sh.prime ? " (prime requisite)" : ""}"><div class="k">${AB[k]}${k === sh.prime ? "*" : ""}</div><b>${v}</b>${changed ? `<div class="was">rolled ${was}</div>` : ""}${fx.length ? `<div class="fx">${esc(fx.join(", "))}</div>` : ""}</div>`;
  }).join("")}</div>`;
}

const meter = (value, max, tone) => `<div class="rs-meter ${tone}" aria-hidden="true"><i style="width:${Math.min(100,Math.max(0,100*value/(max || 1)))}%"></i></div>`;
const heading = text => `<h4 class="rs-heading">${text}</h4>`;
const weaponName = id => EQUIPMENT_BY_KEY[id]?.name ?? id;
const ammoName = type => type === "bolt" ? "quarrels" : "arrows";

function spellState(ch, sh, f) {
  const names = new Map(sh.spells), label = key => names.get(key) ?? key;
  const prepared = f.remembered ?? ch.remembered ?? [];
  const left = [...prepared], spent = [];
  for (const key of ch.spellsSpent ?? ch.remembered ?? []) {
    const i = left.indexOf(key);
    if (i < 0) spent.push(label(key)); else left.splice(i, 1);
  }
  return { ready: prepared.map(label), spent, slots: sh.slots?.[0] ?? 0 };
}

function effectsFor(ch, f, context) {
  const effects = [];
  if (f.status && f.status !== "ok") effects.push(f.status);
  if (ch.doing === "dead" && !effects.includes("dead")) effects.push("Dead");
  else if (f.hp <= 0 && !effects.length) effects.push("Down");
  if (f.pfe) effects.push("Protection from Evil (−1 to evil attackers)");
  if (f.charmed) effects.push("Charmed");
  if (f.averted) effects.push("Gaze averted");
  if (f.mirror) effects.push("Using a mirror");
  if (f.invulnerable) effects.push("Invulnerable");
  if (f.weaponBroken) effects.push("Broken weapon");
  if (f.charging) effects.push("Charging");
  if (f.stance === "parry") effects.push("Parrying");
  if (f.level < ch.level) effects.push("Level drained to " + f.level);
  if (context.restDue || mustRest(ch.daysWalked ?? 0)) effects.push("Rest due");
  if (ch.restOwed) effects.push(`Rest owed · ${ch.restOwed} day${ch.restOwed === 1 ? "" : "s"}`);
  return effects;
}

function gearTable(f, enc) {
  const armour = ARMOR.find(a => a.id === f.armor);
  const row = (label, weight) => `<tr><td>${esc(label)}</td><td class="num">${n(weight)}</td></tr>`;
  const rows = [
    armour?.wt && row(armour.label + " · worn", armour.wt),
    f.weaponId && row(weaponName(f.weaponId) + (f.weaponBroken ? " · broken" : " · in hand"), baseLoad(f)-baseLoad({...f,weaponId:null})),
    f.missile && row(weaponName(f.missile) + " · readied", baseLoad(f)-baseLoad({...f,missile:""})),
    row("Pack and sundries", MISC_LOAD),
    ...f.inv.items.map(it => row(it.kind === "ammo" ? `${ammoName(it.ammoType)} · ${it.qty} left` :
      it.identified === false ? it.unidName ?? "Unidentified item" : it.name, it.weight)),
    row("Loose coins", coinCount(f.inv.coins)),
    f.cargoWeight && row("Dungeon haul and valuables", f.cargoWeight)
  ].filter(Boolean);
  return `<table class="rs-table"><thead><tr><th>Carried</th><th class="num">gp-wt</th></tr></thead>
    <tbody>${rows.join("")}</tbody><tfoot><tr><th>Total · move ${enc.move}″</th><th class="num">${n(enc.load)}</th></tr></tfoot></table>
    <p class="rs-hint">${enc.over ? "Overloaded · shed " + n(enc.load-MAX_LOAD) + " gp-wt to move" :
      n(enc.headroom) + " gp-wt to spare at this speed" + (enc.nextMove ? " · then " + enc.nextMove + "″" : " · then immobile")}</p>`;
}

/** Only pass a controlled figure from the current fight. All other sheets use the saved record. */
export function sheetHtml(rs, ch, { tab = "sheet", canEdit, ref, people, me, editingSpells = false, spellPick = null, error = "", loyalty = null, context = {} } = {}) {
  const live = ch.id && context.figure?.charId === ch.id && context.figure?.inv ? context.figure : null;
  const f = live ?? rs.toFigure(ch);
  const lvl = f.level ?? ch.level ?? 1, sh = rs.sheetFor(lvl === ch.level ? ch : {...ch, level:lvl});
  const enc = encumbranceFor(baseLoad(f) + inventoryWeight(f.inv));
  const effects = effectsFor(ch, f, context), spells = spellState(ch, sh, f);
  const xp = ch.xp ?? 0, start = xpThreshold(ch.cls, lvl), capped = sh.levelCap && lvl >= sh.levelCap;
  const stats = (label, value, bar = "") => `<div><small>${label}</small><strong>${value}</strong>${bar}</div>`;
  const location = [live ? "Combat · R" + context.round : context.inFight ? "Saved record" : "",
    context.place ?? ch.under?.lid ?? ch.where, (context.day ?? ch.day) != null ? "Day " + (context.day ?? ch.day) : "",
    context.turn != null ? "Turn " + context.turn : "", context.party].filter(Boolean);
  const choices = [["sheet","Sheet"], ["gear","Gear"], ...(sh.spells.length ? [["spells","Spells"]] : []),
    ["effects",effects.length ? "Effects (" + effects.length + ")" : "Effects"], ["notes","Notes"], ...(ref ? [["gm","GM"]] : [])];
  if (!choices.some(([k])=>k===tab)) tab = "sheet";
  const tabs = `<div class="rs-tabs" role="tablist">${choices.map(([k,l]) => `<button type="button" role="tab" aria-selected="${k===tab}" data-rs-tab="${k}">${l}</button>`).join("")}</div>
    <div class="rs-place">${esc(location.join(" · "))}</div>
    <div class="rs-vitals">
      ${stats("Hit points", n(f.hp) + " / " + n(f.maxHp), meter(f.hp,f.maxHp,f.hp <= f.maxHp/2 ? "low" : "hp"))}
      ${stats("AC", n(f.ac))}${stats("Move", enc.move + "″")}
      ${stats("Load", n(enc.load), meter(enc.load,enc.ceiling,enc.over ? "low" : "load"))}
      ${stats("XP", n(xp), meter(capped ? 1 : xp-start,capped ? 1 : sh.nextXp-start,"xp"))}
    </div>`;
  const err = error ? `<div class="rs-err">${esc(error)}</div>` : "";
  const locked = !!live || context.inFight;
  const spellRows = `<span>Ready · ${spells.ready.length}/${spells.slots}</span><span>${esc(spells.ready.join(", ") || (spells.slots ? "None prepared" : "First slot at level 2"))}</span>
    ${spells.spent.length ? `<span>Spent</span><span>${esc(spells.spent.join(", "))} · Rest to recover</span>` : ""}`;
  if (tab === "effects") return tabs + err + heading("Conditions & magic") +
    (effects.length ? effects.map(x=>`<p class="rs-hint">${esc(x)}</p>`).join("") : "No active effects recorded.") +
    (live ? "" : '<p class="note">Combat effects appear here when you control this character in a fight.</p>');
  if (tab === "spells") {
    const mayPrepare = canEdit && !locked && !ch.encounter && !ch.spellsSpent && spells.slots > 0;
    const tiers = (sh.slots ?? []).map((max,i) => max ? "L" + (i+1) + " · " + (live?.slotsLeft ? live.slotsLeft[i] + "/" : "") + max : "").filter(Boolean);
    const capacity = tiers.length ? `<p class="rs-hint">${live?.slotsLeft ? "Combat slots left" : "Spell capacity"} · ${tiers.join(" &nbsp; ")}${tiers.length > 1 ? "<br>Only first-level spells can be prepared here." : ""}</p>` : "";
    return tabs + err + capacity + heading("First-level spells") + `<div class="rs-kv">${spellRows}</div>` +
      (locked || ch.encounter ? '<p class="note">Finish the encounter before changing spells.</p>' : !mayPrepare ? "" : !editingSpells ?
        '<button type="button" data-rs-spells>Change spells</button>' :
        `<div class="rs-spells">${sh.spells.map(([k,l]) => `<label><input type="checkbox" data-rs-spell="${k}" ${(spellPick ?? ch.remembered ?? []).includes(k) ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div>
        <p class="note">Choose up to ${spells.slots}.</p><button type="button" data-rs-spells-save>Remember these</button> <button type="button" class="linkish" data-rs-spells-cancel>Cancel</button>`);
  }
  if (tab === "gm" && ref) return `${tabs}${err}<div class="rs-pad" id="rsGm"></div>`;
  if (tab === "gear") {
    const melee = ch.items.filter((i) => { const e = rs.SHOP.find((x) => x.key === i.key); return e?.type === "weapon" && !/bow/.test(i.key); });
    const bows = ch.items.filter((i) => /bow/.test(i.key));
    const name = (k) => rs.SHOP.find((x) => x.key === k)?.name ?? k;
    const cargo = (ch.haul ?? []).map(b=>`<tr><td>${esc(b.room)} · ${[b.coins.gp && b.coins.gp+" gp",b.coins.sp && b.coins.sp+" sp",...b.items.map(i=>esc(i.name))].filter(Boolean).join(", ")}</td><td class="num">${b.coins.gp+b.coins.sp+b.items.reduce((a,i)=>a+i.weight,0)}</td></tr>`).join("");
    const recovered = (ch.valuables ?? []).map(it=>`<tr><td>${esc(it.name)}${it.kind==="magic" && !it.identified ?
      (ref ? ` <small>${esc(it.id)}</small> <button type="button" ${it.origin ? "data-rs-battle-identify" : "data-rs-identify"}="${esc(it.id)}" data-lid="${esc(it.lid)}">Reveal</button>` : " · unidentified") : it.kind==="gear" && it.key && it.id && canEdit && !locked && !rs.gearProblem(ch.cls,it.key) ? ` <button type="button" data-rs-unpack="${esc(it.id)}">Unpack</button>` : ""}</td><td class="num">${it.weight}</td></tr>`).join("");
    const coins = f.inv.coins;
    return `${tabs}${err}<div class="rs-pad">
      ${canEdit && !locked && (melee.length || bows.length) ? `<div class="rs-kv"><span>In hand</span><span><select data-rs-ready="weapon">${opts([["", "Unarmed"], ...melee.map((i) => [i.key, name(i.key)])], ch.ready?.weapon ?? "")}</select></span>
        ${bows.length ? `<span>Bow</span><span><select data-rs-ready="missile">${opts([["", "none"], ...bows.map((i) => [i.key, name(i.key)])], ch.ready?.missile ?? "")}</select></span>` : ""}</div>` : ""}
      ${locked ? '<div class="note">Equipment changes during combat use the fight controls.</div>' : ""}
      ${canEdit && !locked && ch.hp>0 && !ch.encounter ? '<button type="button" data-rs-packs>Check fallen companions</button>' : ""}
      ${gearTable(f,enc)}
      <div class="rs-kv"><span>Coins</span><span>${n(coins.gp)} gp · ${n(coins.sp)} sp · ${n(coins.cp)} cp</span></div>
      ${cargo || recovered ? heading("Cargo detail · included above") : ""}
      ${cargo ? `<b>Dungeon haul · XP on exit</b><table class="rs-table"><tbody>${cargo}</tbody></table>` : ""}
      ${recovered ? `<b>Recovered valuables</b><table class="rs-table"><tbody>${recovered}</tbody></table>` : ""}
      ${heading("Estate · stored separately")}
      ${ch.inheritance ? `<div class="note">Inherited from ${esc(ch.inheritance)}</div>` : ""}
      <div class="rs-kv"><span>Heir</span><span>${ch.inheritedBy ? "Estate transferred" : ch.heir ? `${esc(ch.heir.name)}, ${esc(ch.heir.relation)} <span class="note">starts at level one with stored items and 90% of strongbox gold</span>` : `None named. <span class="note">An heir is named at an inn.</span>`}</span>
      <span>Estate</span><span>${Object.entries(ch.strongbox ?? {}).map(([place, box]) => `${esc(place)}: ${[box.gp ? `${n(box.gp)} gp` : "", ...(box.items ?? []).map((it) => `${esc(rs.SHOP.find((x) => x.key === it.key)?.name ?? it.key)}${it.qty > 1 ? ` \u00d7${it.qty}` : ""}`)].filter(Boolean).join(", ")}`).join("<br>") || `Nothing left in a strongbox. <span class="note">What he carries stays with his body if he dies.</span>`}</span></div>
      <div class="rs-foot">Weights are in coins. Ammunition is included in the bow’s weight. Strongboxes add no load.</div></div>`;
  }
  if (tab === "notes") {
    return `${tabs}${err}<div class="rs-pad">
      <div class="rs-kv"><span>Player</span><span>${esc(ch.owner === me ? "you" : people?.[ch.owner]?.name ?? "a player")}</span>
      ${ch.retainer ? `<span>In service</span><span>A retainer of ${esc(ch.retainer.ofName || "another")} since day ${ch.retainer.since}, for ${n(ch.retainer.offer)} gp and ${esc(RT.TERMS[ch.retainer.terms] ?? "wages only")}. <span class="note">He earns a half share of experience.</span></span>` : ""}
      ${ref && ch.retainer ? `<span>Loyalty</span><span>${loyalty ? `${loyalty.score} <span class="note">3d6 [${(loyalty.dice ?? []).join(",")}]${loyalty.charisma ? `, ${loyalty.charisma > 0 ? "+" : "\u2212"}${Math.abs(loyalty.charisma)} Charisma` : ""}${loyalty.bonus ? `, +${loyalty.bonus} enthusiast` : ""}: ${(() => { const m = RT.loyaltyMorale(loyalty.score); return m.deserts ? "will desert at the first opportunity" : m.neverChecks ? "need never check morale" : m.mod ? `${m.mod > 0 ? "+" : "\u2212"}${Math.abs(m.mod)} on his morale dice` : "average"; })()}. Only the referee sees this.</span>` : `<span class="note">Not loaded: open the map once.</span>`}</span>` : ""}
      <span>Men-at-arms</span><span>${M.countOf(ch.troops) ? `${esc(M.describe(ch.troops))} <span class="note">${M.monthlyPay(ch.troops)} gp a month, paid to day ${ch.troops.paidTo}</span>` : `None. <span class="note">Notices are posted at an inn.</span>`}</span>
      <span>Hirelings</span><span>${ch.hirelings?.length ? ch.hirelings.map((h) => esc(h.name)).join(", ") : "None. Retainers are sought at an inn."} <span class="note">Charisma ${ch.abilities.cha}: up to ${sh.hirelingsMax}.</span></span></div>
      ${canEdit ? `<textarea id="rsNotes" rows="8" maxlength="${rs.NOTES_MAX}" placeholder="Background, what he owes, what he has seen...">${esc(ch.notes ?? "")}</textarea><div class="row"><button type="button" data-rs-notes>Save notes</button>${canEdit ? ` <button type="button" class="linkish" data-rs-rename>Rename</button>` : ""}</div>` : `<div class="rs-notes">${esc(ch.notes || "No notes.")}</div>`}
      ${ref ? `<div class="row rs-danger"><button type="button" data-rs-delete>Delete this character</button> <span class="note">referee only; it can't be undone</span></div>` : ""}</div>`;
  }
  const ammo = ammoLeft(f);
  const speed = enc.over ? "Overloaded" : n(enc.headroom) + " gp-wt to spare at " + enc.move + "″";
  return `${tabs}${err}
    ${effects.length ? `<div class="rs-hint">${esc(effects.join(" · "))}</div>` : ""}
    ${abilityBoxes(rs,ch,sh)}
    <div class="rs-kv">
      <span>In hand</span><span><b>${esc(weaponName(f.weaponId) || "Unarmed")}</b>${f.weaponBroken ? " · broken" : ""} · fights as ${esc(sh.fc)}</span>
      ${f.missile ? `<span>Missile</span><span>${esc(weaponName(f.missile))}${ammo == null ? "" : " · " + n(ammo) + " " + ammoName(AMMO_TYPE[f.missile])}</span>` : ""}
      <span>Armour</span><span>${esc(ARMOR.find(a=>a.id===f.armor)?.label ?? f.armor)} · ${speed}</span>
      ${live ? `<span>Target</span><span>${esc(context.target || "None")}</span>` : ""}
      ${sh.spells.length ? spellRows : ""}
    </div>
    ${heading("Saving throws")}
    <div class="rs-saves-grid">${SAVE_LABEL.map(([k,l])=>stats(l,n(sh.saves[k]))).join("")}</div>
    ${["dwarf","halfling"].includes(ch.race) ? '<div class="note">Wands, stone and spells include the four-level racial adjustment.</div>' : ""}
    ${heading("Advancement")}
    <div class="rs-kv">
      <span>Level ${lvl}</span><span>${capped ? "Racial level limit reached" : `<b>${n(Math.max(0,sh.nextXp-xp))} XP</b> to ${esc(sh.nextTitle)} at ${n(sh.nextXp)}`}${sh.xpBonus ? " · " + signed(sh.xpBonus) + "% prime" : ""}</span>
    ${ch.doing==="dead" && (ch.under || ch.hex) ? `<span>Fallen at</span><span>${ch.under ? esc(context.place ?? ch.under.lid)+" · square "+n(ch.under.x)+", "+n(ch.under.y) : "Hex "+n(ch.hex.q)+", "+n(ch.hex.r)} · check packs from a living companion’s Gear tab.</span>` : ""}
    ${ch.lastBattle ? `<span>Last battle</span><span>${esc(ch.lastBattle.title)} · ${esc(ch.lastBattle.result)} · +${n(ch.lastBattle.xp)} XP${ch.lastBattle.lost ? " · levels lost "+n(ch.lastBattle.lost) : ""}${ch.lastBattle.broken ? " · weapon broken" : ""}</span>` : ""}
    ${!ch.returnsLog?.length && ch.lastRecovery ? `<span>Last haul</span><span>Day ${ch.lastRecovery.day} · party recovered ${n(ch.lastRecovery.value)} gp in value · +${n(ch.lastRecovery.gained)} XP${ch.lastRecovery.limited ? " (expedition cap)" : ""}${ch.lastRecovery.up ? ` · advanced to level ${ch.lastRecovery.level} (+${ch.lastRecovery.increase} HP)` : ""}</span>` : ""}
      ${ch.haul?.length ? `<span>Unrecovered</span><span>${n(ch.haul.reduce((a,b)=>a+inventoryWeight(b),0))} gp-wt · XP on exit</span>` : ""}
      <span>Languages</span><span>${esc(sh.languages.map(langName).join(", "))}</span>
    </div>${expeditionLog(ch)}`;
}

/** Chargen for a rolled character the viewer may finish. */
export function chargenHtml(rs, ch, { error = "", busy = false, name = ch.name }) {
  const sh = rs.sheetFor(ch), ch2 = rs.choicesFor(ch);
  // one scrolling list in Book I's order: item, weight, cost (approved mockup 21 Oct 2026); a row the class may not buy greys with the reason
  const shop = `<div class="rs-shoplist"><table><thead><tr><th>Item</th><th class="num">Weight</th><th class="num">Cost</th><th></th></tr></thead><tbody>${rs.SHOP.map((e) => {
    const why = rs.buyProblem(ch, e.key) ?? "";
    return `<tr${why ? ' class="no"' : ""} title="${esc(why)}"><td>${esc(e.name)}</td><td class="num">${e.system?.weight ?? 0}</td><td class="num">${e.cost} gp</td><td class="act"><button type="button" data-rs-buy="${e.key}" ${why || busy ? "disabled" : ""}>Buy</button></td></tr>`;
  }).join("")}</tbody></table></div>`;
  const cart = ch.items.map((it, i) => { const e = rs.SHOP.find((x) => x.key === it.key); return `<div class="rs-cart"><span>${esc(e?.name ?? it.key)}${it.units != null ? ` (${it.units} left)` : ""}${it.qty > 1 ? ` \u00d7${it.qty}` : ""}</span><span class="num">${(e?.cost ?? 0) * it.qty} gp</span><button type="button" class="linkish" data-rs-sell="${i}" ${busy ? "disabled" : ""}>return</button></div>`; }).join("");
  const donors = ch2.donors.filter((d) => d.max > 0 || ch.exchange.from === d.from).map((d) => {
    const steps = ch.exchange.from === d.from ? ch.exchange.steps : 0;
    return `<div class="rs-ex">${AB[d.from]} ${d.ratio} for 1 into ${AB[ch2.prime]}${d.xpOnly ? " <span class=\"note\">(for experience only)</span>" : ""}: <button type="button" data-rs-ex="${d.from}" data-step="-1" ${steps <= 0 || busy ? "disabled" : ""}>\u2212</button> <b>+${steps}</b> <button type="button" data-rs-ex="${d.from}" data-step="1" ${steps >= d.max || busy || (ch.exchange.from && ch.exchange.from !== d.from) ? "disabled" : ""}>+</button></div>`;
  }).join("");
  return `${error ? `<div class="rs-err">${esc(error)}</div>` : ""}
    <div class="rs-step"><h4>1 \u00b7 Rolled 3d6 in order</h4>${abilityBoxes(rs, ch, sh, { rolled: true })}<div class="note">${n(ch.gold)} gp to start (3d6 \u00d7 10). The dice are the server's. Don't like him? Reroll, or finish and roll another.</div>
      <div class="row"><button type="button" data-rs-reroll ${busy ? "disabled" : ""}>Reroll everything</button></div></div>
    <div class="rs-step"><h4>2 \u00b7 Who he is</h4><div class="rs-form">
      <label>Name <input id="rsName" maxlength="${rs.NAME_MAX}" value="${esc(name)}" placeholder="Brom"></label>
      <label>Race <select data-rs-basic="race">${opts(rs.RACES.map((r) => [r, RACE_LABEL[r]]), ch.race)}</select></label>
      <label>Class <select data-rs-basic="cls">${opts(ch2.classes.map((c) => [c, rs.CLASS_LABEL[c]]), ch.cls)}</select></label>
      <label>Alignment <select data-rs-basic="alignment">${opts(ch2.alignments.map((a) => [a, rs.ALIGN_LABEL[a]]), ch.alignment)}</select></label></div>
      <div class="note">${esc(rs.CLASS_LABEL[ch.cls])}: prime requisite ${AB_NAME[ch2.prime]} ${ch.abilities[ch2.prime]}${sh.xpBonus ? `, ${signed(sh.xpBonus)}% experience` : ""}.</div>
      ${donors ? `<div class="rs-exs"><div class="note">Trade points into the prime requisite (no score below 9):</div>${donors}</div>` : ""}</div>
    <div class="rs-step"><h4>3 \u00b7 Shopping <span class="note">${n(ch.coins.gp)} gp left \u00b7 carrying ${n(sh.load)} (${sh.move}\u2033 move)</span></h4>${cart ? `<div class="rs-carts">${cart}</div>` : `<div class="note">Nothing bought yet.</div>`}${shop}</div>
    <div class="rs-step"><h4>4 \u00b7 Finish</h4><div class="note">The server rolls his hit points (${esc(rs.CLASS_LABEL[ch.cls])} 1st level${ch.abilities.con >= 15 ? ", +1 for Constitution" : ch.abilities.con <= 6 ? ", \u22121 for Constitution" : ""}). After that his class, race and gear are fixed; buying more comes with towns.</div>
      <div class="row"><button type="button" class="primary" data-rs-finish ${busy ? "disabled" : ""}>Roll hit points and finish</button> <button type="button" data-rs-discard ${busy ? "disabled" : ""}>Throw this one away</button></div></div>`;
}

export const ROSTER_CSS = `
#sheetWin .fw-sub, #sheetTitle, #rsBody { overflow-wrap:anywhere; min-width:0; }
#rsBody .rs-tabs { flex-wrap:wrap; position:sticky; top:-10px; z-index:1; background:white; }
#rsBody .rs-tabs button { flex:auto; padding:7px 4px; font-size:13px; }
#rsBody .rs-tabs button[aria-selected=true] { background:#eef3f8 !important; }
.rs-place { color:#48596a; font-size:13px; margin-bottom:7px; }
.rs-vitals,.rs-saves-grid { display:grid; grid-template-columns:1.3fr .8fr .9fr 1fr 1.1fr; text-align:center; gap:3px; font-variant-numeric:tabular-nums; margin-bottom:10px; }
.rs-vitals { background:#20354a; color:white; padding:8px 3px; border-radius:6px; }
.rs-vitals small,.rs-saves-grid small { display:block; font:600 10px/1.5 system-ui; letter-spacing:.04em; text-transform:uppercase; }
.rs-vitals small { color:#c6d7e7; }
.rs-vitals strong { font-size:16px; }
.rs-meter { height:4px; background:#506477; border-radius:4px; margin:5px 12% 0; overflow:hidden; }
.rs-meter i { display:block; height:100%; background:#8ec6ed; }
.rs-meter.hp i { background:#73dcac; }
.rs-meter.xp i { background:#ffce77; }
.rs-meter.low i { background:#ff8c7b; }
.rs-hint { font-size:13px; background:#fff5db; color:#704613; border-left:3px solid #dba249; margin:5px 0 9px; padding:5px 8px; }
.rs-heading { font:700 11px/1.6 system-ui; letter-spacing:.08em; text-transform:uppercase; color:#365676; display:flex; align-items:center; gap:8px; margin:10px 0 5px; }
.rs-heading:after { content:""; flex:1; border-top:1px solid #c9d6e2; }
.rs-saves-grid { grid-template-columns:repeat(5,1fr); padding:5px 0; background:#eef3f8; border-radius:5px; }
#rsBody select { max-width:100%; }
@media(max-width:440px) {
  #rsBody .rs-abil { grid-template-columns:repeat(3,1fr); }
  #rsBody .rs-kv { grid-template-columns:80px minmax(0,1fr); }
  #sheetWin .fw-sub { max-width:46%; }
  #sheetWin .fw-head b { flex:1 1 auto; }
  .rs-vitals strong { font-size:14px; }
  .rs-vitals small,.rs-saves-grid small { font-size:9px; }
}

.rs-row { display: flex; align-items: center; gap: 8px; padding: 4px 0; border-top: 1px solid #e5e9ef; }
.rs-create { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.rs-folder > summary { cursor: pointer; font-weight: 700; padding: 4px 0; border-bottom: 1px solid #d5dbe3; }
.rs-own { width: 6px; align-self: stretch; border-radius: 3px; flex: none; }
#rosterPanel .rs-main { flex: 1; min-width: 0; text-align: left; border: 0; background: none !important; color: inherit !important; padding: 2px 0; cursor: pointer; font: inherit; }
#rosterPanel .rs-main:hover b { text-decoration: underline; }
#rosterPanel .rs-dots { border: 0; background: none !important; color: var(--pencil) !important; font-size: 1.1rem; padding: 0 6px; cursor: pointer; }
.rs-menu { margin: 0 0 6px 14px; display: flex; flex-direction: column; gap: 4px; font-size: .82rem; }
.rs-row:first-of-type { border-top: 0; }
.rs-main { flex: 1; min-width: 0; font-size: .9rem; line-height: 1.35; }
.rs-stats { font-size: .78rem; }
.rs-tabs { display: flex; border-bottom: 1px solid #e5e9ef; margin: -10px -12px 8px; }
.rs-tabs button { font: inherit; font-size: .85rem; padding: 6px 12px; border: 0; border-bottom: 2px solid transparent; background: none !important; color: var(--pencil) !important; cursor: pointer; border-radius: 0; }
.rs-tabs button[aria-selected="true"] { border-bottom-color: var(--ink); color: var(--ink) !important; font-weight: 700; }
.rs-abil { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; text-align: center; font-size: .75rem; margin-bottom: 8px; }
.rs-box { border: 1px solid #d5dbe3; border-radius: 6px; padding: 4px 2px; }
.rs-box .k { color: var(--pencil); }
.rs-box b { font-size: 1rem; display: block; }
.rs-box .fx { color: #15803d; font-size: .7rem; line-height: 1.2; }
.rs-box .was { color: var(--pencil); font-size: .68rem; }
.rs-kv { display: grid; grid-template-columns: 96px 1fr; gap: 4px 10px; font-size: .85rem; margin-bottom: 8px; }
.rs-kv > span { min-width: 0; overflow-wrap: anywhere; }
.rs-kv > span:nth-child(odd) { color: var(--pencil); }
.rs-foot { font-size: .75rem; color: var(--pencil); }
#rsBody button { font: inherit; font-size: .82rem; min-height: 28px; padding: 2px 10px; border-radius: 4px; }
#rsBody button.linkish { border: 0; background: none !important; padding: 0 2px; min-height: 0; color: var(--side-a) !important; text-decoration: underline; cursor: pointer; }
#rsBody .rs-ex button { min-height: 22px; min-width: 24px; padding: 0 6px; }
#rsBody .rs-shop button { min-height: 0; }
#rosterPanel .linkish { border: 0; background: none !important; padding: 0 2px; color: var(--side-a) !important; text-decoration: underline; cursor: pointer; font: inherit; font-size: .8rem; }
#sheetTitle { flex: none !important; }
#sheetSub { flex: 1; }
.rs-saves { font-size: .78rem; white-space: normal !important; }
.rs-pad { padding: 0; }
.gm-sec { border-top: 1px solid #e5e9ef; padding: 8px 0; display: flex; flex-direction: column; gap: 6px; }
.gm-sec:first-child { border-top: 0; padding-top: 0; }
.gm-sec h4 { margin: 0; font-size: .8rem; letter-spacing: .06em; text-transform: uppercase; color: var(--pencil); }
.gm-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px 6px; }
.gm-grid label, .gm-row label { display: flex; flex-direction: column; font-size: .75rem; color: var(--pencil); gap: 2px; }
.gm-grid input, .gm-row input, .gm-row select { font: inherit; font-size: .9rem; width: 100%; box-sizing: border-box; padding: 3px 5px; color: var(--ink); }
.gm-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: flex-end; }
.gm-row label { flex: 1 1 70px; }
.gm-row button { min-height: 32px; }
.gm-items { display: flex; flex-direction: column; gap: 2px; font-size: .88rem; }
.gm-items div { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.gm-warn { color: var(--red); font-size: .85rem; }
.rs-err { color: var(--red); font-size: .85rem; margin: 0 0 6px; }
.rs-warn { color: var(--red); }
.rs-table { width: 100%; border-collapse: collapse; font-size: .85rem; margin-bottom: 8px; }
.rs-table th { text-align: left; font-weight: 600; color: var(--pencil); border-bottom: 1px solid #e5e9ef; }
.rs-table td { padding: 2px 0; border-bottom: 1px solid #f0f3f6; }
.rs-table .num, .rs-shop .num, .rs-cart .num { text-align: right; font-variant-numeric: tabular-nums; }
.rs-step { border-top: 1px solid #e5e9ef; padding: 8px 0; }
.rs-step:first-of-type { border-top: 0; padding-top: 0; }
.rs-step h4 { margin: 0 0 6px; font-size: .9rem; }
.rs-form { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 10px; font-size: .85rem; }
.rs-form label { display: flex; flex-direction: column; gap: 2px; }
.rs-form input, .rs-form select { font: inherit; padding: 3px 6px; }
.rs-exs { margin-top: 6px; font-size: .85rem; }
.rs-ex button { min-width: 26px; padding: 0 6px; }
.rs-shoplist { max-height: 220px; overflow-y: auto; overflow-x: hidden; border: 1px solid #c9d8e2; border-radius: 4px; margin: 4px 0 6px; }
.rs-shoplist table { width: 100%; border-collapse: collapse; font-size: .8rem; table-layout: fixed; }
.rs-shoplist th:nth-child(2), .rs-shoplist td:nth-child(2), .rs-shoplist th:nth-child(3), .rs-shoplist td:nth-child(3) { width: 58px; }
.rs-shoplist td:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rs-shoplist th { position: sticky; top: 0; background: var(--floor); text-align: left; font-weight: 700; font-size: .72rem; color: var(--pencil); padding: 4px 8px; border-bottom: 1px solid #c9d8e2; }
.rs-shoplist td { padding: 3px 8px; border-bottom: 1px solid #e5e9ef; vertical-align: middle; }
.rs-shoplist .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.rs-shoplist .act { text-align: right; width: 48px; }
.rs-shoplist .act button { font: inherit; font-size: .74rem; padding: 2px 8px; min-height: 0; border: 1px solid #b7c7d2; border-radius: 4px; cursor: pointer; }
.rs-shoplist tr.no td { color: var(--pencil); }
.rs-shoplist .act button:disabled { opacity: .45; cursor: default; }
.rs-shop { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin: 4px 0 6px; }
.rs-shop button { font: inherit; font-size: .78rem; display: flex; justify-content: space-between; gap: 6px; padding: 3px 8px; border: 1px solid #b7c7d2; border-radius: 4px; cursor: pointer; text-align: left; }
.rs-shop button:disabled { opacity: .45; cursor: default; }
.rs-carts { margin-bottom: 6px; }
.rs-cart { display: grid; grid-template-columns: 1fr auto auto; gap: 8px; font-size: .82rem; align-items: center; }
.rs-step details summary { cursor: pointer; font-size: .85rem; }
.rs-spells { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 8px; font-size: .82rem; }
#rsNotes { width: 100%; font: inherit; font-size: .85rem; padding: 6px; border: 1px solid #9fb2c0; border-radius: 4px; }
.rs-notes { white-space: pre-wrap; font-size: .85rem; }
.rs-danger { margin-top: 14px; padding-top: 8px; border-top: 1px solid #e5e9ef; }
.fw-sub { font-size: 12px; color: #c9d2dd; font-weight: 400; margin-left: 6px; }
`;

// Reopening a return is a local read. In particular, never re-run settlement.
export function expeditionLog(ch,expand=false){
  const records=ch.returnsLog??[];
  if(!records.length)return "";
  return `<section class="trip-log"><strong>${esc(ch.name)} · Expedition records</strong>
    <small>Latest ${records.length} of up to 12 descents · awards already applied</small>
    ${records.map((r,i)=>{
      const delta=r.partial?0:r.xp-r.xpIn-r.battleXp-r.treasureXp;
      const label=r.partial?"Partial record":"Expedition "+n(r.number)+" · descent "+n(r.descent);
      return `<details ${expand&&!i?"open":""}>
        <summary>Day ${n(r.day)} · ${esc(r.place)} · ${r.fallen?"Fallen":"Returned"}<small>${label}</small></summary>
        <div>${r.partial?"Entry predates records":"Entered day "+n(r.dayIn)+" · deepest level "+n(r.depth)} · ${n(r.turns)} completed turns</div>
        ${r.company?`<div>Entered with · ${esc(r.company.join(", "))}</div>`:""}
        ${r.fallen?"<b>Fell underground · no surface recovery</b>":`
          <div>Returned · ${esc(r.returning.join(", "))}</div>
          <b>Party haul · ${n(r.value)} gp in value</b>
          <div>Coins recovered · ${n(r.partyGp)} gp · ${n(r.partySp)} sp</div>
          <div>${esc(ch.name)} received · ${n(r.gp)} gp · ${n(r.sp)} sp</div>
          <div>Gems ${n(r.goods.gem)} · Jewelry ${n(r.goods.jewelry)} · Magic items ${n(r.goods.magic)}</div>`}
        <b>XP review</b>
        ${r.partial?"":`<div>${n(r.fights)} fights · ${n(r.retreats)} retreats · +${n(r.battleXp)} battle XP</div>`}
        <div>+${n(r.treasureXp)} treasure XP${r.limited?" · expedition cap applied":""}</div>
        ${delta?`<div>Other XP changes · ${n(delta)}</div>`:""}
        <div>XP ${r.partial?"":n(r.xpIn)+" → "}${n(r.xp)} · Level ${!r.partial&&r.level!==r.levelIn?n(r.levelIn)+" → ":""}${n(r.level)}</div>
        <div>HP ${r.partial?"":n(r.hpIn)+" → "}${n(r.hp)}/${n(r.maxHp)}</div>
      </details>`;
    }).join("")}</section>`;
}
