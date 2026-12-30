# PT7 — Dungeon departure and surface exits

Extract over 3f5f2b5 (PT6) at the repository root. Publish the three changed
runtime files in gcc together. Refresh the game tab. No Firestore rules,
save migration, restocking probabilities or combat rules changed.

The road east shows what the leader has available before a random dungeon
expedition. It checks carried torches, lantern fuel and spare oil. It can
point out a companion carrying a light. This reminder does not transfer
gear, spend fuel, light a torch or prevent departure. The campaign menu
makes clear that weekly restocking is optional.

On level one, Walk to exit follows the normal exploration path to the
entrance. Select another marked surface exit on the map to walk there.
Traps, encounters and doors can interrupt movement. On the exit square,
Climb out returns the party to Hommlet. A map click alone does not leave.
On lower levels, Find stairs up still shows discovered ways back.

## Verification

* tests/pt7.py checks four characters, lighting supplies and the two separate
  button actions in a local generated dungeon. Run with Playwright and set
  CHROMIUM to the browser executable.
* tests/full-rd2.py checks campaign dungeons with the Firestore emulator.
  Persistence fixtures now place the party at the surface marker when
  leaving level one. A separate Stonevault check walks the actual route.
  The level-seven fixture returns via six stair transitions.
* tests/stairs25h.py covers generated and Moathouse stairs, reloads,
  companions and light consumption.
