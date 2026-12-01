# Gamma World v0.6.45 — Cryptic Alliance territories from the campaign map

Baseline: v0.6.44. The book says the alliance met "will be per the referee's map". The game now reads the alliance territories painted on the GCC campaign map (gw-map.html) instead of always rolling d13.

## How territory is read
- **Source.** The committed territory layer (`GW_AUTHORED.stores['gw-territory']`) plus any unsaved edits made on the campaign map in the same browser (localStorage `gw-territory`; an empty value clears a hex). This is the same data the map draws.
- **Per sub-hex.** When the region is built, each 3-mile sub-hex finds its parent hex and records the nearest alliance within one parent hex (about 30 miles) as `scene.alliances[i]` = `{ id, inside, hexes }` or `null`.
- **Map keys.** The map's short keys (`iron`, `zoo`, `purists`, ...) are mapped to the game's alliance ids in `content/territory.js` (`MAP_ALLIANCE_IDS`).

## What it changes on the road
- **In or beside a territory:** a Cryptic Alliance result on the encounter table is that alliance, not a d13 roll.
- **Within one parent hex of a territory:** once per day (day and following night), d100 against the book's 75% chance of meeting the alliance's representatives, on top of the normal encounter checks. The journal shows the roll. A meeting uses the same groups, kit and attitudes as v0.6.44.
- **Anywhere else:** unchanged (d13 over the 13 alliances).

## Today's map
Committed territories: Archivists 27 hexes, Brotherhood of Thought 83, Iron Society 73. None is within one parent hex of Eden Valley (15,7): the nearest are Iron Society about 5 hexes away and Archivists 6. So play around the valley is unchanged until territory is painted nearer or the party travels farther than the current region window.

## Files
- New `packages/gamma-world-rules/content/territory.js` (`territoryMap`, `allianceNear`, `allianceDailyCheck`, `MAP_ALLIANCE_IDS`, `TERRITORY_RADIUS_HEXES`), exported from `content/index.js`.
- `content/specials.js`: `specialEncounter(..., allianceId)` uses the nearby alliance.
- `gamma-world/world.js`: `scene.alliances`.
- `gamma-world/play.js`: territory-aware alliance results and the daily check (tracked on the save as `allianceDay`).
- New `test/territory.test.js` (6 tests, including the real map data). Suite: 274 passing.

## Rulings to review
- "Near" means within one parent hex of a territory hex; the radius is `TERRITORY_RADIUS_HEXES` if you want it wider.
- The 75% check is per game day, made only while the party travels near a territory, and it stops travel when it hits.
