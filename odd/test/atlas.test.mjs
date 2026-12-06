// atlas.test.mjs — the world-bible atlas (v1.713, 6 Dec 2026)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as atlas from "../atlas.mjs";
import { PLACES } from "../../packages/odd-chainmail-rules/src/westmark.mjs";

const here = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

test("the atlas maps are in the repo", () => {
  for (const f of ["maps/sundermere.webp", "maps/westmark-region.webp", "maps/westmark-region-players.webp"]) assert.ok(existsSync(here(f)), f);
});

test("a player sees the copy without the lair; the referee sees the full map", () => {
  assert.match(atlas.atlasHtml({ tab: "region", ref: false }), /westmark-region-players\.webp/);
  assert.match(atlas.atlasHtml({ tab: "region", ref: true }), /maps\/westmark-region\.webp/);
  assert.match(atlas.atlasHtml({ tab: "world" }), /sundermere\.webp/);
});

test("the pin falls where the regional map draws the place", () => {
  // pixels read off the regional map (1995×1473)
  const drawn = { Langstead: [955, 855], Hartlow: [948, 663], Brantham: [950, 760], Aldburgh: [850, 915] };
  for (const [name, [x, y]] of Object.entries(drawn)) {
    const p = PLACES[name] ?? Object.values(PLACES).find((v) => v.name === name); if (!p) continue;
    const at = atlas.regionPixel(p.q ?? p.hex?.q, p.r ?? p.hex?.r);
    assert.ok(Math.hypot(at.x - x, at.y - y) < 25, `${name}: ${Math.round(at.x)},${Math.round(at.y)} vs ${x},${y}`);
  }
  assert.match(atlas.atlasHtml({ tab: "region", hex: { q: 0, r: 0 }, who: "Ada" }), /class="at-pin"[^>]*>.*Ada/);
  assert.doesNotMatch(atlas.atlasHtml({ tab: "world", hex: { q: 0, r: 0 } }), /at-pin/);
});
