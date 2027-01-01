# PT9.8.4 — Wilderness camp reports

Apply v1.1039.42 over da7b96d at the repository root. Publish greyhawk-map.html and gcc-camp.js together and reload open maps. No Firestore migration is required.

Make Camp now shows how much of the interval each traveler spends off duty, on watch and studying. Rest means the time available for sleep, meals and other camp activities. The game does not measure actual sleep. A full day in camp with one four-hour watch and no spell study gives that guard 20 hours of rest and 4 hours on watch.

Completed and interrupted camps use the same accounting. New field-book entries use rest in minutes. An interrupted journey saved by PT9.8.3 can still resume with its previous elapsed minutes. Existing historical messages are unchanged.

The change does not set a sleep requirement or limit. It preserves watch assignments, spell preparation, encounter checks, sleepless-night eligibility and forced-march recovery.

## Local verification

Run from gcc with Python Playwright and Chromium available.

- python3 tests/pt972.py checks the four-PC forecast, study, watch changes, interrupted journeys, old saved totals, reserve exclusion and a full day beginning at 12:57 PM.
- python3 tests/pt973.py checks forced marching and recovery.
- python3 tests/camp-resume.py checks an interrupted dawn checkpoint and a normal camp on the embedded map.
- node tests/pt973.cjs and node tests/pt982.cjs check exhaustion and campaign clock boundaries.
