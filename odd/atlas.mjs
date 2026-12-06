// atlas.mjs — the world-bible maps as a view-only atlas (v1.713, 6 Dec 2026). No page state: combat-grid.html
// passes in who is looking and where the played party stands, and gets markup back.
//
// Kurt (6 Dec 2026): bring the Sundermere and Westmark maps into the game as an atlas, not as the play map.
// The hex map stays the map that is played on; these two are the picture of the world around it.
//   World  — Sundermere, the whole world after the Drowning (maps/sundermere.webp, 2000×1000).
//   Region — the Westmark and her neighbours (maps/westmark-region.webp, 1995×1473), with a pin
//            on the hex the played party stands on.
// Players get maps/westmark-region-players.webp: the same map with Sceatha's lair painted out,
// because the lair is a hidden place in the game until a rumour or a visit shows it.

const MAPS = {
  world: { src: "maps/sundermere.webp", w: 2000, h: 1000, title: "Sundermere", sub: "The whole world after the Drowning. The Westmark is the red mark on the west coast of the Eald." },
  region: { src: "maps/westmark-region.webp", players: "maps/westmark-region-players.webp", w: 1995, h: 1473, title: "The Westmark and her neighbours", sub: "As the King's surveyors know it. One hex of the play map is about five miles." },
};

/**
 * Where a hex (axial q,r with Langstead at 0,0) falls on the regional map, in image pixels.
 * A least-squares fit on ten places drawn on both maps (Hartlow, Brantham, Eastcote, Aldburgh,
 * Fossmouth, Haywick, Stanmere Abbey, Sceatha's lair, Kingwold, Hollin); most land within 20 px.
 */
export const regionPixel = (q, r) => ({ x: 940.5 + 18.52 * q - 2.38 * r, y: 854.5 + 12.22 * q + 24.21 * r });

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/**
 * The atlas dialog.
 * @param {{tab?: "world"|"region", ref?: boolean, hex?: {q:number,r:number}|null, who?: string, zoom?: boolean}} o
 */
export function atlasHtml({ tab = "region", ref = false, hex = null, who = "", zoom = false } = {}) {
  const m = MAPS[tab] ?? MAPS.region, src = tab === "region" && !ref ? m.players : m.src;
  let pin = "";
  if (tab === "region" && hex) {
    const { x, y } = regionPixel(hex.q, hex.r);
    if (x >= 0 && y >= 0 && x <= m.w && y <= m.h) pin = `<span class="at-pin" style="left:${(100 * x / m.w).toFixed(2)}%;top:${(100 * y / m.h).toFixed(2)}%" title="${esc(who || "Your party")} is here"><i></i><b>${esc(who || "You are here")}</b></span>`;
  }
  const tabBtn = (k, label) => `<button type="button" data-atlas-tab="${k}" aria-pressed="${k === tab}">${label}</button>`;
  return `<div class="at-veil" id="atlasVeil"><div class="at-box" role="dialog" aria-modal="true" aria-labelledby="atTitle">
<div class="at-head"><div><h2 id="atTitle">${esc(m.title)}</h2><p>${esc(m.sub)}</p></div><div class="at-tabs">${tabBtn("world", "World")}${tabBtn("region", "Region")}</div><button type="button" class="at-x" data-atlas-close aria-label="Close the atlas">✕</button></div>
<div class="at-scroll${zoom ? " zoomed" : ""}" id="atScroll"><div class="at-img" style="aspect-ratio:${m.w}/${m.h};--at-wh:${(m.w / m.h).toFixed(4)};--at-w:${m.w}px"><img src="${src}" alt="${esc(m.title)}" draggable="false">${pin}</div></div>
<div class="at-foot">${zoom ? "Click the map to see it whole. Drag or scroll to look around." : "Click the map to look closer."}${tab === "region" && ref ? " · Referee's copy: shows Sceatha's lair." : ""}</div>
</div></div>`;
}

export const ATLAS_CSS = `
.at-veil { position: fixed; inset: 0; background: rgba(20,28,36,.55); z-index: 60; display: flex; align-items: center; justify-content: center; padding: 18px; }
.at-box { background: var(--card, #fbfdfe); border: 1px solid #9fb2c0; border-radius: 6px; box-shadow: 0 10px 40px rgba(0,0,0,.35); width: min(1200px, 100%); max-height: 100%; display: flex; flex-direction: column; }
.at-head { display: flex; align-items: flex-start; gap: 14px; padding: 10px 14px 8px; border-bottom: 1px solid #d5dfe6; }
.at-head > div:first-child { flex: 1; min-width: 0; }
.at-head h2 { margin: 0; font-family: var(--type, Georgia, serif); font-size: 1.15rem; }
.at-head p { margin: 2px 0 0; font-size: .82rem; color: #4b5a66; }
.at-tabs { display: flex; gap: 4px; }
.at-tabs button, .at-x { font: inherit; font-size: .85rem; border: 1px solid #9fb2c0; background: #fff; border-radius: 4px; padding: 3px 12px; cursor: pointer; }
.at-box .at-tabs button[aria-pressed="true"] { background: #1f2b38 !important; color: #fff !important; border-color: #1f2b38 !important; }
.at-x { padding: 3px 9px; }
.at-scroll { overflow: auto; flex: 1; min-height: 0; cursor: zoom-in; background: #d8d2c0; }
.at-scroll.zoomed { cursor: grab; }
.at-scroll.zoomed.dragging { cursor: grabbing; }
.at-img { position: relative; margin: 0 auto; }
.at-scroll:not(.zoomed) .at-img { width: min(100%, calc((100dvh - 150px) * var(--at-wh))); }
.at-scroll.zoomed .at-img { width: var(--at-w); }
.at-img img { display: block; width: 100%; height: auto; user-select: none; -webkit-user-drag: none; }
.at-pin { position: absolute; transform: translate(-50%, -50%); pointer-events: auto; }
.at-pin i { display: block; width: 16px; height: 16px; border-radius: 50%; background: #c8321f; border: 3px solid #fff; box-shadow: 0 0 0 2px #c8321f, 0 2px 6px rgba(0,0,0,.4); animation: at-pulse 1.8s ease-in-out infinite; }
.at-pin b { position: absolute; left: 50%; top: 22px; transform: translateX(-50%); white-space: nowrap; font: 600 .78rem var(--type, Georgia, serif); color: #fff; background: #c8321f; padding: 1px 7px; border-radius: 999px; }
@keyframes at-pulse { 50% { box-shadow: 0 0 0 6px rgba(200,50,31,.25), 0 2px 6px rgba(0,0,0,.4); } }
.at-foot { padding: 6px 14px; font-size: .78rem; color: #4b5a66; border-top: 1px solid #d5dfe6; }
`;

/** Wire the dialog: tabs, close (button, veil, Escape), click to zoom, drag to pan. `rerender(patch)` redraws with new options. */
export function bindAtlas(root, { onClose, rerender }) {
  const veil = root.querySelector("#atlasVeil"); if (!veil) return;
  veil.addEventListener("click", (ev) => { if (ev.target === veil || ev.target.closest("[data-atlas-close]")) onClose(); });
  veil.querySelectorAll("[data-atlas-tab]").forEach((b) => b.addEventListener("click", () => rerender({ tab: b.dataset.atlasTab, zoom: false })));
  const sc = veil.querySelector("#atScroll"), img = veil.querySelector(".at-img");
  if (!sc) return;
  let down = null, moved = false;
  sc.addEventListener("pointerdown", (ev) => { if (ev.button !== 0) return; down = { x: ev.clientX, y: ev.clientY, l: sc.scrollLeft, t: sc.scrollTop }; moved = false; });
  sc.addEventListener("pointermove", (ev) => {
    if (!down || !sc.classList.contains("zoomed")) return;
    const dx = ev.clientX - down.x, dy = ev.clientY - down.y;
    if (!moved && Math.hypot(dx, dy) > 4) { moved = true; sc.classList.add("dragging"); sc.setPointerCapture?.(ev.pointerId); }
    if (moved) { sc.scrollLeft = down.l - dx; sc.scrollTop = down.t - dy; }
  });
  sc.addEventListener("pointerup", (ev) => {
    sc.classList.remove("dragging");
    if (down && !moved) {
      const zoomed = sc.classList.contains("zoomed"), r = img.getBoundingClientRect();
      const fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
      rerender({ zoom: !zoomed, focus: zoomed ? null : { fx, fy } });
    }
    down = null;
  });
}

/** After a zoom-in redraw, scroll so the clicked point (or the pin) sits in the middle. */
export function focusAtlas(root, focus) {
  const sc = root.querySelector("#atScroll"), img = root.querySelector(".at-img"); if (!sc || !img || !sc.classList.contains("zoomed")) return;
  let f = focus;
  if (!f) { const pin = img.querySelector(".at-pin"); if (pin) f = { fx: parseFloat(pin.style.left) / 100, fy: parseFloat(pin.style.top) / 100 }; }
  if (!f) return;
  sc.scrollLeft = f.fx * img.offsetWidth - sc.clientWidth / 2;
  sc.scrollTop = f.fy * img.offsetHeight - sc.clientHeight / 2;
}
