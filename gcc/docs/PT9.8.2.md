# PT9.8.2 — Midnight exhaustion checks

Extract v1.1039.40 at the repository root over e82c28d. Publish the files together and refresh both adnd-game.html and greyhawk-map.html. No Firestore rule change or data migration is required.

A forced march uses the group's saved percentile roll and the highest extra pace that campaign day. At midnight, the game compares those values once, records the result against the end of that day, and clears the pending check for the participants. Crossing midnight while exploring, sleeping, searching, camping or resolving an encounter no longer requires a later trip to trigger the check. A saved clock that is already past midnight catches up on load.

In a settlement or dungeon, open **Rest** to see pending risk, the last roll and current exhaustion. A short night's sleep does not clear exhaustion. A full day of rest still does. Existing push-on warnings and GM resolution are unchanged.

The clock follows campaign time. Closing the browser does not advance time. A cancelled purchase or other rolled-back action cannot consume a check. Interrupted dungeon camps keep their new supply totals without restoring yesterday's pending roll.

## Local verification

From gcc, run the following Node tests.

- node tests/pt982.cjs
- node tests/pt981.cjs
- node tests/pt973.cjs
- node tests/wilderness-clock.cjs

The Chromium integration test tests/pt982.py uses Python Playwright, the Firestore emulator on 127.0.0.1 port 8133, project demo-rd2 and graycloak-adnd/firestore.rules. Set RD2_SDK to a directory with Firebase compat app.js and firestore.js. CHROMIUM optionally specifies a browser executable. The test controls weather, encounters and clock advances. It takes a four-PC party to the Copper Vault and back, checks exhaustion before leaving the dungeon, tests cancelled time advances, sleeps overnight in Hommlet, reloads and verifies recovery. The fifth PC remains in reserve.
