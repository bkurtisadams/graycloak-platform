/**
 * OD&D — exploring a dungeon level
 * odd-chainmail-rules · src/delve.mjs
 *
 * Pure. A party on a level's sheet of 10' squares (cells: # rock, . passage, r room, + door, s secret door,
 * o one-way door), the players' map of what it has seen, and the turn.
 *
 * Book III, The Move/Turn in the Underworld, with Men & Magic's encumbrance (Kurt, Nov 2026): a turn is two
 * moves at the party's slowest rate, inches read as tens of feet, so rate × 20 feet a turn (120 feet for the
 * 6" man in plate); flight or pursuit doubles it and nothing is mapped. The game maps for the players as they
 * walk (Kurt: auto-mapping). Light affects surprise. Mapping still reveals SIGHT_SQUARES straight ahead
 * down a passage (30 feet), and a door stops the eye.
 *
 * Classic mode: Book III bases the number of wandering monsters on "a single creature, modified
 * by type" and doubles it for a party of 4-6. wanderingNumber() takes creatures of one hit die or less as the
 * "Orcs and the like" that come in groups (1d6), two or three hit dice as 1d3, bigger things alone, each
 * multiplied for every three adventurers.
 *
 * A meeting that comes to blows is fought on that part of the level (0.41.0): fightSetup() cuts the fight board's
 * window out of the level's sheet (three board cells to a 10' square), stands the party on its square with the
 * rest behind it down the way it came, and the monsters at the sighting distance along the passages, or across
 * their room. 0.45.0: the board shows only what the party has seen (and the room fought in); a door is open only
 * where the party stands in it, so no one walks through a shut door; an unfound secret door is wall.
 */

import { dir8 } from "./engagement.mjs";

export const WALK = new Set([".", "r"]);
export const DOOR = new Set(["+", "o"]);
export const SECRET = "s";
export const SQUARE_FEET = 10;
export const SIGHT_SQUARES = 3;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const N8 = [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]];

export const key = (x, y) => `${x},${y}`;
export const cellAt = (L, x, y) => L.cells[y]?.[x] ?? "#";
export const roomAt = (L, x, y) => (L.rooms ?? []).find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null;
export const stairsAt = (L, x, y) => (L.stairs ?? []).find((s) => s.x === x && s.y === y) ?? null;
export const trapAt = (L, x, y) => (L.traps ?? []).find((t) => t.x === x && t.y === y) ?? null;
export const entrance = (L) => (L.stairs ?? []).find((s) => s.dir === "up") ?? null;

// Use the expedition's actual landing, even on a renamed or edited map.
// Only the landing square itself is protected if the stairs are in a passage.
export function entranceReport(L) {
  const at = entrance(L);
  if (!at) return null;
  const room = roomAt(L, at.x, at.y);
  const monster = room ? L.stock?.[room.id]?.monster ?? null : null;
  const traps = (L.traps ?? []).filter(t => room
    ? roomAt(L, t.x, t.y) === room
    : t.x === at.x && t.y === at.y);
  return { at, room, monster, traps, danger: !!monster || traps.length > 0 };
}

/** Feet a party covers in a turn: two moves at its slowest member's rate; four in flight. */
export const partyRate = (moves) => Math.max(0, Math.min(...(moves.length ? moves : [12])));
export function turnFeet(rate, { flight = false } = {}) { return rate * 20 * (flight ? 2 : 1); }

/* ---------- the players' map: one string of 0/1 per row ---------- */
export const blankSeen = (L) => L.cells.map((row) => "0".repeat(row.length));
export const isSeen = (seen, x, y) => seen[y]?.[x] === "1";
function mark(rows, x, y) { if (rows[y] && x >= 0 && x < rows[y].length) rows[y][x] = "1"; }
/**
 * Standing on a square shows it, the open squares touching it, and SIGHT_SQUARES straight down each way open
 * from it (a door is seen and stops the eye); inside a room, the whole room and the doors in its walls. A secret
 * door shows only once found. Returns the new rows.
 */
export function reveal(L, seen, x, y, found = new Set()) {
  const rows = seen.map((s) => s.split(""));
  const shows = (xx, yy) => { const c = cellAt(L, xx, yy); return c !== "#" && (c !== SECRET || found.has(key(xx, yy))); };
  const around = (cx, cy) => { for (const [dx, dy] of N8) if (shows(cx + dx, cy + dy)) mark(rows, cx + dx, cy + dy); };
  if (shows(x, y)) mark(rows, x, y);
  around(x, y);
  for (const [dx, dy] of N4) for (let i = 1; i <= SIGHT_SQUARES; i++) {
    const xx = x + dx * i, yy = y + dy * i; if (!shows(xx, yy)) break;
    mark(rows, xx, yy); if (DOOR.has(cellAt(L, xx, yy)) || cellAt(L, xx, yy) === SECRET) break;
  }
  const room = cellAt(L, x, y) === "r" ? roomAt(L, x, y) : null;
  if (room) for (let yy = room.y; yy < room.y + room.h; yy++) for (let xx = room.x; xx < room.x + room.w; xx++) if (shows(xx, yy)) { mark(rows, xx, yy); around(xx, yy); }
  return rows.map((a) => a.join(""));
}
/** The level as the players know it: unseen squares blank, an unfound secret door rock. */
export function maskedCells(L, seen, found = new Set()) {
  return L.cells.map((row, y) => row.split("").map((c, x) => (!isSeen(seen, x, y) ? " " : c === SECRET && !found.has(key(x, y)) ? "#" : c)).join(""));
}

/* ---------- walking ---------- */
/** A square the party walks onto freely: seen floor, or a secret door it has found. Doors are forced, not walked. */
export function walkable(L, seen, found, x, y) {
  if (!isSeen(seen, x, y)) return false;
  const c = cellAt(L, x, y);
  return WALK.has(c) || (c === SECRET && found.has(key(x, y)));
}
function flood(L, seen, found, from, limit = Infinity) {
  const dist = new Map([[key(from.x, from.y), 0]]), prev = new Map(), q = [from];
  while (q.length) {
    const c = q.shift(), d = dist.get(key(c.x, c.y));
    if (d >= limit) continue;
    for (const [dx, dy] of N4) {
      const n = { x: c.x + dx, y: c.y + dy }, k = key(n.x, n.y);
      if (dist.has(k) || !walkable(L, seen, found, n.x, n.y)) continue;
      dist.set(k, d + 1); prev.set(k, c); q.push(n);
    }
  }
  return { dist, prev };
}
/** The squares from `from` to `to` over what the party knows (not counting `from`), or null. */
export function pathTo(L, seen, found, from, to) {
  const { dist, prev } = flood(L, seen, found, from);
  if (!dist.has(key(to.x, to.y))) return null;
  const out = [];
  for (let c = to; !(c.x === from.x && c.y === from.y); c = prev.get(key(c.x, c.y))) out.unshift({ x: c.x, y: c.y });
  return out;
}
/** Every square within `steps` squares' walk: [{x, y, steps}]. */
export function reach(L, seen, found, from, steps) {
  const { dist } = flood(L, seen, found, from, steps);
  return [...dist.entries()].filter(([, d]) => d > 0).map(([k, d]) => { const [x, y] = k.split(",").map(Number); return { x, y, steps: d }; });
}
/** The doors a party standing here can try: the door squares touching it. */
export function doorsBeside(L, x, y) {
  return N4.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((c) => DOOR.has(cellAt(L, c.x, c.y)));
}
/** The secret doors within reach of a search from this square (the 10' sections touching it). */
export function secretsBeside(L, x, y, found = new Set()) {
  return N8.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((c) => cellAt(L, c.x, c.y) === SECRET && !found.has(key(c.x, c.y)));
}
/** What lies past a door from where the party stands: the square beyond it and the room there, if any. */
export function beyondDoor(L, door, from) {
  const far = { x: door.x * 2 - from.x, y: door.y * 2 - from.y };
  return { far, room: roomAt(L, far.x, far.y) ?? roomAt(L, door.x, door.y) };
}
const compass = (dx, dy) => (dx > 0 ? "east" : dx < 0 ? "west" : dy > 0 ? "south" : "north");
export const sideOf = (from, to) => compass(to.x - from.x, to.y - from.y);

/* ---------- flight ---------- */
/**
 * Running back the way it came: the route is the party's trail reversed, as far as a flight turn carries it.
 * `breaks` lists what the pursuit must be diced past, in order: each corner turned and each door passed.
 */
export function flightRoute(L, trail, at, squares) {
  const back = [...trail].reverse().filter((c, i, a) => !(i === 0 && c.x === at.x && c.y === at.y)).slice(0, Math.max(0, squares));
  const breaks = []; let last = at, heading = null;
  for (const c of back) {
    const h = sideOf(last, c);
    if (heading && h !== heading) breaks.push("corner");
    if (DOOR.has(cellAt(L, c.x, c.y))) breaks.push("door");
    else if (cellAt(L, c.x, c.y) === SECRET) breaks.push("secret");
    heading = h; last = c;
  }
  return { route: back, end: back.at(-1) ?? at, breaks };
}

/* ---------- meetings ---------- */
/** How many come (a reading; see the head of this file): d is a die roller, d(sides). */
export function wanderingNumber({ hd = 1, partySize = 1 } = {}, d) {
  const base = hd <= 1 ? d(6) : hd <= 3 ? d(3) : 1;
  return base * Math.max(1, Math.ceil(partySize / 3));
}

// Book III pp. 11–12 leaves the exact group to the referee. These dice are
// campaign rulings. Depth means floor relative to the monster's own table,
// never character level. Only the count changes, never the selection roll.
export const ENCOUNTER_MODES = Object.freeze({
  referee:"Original D&D Referee", classic:"Classic", small:"Small Party"
});

// Native table, number of sides per three adventurers at native depth,
// and (for dangerous visitors) dice for 1–3 and 4–6 above native depth.
// A die of size 1 means one creature, with no random draw.
const groups = new Map();
function profile(keys, table, sides, visitor = [1,1]) {
  for(const k of keys.split(" ")) groups.set(k,{table,sides,visitor});
}
profile("kobold giant-rat giant-centipede",1,6);
profile("goblin orc skeleton bandit",1,4);
profile("spider-large",1,3);
profile("spider-huge",1,2);
profile("hobgoblin zombie",2,4,[3,6]);
profile("gnoll berserker thoul",2,3,[2,3]);
profile("ghoul lizard-giant lizard-subterranean",2,2,[1,2]);
profile("giant-ant",3,4,[2,3]);
profile("wight boar-giant giant-weasel snake-poisonous snake-spitting",3,2);
profile("beetle-fire",4,4,[2,3]);
profile("ogre wraith gargoyle ape-carnivorous beetle-boring",4,2);
profile("troll minotaur spectre",5,2);
profile("giant-hill giant-stone giant-frost giant-fire giant-cloud",6,2);
// Unlisted creatures (including jellies, hydras and dragons) appear singly.
export function dungeonNumber({key, table, depth=1, partySize=1, hd=1, mode="referee"}, roll) {
  if(mode==="classic") return wanderingNumber({hd,partySize},roll);
  const group=groups.get(key);
  if(!group) return 1;
  const bands=Math.max(1,Math.ceil(partySize/3));
  const relative=depth-(table || group.table);
  let dice=bands, sides=group.sides;
  if(relative<0) {
    sides=group.visitor[bands===1 ? 0 : 1];
    dice=sides===1 ? 1 : Math.ceil(bands/2);
  } else if(relative>=2) {
    // Established groups far below their native floor gain one extra die.
    dice++;
  }
  if(mode==="small") {
    dice=Math.max(1,dice-1);
    sides=Math.ceil(sides/2);
  }
  let total=0;
  for(let i=0;i<dice;i++) total+=sides===1 ? 1 : roll(sides);
  return total;
}

/* ---------- a meeting that comes to blows ---------- */
export const FIGHT_W = 54, FIGHT_H = 30, CELLS_PER_SQUARE = 3; // the fight board: cells of 3 1/3 feet, 180 by 100 feet
// Book III p.10: one chance per open direction, independent of length.
// Only use mapped floor. Do not disclose passages around corners or behind
// closed doors. Save the chosen direction with the meeting, never on render.
export function approaches(L,at,feet,seen,found=new Set()){
  const options=[];
  for(const [dx,dy] of N4){
    let end=null;
    for(let i=1;i<=Math.max(1,Math.min(9,Math.floor(feet/SQUARE_FEET)));i++){
      const x=at.x+i*dx,y=at.y+i*dy,c=cellAt(L,x,y);
      if((seen && !isSeen(seen,x,y)) || !(c==="." || c==="r" || c===SECRET && found.has(key(x,y)))) break;
      end={x,y,feet:i*SQUARE_FEET,direction:sideOf(at,{x,y})};
    }
    if(end)options.push(end);
  }
  return options;
}

export function rollApproach(L,at,feet,seen,found,trail,roll){
  const choices=approaches(L,at,feet,seen,found);
  if(!choices.length)return null;
  const chosen=choices[choices.length===1?0:roll(choices.length)-1];
  const previous=[...trail].reverse().find(([x,y])=>x!==at.x || y!==at.y);
  const rear=!!previous && sideOf(at,{x:previous[0],y:previous[1]})===chosen.direction;
  return {...chosen,rear};
}

/**
 * The fight board for a meeting: { ox, oy (the window's corner, in level squares), walls (rows of booleans, true a
 * wall), party: [{x, y, facing}], monsters: [{x, y, facing}], from (the monsters' square) }. `party` and `monsters`
 * list each figure's size in cells (1 for a man). A figure with no room left on the board is left out (null).
 */
export function fightSetup(L, { at, trail = [], feet = 60, room = null, found = new Set(), seen = null, party = [1], monsters = [1], abreast, approach=null }) {
  const width=[1,2,3].includes(abreast)?abreast:3;
  const inMeetRoom = (x, y) => !!room && x >= room.x && x < room.x + room.w && y >= room.y && y < room.y + room.h;
  const open = (x, y) => {
    const c = cellAt(L, x, y);
    if (c === "#" || (c === SECRET && !found.has(key(x, y)))) return false;
    if (seen && !isSeen(seen, x, y) && !inMeetRoom(x, y)) return false;
    return !DOOR.has(c) || (x === at.x && y === at.y);
  };
  const floodFrom = (src) => { const d = new Map([[key(src.x, src.y), 0]]), q = [src]; while (q.length) { const c = q.shift(); for (const [dx, dy] of N4) { const n = { x: c.x + dx, y: c.y + dy }, k = key(n.x, n.y); if (!d.has(k) && open(n.x, n.y)) { d.set(k, d.get(key(c.x, c.y)) + 1); q.push(n); } } } return d; };
  const xy = (k) => { const [x, y] = k.split(",").map(Number); return { x, y }; };
  const fromParty = floodFrom(at), want = Math.max(1, Math.min(9, Math.round(feet / SQUARE_FEET)));
  const behind = new Set(trail.map((c) => key(c.x, c.y)));
  // where the monsters stand: across their room, or the sighting distance off down the passages, ahead rather than back the way the party came
  let cands = [...fromParty.entries()].filter(([, d]) => d > 0 && d <= 9).map(([k, d]) => ({ ...xy(k), d }));
  if (room) { const inRoom = cands.filter((c) => c.x >= room.x && c.x < room.x + room.w && c.y >= room.y && c.y < room.y + room.h); if (inRoom.length) cands = inRoom; }
  else {
    const ahead = new Set([key(at.x, at.y)]), q = [at];
    while (q.length) { const c = q.shift(); for (const [dx, dy] of N4) { const n = { x: c.x + dx, y: c.y + dy }, k = key(n.x, n.y); if (!ahead.has(k) && !behind.has(k) && open(n.x, n.y)) { ahead.add(k); q.push(n); } } }
    const fore = cands.filter((c) => ahead.has(key(c.x, c.y)));
    if (fore.length) cands = fore;
  }
  const score = (c) => Math.abs(c.d - want) * 10 + (behind.has(key(c.x, c.y)) ? 5 : 0) - Math.hypot(c.x - at.x, c.y - at.y) / 10;
  // Recheck the recorded ray against current terrain. Old meetings still
  // use the original trail-based placement when they have no saved ray.
  const arrival=!room && approach && approaches(L,at,feet,seen,found).find(p=>p.direction===approach.direction);
  const from = arrival || (cands.sort((a, b) => score(a) - score(b) || a.y - b.y || a.x - b.x)[0] ?? at);
  const W = FIGHT_W / CELLS_PER_SQUARE, H = FIGHT_H / CELLS_PER_SQUARE;
  const fit = (a, b, size) => Math.min(Math.max(Math.floor((a + b) / 2) - Math.floor(size / 2) + 1, Math.max(a, b) - size + 1), Math.min(a, b));
  const ox = fit(at.x, from.x, W), oy = fit(at.y, from.y, H);
  // Keep a masked, square-scale terrain layer. Never ship the referee map.
  const terrain = { rows: [], doors: [], stairs: [],ox,oy,route:[] };
  // Never accept a client path or expose the map outside the walked trail.
  let last=at;
  for(const p of [at,...[...trail].reverse()]){
    const n=Math.abs(last.x-p.x)+Math.abs(last.y-p.y);
    if(!n && terrain.route.length)continue;
    const kind=cellAt(L,p.x,p.y);
    if(n>1 || kind==="#" || seen && !isSeen(seen,p.x,p.y) || kind===SECRET && !found.has(key(p.x,p.y)))break;
    terrain.route.push({x:p.x-ox,y:p.y-oy,kind,stairs:!!stairsAt(L,p.x,p.y)});
    last=p;
  }
  for (let j=0;j<H;j++) {
    let row="";
    for (let i=0;i<W;i++) {
      const x=ox+i,y=oy+j,c=cellAt(L,x,y);
      const known=(!seen || isSeen(seen,x,y) || inMeetRoom(x,y)) && (c!==SECRET || found.has(key(x,y)));
      row+=known ? c : " ";
      if (!known) continue;
      if (DOOR.has(c) || c===SECRET)
        terrain.doors.push({x:i*3,y:j*3,kind:c,open:open(x,y)});
      const st=stairsAt(L,x,y);
      if(st) terrain.stairs.push({x:i*3,y:j*3,dir:st.dir});
    }
    terrain.rows.push(row);
  }
  const walls = Array.from({ length: FIGHT_H }, (_, cy) => Array.from({ length: FIGHT_W }, (_, cx) => !open(ox + Math.floor(cx / CELLS_PER_SQUARE), oy + Math.floor(cy / CELLS_PER_SQUARE))));
  const taken = new Set(), inWin = (c) => c.x >= ox && c.x < ox + W && c.y >= oy && c.y < oy + H;
  const free = (cx, cy, size) => { for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const x = cx + i, y = cy + j; if (x < 0 || y < 0 || x >= FIGHT_W || y >= FIGHT_H || walls[y][x] || taken.has(key(x, y))) return false; } return true; };
  const CELL_ORDER = [[1, 1], [1, 0], [1, 2], [0, 1], [2, 1], [0, 0], [2, 0], [0, 2], [2, 2]];
  const stand = (sizes, squares, toward) => sizes.map((size) => {
    for (const sq of squares) for (const [i, j] of CELL_ORDER) {
      const cx = (sq.x - ox) * CELLS_PER_SQUARE + i, cy = (sq.y - oy) * CELLS_PER_SQUARE + j;
      if (!free(cx, cy, size)) continue;
      for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) taken.add(key(cx + a, cy + b));
      return { x: cx, y: cy, facing: dir8(toward.x - sq.x, toward.y - sq.y) ?? 0 };
    }
    return null;
  });
  const fromMon = floodFrom(from);
  const order = (dist, avoid) => [...dist.entries()].map(([k, d]) => ({ ...xy(k), d })).filter(inWin).sort((a, b) => a.d - b.d || (avoid.get(key(b.x, b.y)) ?? 99) - (avoid.get(key(a.x, a.y)) ?? 99));
  // the party on its square, the overflow away from the monsters; the monsters on theirs, the overflow away from the party
  const partySquares = order(fromParty, fromMon).filter((c) => (fromMon.get(key(c.x, c.y)) ?? 99) >= Math.min(2, fromMon.get(key(at.x, at.y)) ?? 2) || (c.x === at.x && c.y === at.y));
  // Match columnSpots: ranks every two tactical cells back along the trail.
  // Half-cell offsets for a pair round outwards to avoid stacking.
  const line=[at];
  for (const p of [...trail].reverse()) {
    const last=line.at(-1),dist=Math.abs(last.x-p.x)+Math.abs(last.y-p.y);
    if(!dist && line.length===1) continue;
    if(dist!==1 || !inWin(p) || !fromParty.has(key(p.x,p.y))) break;
    line.push(p);
  }
  const rankPos=(index)=>{
    const rank=Math.floor(index/width), count=Math.min(width,party.length-width*rank);
    const offset=count===2 ? (index%width===0?-1:1) : index%width-(count-1)/2;
    const back=rank*2-1, segment=Math.min(Math.max(0,Math.floor((back-1)/3)),line.length-2);
    if(segment<0 && rank>1 || back>3*(line.length-1)+1) return null;
    const a=line[Math.max(0,segment)],b=line[segment+1];
    const dx=segment<0?1:a.x-b.x,dy=segment<0?0:a.y-b.y,t=back-3*Math.max(0,segment);
    const x=(a.x-ox)*3+1-dx*t-dy*offset,y=(a.y-oy)*3+1-dy*t+dx*offset;
    if(!free(x,y,1) || !partySquares.some(c=>c.x===ox+Math.floor(x/3) && c.y===oy+Math.floor(y/3))) return null;
    taken.add(key(x,y));
    return {x,y,facing:dir8(dx,dy)??0};
  };
  const preferred=party.map((size,i)=>(!room || abreast!=null) && size===1 ? rankPos(i) : null);
  const P=preferred.map((p,i)=>p??stand([party[i]],partySquares,from)[0]);
  const monSquares = order(fromMon, fromParty).filter((c) => (fromParty.get(key(c.x, c.y)) ?? 99) >= Math.min(2, fromParty.get(key(from.x, from.y)) ?? 2) || (c.x === from.x && c.y === from.y));
  // Overflow forms up on the arriving side first, including rear attacks.
  const front=arrival && monSquares.filter(c=>(c.x-at.x)*(from.x-at.x)+(c.y-at.y)*(from.y-at.y)>0);
  const M = stand(monsters, front ? [...front,...monSquares.filter(c=>!front.includes(c))] : monSquares, at);
  return { ox, oy, walls, terrain, party: P, monsters: M, from: { x: from.x, y: from.y } };
}

function runSelfTests() {
  const sqOf2 = (s, c) => ({ x: s.ox + Math.floor(c.x / 3), y: s.oy + Math.floor(c.y / 3) });
  let pass = 0;
  const ok = (c, l) => { if (!c) throw new Error(`FAIL: ${l}`); pass++; };
  // a passage east from a room, a door, a room beyond; a secret door north of the passage
  const L = { cells: [
    "##########",
    "####s#####",
    "#rr...+rr#",
    "#rr###.rr#",
    "##########"], rooms: [{ id: "R1", x: 1, y: 2, w: 2, h: 2 }, { id: "R2", x: 7, y: 2, w: 2, h: 2 }], stairs: [{ x: 1, y: 2, dir: "up" }], traps: [{ x: 4, y: 2 }] };
  ok(turnFeet(6) === 120 && turnFeet(12) === 240 && turnFeet(9) === 180 && turnFeet(3) === 60, "rate x 20 feet a turn");
  ok(turnFeet(6, { flight: true }) === 240, "flight doubles the turn");
  ok(partyRate([12, 6, 9]) === 6 && partyRate([]) === 12, "the party moves at its slowest");
  ok(entrance(L).x === 1 && roomAt(L, 8, 3).id === "R2" && roomAt(L, 4, 2) === null && trapAt(L, 4, 2) && stairsAt(L, 1, 2).dir === "up", "squares know what is on them");
  let seen = reveal(L, blankSeen(L), 1, 2);
  ok(isSeen(seen, 2, 3) && isSeen(seen, 3, 2) && isSeen(seen, 4, 2) && !isSeen(seen, 5, 2), "a room shows whole, and 30 feet down the passage from where the party stands");
  ok(pathTo(L, seen, new Set(), { x: 1, y: 2 }, { x: 3, y: 2 }).length === 2 && pathTo(L, seen, new Set(), { x: 1, y: 2 }, { x: 5, y: 2 }) === null, "the party walks only what it has seen");
  seen = reveal(L, seen, 3, 2);
  ok(isSeen(seen, 6, 2) && !isSeen(seen, 7, 2), "a door is seen down the passage and stops the eye");
  seen = reveal(L, seen, 4, 2); seen = reveal(L, seen, 5, 2);
  ok(isSeen(seen, 6, 3) && !isSeen(seen, 7, 2), "beside a door, still nothing of what lies behind");
  ok(!isSeen(seen, 4, 1) && maskedCells(L, seen)[1][4] === " ", "an unfound secret door stays hidden");
  ok(pathTo(L, seen, new Set(), { x: 5, y: 2 }, { x: 6, y: 2 }) === null && doorsBeside(L, 5, 2).length === 1, "a door is forced, not walked through");
  ok(beyondDoor(L, { x: 6, y: 2 }, { x: 5, y: 2 }).room.id === "R2" && sideOf({ x: 5, y: 2 }, { x: 6, y: 2 }) === "east", "what lies past the door");
  ok(secretsBeside(L, 4, 2).length === 1 && secretsBeside(L, 4, 2, new Set(["4,1"])).length === 0, "a search covers the walls touching the square");
  const found = new Set(["4,1"]); seen = reveal(L, seen, 4, 2, found);
  ok(isSeen(seen, 4, 1) && walkable(L, seen, found, 4, 1) && maskedCells(L, seen, found)[1][4] === "s", "found, a secret door shows and opens");
  ok(reach(L, seen, found, { x: 1, y: 2 }, 3).some((c) => c.x === 4 && c.y === 2 && c.steps === 3) && !reach(L, seen, found, { x: 1, y: 2 }, 2).some((c) => c.x === 4), "reach counts squares walked");
  seen = reveal(L, seen, 6, 2);
  const trail = [{ x: 2, y: 2 }, { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }, { x: 6, y: 2 }, { x: 6, y: 3 }];
  const f = flightRoute(L, trail, { x: 6, y: 3 }, 4);
  ok(f.route.length === 4 && f.end.x === 3 && f.breaks.join() === "door,corner", "flight runs the trail back past a door and a corner");
  ok(flightRoute(L, [], { x: 6, y: 3 }, 4).route.length === 0, "no trail, nowhere to run");
  const d = (n) => n;
  ok(wanderingNumber({ hd: 1, partySize: 3 }, d) === 6 && wanderingNumber({ hd: 1, partySize: 4 }, d) === 12 && wanderingNumber({ hd: 3, partySize: 2 }, d) === 3 && wanderingNumber({ hd: 6, partySize: 6 }, d) === 2, "how many come");
  // a fight: the party of three at the passage's west end, goblins met 40 feet off down the passage
  const fs = fightSetup(L, { at: { x: 3, y: 2 }, trail: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }], feet: 40, party: [1, 1, 1], monsters: [1, 1, 1, 1] });
  ok(fs.walls.length === FIGHT_H && fs.walls[0].length === FIGHT_W, "the board is the fight's size");
  ok(fs.from.x === 5 && fs.from.y === 2, "the monsters stand down the passage, ahead of the party, on this side of the shut door");
  const wallAt = (c) => fs.walls[c.y][c.x], sqOf = (c) => ({ x: fs.ox + Math.floor(c.x / 3), y: fs.oy + Math.floor(c.y / 3) });
  ok([...fs.party, ...fs.monsters].every((c) => c && !wallAt(c)), "everyone stands on floor");
  ok(new Set([...fs.party, ...fs.monsters].map((c) => key(c.x, c.y))).size === 7, "no two on one cell");
  ok(fs.party.every((c) => sqOf(c).x === 3 && sqOf(c).y === 2) && fs.monsters.every((c) => sqOf(c).x >= 4 && sqOf(c).x <= 5), "each side on its own square");
  ok(fs.party[0].facing === 0 && fs.monsters[0].facing === 4, "the sides face each other");
  ok(fs.walls[(2 - fs.oy) * 3][(6 - fs.ox) * 3] === true && fs.walls[(1 - fs.oy) * 3][(4 - fs.ox) * 3] === true, "a shut door is wall, and so is an unfound secret door");
  const atDoor = fightSetup(L, { at: { x: 6, y: 2 }, feet: 20, room: L.rooms[1], party: [1], monsters: [1] });
  ok(atDoor.walls[(2 - atDoor.oy) * 3][(6 - atDoor.ox) * 3] === false, "the door the party stands in stands open");
  const seenStart = reveal(L, blankSeen(L), 1, 2);
  const masked = fightSetup(L, { at: { x: 3, y: 2 }, feet: 20, seen: seenStart, party: [1], monsters: [1] });
  ok(masked.walls[(2 - masked.oy) * 3][(5 - masked.ox) * 3] === true && masked.walls[(2 - masked.oy) * 3][(4 - masked.ox) * 3] === false, "the board shows only what the party has seen");
  const seenDoor = reveal(L, seenStart, 5, 2);
  const roomFight = fightSetup(L, { at: { x: 6, y: 2 }, feet: 20, room: L.rooms[1], seen: seenDoor, party: [1], monsters: [1, 1] });
  ok(roomFight.monsters.every(Boolean) && roomFight.walls[(3 - roomFight.oy) * 3][(8 - roomFight.ox) * 3] === false, "the room fought in is on the board, seen or not");
  const big = fightSetup(L, { at: { x: 3, y: 2 }, trail: [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }], feet: 20, party: Array(12).fill(1), monsters: [2] });
  ok(big.party.every(Boolean) && big.party.some((c) => sqOf2(big, c).x < 3) && big.monsters[0], "a big party spills back down the way it came; a large monster finds four free cells");
  const inRoom = fightSetup(L, { at: { x: 7, y: 2 }, feet: 20, room: L.rooms[1], party: [1], monsters: [1, 1] });
  ok(inRoom.monsters.every((c) => { const s = sqOf2(inRoom, c); return s.x >= 7 && s.x <= 8 && s.y >= 2 && s.y <= 3; }), "a room's keepers are met in their room");
  console.log(`delve.mjs: all self-tests passed (${pass})`);
}

if (typeof process !== "undefined" && process.argv?.[1]) {
  const norm = (p) => decodeURIComponent(p).replace(/\\/g, "/").replace(/^\/(?=[A-Za-z]:)/, "").toLowerCase();
  if (norm(new URL(import.meta.url).pathname) === norm(process.argv[1])) runSelfTests();
}

// G8 campaign procedure. The shared clock advances with exploration actions,
// never elapsed wall time or view requests. Only recent sounds need storage.
export function soundAlarm(doc,site,reason){
  const until=(doc.patrolTurn??0)+3;
  doc.alarms=[{site,reason,until},...(doc.alarms??[]).filter(a=>a.site!==site)].slice(0,6);
}

// Shortest open routes back to each sound. A door can be the source of
// noise on both sides, but never carries a path through to the other side.
export function hearing(L,doc){
  const field=new Map();
  for(const alarm of doc.alarms??[]){
    if(alarm.until<(doc.patrolTurn??0))continue;
    const [x,y]=alarm.site.split(",").map(Number);
    const queue=[{x,y,d:0}], seen=new Set([alarm.site]);
    for(const p of queue){
      const site=key(p.x,p.y);
      if(!field.has(site))field.set(site,{...alarm,d:p.d});
      if(p.d>=6)continue;
      for(const [dx,dy] of N4){
        const x=p.x+dx,y=p.y+dy,k=key(x,y);
        if(seen.has(k)||!WALK.has(cellAt(L,x,y)))continue;
        seen.add(k);queue.push({x,y,d:p.d+1});
      }
    }
  }
  return field;
}

export function advancePatrols(L,doc,characters,party,allowContact){
  const turn=doc.patrolTurn=(doc.patrolTurn??0)+1;
  doc.alarms=(doc.alarms??[]).filter(a=>a.until>=turn);
  const field=hearing(L,doc), bands=doc.roam??{};
  const pinned=new Set(), occupied=new Set(), here=key(party.x,party.y);
  for(const c of characters){
    if(c.doing==="dead")continue;
    if(c.encounter?.returning)pinned.add(c.encounter.returning);
    occupied.add(key(c.under.x,c.under.y));
  }
  let arrived=false;
  const entry=entranceReport(L)?.room;
  for(const [site,b] of Object.entries(bands).sort(([a],[b])=>a.localeCompare(b))){
    if(!b.number || pinned.has(site))continue;
    const [x,y]=site.split(",").map(Number), alarm=field.get(site);
    const choices=[];
    for(const [dx,dy] of N4){
      const nx=x+dx,ny=y+dy,k=key(nx,ny);
      if(bands[k]||!WALK.has(cellAt(L,nx,ny))||stairsAt(L,nx,ny))continue;
      const room=roomAt(L,nx,ny);
      if(room && (room===entry || L.stock?.[room.id]?.monster && !doc.cleared?.[room.id]))continue;
      if(occupied.has(k) && !(allowContact && alarm && k===here))continue;
      if(alarm){
        const near=field.get(k);
        if(near?.site!==alarm.site || near.d>=alarm.d)continue;
      }
      choices.push(k);
    }
    if(!choices.length)continue;
    const onward=choices.filter(k=>k!==b.previous);
    const route=onward.length?onward:choices;
    const to=route[turn%route.length];
    delete bands[site];
    bands[to]={...b,previous:site,lastMove:turn};
    if(to===here)arrived=true;
  }
  return arrived;
}
