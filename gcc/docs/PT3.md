# PT3 — Dungeon flight pathfinding

Extract at repository root over d905202 (PT2.1). Publish gcc/adnd-game.html
and refresh open game tabs. No Firestore changes or save conversion.

## Escape search

The Flee button used to enumerate a square around the acting character
and run a new A* search for many candidate destinations, including sealed
areas. A 36-cell movement allowance put up to 5,329 cells in that square.

Automatic flight now visits reachable cells in breadth-first order up to
the remaining movement allowance. It stores each predecessor once, scores
reachable destinations in the original row order, and follows the resulting
shortest route. It retains the original nearest-threat scoring and the
monster retreat threshold. Equal-length paths to the same square can differ.

The normal pathfinder and flight search share collision checks. A manually
selected destination still uses a targeted search. Occupied landing cells
are rejected. A commanded companion can no longer jump directly to a
fallback cell if the route to it is blocked. Automatic companion and monster
retreats reuse their computed paths for segment movement. Attack modifiers,
parting blows, movement allowances and escape conditions are unchanged.

## Verification

Run gcc/tests/full-rd2.py using the emulator setup in RD2.md. The PT3 case
uses four PCs and the room 14 rats from Stonevault, seed grey-912. It captures
the route before animation, counts searches and checks the movement budget,
collision rules and shortest path. Separate cases cover blocked corners,
known pits, a wall with a detour, occupancy, ties and multiple threats.
The timing printed is for route selection in a local browser, excluding
animation, combat resolution and network delays.

Relevant additional tests are gcc/tests/personal-party-barn.py and the
flight scenarios in gcc/tests/scenarios.py.
