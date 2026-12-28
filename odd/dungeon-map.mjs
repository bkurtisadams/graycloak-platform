// dungeon-map.mjs — a dungeon level's drawing and key, with no page state (pass 16, Nov 2026; the approved mockup).
// combat-grid.html feeds it the level (cells: # rock, . passage, r room, + door, s secret, o one-way) and gets strings back.

export const CELL = 11;
export const DG = { rock: "#3f6f96", floor: "#fbfdfe", grid: "#c9d6df", ink: "#1f2b38", red: "#b3362b", gold: "#b8860b", door: "#7a4a1e", secret: "#6b3fa0", oneway: "#c26a12", sel: "#e0a400" };
const OPEN = new Set([".", "r", "+", "s", "o"]);
const DOOR = { "+": "door", s: "secret", o: "oneway" };
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const roomNo = (id) => String(id).replace(/^R/, "");

/** The box round everything that isn't rock, a square of rock round it. */
export function extentOf(L) {
  let x0 = L.width, y0 = L.height, x1 = 0, y1 = 0;
  L.cells.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== "#") { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  if (x1 < x0) return { x: 0, y: 0, w: L.width * CELL, h: L.height * CELL };
  return { x: (x0 - 1) * CELL, y: (y0 - 1) * CELL, w: (x1 - x0 + 3) * CELL, h: (y1 - y0 + 3) * CELL };
}

/** A door's bar runs across the way through it: open squares east and west mean a passage running east-west, so the bar stands upright. */
function doorBar(L, x, y) {
  const open = (xx, yy) => OPEN.has(L.cells[yy]?.[xx]);
  const ew = open(x - 1, y) || open(x + 1, y), ns = open(x, y - 1) || open(x, y + 1);
  return ew && !ns ? "v" : "h";
}

/** The level as SVG: rock, floor squares, doors, stairs, traps, room numbers (red with a monster), gold dots for treasure, the selected room outlined. */
export function levelSvg(L, { sel = null, id = "dgSvg", over = "" } = {}) {
  const S = CELL, out = [];
  out.push(`<rect x="0" y="0" width="${L.width * S}" height="${L.height * S}" fill="${DG.rock}"/>`);
  const gates=[];
  L.cells.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x]; if (ch === "#") continue;
      out.push(`<rect x="${x * S}" y="${y * S}" width="${S}" height="${S}" fill="${DG.floor}" stroke="${DG.grid}" stroke-width="0.6"/>`);
      const kind = DOOR[ch]; if (!kind) continue;
      gates.push(gate(L.cells,x,y,kind));
      if (kind === "secret") out.push(`<text x="${x * S + S / 2}" y="${y * S + S - 1}" font-size="7" text-anchor="middle" fill="${DG.secret}" font-family="Courier Prime, monospace">S</text>`);
    }
  });
  out.push(...gates);
  for (const st of L.stairs ?? []) {
    const px = st.x * S, py = st.y * S;
    out.push(`<g><title>Stairs ${st.dir === "up" ? "up" : "down a level"}</title>${[0, 1, 2, 3].map((i) => `<line x1="${px + 2}" y1="${py + 2 + i * 2.4}" x2="${px + S - 2}" y2="${py + 2 + i * 2.4}" stroke="${DG.ink}" stroke-width="1"/>`).join("")}</g>`);
  }
  for (const t of L.traps ?? []) {
    const px = t.x * S, py = t.y * S;
    out.push(`<g><title>${escape(`Trap (Table VII, ${t.roll}): ${t.text}`)}</title><path d="M${px + 2.5} ${py + 2.5}L${px + S - 2.5} ${py + S - 2.5}M${px + S - 2.5} ${py + 2.5}L${px + 2.5} ${py + S - 2.5}" stroke="${DG.red}" stroke-width="1.6"/></g>`);
  }
  for (const r of L.rooms ?? []) {
    const s = L.stock?.[r.id] ?? {}, cx = (r.x + r.w / 2) * S, cy = (r.y + r.h / 2) * S;
    out.push(`<text x="${cx}" y="${cy + 3}" font-size="${r.w * r.h > 1 ? 9 : 7.5}" font-weight="700" text-anchor="middle" fill="${s.monster ? DG.red : DG.ink}" font-family="Source Serif 4, Georgia, serif" pointer-events="none">${roomNo(r.id)}</text>`);
    if (s.treasure) out.push(`<circle cx="${cx + (r.w > 1 ? 8 : 4)}" cy="${cy - 4}" r="2.2" fill="${DG.gold}" pointer-events="none"/>`);
  }
  if (sel) { const r = (L.rooms ?? []).find((x) => x.id === sel); if (r) out.push(`<rect x="${r.x * S - 1.5}" y="${r.y * S - 1.5}" width="${r.w * S + 3}" height="${r.h * S + 3}" fill="none" stroke="${DG.sel}" stroke-width="3" pointer-events="none"/>`); }
  const vb = extentOf(L);
  return `<svg id="${id}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escape(L.name ?? "Dungeon level")} map">${out.join("")}${over}<g id="${id}Ghost"></g></svg>`;
}

/* ---------- pass 18: the level as it is explored ---------- */
const runsOf = (has, w, h) => { const out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!has(x, y)) continue; const x0 = x; while (x + 1 < w && has(x + 1, y)) x++; out.push([x0, y, x - x0 + 1]); } return out; };
/** A party's counter: its leader's player's colour, a gold ring when it is the one selected. */
export function countersSvg(parties, { sel = null, colourOf = () => DG.ink } = {}) {
  const S = CELL;
  return parties.map((pt, i) => {
    const same = parties.slice(0, i).filter((o) => o.at.x === pt.at.x && o.at.y === pt.at.y).length, cx = pt.at.x * S + S / 2 + same * 5, cy = pt.at.y * S + S / 2;
    return `<g data-dv-party="${escape(pt.id)}" style="cursor:pointer"><title>${escape(pt.members.map((m) => m.name).join(", "))}</title>${pt.id === sel ? `<circle cx="${cx}" cy="${cy}" r="9" fill="none" stroke="#f5d78a" stroke-width="2"/>` : ""}<circle cx="${cx}" cy="${cy}" r="5.5" fill="${escape(colourOf(pt))}" stroke="#ffffff" stroke-width="1.5"/></g>`;
  }).join("");
}
/**
 * Where each member of a party stands (v1.568.00, approved mockup 25 Nov 2026): the column in marching order, three
 * abreast in a ten-foot passage, the front rank at the head of the party's square and the rest trailing back along the
 * squares it last walked. [{ id, name, x, y }] in the map's units.
 */
export function columnSpots(pt, abreast = pt.abreast ?? 3) {
  const S = CELL, mid = (p) => ({ x: p[0] * S + S / 2, y: p[1] * S + S / 2 }), tr = (pt.trail ?? []).slice().reverse();
  const line = [mid([pt.at.x, pt.at.y])];
  if (tr[0] && tr[0][0] === pt.at.x && tr[0][1] === pt.at.y) for (let i = 1; i < tr.length; i++) { if (Math.abs(tr[i - 1][0] - tr[i][0]) + Math.abs(tr[i - 1][1] - tr[i][1]) !== 1) break; line.push(mid(tr[i])); }
  const unit = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1; return { x: dx / n, y: dy / n }; };
  const ahead = line.length > 1 ? unit(line[1], line[0]) : { x: 1, y: 0 };
  line.unshift({ x: line[0].x + (ahead.x * S) / 3, y: line[0].y + (ahead.y * S) / 3 });
  const along = (d) => {
    for (let i = 1; i < line.length; i++) { const len = Math.hypot(line[i].x - line[i - 1].x, line[i].y - line[i - 1].y); if (d <= len) { const u = unit(line[i - 1], line[i]); return { x: line[i - 1].x + u.x * d, y: line[i - 1].y + u.y * d, u }; } d -= len; }
    const u = unit(line[line.length - 2], line[line.length - 1]), end = line[line.length - 1];
    return { x: end.x + u.x * d, y: end.y + u.y * d, u };
  };
  const ranks = []; pt.members.forEach((m, i) => { (ranks[Math.floor(i / abreast)] ??= []).push(m); });
  // At stairs or after a short walk, compress the sketch onto known trail.
  const available=(line.length-2)*S+2*S/3;
  const stride=Math.min(2*S/3,available/Math.max(1,ranks.length-1));
  return ranks.flatMap((row, r) => { const p = along(r*stride); return row.map((m, j) => { const off = ((j - (row.length - 1) / 2) * S) / 3; return { id: m.id, name: m.name, x: p.x + p.u.y * off, y: p.y - p.u.x * off }; }); });
}
/** The parties as their figures: a small token for each member, his player's colour and his initial; a gold ring marks the chosen party among several. */
export function columnsSvg(parties, { detailed=false, activeId, gates=[], sel = null, colourOfMember = () => DG.ink } = {}) {
  const S = CELL, r = S * 0.14;
  return parties.map((pt) => {
    const ring = pt.id === sel && parties.length > 1 ? `<circle cx="${pt.at.x * S + S / 2}" cy="${pt.at.y * S + S / 2}" r="${S * 0.8}" fill="none" stroke="#f5d78a" stroke-width="0.8"/>` : "";
    const spots=columnSpots(pt);
    const toks = spots.map((t,i)=>{
      const m=pt.members[i], label=escape(t.name??"?"), color=escape(colourOfMember(m));
      if(!detailed) return `<circle cx="${t.x.toFixed(2)}" cy="${t.y.toFixed(2)}" r="${r.toFixed(2)}" fill="${color}" stroke="#ffffff" stroke-width="0.4"/><text x="${t.x.toFixed(2)}" y="${(t.y + 0.72).toFixed(2)}" text-anchor="middle" font-size="2.1" font-weight="700" fill="#ffffff" font-family="var(--type)" pointer-events="none">${escape(String(t.name ?? "?").slice(0,1))}</text>`;
      const shape=m.cls==="cleric"?"M-.21 -1H.21V-.36H.85V.06H.21V1H-.21V.06H-.85V-.36H-.21Z":
        m.cls==="magic-user"?"M0 -1.2L.3 -.3L1.1 0L.3 .3L0 1.2L-.3 .3L-1.1 0L-.3 -.3Z":
        "M-1 .66V-.22Q-1 -1 0 -1.1Q1 -1 1 -.22V.66L.4 1V.08L.8 -.17L.15 -.06V1.12H-.15V-.06L-.8 -.17L-.4 .08V1Z";
      return `<g transform="translate(${t.x} ${t.y})"><title>${label}</title><circle r="1.64" fill="${color}" stroke="${m.id===activeId?"#ffb634":"#fffaf0"}" stroke-width=".28"/>
        <path fill="#fffaf0" d="${shape}"/>${m.hp>0 && m.hp<m.maxHp?'<path d="M-1.15 1.17Q0 2.23 1.15 1.17" stroke="#c34c32" stroke-width=".32" fill="none"/>':""}</g>`;
    }).join("");
    const labels=detailed?spots.map((t,i)=>{
      // Place tags outside each rank. Suppress crowded labels at bends.
      const vertical=spots.some(q=>q!==t && Math.abs(t.x-q.x)<1 && Math.abs(t.y-q.y)<5);
      // Keep the threshold clickable, including when the party faces it.
      const fits=([dx,dy])=>!spots.some(q=>q!==t && Math.abs(q.x-t.x-dx)<3.2 && Math.abs(q.y-t.y-dy)<2.3)
        && !gates.some(g=>Math.abs(g.x*CELL-t.x-dx)<(g.vertical?3.65:7) && Math.abs(g.y*CELL-t.y-dy)<(g.vertical?6:2.1));
      const offset=(vertical?[[4.6,0],[-4.6,0]]:[[0,2.7],[0,-2.7]]).find(fits);
      if(!offset)return "";
      const [dx,dy]=offset;
      const name=t.name??"?", short=name.length>6?name.slice(0,5)+"…":name;
      const width=vertical?5:3.5;
      return `<g class="od-tag" pointer-events="none" transform="translate(${t.x+dx} ${t.y+dy})"><rect x="${-width/2}" y="-.88" width="${width}" height="1.76" rx=".28" fill="#192e40"/><text text-anchor="middle" y=".41" font-size="1.22" font-family="system-ui" font-weight="600" fill="white" ${short.length>3?`textLength="${width-.25}" lengthAdjust="spacingAndGlyphs"`:""}>${escape(short)}</text></g>`;
    }).join(""):"";
    return `<g data-dv-party="${escape(pt.id)}" style="cursor:pointer"><title>${escape(pt.members.map((m) => m.name).join(", "))}</title>${ring}${toks}${labels}</g>`;
  }).join("");
}
/** For the referee's map: the squares the players have seen, tinted, and the parties below. */
export function exploredOver(V, opts = {}) {
  const S = CELL, seen = V.seen ?? [];
  const tint = runsOf((x, y) => seen[y]?.[x] === "1", V.width, V.height).map(([x, y, n]) => `<rect x="${x * S}" y="${y * S}" width="${n * S}" height="${S}" fill="#f5d78a" fill-opacity="0.4" pointer-events="none"/>`).join("");
  return `<g id="dgSeen">${tint}</g>${countersSvg(V.parties ?? [], opts)}`;
}
/** The box round what the players have seen, a few squares of dark round it. */
export function seenExtent(V, pad = 4) {
  let x0 = V.width, y0 = V.height, x1 = -1, y1 = -1;
  V.cells.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== " " && row[x] !== "#") { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  if (x1 < 0) return { x: 0, y: 0, w: V.width * CELL, h: V.height * CELL };
  return { x: (x0 - pad) * CELL, y: (y0 - pad) * CELL, w: (x1 - x0 + 1 + pad * 2) * CELL, h: (y1 - y0 + 1 + pad * 2) * CELL };
}
// A stored door cell remains the action target. Draw its threshold at the
// known approach, preferring a passage over a room. Never inspect masked cells.
export function threshold(cells,x,y) {
  const sides=[[-1,0],[1,0],[0,-1],[0,1]];
  const axis=doorBar({cells},x,y)==="v"?0:1;
  const candidates=sides.filter(d=>d[axis] && OPEN.has(cells[y+d[1]]?.[x+d[0]]));
  const [dx,dy]=candidates.find(([u,v])=>cells[y+v]?.[x+u]===".") ?? candidates[0] ?? sides[axis*2];
  return {x:x+.5+dx/2,y:y+.5+dy/2,vertical:!!dx};
}
function gate(cells,x,y,kind,open=false) {
  const edge=threshold(cells,x,y);
  return `<g data-gate="${x},${y}" transform="translate(${edge.x*CELL} ${edge.y*CELL}) rotate(${edge.vertical?90:0})" style="cursor:pointer">
    <title>${open?"Open doorway":kind==="door"?"Door":kind==="secret"?"Secret door":"One-way door"}</title>
    <rect x="-5.5" y="-1.55" width="11" height="3.1" fill="transparent"/>
    <g transform="${open?"translate(-5 0) rotate(90) scale(.48 1) translate(5 0)":"translate(0 0)"}">
    <rect x="-5.4" y="-.83" width="10.8" height="1.66" fill="${kind==="door"?"#ad642d":DG[kind]}" stroke="#452e24" stroke-width=".38"/>
    <path d="M-4 -1V1M4 -1V1" stroke="#253140" stroke-width=".65"/><circle cx="2.6" cy="0" r=".32" fill="#ffe28d"/></g></g>`;
}
/** The players' map (approved mockup, Nov 2026): the seen squares on plain black, the squares still in reach lit, the parties' counters. */
export function delveSvg(V, { detailed=false,activeId,reach = [], sel = null, colourOfMember, id = "dvSvg" } = {}) {
  const S=CELL, out=mapFloor(V,id,detailed);
  for (const c of reach) out.push(`<rect x="${c.x * S}" y="${c.y * S}" width="${S}" height="${S}" fill="#f5d78a" fill-opacity="${detailed ? .39 : .55}"/>`);
  const gates=[];
  const occupied=new Set((V.parties??[]).filter(pt=>pt.onDoor).map(pt=>pt.at.x+","+pt.at.y));
  const L = { cells: V.cells.map((r) => r.replace(/ /g, "#")) };
  V.cells.forEach((row,y)=>{for(let x=0;x<row.length;x++) {
    const kind=DOOR[row[x]];
    if(kind) { gates.push(threshold(L.cells,x,y));out.push(gate(L.cells,x,y,kind,occupied.has(x+","+y))); }
  }});
  for (const st of V.stairs ?? []) out.push(`<g><title>Stairs ${st.dir === "up" ? "up" : "down a level"}</title>${[0, 1, 2, 3].map((i) => `<line x1="${st.x * S + 2}" y1="${st.y * S + 2 + i * 2.4}" x2="${st.x * S + S - 2}" y2="${st.y * S + 2 + i * 2.4}" stroke="${DG.ink}" stroke-width="1"/>`).join("")}</g>`);
  for (const t of V.sprung ?? []) out.push(`<g><title>${escape(`A trap, sprung: ${t.text}`)}</title><path d="M${t.x * S + 2.5} ${t.y * S + 2.5}L${t.x * S + S - 2.5} ${t.y * S + S - 2.5}M${t.x * S + S - 2.5} ${t.y * S + 2.5}L${t.x * S + 2.5} ${t.y * S + S - 2.5}" stroke="${DG.red}" stroke-width="1.6"/></g>`);
  out.push(columnsSvg(V.parties ?? [], { sel, colourOfMember, detailed, activeId, gates }));
  const vb = seenExtent(V);
  return `<svg id="${id}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escape(V.name ?? "The level")}: the players' map">${out.join("")}</svg>`;
}

/** The key in the corner of the stage. */
export function legendHtml() {
  const bar = (c) => `<i style="display:inline-block;width:12px;height:3px;background:${c};vertical-align:middle;margin-right:4px"></i>`;
  return `<div class="dg-legend"><span>${bar(DG.door)}door</span><span>${bar(DG.secret)}secret door</span><span>${bar(DG.oneway)}one-way door</span><span><b style="color:${DG.red};margin-right:4px">\u2715</b>trap</span><span><b style="color:${DG.red};margin-right:4px">7</b>monster</span><span><i style="display:inline-block;width:6px;height:6px;border-radius:3px;background:${DG.gold};vertical-align:middle;margin-right:4px"></i>treasure</span><span>\u2630 stairs</span><span></span></div>`;
}

/** What's in a treasure, in a few words. */
export function treasureText(t) {
  if (!t) return "";
  const parts = [];
  if (t.sp) parts.push(`${t.sp} sp`);
  if (t.gp) parts.push(`${t.gp} gp`);
  if (t.gems?.length) parts.push(`${t.gems.length} gem${t.gems.length === 1 ? "" : "s"}`);
  if (t.jewelry?.length) parts.push(`${t.jewelry.length} jewellery`);
  for (const m of t.magic ?? []) parts.push(m.name ?? "a magic item");
  return parts.join(", ");
}
export const sizeText = (r) => `${r.kind} ${r.w * 10}\u2032\u00d7${r.h * 10}\u2032`;
const within = (r, p) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;

/** The Level key's counts line. */
export function countsText(L) {
  const st = Object.values(L.stock ?? {});
  return `${L.rooms.length} rooms \u00b7 ${st.filter((s) => s.monster).length} monsters \u00b7 ${st.filter((s) => s.treasure).length} treasures \u00b7 ${(L.traps ?? []).length} traps`;
}
/** The Level key: a row per room with its size and what's in it. */
export function keyRowsHtml(L, sel = null) {
  return L.rooms.map((r) => {
    const s = L.stock?.[r.id] ?? {}, bits = [];
    if (r.start || (L.stairs ?? []).some((st) => st.dir === "up" && within(r, st))) bits.push("stairs up");
    if ((L.stairs ?? []).some((st) => st.dir === "down" && within(r, st))) bits.push("stairs down");
    if (s.monster) bits.push(`<b class="dg-mon">${escape(s.monster.name)}</b>`);
    if (s.treasure) bits.push(`<span class="dg-tre">${escape(treasureText(s.treasure))}</span>`);
    if (L.notes?.[r.id]) bits.push(`<i class="dg-note" title="${escape(L.notes[r.id])}">note</i>`);
    if (!bits.length) bits.push(`<span class="dg-empty">empty</span>`);
    return `<button type="button" class="dg-krow${r.id === sel ? " on" : ""}" data-dg-room="${escape(r.id)}"><b${s.monster ? ' class="dg-mon"' : ""}>${roomNo(r.id)}</b><span><span class="dg-size">${sizeText(r)}</span> \u00b7 ${bits.join(" \u00b7 ")}</span></button>`;
  }).join("");
}

/** The square under a pointer, from the SVG's own viewBox. */
export function cellAt(svg, ev) {
  const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
  const sx = vb.width / r.width, sy = vb.height / r.height, s = Math.max(sx, sy);
  const ox = (r.width * s - vb.width) / 2, oy = (r.height * s - vb.height) / 2; // preserveAspectRatio: xMidYMid meet
  const x = vb.x + (ev.clientX - r.left) * s - ox, y = vb.y + (ev.clientY - r.top) * s - oy;
  const gate=ev.target?.closest?.("[data-gate]")?.dataset.gate;
  const [cx,cy]=gate?gate.split(",").map(Number):[Math.floor(x/CELL),Math.floor(y/CELL)];
  return {x:cx,y:cy,px:x,py:y};
}

function mapFloor(V,id,detailed) {
  const S = CELL, at = (x, y) => V.cells[y]?.[x] ?? " ", floor = (x, y) => { const c = at(x, y); return c !== " " && c !== "#"; };
  // each ten-foot square is nine (3 1/3 feet a cell, the fight's own grid), drawn faintly under the squares' lines
  const out = [`<defs><pattern id="${id}Grid" width="${S}" height="${S}" patternUnits="userSpaceOnUse"><path d="M${S} 0H0V${S}" fill="none" stroke="#9fb3c2" stroke-width="0.5"/></pattern><pattern id="${id}Sub" width="${S / 3}" height="${S / 3}" patternUnits="userSpaceOnUse"><path d="M${S / 3} 0H0V${S / 3}" fill="none" stroke="#e3eaef" stroke-width="0.25"/></pattern></defs>`];
  for (const [x, y, n] of runsOf(floor, V.width, V.height)) out.push(`<rect x="${x * S}" y="${y * S}" width="${n * S}" height="${S}" fill="${detailed?"#ebe7db":DG.floor}"/><rect x="${x * S}" y="${y * S}" width="${n * S}" height="${S}" fill="url(#${id}Sub)"/><rect x="${x * S}" y="${y * S}" width="${n * S}" height="${S}" fill="url(#${id}Grid)"/>`);
  if(detailed) {
    out.push(`<defs><pattern id="${id}Hatch" patternUnits="userSpaceOnUse" width="1.8" height="1.8"><path d="M0 1.8L1.8 0" stroke="#56606a" stroke-width=".14"/></pattern></defs>`);
    const edges=[];
    V.cells.forEach((row,y)=>{for(let x=0;x<row.length;x++) if(floor(x,y)) {
      for(const [u,v,deg] of [[0,-1,0],[1,0,90],[0,1,180],[-1,0,270]]) {
        if(floor(x+u,y+v)) continue;
        const X=(x+.5+u/2)*S,Y=(y+.5+v/2)*S;
        out.push(`<rect x="${X+(u===0?-5.5:u<0?-4:0)}" y="${Y+(v===0?-5.5:v<0?-4:0)}" width="${u?4:S}" height="${v?4:S}" fill="url(#${id}Hatch)"/>`);
        edges.push(`<path transform="translate(${X} ${Y}) rotate(${deg})" d="M-5.5 -.8H5.5V.7H-5.5Z M-1.82 -.8V.7M1.82 -.8V.7" fill="#a29e91" stroke="#263341" stroke-width=".27"/>`);
      }
    }});
    out.push(edges.join(""));
  }
  return out;
}

// Use the same masked squares and stonework as exploration, at three cells per square.
export function combatFloor(terrain,px) {
  const cells=terrain.rows, scale=3*px/CELL;
  const out=mapFloor({cells,width:cells[0].length,height:cells.length},"combat",true);
  for(const s of terrain.stairs)
    for(let i=0;i<4;i++) out.push(`<path d="M${s.x*CELL/3+2} ${s.y*CELL/3+2+i*2.3}h7" stroke="#344457"/>`);
  return `<g transform="scale(${scale})" pointer-events="none">${out.join("")}</g>`;
}
export function combatDoors(terrain,px) {
  return terrain.doors.map(d=>{
    const x=d.x/3,y=d.y/3;
    const hit="all";
    return `<g data-combat-door="${d.x},${d.y}" transform="scale(${3*px/CELL})" pointer-events="${hit}">
      ${d.open?"":`<rect x="${x*CELL}" y="${y*CELL}" width="11" height="11" fill="#6b4425" opacity=".16"/>`}
      ${gate(terrain.rows,x,y,DOOR[d.kind],d.open)}
      ${d.spiked?`<path d="M${x*CELL+4} ${y*CELL+4}l3 3m-3 0l3 -3" stroke="#97301e" stroke-width=".65"/>`:""}</g>`;
  }).join("");
}
