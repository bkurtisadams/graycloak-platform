# RD2 campaign dungeons

Based on graycloak-platform main 00be77b, RD1. Extract at the repository root.
Both rules files include RD2 and the existing GCC dungeonEditions permissions.
The Firebase CLI configuration in graycloak-adnd points to its own copy.
Review changes against any cloud-only edits before deploying. From graycloak-adnd
run `firebase deploy --only firestore:rules --project graycloaks-campaign-corner`.
Publish the GCC files via the usual Pages workflow. Pages alone cannot publish rules.

## First visit

1. Sign in as campaign owner or platform GM, turn on GM mode, and take the east road from Hommlet.
2. Use New expedition if a saved local seed is selected. Choose an RD1 size, seed and optional targets.
3. Enter a unique name and click Create. Click Enter in Campaign dungeons.
4. Return to Hommlet. A different campaign member can now enter the site from the same road. Refresh updates occupancy.

The GM's Go and Return buttons still operate on local expeditions.
Classic layouts and existing local saves are not automatically published.
A campaign member can enter a named site with a single character or a personal party.
The Moathouse and Abbey retain their own multiplayer flow.

## Persistence and limits

The site document at campaigns/{campaign}/randomDungeons/{site} holds an immutable
versioned RD1 recipe. The seed, size and targets recreate the geometry.
Floor documents under floors/L1 through floors/L10 store monsters, claimed or
remaining treasure, doors and triggered traps. Discovery notes and explored
areas remain local per character. The usual character location includes site
and level. Original local saves stay separate.

This uses cooperative client-authoritative gameplay. The rules restrict access
and enforce a single revision-checked writer, not individual combat outcomes.
A lease renews every 40 seconds and expires after 120 seconds without renewal.
Use the normal exit or lobby to finish a visit. Abrupt termination can lose
unconfirmed changes or leave a temporary occupancy notice. The browser's
character inventory and remote dungeon saves are separate transactions.
Online access is required. Automatic restocking is deferred to RD3.

## Local verification

Run node gcc/tests/rd1.cjs. For RD2 use a fresh Firestore emulator with the
included rules on 127.0.0.1 port 8133, project demo-rd2. Install Python
Playwright and Chromium. Optionally set CHROMIUM to the executable. Set RD2_SDK
to a directory with the Firebase 10.12.2 app and Firestore compat scripts named
app.js and firestore.js. Run python gcc/tests/rd2.py and python gcc/tests/full-rd2.py.
The first test simulates separate users, including expected permission denials.
The second uses the actual game page with fixture characters and a staged kill.
Run python gcc/tests/personal-party-travel.py for the travel regression.
