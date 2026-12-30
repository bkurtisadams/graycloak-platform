# PT8.4 — Companion rescue and dungeon evacuation

Extract over main at cc23abd (PT8.3) in the repository root. Deploy the four
runtime files together, including the new gcc/adnd-rescue.js. Refresh open
tabs. No Firestore rules update or data migration is required.

## Play

1. Stop outside combat. Open Party → Rescue & evacuate and choose Manage.
   A companion on the current floor can be approached using normal movement.
   Bind wounds separately if needed. Pickup alone does not stop bleeding.
2. Compare body and gear weight with each personal PC's projected load,
   capacity and movement. An overloaded PC cannot pick up the companion.
3. Choose Redistribute equipment to give coins, treasure or unworn items
   to another walking party PC, or drop them in a recoverable pile. The
   source may be a nearby fallen PC or a carried PC. Items move as whole
   rows. Use Gear for worn items, lit items and special containers. Unpack
   ordinary containers before transferring them. Return via Rescue.
4. Pick a carrier. Use Manage again to hand off or set down. A companion
   carried by a PC who falls in the dungeon stays at the carrier's location.
   Older pickups without a carrier ID count against the leader's load.
5. Use the route button for the current floor. On a lower floor it uses
   a discovered way up. At the entrance it uses the normal exit. Check the
   party again after interruptions and explicitly climb out at the surface.
   Existing departure warnings and settlement eligibility still apply.

This covers personal party PCs in the game scene. One carrier bears a
companion's entire load. No shared lifting, dragging, added healing or
automatic evacuation. The existing optional GM rescue setting is unchanged.

## Tests

From gcc with Python Playwright and Chromium available, run
`python3 tests/pt84.py`. Set CHROMIUM to a browser executable if needed.
The test creates a local party and a seeded two-floor dungeon. It controls
injury, gear, Strength and stair positions, uses the UI for rescue and
ascent, then walks to the exit and climbs out. It checks reload, carrier
incapacitation, movement, gear ownership and arrival at −3 HP.

Related regressions are tests/pt7.py, tests/pt81.cjs, tests/pt81.py,
tests/pt82.py and tests/pt83.py. The named dungeon and treasure trap tests
use the Firestore emulator and local Firebase compat scripts.
