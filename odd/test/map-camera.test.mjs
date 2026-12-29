import test from "node:test";
import assert from "node:assert/strict";
import { frame, mapPoint, fitBounds, anchored, bounded, middle, fingers } from "../map-camera.mjs";
const r = { width: 400, height: 600, left: 10, top: 50 };
const area = { x: -100, y: -50, w: 800, h: 400 };
test("map coordinates account for letterboxing and element offset", () => {
  assert.deepEqual(mapPoint(area, r, 210, 350), middle(area));
  assert.deepEqual(mapPoint(area, r, 10, 250), { x: -100, y: -50 });
});
test("portrait and landscape fit the entire mapped area", () => {
  for (const screen of [r, { ...r, width: 1200, height: 240 }]) {
    const fit = fitBounds(area, screen);
    assert.deepEqual(middle(fit), middle(area));
    assert.ok(fit.w >= area.w && fit.h >= area.h);
    assert.equal(fit.w / fit.h, screen.width / screen.height);
  }
});
test("pinch preserves the world point under a moving midpoint", () => {
  const start = fingers({ x: 30, y: 250 }, { x: 130, y: 250 });
  const end = fingers({ x: 40, y: 300 }, { x: 240, y: 300 });
  const fit = fitBounds(area, r);
  const point = mapPoint(fit, r, start.x, start.y);
  const zoom = anchored(point, (fit.w * start.d) / end.d, r, end.x, end.y);
  assert.deepEqual(mapPoint(zoom, r, end.x, end.y), point);
  assert.equal(zoom.w, 400);
  assert.equal(fingers(start, start).d, 1);
});
test("panning cannot lose the map and edges can be centered", () => {
  const box = bounded(frame({ x: -900, y: 600 }, 200, r), area);
  assert.deepEqual(middle(box), { x: -100, y: 350 });
  assert.deepEqual(bounded(box, area), box);
});

test("G11 follow mode preserves vertical context and relative zoom after rotation", async()=>{
  const {followWidth}=await import("../map-camera.mjs");
  const wide={width:800,height:200};
  assert.equal(followWidth(320,r,220),320);
  const box=frame({x:20,y:30},followWidth(320,wide,220),wide);
  assert.equal(box.h,220);
  assert.equal(followWidth(320,wide,220,.8),704);
  assert.equal(followWidth(320,r,220,.8),256);
});
