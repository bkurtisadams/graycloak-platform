# PT2 — Party rescue and recovery

Extract at the repository root over PT1.1 (c38c5aa). Deploy the five game
files together and refresh game and map tabs. No Firestore rules change or
bulk migration is required.

## What changed

The defeat screen and Rest window show each PC's HP and condition.
Rescued survivors who are still down now have an inn location for rest
instead of a stale dungeon floor. Opening a previously rescued party at
the inn also repairs a bound, unconscious PC with contradictory Hommlet
and dungeon locations. Dead PCs are excluded.

Rest until fit accounts for the last recovering PC. Rest until healed
also checks each living party member's HP. The inn stops when funds run
out. The party can resume resting later. The map and town departure
checks now account for companions. Retry transfer after a failed dungeon
save to resume the same rescue without replaying the fight.

## Existing campaign ruling

Automatic rescue and free emergency bed rest until the leader reaches
1 HP are existing game assumptions. Neither AD&D 1e nor OSRIC 3.0
guarantees this service. PT2 keeps the existing cutoff. Additional inn
rest uses existing prices and credits. PT2 adds no new rescue roll,
free days, resurrection, or fee.

## Local regression test

Use a fresh Firestore emulator for demo-rd2 on 127.0.0.1 port 8133 with
the repository's graycloak-adnd/firestore.rules. Set RD2_SDK to the
directory containing Firebase compat app.js and firestore.js. Use Python
Playwright and Chromium, with CHROMIUM optionally pointing to the binary.
Run python3 gcc/tests/pt2.py from the repository root.

The test assembles four PCs, enters The Hollow Barrow, injects nonfatal
trap injuries and fails the first save. It checks time and HP before and
after retry, limited funds, old save repair, departure while one member
still needs rest, healing, and reload. It uses local fixtures for login
and campaign membership.
