# Gamma World v0.6.41 — Content layer, part 1

Baseline: v0.6.40 (graycloak-platform v1.624.00). No change to play yet: this release puts the game's content into checked data so the next steps (playable encounter specials, the shop, Ancient weapons, robots) build on it.

## Design decisions recorded
- **Asynchronous play.** Each character keeps its own clock; a party shares one while grouped; fights keep input-driven rounds, with a turn deadline once two players share one.
- **Mixed areas.** The overworld and settlements are shared; facilities and fights are private copies per party; lasting changes become world flags with respawn rules.

## New: `packages/gamma-world-rules/content/`
- `schema.js` — a schema for each kind of content (creature, alliance, artifact, robot, shop item) and `check` / `checkAll`, which return field-level messages such as `wc: must be weapon class 1-16 or null`. No dependencies.
- `bestiary.js` — an adapter over the campaign map's bestiary (`gcc/gw-creatures.js`). The GCC file stays the one source. Each creature becomes a checked record: movement split into ground, fly and swim meters per round, attacks parsed into dice, poison and radiation intensity, range and radius, and fixed hit points (androids) kept apart from hit dice. Each record says how the engine plays it today: hand-built, read automatically, or not yet. `resolveTableName` turns any encounter-table name into a creature or a special result (No Encounter, Tribesmen, Cryptic Alliance, Robotic Unit, Android).
- `alliances.js` — the book's 13 Cryptic Alliances: members, a short statement of aims, enemies and friends only where the text names them, attitude to technology, group size where printed (Brotherhood in threes, Archivists never fewer than 10), recognition sign, haunts and marks. The 75%-a-day encounter chance near an alliance's area is recorded. The map's region hints are matched in (11 of 13; the map spells Zoopremisists "Zoopremists"). Knights of Genetic Purity and Friends of Entropy have no map region.
- `artifacts.js` — 77 Ancient items with their printed stats: all 6 pistols, 4 rifles, 4 energy weapons, 8 grenades (the book's gas grenade split into tear, stun and poison gas), bombs and missiles, 10 armours, 7 vehicles, 12 miscellaneous devices and 12 medical items. Each has its weapon class, effective and maximum range, damage, power cell and battery life, armour class, force field, identification chart (A/B/C) and experience value. Drugs and energy cells, which the charts don't name, are put on Chart A and marked as a ruling. The three missiles have no printed experience value (0).
- `robots.js` — the 18 common robotic units: power sources, sensors, the I.D. stage vocal control needs, hit points, armour class, top speed, load, weapons, energy screens and experience value, plus the random robot table in printed order and the three robot modes. The permanent cybernetic installation and think tank have no printed hit points; 1000 is a placeholder.
- `trade.js` — the TRADE, VALUE, AND EXCHANGE price list in domars and gold (5 domars to a gold piece), mapped onto the game's weapons and armour. Which weapon counts as "standard" (50) or "heavier" (75) is a ruling and marked. No Ancient artifacts are for sale, as the book says.
- `index.js` — `loadContent(map)`, `checkContent(map)` (validates everything and confirms every encounter-table name resolves) and `coverage(map)`.

## What the check found
- Every encounter-table name now resolves. Podog's and Rakox's armour class are stored in the map file as printed text ("5 (8 ridden)", "4/6"); the adapter uses the first number and keeps the text.
- Bestiary coverage today: 5 creatures hand-built, 16 read automatically, 27 not yet playable (the androids, most plants and fish, and the mutation-heavy intelligent species such as Hisser, Hoop, Sleeth, Orlen, Keeshin).

## Validation
- 7 new tests in `packages/gamma-world-rules/test/content.test.js`, loading the GCC files the way the browser does: all content valid, all table names resolved, the schema's messages, the 13 alliances and their relations, printed weapon, armour and robot figures, trade prices, and the movement and attack parsing.
- Full suite: 262 passing. One existing test fails at v1.624.00 as well: `scenes.test.js` "Eden Valley is a walled hex map" expects a "Complex entrance" site the current Eden Valley data no longer has.
EOF
cd /home/claude/repo && git status --short