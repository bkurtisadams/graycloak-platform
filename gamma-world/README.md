# Gamma World 1e

A browser game and rules lab for TSR Gamma World, first edition (1981 printing), set in Eden Valley. Static files, no build step. Characters and progress are saved in the browser (`localStorage`).

Current release: **v0.6.88** (no Pause fight; stun bar; red nameplates on hostiles). See [RELEASE-0.6.88.md](RELEASE-0.6.88.md). v0.6.87: scripted playthrough; two quest blockers fixed. See [RELEASE-0.6.87.md](RELEASE-0.6.87.md). See [RELEASE-0.6.86.md](RELEASE-0.6.86.md) for Pause fight. See [RELEASE-0.6.85.md](RELEASE-0.6.85.md) for moving in a fight: drag ruler, footprints, Shift for extra movement. See [RELEASE-0.6.84.md](RELEASE-0.6.84.md) for the new combat bar. See [RELEASE-0.6.83.md](RELEASE-0.6.83.md) for saves when browser storage is full. See [RELEASE-0.6.82.md](RELEASE-0.6.82.md) for quests, the campaign cast, the tribes' homes and Fort Marsh. See [RELEASE-0.6.81.md](RELEASE-0.6.81.md) for fixes from playing the new powers in fights. See [RELEASE-0.6.80.md](RELEASE-0.6.80.md) for the Mutations tab fix. See [RELEASE-0.6.79.md](RELEASE-0.6.79.md) for fields, Reflection, Absorption, Density Control and three defects. See [RELEASE-0.6.78.md](RELEASE-0.6.78.md) for the first batch of mind powers. See [RELEASE-0.6.77.md](RELEASE-0.6.77.md) for the robotoid stepping into fights. See [RELEASE-0.6.76.md](RELEASE-0.6.76.md) for knock-out blows, prisoners and attribute checks. See [RELEASE-0.6.75.md](RELEASE-0.6.75.md) for timed effects in combat. See [RELEASE-0.6.74.md](RELEASE-0.6.74.md) for random survivor names. See [RELEASE-0.6.73.md](RELEASE-0.6.73.md) for companions fighting on their own, Wait, rolled starting money and the annex's security robotoid. See [RELEASE-0.6.72.md](RELEASE-0.6.72.md) for the second playthrough fixes. See [RELEASE-0.6.71.md](RELEASE-0.6.71.md) for the playtest leftovers. See [RELEASE-0.6.70.md](RELEASE-0.6.70.md) for Will Force by 2e. See [RELEASE-0.6.69.md](RELEASE-0.6.69.md) for seven more mutations in play. See [RELEASE-0.6.68.md](RELEASE-0.6.68.md) for mutation descriptions. See [RELEASE-0.6.67.md](RELEASE-0.6.67.md) for a clearer creator and trade window. See [RELEASE-0.6.66.md](RELEASE-0.6.66.md) for indoor search pace. See [RELEASE-0.6.65.md](RELEASE-0.6.65.md) for time on the clock, Interact within reach and Experiment on the row. See [RELEASE-0.6.64.md](RELEASE-0.6.64.md) for click to target and auto-attack in turn order. See [RELEASE-0.6.63.md](RELEASE-0.6.63.md) for parties of player characters. See [RELEASE-0.6.62.md](RELEASE-0.6.62.md). See [RELEASE-0.6.61.md](RELEASE-0.6.61.md). See [RELEASE-0.6.60.md](RELEASE-0.6.60.md). See [RELEASE-0.6.59.md](RELEASE-0.6.59.md). See [RELEASE-0.6.58.md](RELEASE-0.6.58.md). See [RELEASE-0.6.57.md](RELEASE-0.6.57.md). See [RELEASE-0.6.56.md](RELEASE-0.6.56.md). See [RELEASE-0.6.55.md](RELEASE-0.6.55.md). See [RELEASE-0.6.54.md](RELEASE-0.6.54.md). See [RELEASE-0.6.53.md](RELEASE-0.6.53.md). See [RELEASE-0.6.52.md](RELEASE-0.6.52.md) for random encounter times. See [RELEASE-0.6.51.md](RELEASE-0.6.51.md) for no mutation twice. See [RELEASE-0.6.50.md](RELEASE-0.6.50.md) for online play. See [RELEASE-0.6.49.md](RELEASE-0.6.49.md) for the save split into records. See [RELEASE-0.6.48.md](RELEASE-0.6.48.md) for the facility template. See [RELEASE-0.6.47.md](RELEASE-0.6.47.md) for selling from the pack. See [RELEASE-0.6.46.md](RELEASE-0.6.46.md) for the security robotoid. See [RELEASE-0.6.45.md](RELEASE-0.6.45.md) for Cryptic Alliance territories. See [RELEASE-0.6.44.md](RELEASE-0.6.44.md) for Tribesmen, Androids and Cryptic Alliances on the road. See [RELEASE-0.6.43.md](RELEASE-0.6.43.md) for 2e armour and transport prices. See [RELEASE-0.6.42.md](RELEASE-0.6.42.md) for the rulings checked against 2e. See [RELEASE-0.6.41.md](RELEASE-0.6.41.md) for the content layer. See [RELEASE-0.6.40.md](RELEASE-0.6.40.md) for the item catalog and stacks. See [RELEASE-0.6.39.md](RELEASE-0.6.39.md) for item instances and quest flags. See [RELEASE-0.6.38.md](RELEASE-0.6.38.md) for site navigation and the inventory grid. See [RELEASE-0.6.37.md](RELEASE-0.6.37.md) for gear weights and initial Ancient Security. See [RELEASE-0.6.36a.md](RELEASE-0.6.36a.md) for encumbrance. See [RELEASE-0.6.36.md](RELEASE-0.6.36.md) for exploration and discovery. See [RELEASE-0.6.35.md](RELEASE-0.6.35.md) for local-world interactions and [RELEASE-0.6.34.md](RELEASE-0.6.34.md) for living encounters. Older notes are in [HISTORY.md](HISTORY.md).

## Run

From the repository root (Windows Command Prompt):

```cmd
cd packages\gamma-world-rules
npm test
cd ..\..
py -m http.server 8080
```

Open `http://localhost:8080/gamma-world/` and hard-refresh (Ctrl+F5) after updating. The game needs `packages/gamma-world-rules` next to `gamma-world/`.

### Scripted playthrough

From the repository root: `node gamma-world\tools\playthrough.mjs` (add `--seed 7` for other dice, `--headed` to watch). It plays the basic loop in Chrome or Edge, in a throwaway browser profile, and writes `gamma-world\tools\playthrough-out\report.md` with a screenshot per step. It needs playwright-core from `pnpm install` (Traveller's dev dependency) and serves the repository itself, so no batch file needs to be running. See [RELEASE-0.6.87.md](RELEASE-0.6.87.md).

## Pages

| Page | Purpose |
| --- | --- |
| `index.html` | Character Select: pick, rename, export or delete a survivor, enter the world |
| `create.html` | Creator: type cards, roll, mutations, equipment, name. Live preview, Reroll and Discard |
| `play.html` | The game: Eden Valley map, travel, trade, rest, encounters and tactical combat |
| `lab.html` | Rules Lab hub (developer tools; every page is also in the header's Rules Lab drop-down and the play screen's Menu) |
| `workshop.html` | Rules workshop: full character record, attack and matrix lookups |
| `technology.html` | Ancient technology: artifact identification charts, laser tests, robots |
| `local-world-lab.html` | Local world lab: fog, searching, hazards, mutations and save/reload fixtures |
| `practice.html` | Tactical lab: practice combat that never touches campaign saves |
| `lobby.html` | Developer-only Firebase emulator lobby (see HISTORY.md for setup) |
| `styleguide.html` | Live style guide for the design system |

## Navigation

`site-nav.js` builds the header on every page from one list (`PAGES`). To add a page, add one line there, put `<nav aria-label="Main navigation" data-site-nav></nav>` in its header and load `site-nav.js`. A test fails if an HTML page is missing from the list. The play screen shows the same pages as a "Go to" list in its Menu (`data-site-nav="menu"`).

## Items and quests

Items work like Foundry's embedded items. The catalog (`packages/gamma-world-rules/item-catalog.js`, `ITEMS`) says what each kind is: name, weight, whether it stacks. A carried item is an instance: `uid` (random, 16 letters and digits, like Foundry's `_id`), `id` naming its catalog kind (like Foundry's compendium source), `qty` on stackable kinds, and its own state (charges, identification). Alike stackable items merge into one record; devices and ID cards never stack. `gamma-world/items.js` has the helpers (`addItems`, `takeFrom`, `consume`, `countOf`) and brings saves into shape on load and on every save. Quest progress lives in `entry.quests` (for example `outpostSearched`), never in whether an item is carried. Combat takes the readied Ancient weapon: a laser that can fire, else any identified laser, else the first device.

## Quests

`quests.js` runs quests in the browser and on the server alike; `quest-data.js` holds the cast (Kurt's Eden Valley
campaign: Whisker at the trading post, Kondo at the Ape Village fire, Bramble by the Bears, Digger, Lynara, Prince,
Longear and Varn in their tribes' homes), the story quests and each leader's task template. A site with `npc:` is
where that leader can be talked to. Progress is read from the save (where the survivor stands, what is dead on a map,
kills and prisoners counted when a fight ends, what is carried), so nothing has to watch for events: every action,
travel step and fight end runs `progressQuests`. Each leader posts one generated task every three days, worked out
from the character, the leader and the period (no stored board). The story is set after the campaign's Ironhold raid.

## Content

`packages/gamma-world-rules/content/` holds the game's content as data, each kind checked by a schema (`content/schema.js`): Cryptic Alliances, Ancient artifacts, robotic units and trade goods from the book, and the campaign map's bestiary and encounter tables read through an adapter (`content/bestiary.js`), so the GCC map and the game keep one source. `checkContent(map)` validates everything and checks that every encounter-table name resolves; `coverage(map)` says which creatures the tactical engine can play. Import it from `packages/gamma-world-rules/content/index.js`.

Design decisions for multiplayer (1 Dec 2026): play is asynchronous (each character keeps its own clock; a party shares one while grouped); the overworld and settlements are shared, facilities and fights are private copies per party.

## Look and feel

`gw-theme.css` holds every color, size and shared component (`gw-` classes). Balanced is the default palette. Add `data-theme="classic"` or `data-theme="vivid"` to `<html>` to switch. Rules:

- Gold is the one accent: selected, active, primary.
- Status colors always come with an icon or a word.
- Windows are non-modal and draggable; dialogs are modal and only for decisions; NPC talk goes in the chat pane.

Tool pages use `style.css` and `shell.css` (shared header). Game pages (`body.mmo`) use `mmo.css`, `hud.css`, `tactical.css`, then `game-ui.css` last. `creator.css` styles the creator.

## Code map

- `app.js`: workshop and creator engine (`wizard*` exports). `wizard.js`: step flow. `creator.js`: cards, progress and preview.
- `play.js`: world, travel, trade and encounters. `play-ui.js`: top bar menu, windows, empty state. `sheet.js`: character window.
- `campaign.js`, `roster.js`: saved survivors. `survivors.js`: Character Select.
- `version.js`: the one place the version is written. Pages show it through `data-version`.

## Releasing

1. Change the version in `version.js` and in `packages/gamma-world-rules/package.json`. A test fails if they differ.
2. Add a `RELEASE-x.y.z.md` and update the "Current release" line above.
3. Run `npm test` in `packages/gamma-world-rules`.
