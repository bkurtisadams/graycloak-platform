# OD&D frontend

The game opens in `combat-grid.html`. It owns session state, the current scene, DOM events and calls to the online adapter. Keep gameplay decisions in the shared rules package and authoritative writes in Functions.

## Where to edit

| Change | File |
| --- | --- |
| Combat view transform, zoom, fit, minimap rectangle and grouping | `combat-camera.mjs` |
| Camera input and deciding when to focus a figure | `combat-grid.html` |
| Dungeon and wilderness encounter prompts, reaction and payment controls | `encounter-ui.mjs` |
| Current battle summary, recovery choices, report markup and fight picker rows | `battle-ui.mjs` |
| Paged reports and archive controls | `battle-history.mjs` |
| Text escaping for the table and extracted templates | `ui-text.mjs` |
| Scene selection, return from battle and transition guards | `gameplay.mjs` and the page |
| Wilderness, dungeon and village drawing | `world-map.mjs`, `dungeon-map.mjs`, `village-ui.mjs` |

Pass current values into renderers on every render. A role, party leader, payer or live fight can change while the page is open. Keep the existing data attributes when changing markup because the scene binds its actions to them. Create a camera per board and supply a lookup for the minimap rectangle, which is replaced during drawing.

## Styles and publishing

The stylesheet order in the page is significant. Table shell, exploration, characters and tracker, and combat layout precede the existing desktop stylesheet. Scene controls follow it. The roster and village modules still supply their own runtime styles. New stylesheets need a versioned link. Update version suffixes on changed modules and their importers together. The Pages workflow separately stamps the shared rules path and selected imports.

## Verification

Run from the repository root with Node 22.

```sh
node --test odd/test/frontend-modules.test.mjs odd/test/unified-launch.test.mjs
node .github/odd/check-version.mjs
```

The frontend tests link static imports without executing the page. For browser coverage set PLAYWRIGHT_CORE and CHROME_PATH as in the expedition workflow, then run both scenarios.

```sh
node odd/functions/test/browser-expedition.mjs
TEST_ESCAPE=1 node odd/functions/test/browser-expedition.mjs
```
