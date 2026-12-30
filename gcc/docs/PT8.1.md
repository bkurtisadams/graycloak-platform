# PT8.1 — Fallen companions and dungeon departure

Extract into the repository root over PT7 (84f5665). Publish the three
runtime files together and refresh the game. No Firestore rules change.

A fallen companion retains their coordinates and floor. The record uses
campaign and site ID for a named dungeon, or campaign, original leader
and seed for a private dungeon. Resume the same saved party and return
to that floor to find them. Keep the same browser profile and device.
Personal party data remains local.

Voluntary stair changes warn about uncarried casualties on that floor.
Climbing out lists uncarried casualties in the entire site. Cancel to
stay. Confirm to leave them there. Falls through chutes remain involuntary.
The game keeps applying existing bleeding rules. Binding wounds still
matters. A carried PC travels with the leader.

Only returning members participate in the Hommlet treasure split.
Previously earned combat XP remains on each sheet. Leaving a PC behind
does not pay them or grant a share retroactively on rescue.

## Older saves

The old format lacked a dungeon identifier. With GM mode on, open the
original dungeon and level, then confirm the named character's location
only if known. Cancel if unsure. The game keeps the unresolved record
off the map. Existing PT2 inn recovery repair remains for old rescue saves.
This cannot reconstruct lost coordinates or reverse past payouts.

## Regression tests

Run node gcc/tests/pt81.cjs. For gcc/tests/pt81.py use Python Playwright
with CHROMIUM set to a Chromium executable. Set RD2_SDK to a directory
containing Firebase compat app.js and firestore.js. Start a clean Firestore
emulator on 127.0.0.1 port 8133 with project demo-rd2 and the repository's
graycloak-adnd/firestore.rules. Use a fresh emulator per scenario.

The browser test uses a four-PC fixture, controlled injury and 12 gp of
pending treasure. It checks cancellation, confirmation, combat XP,
settlement, reload, a second site, the original floor and the Pick up
action followed by a carried return. The test gives the injured cleric
a known weight so the leader can lift her.
