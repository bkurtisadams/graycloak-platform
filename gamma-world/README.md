# Gamma World 1e

A browser game and rules lab for TSR Gamma World, first edition (1981 printing), set in Eden Valley. Static files, no build step. Characters and progress are saved in the browser (`localStorage`).

Current release: **v0.6.39** (Item instances and quest flags). See [RELEASE-0.6.39.md](RELEASE-0.6.39.md). See [RELEASE-0.6.38.md](RELEASE-0.6.38.md) for site navigation and the inventory grid. See [RELEASE-0.6.37.md](RELEASE-0.6.37.md) for gear weights and initial Ancient Security. See [RELEASE-0.6.36a.md](RELEASE-0.6.36a.md) for encumbrance. See [RELEASE-0.6.36.md](RELEASE-0.6.36.md) for exploration and discovery. See [RELEASE-0.6.35.md](RELEASE-0.6.35.md) for local-world interactions and [RELEASE-0.6.34.md](RELEASE-0.6.34.md) for living encounters. Older notes are in [HISTORY.md](HISTORY.md).

## Run

From the repository root (Windows Command Prompt):

```cmd
cd packages\gamma-world-rules
npm test
cd ..\..
py -m http.server 8080
```

Open `http://localhost:8080/gamma-world/` and hard-refresh (Ctrl+F5) after updating. The game needs `packages/gamma-world-rules` next to `gamma-world/`.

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

`items.js`: every item carries its own `uid` (given on load and on every save), and quest progress lives in `entry.quests` (for example `outpostSearched`), never in whether an item is carried. Code that acts on one particular device finds it by uid. Combat takes the readied Ancient weapon: a laser that can fire, else any identified laser, else the first device.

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
