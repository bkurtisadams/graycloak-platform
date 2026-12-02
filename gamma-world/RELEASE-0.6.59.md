# Gamma World v0.6.59 — Fights begin on the server

For a character kept on the server, a fight now begins there too: when an encounter is met, the server makes the
battlefield, places the foes, and rolls surprise and the first initiative (`gwCommand { op: 'begin' }`). With v0.6.56
(every command on the server) the whole fight is now the server's. Offline play is unchanged.

## How it works
- `fight-rules.js` gains `fightBegin`, `fightField` and `fighterOf`: the code the combat screen and play screen used to
  start a fight, now shared by the browser (offline) and the server.
- The server needs the maps to make a battlefield, including the region outside Eden Valley. That region is built from
  the GCC map scripts (gcc/gw-*.js), so the server now runs those scripts too (functions/region.mjs) and builds the
  same region the browser does. Checked: every part of the region (terrain, hazards, roads, alliances, places, sites,
  encounter tables, bestiary) is identical.
- The server uses the committed campaign map only. A browser with working map edits of its own (made with the GCC map
  editor on the same address, kept in localStorage) sees its edits; the server and other players do not.
- The deploy build copies the GCC map scripts into the function, and fails if the copied server cannot build the region.
- The play screen waits for its connection to the server before starting a fight that was waiting at page load.

## Console check
`tools/live-check.js` now has the server begin its test fight (15 checks).

## Deploy
`gamma-world\functions\deploy.bat` (no rules change).
