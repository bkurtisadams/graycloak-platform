/**
 * OD&D — Chainmail engine · wilderness (Book III, "The Wilderness")
 *
 * Hexes about 5 miles across, a move is a day. Movement by mode in hexes per
 * day, terrain costs (Outdoor Survival's, as Book III restates them), the
 * lost roll by the terrain a party starts on, the end-of-day wandering
 * monster check by the terrain it ends on, and the type tables. Also Book
 * III's healing of wounds (nothing the first day of complete rest, a hit
 * point every other day after) and the six-days-then-rest rule.
 *
 * Hexes are axial (q, r), flat-topped; the six directions are the compass
 * points a flat-top hex has. The Westmark key (Kurt, Oct 2026): Langstead the
 * home village at (0,0), Fosscraig two hexes north-east on the crag, Kingwold
 * two hexes west at the wood's edge, the river south of the village.
 *
 * Rulings (Kurt, Oct 2026): a lone character may walk the map as a party of
 * one; at the start the players' map holds the home village and its ring of
 * six (Book III's "immediate surroundings"); rumours and walking fill in the
 * rest. Hills are mountains for cost and encounters (Book III has no hill).
 */

export const HEX_MILES = 5;

/** Hexes per day by mode (Book III MOVEMENT; swamp figure in brackets for water craft). */
export const MOVE = Object.freeze({
  foot: 3, cart: 4, draft: 5, heavy: 6, medium: 8, light: 10, raft: 10, boat: 15, merchant: 12, galley: 20,
});

/** Terrain cost in movement factors per hex (Book III TERRAIN PENALTIES). Tracks: mountains 2, woods and swamp 1. */
export const TERRAIN = Object.freeze({
  clear: { label: "clear", cost: 1, lost: 1, encounter: 6 },
  woods: { label: "woods", cost: 2, lost: 2, encounter: 5 },
  river: { label: "river", cost: 3, lost: 1, encounter: 5 },      // crossing at a non-ford hex costs 3; a ford is a clear move
  swamp: { label: "swamp", cost: 3, lost: 3, encounter: 4 },
  mountains: { label: "mountains", cost: 3, lost: 2, encounter: 4 },
  desert: { label: "desert", cost: 2, lost: 3, encounter: 5 },
  city: { label: "city", cost: 1, lost: 0, encounter: 6 },
  sea: { label: "sea", cost: Infinity, lost: 0, encounter: 6, impassable: true }, // the Grey Water: no crossing on foot (boats come later)
});

/** Cost to enter a hex; a track through it, or a ford across a river, lowers it. */
export function hexCost(hex) {
  const t = TERRAIN[hex?.t ?? "clear"] ?? TERRAIN.clear;
  if (hex?.t === "river" && hex.ford) return 1;
  if (hex?.track) return hex.t === "mountains" ? 2 : hex.t === "woods" || hex.t === "swamp" ? 1 : t.cost;
  return t.cost;
}

/** Lost: a d6 at or under the terrain's number (city never). */
export function isLost(terrain, d6) { return d6 <= (TERRAIN[terrain]?.lost ?? 0); }
/** Wandering monster at the end of the day: a d6 at or over the terrain's number. */
export function encounterThreshold(terrain,shift=0) {
  // Keep at least one possible encounter face even on quiet roads.
  return Math.min(6,Math.max(1,(TERRAIN[terrain]?.encounter??6)-shift));
}
export function hasEncounter(terrain,d6,shift=0){return d6>=encounterThreshold(terrain,shift);}
export function scaleOutdoor(roll,percent=100){
  if(!roll || percent===100) return roll;
  const scaled=n=>Math.max(1,Math.ceil(n*percent/100));
  return {...roll,n:scaled(roll.n),max:scaled(roll.max),dice:roll.dice+" × "+percent+"%"};
}

/* ---------- hex geometry: axial, flat-top ---------- */
export const DIRS = Object.freeze({ N: [0, -1], NE: [1, -1], SE: [1, 0], S: [0, 1], SW: [-1, 1], NW: [-1, 0] });
export const DIR_NAMES = Object.freeze(Object.keys(DIRS));
export const key = (q, r) => `${q},${r}`;
export const parse = (k) => { const [q, r] = String(k).split(",").map(Number); return { q, r }; };
export function neighbour(h, dir) { const [dq, dr] = DIRS[dir]; return { q: h.q + dq, r: h.r + dr }; }
export function ring(h) { return DIR_NAMES.map((d) => neighbour(h, d)); }
export function distance(a, b) { const dq = a.q - b.q, dr = a.r - b.r; return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)); }
/** A lost party's direction: the d6 picks one of the six. */
export function lostDirection(d6) { return DIR_NAMES[(d6 - 1) % 6]; }
/** The direction that most closely heads from a toward b (ties to the first in compass order). */
export function toward(a, b) {
  if (distance(a, b) === 0) return null;
  let best = null, bd = Infinity;
  for (const d of DIR_NAMES) { const n = neighbour(a, d), dd = distance(n, b); if (dd < bd) { bd = dd; best = d; } }
  return best;
}
/** Pixel centre of a flat-top hex of the given size (centre to corner). */
export function toPixel(h, size) { return { x: size * 1.5 * h.q, y: size * Math.sqrt(3) * (h.r + h.q / 2) }; }
export function hexCorners(cx, cy, size) {
  return Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return [cx + size * Math.cos(a), cy + size * Math.sin(a)]; });
}

/**
 * A day's walk. From `from`, step by step in `dir` (or, with `to`, along the
 * line toward it), spending the mode's factors; a hex that would overspend
 * ends the day short of it, except that the first hex of the day is always
 * entered when its cost alone exceeds the allowance (3 factors move a party
 * one mountain hex). `hexAt(h)` returns the referee's hex or null for unmapped;
 * walking into the unmapped stops the day with reason "unmapped".
 */
export function allowanceOf(mode = "foot", largeParty = 0) {
  const a = MOVE[mode] ?? MOVE.foot;
  return largeParty > 1000 ? a - 2 : largeParty > 100 ? a - 1 : a;
}
export function planDay({ from, dir = null, to = null, mode = "foot", hexAt, largeParty = 0 }) {
  const allowance = allowanceOf(mode, largeParty);
  const path = []; let at = { ...from }, spent = 0, reason = "spent";
  for (;;) {
    const d = dir ?? (to ? toward(at, to) : null);
    if (!d) { reason = "arrived"; break; }
    const next = neighbour(at, d), hex = hexAt(next);
    if (!hex) { reason = "unmapped"; break; }
    const cost = hexCost(hex);
    if (!Number.isFinite(cost)) { reason = "water"; break; }
    if (spent + cost > allowance && path.length) { reason = "spent"; break; }
    path.push({ ...next, t: hex.t ?? "clear", cost, place: hex.place ?? null }); spent += cost; at = next;
    if (to && distance(at, to) === 0) { reason = "arrived"; break; }
    if (spent >= allowance) { reason = "spent"; break; }
  }
  return { path, end: at, spent, allowance, reason };
}

/* ---------- a day walked a hex at a time (Kurt, Nov 2026): the party goes where it is sent, the day's factors counted ---------- */
const canEnter = (spent, cost, allowance) => Number.isFinite(cost) && (spent === 0 || spent + cost <= allowance);
/**
 * Where a party can still get to today, having spent `spent` factors: { allowance, left, hexes: { "q,r": { spent, path } } },
 * the cheapest way to each. As in planDay, the first hex of the day is always entered, and the day ends when the factors are gone.
 */
export function reach({ from, spent = 0, mode = "foot", hexAt, largeParty = 0 }) {
  const allowance = allowanceOf(mode, largeParty), hexes = {}, start = key(from.q, from.r);
  const best = new Map([[start, { spent, path: [] }]]), open = [start];
  while (open.length) {
    open.sort((a, b) => best.get(a).spent - best.get(b).spent);
    const k = open.shift(), at = best.get(k);
    if (at.spent >= allowance) continue;
    for (const next of ring(parse(k))) {
      const hex = hexAt(next); if (!hex) continue;
      const cost = hexCost(hex); if (!canEnter(at.spent, cost, allowance)) continue;
      const nk = key(next.q, next.r), total = at.spent + cost;
      if (best.has(nk) && best.get(nk).spent <= total) continue;
      best.set(nk, { spent: total, path: [...at.path, next] }); hexes[nk] = best.get(nk);
      if (!open.includes(nk)) open.push(nk);
    }
  }
  return { allowance, left: Math.max(0, allowance - spent), hexes };
}
/** Walk a path of adjacent hexes as far as the day allows: { path, end, spent, allowance, reason } (arrived | spent | water | unmapped | astray). */
export function walkPath({ from, path = [], spent = 0, mode = "foot", hexAt, largeParty = 0 }) {
  const allowance = allowanceOf(mode, largeParty), walked = [];
  let at = { q: from.q, r: from.r }, reason = "arrived";
  for (const step of path) {
    if (!step || distance(at, step) !== 1) { reason = "astray"; break; }
    const hex = hexAt(step);
    if (!hex) { reason = "unmapped"; break; }
    const cost = hexCost(hex);
    if (!Number.isFinite(cost)) { reason = "water"; break; }
    if (!canEnter(spent, cost, allowance)) { reason = "spent"; break; }
    walked.push({ q: step.q, r: step.r, t: hex.t ?? "clear", cost, place: hex.place ?? null }); spent += cost; at = { q: step.q, r: step.r };
  }
  return { path: walked, end: at, spent, allowance, reason };
}

/* ---------- Book III WILDERNESS WANDERING MONSTERS ---------- */
/** d8 for the type, by the terrain the day ends on. Rows 7 and 8 missing in a column reroll. */
export const ENCOUNTER_TYPE = Object.freeze({
  clear: ["men", "flyer", "giant", "lycanthrope", "animals", "men", "animals", "dragon"],
  woods: ["men", "flyer", "giant", "lycanthrope", "lycanthrope", "men", "animals", "dragon"],
  river: ["men", "flyer", "giant", "lycanthrope", "swimmer", "swimmer", "animals", "dragon"],
  swamp: ["men", "flyer", "giant", "lycanthrope", "swimmer", "undead", "undead", "dragon"],
  mountains: ["men", "flyer", "giant", "lycanthrope", "animals", "giant", "dragon", "dragon"],
  desert: ["men", "flyer", "giant", "men", "animals", "dragon", null, null],
  city: ["men", "undead", "undead", "men", null, null, null, null],
});
/** Roll among populated rows for the kind within a type. Men by terrain column; animals: the basic column, with optional woods/swamp/mountains columns. */
export const MEN = Object.freeze({
  typical: ["Bandits", "Brigands", "Necromancer", "Wizard", "Bandits", "Berserkers", "Lord", "Superhero", "Brigands", "Bandits", "Evil High Priest", "Patriarch"],
  mountains: ["Bandits", "Berserkers", "Brigands", "Lord", "Wizard", "Superhero", "Cavemen", "Necromancer", "Evil High Priest", "Cavemen", "Patriarch", "Berserkers"],
  desert: ["Nomads", "Dervishes", "Nomads", "Lord", "Wizard", "Nomads"],
  waterborne: ["Buccaneers", "Pirates", "Buccaneers", "Pirates", "Buccaneers", "Mermen"],
});
export const KINDS = Object.freeze({
  flyer: ["Pegasi", "Rocs", "Chimeras", "Hippogriffs", "Griffons", "Manticores", "Rocs", "Wyverns", "Dragons", "Pegasi", "Hippogriffs", "Griffons"],
  undead: ["Skeletons", "Zombies", "Ghouls", "Wights", "Wraiths", "Mummies", "Spectres", "Vampires"],
  giant: ["Kobolds", "Goblins", "Orcs", "Hobgoblins", "Gnolls", "Ogres", "Trolls", "Giants", "Gnomes", "Dwarves", "Elves", "Treants"],
  lycanthrope: ["Werewolves", "Wereboars", "Weretigers", "Werebears"],
  swimmer: ["Giant Crabs", "Nixies", "Giant Octopi", "Giant Squid", "Sea Monster", "Giant Snakes", "Crocodiles", "Giant Leeches", "Mermen", "Nixies", "Giant Fish", "Dragon Turtle"],
  dragon: ["Black Dragons", "White Dragons", "Green Dragons", "Blue Dragons", "Red Dragons", "Gold Dragons", "Cockatrices", "Basilisks", "Wyverns", "Chimeras", "Hydra (7-9 heads)", "Hydra (10-12 heads)"],
  animals: ["Spiders", "Centipedes", "Lizards", "Toads", "Ants", "Weasels", "Apes", "Beetles", "Scorpions", "Lions", "Boars", "Snakes"],
  animalsWoods: ["Centaurs", "Unicorns", "Minotaurs", "Gorgons", "Pixies", "Manticores", "Dryads", "Medusae"],
  animalsSwamp: ["Tyrannosaurus Rex", "Pterodactyl", "Triceratops", "Brontosaurus", "Stegosaurus", "Tyrannosaurus Rex", "Pterodactyl", "Triceratops"],
  animalsMountains: ["Cave Bears", "Dire Wolves", "Sabre-Tooth Tigers", "Mastodons", "Spotted Lions", "Woolly Rhinos", "Titanotheres", "Cave Bears", "Mammoths", "Sabre-Tooth Tigers", "Dire Wolves", "Spotted Lions"],
});

/** Roll only populated rows. Westmark uses the six non-Martian desert entries. */
export function wanderingMonster(terrain, roll, { optionalAnimals = false, waterborne = false } = {}) {
  const col = (ENCOUNTER_TYPE[terrain] ?? ENCOUNTER_TYPE.clear).filter(Boolean);
  // Regional variant only. Keep the default d8 and the first undead row intact.
  const face = roll(col.length);
  const type = optionalAnimals && terrain === "swamp" && face === 7 ? "animals" : col[face-1];
  let table;
  if (type === "men") table = waterborne ? MEN.waterborne : MEN[terrain] ?? MEN.typical;
  else if (type === "animals" && optionalAnimals && KINDS[`animals${terrain[0].toUpperCase()}${terrain.slice(1)}`]) table = KINDS[`animals${terrain[0].toUpperCase()}${terrain.slice(1)}`];
  else table = KINDS[type];
  const kind = table[roll(table.length)-1];
  return { type, kind };
}
/**
 * The monster record behind a table name that the name alone doesn't find (Kurt, Nov 2026: the Monster Manual stats what
 * Book II doesn't). Book III's animals are the giant ones, as on the dungeon tables; a name of several kinds is diced for.
 * Choose once per meeting. Retain the selected key for combat and pursuit.
 */
export const KIND_RECORDS = Object.freeze({
  Giants:[...Array(6).fill("giant-hill"),"giant-stone","giant-frost","giant-fire","giant-cloud"],
  Dragons:["dragon-black","dragon-white","dragon-green","dragon-blue","dragon-red","dragon-golden"],
  "Hydra (7-9 heads)":["hydra"], "Hydra (10-12 heads)":["hydra"],
  Toads:["giant-toad"], "Giant Octopi":["giant-octopus"], "Giant Squid":["giant-squid"],
  "Sea Monster":["sea-monster"], "Dragon Turtle":["dragon-turtle"], "Giant Fish":["giant-fish"],
  "Giant Leeches":["giant-leech"], "Giant Crabs":["giant-crab"],
  "Cave Bears":["cave-bear"], "Dire Wolves":["dire-wolf"], "Sabre-Tooth Tigers":["sabre-tooth"],
  "Spotted Lions":["spotted-lion"], "Woolly Rhinos":["woolly-rhino"], "Tyrannosaurus Rex":["tyrannosaurus"],
  Mummies:["mummy"], Werewolves:["werewolf"], Elves:["elf"], Dwarves:["dwarf"],
  ...Object.fromEntries(["black","white","green","blue","red"].map(c=>[c[0].toUpperCase()+c.slice(1)+" Dragons",["dragon-"+c]])),
  Spiders: ["spider-large", "spider-huge", "spider-giant"], Centipedes: ["giant-centipede"], Lizards: ["lizard-giant", "lizard-subterranean"],
  Ants: ["giant-ant"], Weasels: ["giant-weasel"], Apes: ["ape-carnivorous"], Beetles: ["beetle-fire", "beetle-boring"], Scorpions: ["giant-scorpion"],
  Boars: ["boar-giant"], Snakes: ["snake-poisonous", "snake-spitting", "snake-constrictor", "snake-amphisbaena"],
  "Giant Snakes": ["sea-snake"],
  Cavemen: ["caveman"], Mermen: ["merman"], Pegasi: ["pegasus"], Medusae: ["medusa"], "Gold Dragons": ["dragon-golden"],
});
/** The record's key for a table name (`roll(n)` gives 1..n where it names several), or null. */
export const recordKeyFor = (kind, roll) => { const o = KIND_RECORDS[kind]; return o ? o[o.length === 1 ? 0 : roll(o.length) - 1] : null; };

export function wildernessRecord(records,kind,roll,key=null){
  const saved=key && records.find(m=>m.key===key);
  if(saved) return saved;
  const resolved=recordKeyFor(kind,roll);
  if(resolved) return records.find(m=>m.key===resolved)??null;
  const low=String(kind??"").toLowerCase();
  const forms=[low,...["s","es"].map(end=>low.endsWith(end)?low.slice(0,-end.length):low)];
  return records.find(m=>forms.includes(m.name.toLowerCase())||forms.includes(m.key))??null;
}
// Book II p.4: large outdoor animals, independent of dungeon supplement dice.
export function outdoorNumber(kind,monster,roll){
  return rollNumberAppearing(KINDS.animals.includes(kind)?"2d8":monster.reference?.numberAppearing,roll);
}
export function hydraHeads(kind,roll){
  return (kind==="Hydra (10-12 heads)"?9:6)+roll(3);
}

/* ---------- the meeting: how many, how far, who saw whom ---------- */
/** Book II's No. Appearing ("4d10 × 10", "2d6", "1"): rolled, with the dice's maximum; null for "—", "summoned", "conjured". */
export function rollNumberAppearing(str, roll) {
  const t = String(str ?? "").trim().toLowerCase();
  if (!t || t === "—" || t === "-" || t === "summoned" || t === "conjured") return null;
  if (t === "one" || /^\d+$/.test(t)) return { n: t === "one" ? 1 : Number(t), max: t === "one" ? 1 : Number(t), dice: t };
  const m = /^(\d+)d(\d+)(?:\s*[×x*]\s*(\d+))?$/.exec(t); if (!m) return null;
  const count = Number(m[1]), sides = Number(m[2]), mult = m[3] ? Number(m[3]) : 1;
  let n = 0; for (let i = 0; i < count; i++) n += roll(sides);
  return { n: n * mult, max: count * sides * mult, dice: str };
}
/** Sighting: 40-240 yards unless surprised, then 10-30 (Book III; inches convert to tens of yards in the wilderness). */
export function sightingYards(roll, surprised = false) { return surprised ? roll(3) * 10 : (roll(6) + roll(6) + roll(6) + roll(6)) * 10; }
/** Surprise as in the underworld: each side on a 1-2. */
export function surpriseOf(partyD6, monstersD6) { const p = partyD6 <= 2, m = monstersD6 <= 2; return p && m ? null : p ? "monsters" : m ? "party" : null; } // "party": the party surprised them
/** Twice as fast one way or the other, else even (Book III EVADING). */
export function speedCompare(partyInches, monsterInches) { if (monsterInches >= 2 * partyInches) return "slower"; if (partyInches >= 2 * monsterInches) return "faster"; return "even"; }

/* ---------- Book III EVADING IN THE WILDERNESS ---------- */
const EVASION = [[50, 70, 90], [30, 50, 70], [15, 30, 50], [5, 20, 35]];
const sizeRow = (n) => (n <= 3 ? 0 : n <= 9 ? 1 : n <= 24 ? 2 : 3);
const ratioCol = (r) => (r <= 0.25 ? 0 : r <= 0.6 ? 1 : 2);
/**
 * The chance of evading, 0-100: the party's size against the monsters' share of their possible number (metRatio,
 * 0-1; unknown counts as the middle column); surprise by the party doubles it, surprise by the monsters negates it
 * except in woods (10 instead of the usual bonus); woods add 25; a party twice as fast gets 25 more, twice as slow 25 less.
 */
export function evasionChance({ partySize = 1, metRatio = null, surprise = null, woods = false, speed = "even" } = {}) {
  let base = EVASION[sizeRow(partySize)][metRatio == null ? 1 : ratioCol(metRatio)];
  const notes = [`party of ${partySize}, ${metRatio == null ? "their number unknown" : `they are ${Math.round(metRatio * 100)}% of their possible number`}: ${base}`];
  if (surprise === "party") { base *= 2; notes.push("you surprised them: doubled"); }
  if (surprise === "monsters") { base = woods ? 10 : 0; notes.push(woods ? "they surprised you: 10 in the woods" : "they surprised you: no evading"); }
  if (woods && surprise !== "monsters") { base += 25; notes.push("woods +25"); }
  if (speed === "faster") { base += 25; notes.push("twice as fast +25"); }
  if (speed === "slower") { base -= 25; notes.push("half as fast -25"); }
  return { chance: Math.max(0, Math.min(100, base)), notes };
}
/**
 * One step of pursuit after a failed evasion: the pursuit goes a random direction (d6), a faster monster catches the party
 * on 50% (25 in woods or swamp), and if not caught the pursuit goes on on a 1-3 (as castle folk pursue). Each hex run
 * costs the party half a day's rest.
 */
export function pursuitStep({ faster = false, woodsOrSwamp = false, dirD6, catchD100, onD6 }) {
  const direction = lostDirection(dirD6);
  const chance = faster ? (woodsOrSwamp ? 25 : 50) : 0;
  const caught = catchD100 <= chance;
  return { direction, chance, caught, continues: !caught && onD6 <= 3, restOwed: 0.5 };
}

/* ---------- Book III's named Men: a leader and his following ---------- */
/**
 * The Men tables' titled entries are Book I's level titles. Each comes with 2-12 men of the 1st to 4th level of the
 * same class, and chances of magic (Book III NOTES). Rulings (Kurt, Oct 2026): arms are the best of Book I's list for
 * the class (fighters plate, shield and sword; magic-users a dagger; clerics plate, shield and mace), the men the same
 * as their class allows; a travelling Lord and his men ride (medium warhorses). Patriarchs are Lawful, Evil High
 * Priests Chaotic; the rest are hostile on 1-3, neutral on 4-6 (the castle rule, applied on the road).
 */
export const LEADERS = Object.freeze({
  Lord: { cls: "fighter", level: 9 }, Superhero: { cls: "fighter", level: 8 },
  Wizard: { cls: "magic-user", level: 11 }, Necromancer: { cls: "magic-user", level: 10 },
  Patriarch: { cls: "cleric", level: 8, alignment: "law" }, "Evil High Priest": { cls: "cleric", level: 8, alignment: "chaos" },
});
export const LEADER_MAGIC = Object.freeze({
  fighter: [["sword", 50], ["shield", 25], ["armour", 25]],
  "magic-user": [["wand", 60], ["ring", 30], ["misc. magic", 20]],
  cleric: [["weapon", 40], ["staff", 30], ["shield", 20], ["armour", 10]],
});
const KIT = Object.freeze({
  fighter: { items: [["plate", 1], ["shield", 1], ["sword", 1]], weapon: "sword" },
  "magic-user": { items: [["dagger", 1]], weapon: "dagger" },
  cleric: { items: [["plate", 1], ["shield", 1], ["mace", 1]], weapon: "mace" },
});
/**
 * Build the band: `roll(n)` gives 1..n; `hitDiceFor(cls, level)` and `nameFor(style)` come from the caller so this
 * module stays free of the others. Returns character-shaped records (toFigure takes them) with no ids.
 */
export function leaderParty(kind, { roll, hitDiceFor, nameFor = () => "", mounted = null, existing = null, total = null } = {}) {
  const spec = LEADERS[kind]; if (!spec) return null;
  const ride = existing?.mounted ?? mounted ?? spec.cls === "fighter";
  const disposition = existing?.disposition ?? (spec.alignment ? (spec.alignment === "law" ? "neutral" : "hostile") : roll(6) <= 3 ? "hostile" : "neutral");
  const alignment = existing?.alignment ?? spec.alignment ?? (disposition === "hostile" ? "chaos" : "neutral");
  const abilities = () => ({ str: roll(6) + roll(6) + roll(6), int: roll(6) + roll(6) + roll(6), wis: roll(6) + roll(6) + roll(6), con: roll(6) + roll(6) + roll(6), dex: roll(6) + roll(6) + roll(6), cha: roll(6) + roll(6) + roll(6) });
  const hpFor = (level) => { const { dice, bonus } = hitDiceFor(spec.cls, level); let hp = bonus; for (let i = 0; i < dice; i++) hp += roll(6); return Math.max(1, hp); };
  const make = (name, level, magic) => {
    const kit = KIT[spec.cls], items = kit.items.map(([key, qty]) => ({ key, qty })); if (ride) items.push({ key: "warhorsem", qty: 1 });
    const hp = hpFor(level);
    return { name, cls: spec.cls, level, race: "human", alignment, abilities: abilities(), items, ready: { weapon: kit.weapon, missile: null }, coins: { gp: 0 }, hp, maxHp: hp, status: "ready", npc: true, magic };
  };
  if (existing) {
    if (!Number.isInteger(total) || total < 1 || total > 13) throw RangeError("Band size");
    const men = existing.men.slice(0,total-1);
    while (men.length < total-1) men.push(make(nameFor("commoner") || `${kind}'s man ${men.length+1}`,roll(4),[]));
    return {...existing,men};
  }
  const magic = LEADER_MAGIC[spec.cls].filter(([, pct]) => roll(100) <= pct).map(([what]) => what);
  const leader = make(nameFor("noble") || `the ${kind}`, spec.level, magic);
  const count = roll(6) + roll(6), men = [];
  for (let i = 0; i < count; i++) men.push(make(nameFor("commoner") || `${kind}'s man ${i + 1}`, roll(4), []));
  return { kind, leader, men, mounted: ride, disposition, alignment, number: 1 + count, max: 13 };
}
/** Book II, Men: a super-normal man has a 5% chance a level of a magic item in each of his class's three kinds. */
export const MEN_MAGIC = Object.freeze({ fighter: ["armour", "shield", "sword"], "magic-user": ["wand or staff", "ring", "misc. magic"], cleric: ["misc. weapon", "armour", "shield"] });
/**
 * One man of a class and level met as a monster (Book III's Monster Level Tables name them by their Book I titles:
 * Warriors, Heroes, Swashbucklers, Evil Priests...). He carries the best of Book I's list for his class, as the titled
 * men of the road do (Kurt, Oct 2026), and his magic is diced Book II's way (Kurt, 26 Nov 2026): 5% a level for each
 * kind. Returns a character-shaped record (toFigure takes it) with no id; `magic` names the kinds he has, for the referee.
 */
export function classedNpc({ cls, level = 1, alignment = "neutral" } = {}, { roll, hitDiceFor, name = "" } = {}) {
  const kit = KIT[cls]; if (!kit) return null;
  const d3 = () => roll(6) + roll(6) + roll(6);
  const abilities = { str: d3(), int: d3(), wis: d3(), con: d3(), dex: d3(), cha: d3() };
  const { dice, bonus } = hitDiceFor(cls, level); let hp = bonus; for (let i = 0; i < dice; i++) hp += roll(6); hp = Math.max(1, hp);
  const magic = MEN_MAGIC[cls].filter(() => roll(100) <= 5 * level);
  return { name, cls, level, race: "human", alignment, abilities, items: kit.items.map(([key, qty]) => ({ key, qty })), ready: { weapon: kit.weapon, missile: null }, coins: { gp: 0 }, hp, maxHp: hp, status: "ready", npc: true, magic };
}

/* ---------- Book III HEALING WOUNDS and REST ---------- */
/**
 * Hit points regained by `days` of complete rest (Book III p.35): none the first day, one every other day after.
 * Kurt (25 Nov 2026) reads the count as starting with the second day: 1 after two days, 2 after four, 3 after six.
 */
// Count consecutive completed days, even when the player rests one day per click.
export function innRecovery(ch, start, days) {
  const previous = ch.restThrough === start ? (ch.restDays ?? 0) : 0;
  const restDays = previous + days;
  const healed = Math.min(healingAfter(restDays) - healingAfter(previous), Math.max(0, ch.maxHp - ch.hp));
  return { healed, restDays, restThrough: start + days };
}
export function healingAfter(days) { return Math.max(0, Math.floor(Math.max(0, Math.trunc(days)) / 2)); }
/** All creatures must rest a full day after six days of movement. */
export const DAYS_BEFORE_REST = 6;
export function mustRest(daysWalked) { return daysWalked >= DAYS_BEFORE_REST; }

/* ---------- RUMORS, INFORMATION, AND LEGENDS ---------- */
/** The cost of making the rounds: a round of drinks 10-60 gp, the barman 1-10 gp. */
export function rumourCost(d6, d10) { return d6 * 10 + d10; }

/* ---------- the Westmark: the referee's key (Kurt, Oct 2026) ---------- */
export const WESTMARK = Object.freeze({
  name: "the Westmark", home: "Langstead", radius: 5,
  places: Object.freeze({
    Langstead: { q: 0, r: 0, kind: "village", inn: "The Ox and Ford", market: true, desc: "A long single street climbing from the ford to the road north-east; a village of a few hundred souls." },
    Fosscraig: { q: 2, r: -2, kind: "ruin", desc: "A ditched fort on a crag, long empty; the dungeons lie beneath it." },
    Kingwold: { q: -2, r: 0, kind: "village", inn: "The Woodman's Rest", market: false, shrine: true, desc: "A woodcutters' village at the edge of the king's own wood." },
  }),
  /** Named hexes; everything else within the radius comes from terrainAt. */
  hexes: Object.freeze({
    "0,0": { t: "clear", place: "Langstead", ford: true, track: true },
    "1,-1": { t: "clear", track: true },
    "2,-2": { t: "mountains", place: "Fosscraig", track: true },
    "-1,0": { t: "clear", track: true },
    "-2,0": { t: "woods", place: "Kingwold", track: true },
    "0,1": { t: "river" }, "-1,1": { t: "river" }, "1,0": { t: "river" }, "-2,1": { t: "river" }, "2,-1": { t: "river" },
  }),
  rumours: Object.freeze([
    { text: "A ruined fort stands on the crag a long day north-east by the old track. The carters won't camp under it.", truth: true, reveals: { q: 2, r: -2 } },
    { text: "Kingwold's woodcutters lost two men to wolves this spring, west at the wood's edge.", truth: true, reveals: { q: -2, r: 0 } },
    { text: "Goblins have been seen on the Fosscraig road since the last new moon.", truth: true },
    { text: "The old lord of Fosscraig walled his gold into the well before the fort fell.", truth: false },
    { text: "The river below the ford is deep enough to drown a horse; cross only at the ford.", truth: true, reveals: { q: 0, r: 1 } },
    // the world bible's sites (Kurt, 6 Dec 2026): each names its place and marks it on the map
    { text: "The deep levels under Fosscraig were dug before men ever came to the crag.", truth: true, reveals: { q: 2, r: -2 } },
    { text: "Sceatha, the red dragon of the high Fells north of Fosscraig, sleeps through the winter.", truth: false, reveals: { q: 2, r: -5 } },
    { text: "The kobolds of the Old Delving pay their tithe because they fear what's below.", truth: true, reveals: { q: -2, r: -3 } },
    { text: "The hermit in the tower deep in the king's wood will name any magic item, for a price.", truth: true, reveals: { q: -4, r: 1 } },
    { text: "The Black Chapel's bell rang on midwinter night, in the woods south of the Foss.", truth: true, reveals: { q: -1, r: 5 } },
    { text: "Something digs at the long grave in Thornbury field.", truth: true, reveals: { q: 3, r: 0 } },
    { text: "Elves dance in the Pennick stones at midsummer.", truth: false, reveals: { q: 1, r: 4 } },
    { text: "The miller's gold is still under the wheel of the drowned mill.", truth: false, reveals: { q: -2, r: 1 } },
    { text: "The tower at Lowbarrow was built to keep something in, not to keep the road.", truth: true, reveals: { q: 5, r: -4 } },
  ]),
});

/** The referee's terrain at a hex of the Westmark: named hexes first, then the lie of the land. Null beyond the radius. */
export function terrainAt(k, world = WESTMARK) {
  const { q, r } = parse(k);
  if (distance({ q, r }, { q: 0, r: 0 }) > world.radius) return null;
  if (world.hexes[k]) return { ...world.hexes[k] };
  if (q >= 2 && r <= -1) return { t: "mountains" };
  if (q <= -2) return { t: "woods" };
  if (r >= 3) return { t: "swamp" };
  return { t: "clear" };
}
/** The whole referee's map as an object keyed "q,r". */
export function fullMap(world = WESTMARK) {
  const out = {};
  for (let q = -world.radius; q <= world.radius; q++) for (let r = -world.radius; r <= world.radius; r++) {
    const k = key(q, r), h = terrainAt(k, world); if (h) out[k] = h;
  }
  return out;
}
/** What the players know at the start: the home village and its ring of six (the immediate surroundings). */
export function startingKnowledge(world = WESTMARK) {
  const home = world.places[world.home], out = {};
  for (const h of [home, ...ring(home)]) { const k = key(h.q, h.r), t = terrainAt(k, world); if (t) out[k] = { t: t.t, ...(t.place ? { place: t.place } : {}), ...(t.ford ? { ford: true } : {}), ...(t.track ? { track: true } : {}) }; }
  return out;
}

function runSelfTests() {
  let pass = 0;
  const ok = (c, l) => { if (!c) throw new Error(`FAIL: ${l}`); pass++; };
  ok(MOVE.foot === 3 && MOVE.light === 10 && MOVE.galley === 20, "movement table");
  ok(hexCost({ t: "mountains" }) === 3 && hexCost({ t: "woods" }) === 2 && hexCost({ t: "river" }) === 3 && hexCost({ t: "river", ford: true }) === 1, "terrain costs, a ford is clear");
  ok(hexCost({ t: "mountains", track: true }) === 2 && hexCost({ t: "woods", track: true }) === 1 && hexCost({ t: "swamp", track: true }) === 1, "tracks: mountains 2, woods and swamp 1");
  ok(isLost("clear", 1) && isLost("woods", 2) && !isLost("woods", 3) && !isLost("mountains", 3) && isLost("swamp", 3) && isLost("desert", 3), "lost by terrain");
  ok(hasEncounter("clear", 6) && !hasEncounter("clear", 5) && hasEncounter("woods", 5) && hasEncounter("swamp", 4) && !hasEncounter("mountains", 3), "encounter by terrain");
  ok(distance({ q: 0, r: 0 }, { q: 2, r: -2 }) === 2 && distance({ q: 0, r: 0 }, { q: -2, r: 0 }) === 2 && ring({ q: 0, r: 0 }).length === 6, "axial distance and the ring");
  ok(toward({ q: 0, r: 0 }, { q: 2, r: -2 }) === "NE" && toward({ q: 0, r: 0 }, { q: -2, r: 0 }) === "NW" || toward({ q: 0, r: 0 }, { q: -2, r: 0 }) === "SW", "heading toward a place");
  ok(lostDirection(1) === "N" && lostDirection(6) === "NW", "a lost party's die");
  const hexAt = (h) => terrainAt(key(h.q, h.r));
  let d = planDay({ from: { q: 0, r: 0 }, to: { q: 2, r: -2 }, hexAt });
  ok(d.path.length === 2 && d.reason === "arrived" && d.path[1].place === "Fosscraig" && d.spent === 3, "Langstead to Fosscraig by the track: the clear hex (1) and the crag by its track (2) in one long day");
  d = planDay({ from: { q: 0, r: 0 }, to: { q: 2, r: -2 }, hexAt: (h) => { const x = hexAt(h); return x && { ...x, track: false }; } });
  ok(d.path.length === 1 && d.reason === "spent" && d.end.q === 1, "without the track the crag (3) is over the 3 allowed: stop short, two days");
  d = planDay({ from: { q: 0, r: 0 }, dir: "NE", mode: "light", hexAt });
  ok(d.path.length >= 3 && d.spent <= 10, "a light horse goes further");
  d = planDay({ from: { q: 4, r: -4 }, dir: "NE", hexAt });
  ok(d.reason === "unmapped" || d.reason === "spent", "the edge of the referee's map stops the day");
  d = planDay({ from: { q: 0, r: 0 }, dir: "S", hexAt });
  ok(d.path.length === 1 && d.path[0].t === "river" && d.spent === 3, "the first hex of the day is always entered: the river crossing takes the day");
  ok(planDay({ from: { q: 0, r: 0 }, dir: "N", largeParty: 150, hexAt }).allowance === 2, "a party over 100 loses a hex");
  let rc = reach({ from: { q: 0, r: 0 }, hexAt });
  ok(rc.left === 3 && rc.hexes["1,-1"].spent === 1 && rc.hexes["2,-2"].spent === 3 && rc.hexes["2,-2"].path.length === 2, "from Langstead the day reaches Fosscraig by the track, two hexes for three factors");
  ok(rc.hexes["0,1"].spent === 3 && !Object.values(rc.hexes).some((h) => h.spent > 3 && h.path.length > 1), "the river is a day's work, and only the first hex may overrun the day");
  rc = reach({ from: { q: 1, r: -1 }, spent: 1, hexAt });
  ok(rc.left === 2 && rc.hexes["2,-2"]?.spent === 3 && rc.hexes["0,0"].spent === 2, "a hex walked: two factors left reach the crag or home again");
  ok(Object.keys(reach({ from: { q: 1, r: -1 }, spent: 3, hexAt }).hexes).length === 0, "the day spent: nowhere left to go");
  let wp = walkPath({ from: { q: 0, r: 0 }, path: [{ q: 1, r: -1 }, { q: 2, r: -2 }], hexAt });
  ok(wp.reason === "arrived" && wp.spent === 3 && wp.path[1].place === "Fosscraig", "walking the path a hex at a time arrives the same");
  wp = walkPath({ from: { q: 1, r: -1 }, path: [{ q: 2, r: -2 }], spent: 2, hexAt });
  ok(wp.reason === "spent" && wp.path.length === 0 && wp.end.q === 1, "one factor left does not climb the crag");
  ok(walkPath({ from: { q: 0, r: 0 }, path: [{ q: 2, r: -2 }], hexAt }).reason === "astray" && walkPath({ from: { q: 0, r: 0 }, path: [{ q: 0, r: 1 }, { q: 0, r: 2 }], hexAt }).path.length === 1, "a path goes hex to hex, and stops when the day is gone");
  const seq = (...v) => { let i = 0; return () => v[i++]; };
  let e = wanderingMonster("clear", seq(1, 3)); ok(e.type === "men" && e.kind === "Necromancer", "clear, d8 1 men, d12 3 Necromancer");
  e = wanderingMonster("mountains", seq(1, 7)); ok(e.kind === "Cavemen", "mountain men column");
  e = wanderingMonster("desert", seq(2, 2)); ok(e.type === "flyer" && e.kind === "Rocs", "six desert rows");
  e = wanderingMonster("swamp", seq(6, 4)); ok(e.type === "undead" && e.kind === "Wights", "swamp undead");
  e = wanderingMonster("woods", seq(7, 1), { optionalAnimals: true }); ok(e.kind === "Centaurs", "optional woods animals");
  ok(recordKeyFor("Scorpions", () => 1) === "giant-scorpion" && recordKeyFor("Snakes", () => 3) === "snake-constrictor" && recordKeyFor("Toads", () => 1) === "giant-toad" && recordKeyFor("Goblins", () => 1) === null, "Book III's animals are the giant ones; a name of several kinds is diced for");
  ok(healingAfter(1) === 0 && healingAfter(2) === 1 && healingAfter(3) === 1 && healingAfter(4) === 2 && healingAfter(7) === 3, "nothing the first day, a point every other day after");
  ok(!mustRest(5) && mustRest(6), "six days then rest");
  ok(rumourCost(6, 10) === 70 && rumourCost(1, 1) === 11, "a round and the barman");
  const seq2 = (...v) => { let i = 0; return () => v[i++]; };
  let na = rollNumberAppearing("4d10 × 10", seq2(3, 4, 5, 6)); ok(na.n === 180 && na.max === 400, "4d10 x 10: 18 x 10 of a possible 400");
  ok(rollNumberAppearing("1", () => 1).n === 1 && rollNumberAppearing("—", () => 1) === null && rollNumberAppearing("2d6", seq2(2, 5)).n === 7, "number appearing forms");
  ok(sightingYards(seq2(1, 2, 3, 4)) === 100 && sightingYards(seq2(2), true) === 20, "40-240 yards, 10-30 surprised");
  ok(surpriseOf(1, 5) === "monsters" && surpriseOf(5, 2) === "party" && surpriseOf(1, 1) === null && surpriseOf(4, 4) === null, "who surprised whom");
  ok(speedCompare(12, 24) === "slower" && speedCompare(12, 6) === "faster" && speedCompare(12, 18) === "even", "twice as fast or not");
  ok(evasionChance({ partySize: 2, metRatio: 0.5 }).chance === 70 && evasionChance({ partySize: 6, metRatio: 0.1 }).chance === 30 && evasionChance({ partySize: 30, metRatio: 0.9 }).chance === 35, "the evasion table");
  ok(evasionChance({ partySize: 2, metRatio: 0.5, surprise: "party" }).chance === 100 && evasionChance({ partySize: 2, metRatio: 0.5, surprise: "monsters" }).chance === 0, "surprise doubles or negates");
  ok(evasionChance({ partySize: 2, metRatio: 0.5, surprise: "monsters", woods: true }).chance === 10 && evasionChance({ partySize: 2, metRatio: 0.5, woods: true, speed: "faster" }).chance === 100, "surprised in woods 10; speed +25");
  ok(evasionChance({ partySize: 1, metRatio: null, speed: "slower" }).chance === 45, "unknown number: the middle column, half as fast -25");
  const ps = pursuitStep({ faster: true, dirD6: 2, catchD100: 40, onD6: 1 }); ok(ps.direction === "NE" && ps.caught && !ps.continues, "a faster monster catches on 50");
  ok(!pursuitStep({ faster: false, dirD6: 1, catchD100: 1, onD6: 2 }).caught && pursuitStep({ faster: false, dirD6: 1, catchD100: 1, onD6: 2 }).continues, "not faster: never caught; pursuit goes on on 1-3");
  ok(pursuitStep({ faster: true, woodsOrSwamp: true, dirD6: 1, catchD100: 30, onD6: 6 }).caught === false, "woods or swamp: 25");
  { const hd = (cls, lv) => ({ dice: lv, bonus: 0 }), seq3 = (...v) => { let i = 0; return () => v[i++] ?? 3; };
    let lp = leaderParty("Lord", { roll: seq3(2, 60, 10, 90), hitDiceFor: hd });
    ok(lp.leader.level === 9 && lp.leader.cls === "fighter" && lp.disposition === "hostile" && lp.alignment === "chaos", "a Lord: 9th level, hostile on 1-3");
    ok(lp.leader.magic.includes("shield") && !lp.leader.magic.includes("sword") && !lp.leader.magic.includes("armour"), "magic: sword 50 (60 no), shield 25 (10 yes), armour 25 (90 no)");
    ok(lp.leader.items.some((i) => i.key === "plate") && lp.leader.items.some((i) => i.key === "warhorsem") && lp.leader.ready.weapon === "sword", "plate, shield, sword, and his horse");
    ok(lp.men.length >= 2 && lp.men.length <= 12 && lp.men.every((m) => m.level >= 1 && m.level <= 4 && m.cls === "fighter" && m.items.some((i) => i.key === "warhorsem")), "2-12 men of 1st-4th level, mounted with their Lord");
    ok(lp.number === 1 + lp.men.length && lp.max === 13, "the band's number against the table's maximum");
    lp = leaderParty("Patriarch", { roll: seq3(), hitDiceFor: hd }); ok(lp.alignment === "law" && lp.disposition === "neutral" && lp.leader.ready.weapon === "mace" && !lp.mounted, "a Patriarch: Lawful, mace, afoot");
    lp = leaderParty("Wizard", { roll: seq3(), hitDiceFor: hd }); ok(lp.leader.level === 11 && lp.leader.items.length === 1 && lp.leader.items[0].key === "dagger", "a Wizard: 11th, a dagger and robes");
    ok(leaderParty("Goblins", { roll: seq3(), hitDiceFor: hd }) === null, "not a leader kind");
    // 18 ability dice, 5 hit dice, then the three magic rolls: 25 and under has it at 5th level
    const sw = classedNpc({ cls: "fighter", level: 5 }, { roll: seq3(...Array(23).fill(4), 25, 26, 5), hitDiceFor: hd, name: "a Swashbuckler" });
    ok(sw.level === 5 && sw.hp === 20 && sw.maxHp === 20 && sw.npc && sw.alignment === "neutral" && sw.ready.weapon === "sword" && sw.items.some((i) => i.key === "plate") && sw.items.some((i) => i.key === "shield"), "a Swashbuckler: Fighting-Man 5 in plate with shield and sword");
    ok(sw.magic.join() === "armour,sword", "Book II's 5% a level for each of armour, shield, sword");
    const ep = classedNpc({ cls: "cleric", level: 4, alignment: "chaos" }, { roll: seq3(...Array(22).fill(3), 99, 99, 99), hitDiceFor: hd });
    ok(ep.alignment === "chaos" && ep.ready.weapon === "mace" && ep.magic.length === 0, "an Evil Priest: chaotic, mace, no magic on high dice");
    ok(classedNpc({ cls: "thief", level: 3 }, { roll: seq3(), hitDiceFor: hd }) === null, "no kit for that class"); }
  const sk = startingKnowledge(); ok(Object.keys(sk).length === 7 && sk["0,0"].place === "Langstead" && sk["0,1"].t === "river" && !sk["2,-2"], "the home village and its ring of six, not the crag");
  const fm = fullMap(); ok(fm["2,-2"].place === "Fosscraig" && fm["-2,0"].place === "Kingwold" && fm["3,-3"].t === "mountains" && fm["-3,0"].t === "woods" && !fm["6,0"], "the Westmark's lie of the land");
  { const sea = planDay({ from: { q: 0, r: 0 }, dir: "S", hexAt: (h) => (h.r >= 2 ? { t: "sea" } : { t: "clear" }) }); ok(sea.path.length === 1 && sea.reason === "water" && !Number.isFinite(hexCost({ t: "sea" })), "the sea stops a party on foot"); }
  console.log(`wilderness.mjs — all self-tests passed (${pass} assertions).`);
}

if (typeof process !== "undefined" && process.argv?.[1]) {
  const norm = (p) => decodeURIComponent(p).replace(/\\/g, "/").replace(/^\/(?=[A-Za-z]:)/, "").toLowerCase();
  if (norm(new URL(import.meta.url).pathname) === norm(process.argv[1])) runSelfTests();
}
