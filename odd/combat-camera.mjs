// A camera owns its view transform. The table decides when to focus, pan or zoom.
// The minimap rectangle is replaced when figures are drawn, so resolve it on demand.
export function createCombatCamera({map,wrap,miniView=()=>null,columns:W,rows:H,cellSize:PX}) {
  const BASE = 28 / PX; // screen px per world unit at zoom 1 (28px per 3⅓' cell)
  const cam = { x: W * PX / 2, y: H * PX / 2, z: 1 };
  const ZMIN = 0.3, ZMAX = 2.5;
  function viewSize() { const w = wrap.clientWidth || 800, h = map.clientHeight || 500; return { vw: w / (BASE * cam.z), vh: h / (BASE * cam.z) }; }
  function applyView() {
    const { vw, vh } = viewSize();
    cam.x = Math.min(Math.max(cam.x, Math.min(vw / 2, W * PX / 2)), Math.max(W * PX - vw / 2, W * PX / 2));
    cam.y = Math.min(Math.max(cam.y, Math.min(vh / 2, H * PX / 2)), Math.max(H * PX - vh / 2, H * PX / 2));
    map.setAttribute("viewBox", `${cam.x - vw / 2} ${cam.y - vh / 2} ${vw} ${vh}`);
    map.classList.toggle("far", cam.z < 0.9); // name labels only when they can be read
    const r = miniView(); if (r) { r.setAttribute("x", cam.x - vw / 2); r.setAttribute("y", cam.y - vh / 2); r.setAttribute("width", vw); r.setAttribute("height", vh); }
  }
  function worldAt(clientX, clientY) {
    const b = map.getBoundingClientRect(); const { vw, vh } = viewSize();
    return { x: cam.x - vw / 2 + (clientX - b.left) / (BASE * cam.z), y: cam.y - vh / 2 + (clientY - b.top) / (BASE * cam.z) };
  }
  function zoomAt(factor, clientX, clientY) {
    const before = clientX != null ? worldAt(clientX, clientY) : { x: cam.x, y: cam.y };
    cam.z = Math.min(ZMAX, Math.max(ZMIN, cam.z * factor));
    if (clientX != null) { const after = worldAt(clientX, clientY); cam.x += before.x - after.x; cam.y += before.y - after.y; }
    applyView();
  }
  function fitBox(x0, y0, x1, y1, maxZ = 1.0) {
    const w = wrap.clientWidth || 800, h = map.clientHeight || 500;
    const bw = Math.max(x1 - x0, PX * 6), bh = Math.max(y1 - y0, PX * 6);
    cam.z = Math.min(maxZ, Math.max(ZMIN, Math.min(w / (bw * BASE), h / (bh * BASE)) * 0.9));
    cam.x = (x0 + x1) / 2; cam.y = (y0 + y1) / 2; applyView();
  }
  const fitAll = () => fitBox(0, 0, W * PX, H * PX, 3);
  function boxOf(group) {
    const xs = group.map((f) => f.x), ys = group.map((f) => f.y);
    return [Math.min(...xs) * PX - PX * 2, Math.min(...ys) * PX - PX * 2, (Math.max(...xs) + 1) * PX + PX * 2, (Math.max(...ys) + 1) * PX + PX * 2];
  }
  return {cam, BASE, ZMIN, ZMAX, viewSize, applyView, worldAt, zoomAt, fitBox, fitAll, boxOf};
}

export function clusters(figs) {
  const left = figs.slice(), out = [];
  while (left.length) {
    const group = [left.pop()];
    for (let i = 0; i < group.length; i++) for (let j = left.length - 1; j >= 0; j--) if (Math.max(Math.abs(left[j].x - group[i].x), Math.abs(left[j].y - group[i].y)) <= 9) group.push(...left.splice(j, 1));
    out.push(group);
  }
  return out.sort((a, b) => b.length - a.length);
}
