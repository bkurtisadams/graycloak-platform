// SVG coordinates use xMidYMid meet, including any margins after a resize.
export function mapPoint(b, r, x, y) {
  const k = Math.max(b.w / r.width, b.h / r.height);
  return {
    x: b.x + b.w / 2 + (x - r.left - r.width / 2) * k,
    y: b.y + b.h / 2 + (y - r.top - r.height / 2) * k,
  };
}
export function frame(center, w, r) {
  const h = (w * r.height) / r.width;
  return { x: center.x - w / 2, y: center.y - h / 2, w, h };
}
export const middle = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export function fitBounds(b, r) {
  return frame(middle(b), Math.max(b.w, (b.h * r.width) / r.height), r);
}
export function anchored(point, w, r, x, y) {
  const scale = w / r.width;
  return frame(
    { x: point.x - (x - r.left - r.width / 2) * scale, y: point.y - (y - r.top - r.height / 2) * scale },
    w,
    r,
  );
}
export function bounded(b, area) {
  // Allow edge hexes to be centered, but never lose the whole map.
  const c = middle(b);
  return {
    ...b,
    x: Math.max(area.x, Math.min(area.x + area.w, c.x)) - b.w / 2,
    y: Math.max(area.y, Math.min(area.y + area.h, c.y)) - b.h / 2,
  };
}
export function fingers(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
}

// Keep a minimum vertical neighbourhood in short panes. Retain the user's
// zoom relative to the default framing as the viewport changes shape.
export function followWidth(home, rect, vertical, zoom=1) {
  return Math.max(home, vertical * rect.width / Math.max(1,rect.height)) * zoom;
}

export function bindCamera({
  svg,
  ui,
  area,
  party,
  home,
  vertical=0,
  min,
  max,
  buttons,
  apply,
  clear,
  tokenDrag,
  painting,
}) {
  ui.boardResize?.disconnect();
  const rect = () => svg.getBoundingClientRect();
  const limit = (w) => Math.max(min, Math.min(Math.max(max, fitBounds(area, rect()).w), w));
  const points = new Map();
  let gesture,
    moved = false;
  svg.style.touchAction = "none";
  svg.setAttribute("tabindex", "0");
  svg.setAttribute(
    "aria-label",
    "Map. Arrow keys pan, plus and minus zoom, Home centers the party, F fits the map.",
  );
  const draw = (box, mode = "manual") => {
    ui.cameraMode = mode;
    ui.vb = bounded(box, area);
    buttons.party?.setAttribute("aria-pressed", String(mode === "follow"));
    buttons.fit?.setAttribute("aria-pressed", String(mode === "fit"));
    apply();
  };
  const natural = () => limit(followWidth(home(),rect(),vertical));
  const refresh = () => {
    if (!svg.isConnected || !rect().width || !rect().height) return;
    if ((ui.vb && ui.cameraMode === "fit") || (!ui.vb && !party)) return draw(fitBounds(area, rect()), "fit");
    const follow = party && (!ui.vb || ui.cameraMode === "follow");
    if (!ui.vb) ui.followZoom=1;
    const width=follow ? natural()*(ui.followZoom ?? 1) : ui.vb.w;
    draw(
      frame(follow ? party : middle(ui.vb), limit(width), rect()),
      follow ? "follow" : "manual",
    );
  };
  function zoom(factor, x, y) {
    const b = ui.vb,
      r = rect(),
      w = limit(b.w * factor);
    clear();
    if (x == null && ui.cameraMode==="follow") ui.followZoom=w/natural();
    if (x == null) draw(frame(middle(b), w, r), ui.cameraMode === "follow" ? "follow" : "manual");
    else draw(anchored(mapPoint(b, r, x, y), w, r, x, y));
  }
  function action(name) {
    clear();
    if (name === "fit") draw(fitBounds(area, rect()), "fit");
    if (name === "party" && party) { ui.followZoom=1; draw(frame(party, natural(), rect()), "follow"); }
    if (name === "in" || name === "out") zoom(name === "in" ? 0.8 : 1.25);
  }
  for (const [name, button] of Object.entries(buttons)) {
    if (!button) continue;
    button.onclick = () => action(name);
    if (name === "party") {
      button.disabled = !party;
      button.title = "Center and follow the party until you pan or fit the map";
    }
  }
  svg.addEventListener("keydown", (e) => {
    if (e.target !== svg || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key.toLowerCase(),
      op = { home: "party", f: "fit", "+": "in", "=": "in", "-": "out" }[key];
    const b = ui.vb;
    if (op) action(op);
    else if (["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      clear();
      draw({
        ...b,
        x: b.x + b.w * 0.2 * ((key === "arrowright") - (key === "arrowleft")),
        y: b.y + b.h * 0.2 * ((key === "arrowdown") - (key === "arrowup")),
      });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });
  svg.onwheel = (e) => {
    e.preventDefault();
    e.stopPropagation();
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY);
  };
  svg.oncontextmenu = (e) => e.preventDefault();
  const pointer = (e) => ({ x: e.clientX, y: e.clientY });
  svg.addEventListener(
    "pointerdown",
    (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      if (e.button === 0 && painting?.()) return;
      points.set(e.pointerId, pointer(e));
      if (points.size === 1) {
        moved = false;
        gesture =
          e.button === 0 && tokenDrag && e.target.closest(".w-pt") ? null : { ...pointer(e), box: ui.vb };
      } else if (points.size === 2) {
        tokenDrag?.();
        const pair = fingers(...points.values());
        gesture = { ...pair, box: ui.vb, anchor: mapPoint(ui.vb, rect(), pair.x, pair.y) };
        moved = true;
        clear();
        for (const id of points.keys()) svg.setPointerCapture(id);
      }
      if (moved) e.stopPropagation();
    },
    true,
  );
  svg.addEventListener(
    "pointermove",
    (e) => {
      if (!points.has(e.pointerId)) return;
      points.set(e.pointerId, pointer(e));
      if (!gesture) return;
      const b = gesture.box,
        r = rect();
      if (gesture.anchor) {
        if (points.size !== 2) return;
        const p = fingers(...points.values());
        draw(anchored(gesture.anchor, limit((b.w * gesture.d) / p.d), r, p.x, p.y));
      } else {
        const dx = e.clientX - gesture.x,
          dy = e.clientY - gesture.y;
        if (!moved && Math.hypot(dx, dy) < 6) return;
        if (!moved) {
          svg.setPointerCapture(e.pointerId);
          clear();
          moved = true;
        }
        draw({ ...b, x: b.x - (dx * b.w) / r.width, y: b.y - (dy * b.h) / r.height });
      }
      e.stopImmediatePropagation();
    },
    true,
  );
  const end = (e) => {
    if (e.type === "lostpointercapture" && e.target !== svg) return;
    points.delete(e.pointerId);
    if (!points.size) gesture = null;
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    svg.addEventListener(type, end, true);
  svg.addEventListener(
    "click",
    (e) => {
      if (moved && e.detail) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  refresh();
  ui.boardResize = new ResizeObserver((_, obs) => (svg.isConnected ? refresh() : obs.disconnect()));
  ui.boardResize.observe(svg);
}
