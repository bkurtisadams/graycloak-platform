# RD3 • Named dungeon restocking

Apply the ZIP at the repository root on top of RD2 (744ff3b) and publish
the updated game files. RD3 uses the existing RD2 Firestore permissions and
floor payload. No new rules or scheduled jobs are required. Reload older
game tabs before playing, since RD2 clients do not retain renewal records.

## When the dungeon changes

- Leave a named campaign dungeon for another scene. The first exit after
  upgrading establishes a baseline for existing RD2 saves.
- Each uninterrupted seven days away grants one check per eligible lair.
  Returning sooner resets that waiting period. Time spent in the dungeon,
  on another floor, or logged out inside does not count as time away.
- The clock uses the campaign's server worldTick when present (10 ticks
  per minute). Otherwise the visiting leader's Greyhawk date and time
  advance the saved floor clock. Earlier dates cannot move it backwards.
  Switching clock sources establishes a fresh baseline.
- On entry the game records elapsed weeks, up to 52 pending per floor.
  Checks run when each visited floor is built. A saved position can resume
  without spawning monsters around the party. No background reads are needed.
- GM tools → World → This level reports the clock, weeks processed and new
  groups for this visit. Time changes to an individual character do not
  advance a campaign that uses worldTick.

## House rules

Each fully slain or fled group leaves a vacant lair. A wounded or surrendered
survivor prevents replacement. Other living groups standing in that room
also block arrivals. Starting rooms, stairs, sealed rooms and explicitly
marked unique or boss encounters are excluded. This applies to generated
named sites only. Authored adventures and local expeditions remain unchanged.

Each eligible lair has a 1 in 6 chance per week. The floor receives no more
than two new groups per week. New inhabitants use the OSRIC dungeon level
tables and fresh encounter IDs. They can be the same species. Old doors,
traps, explored areas and unclaimed loot stay in place.

Overcoming a new group reveals one cache at its lair in addition to normal
carried treasure. It holds 2d10 sp, 2d6 gp multiplied by dungeon level and
a 1 in 12 chance of a gem. Original hoards and emptied caches never refill.
The normal looting, encumbrance and XP rules apply.

## Local tests

Run node gcc/tests/rd3.cjs and node gcc/tests/rd1.cjs. Follow the emulator
setup in RD2.md for tests/rd2.py and tests/full-rd2.py. The tests stage
defeated groups and advance only the local emulator or fixture character
clock. The latter test also checks the four-PC expedition and GM readout.
