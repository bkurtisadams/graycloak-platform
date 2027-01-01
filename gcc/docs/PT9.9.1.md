# PT9.9.1 — Refresh inside a campaign dungeon

Apply v1.1039.44 over f902132 at the repository root. Publish adnd-game.html, greyhawk-map.html and adnd-campaign-dungeons.js together. Open the updated game before entering the dungeon. No Firestore rules or migration changes are required.

Refresh the same tab while inside a named campaign dungeon. On pagehide the outgoing page checkpoints the current lease and pending floor changes in tab storage before attempting its normal release. If that release succeeds, the new page opens normally. Otherwise a matching resume can renew the existing lease and save outstanding changes in one Firestore transaction. Revision checks prevent the old page from releasing the resumed expedition. The checkpoint is scoped to the signed-in user, campaign, dungeon and character. A Web Lock where available also guards against duplicated tabs. Entering from the map must still pass the entrance checks.

A full browser crash, closed tab, unavailable session storage, or a refresh from a pre-patch page can leave no checkpoint. The existing two-minute inactivity timeout still applies in that case. A working Firestore connection is required. This does not recover unsaved combat actions or change gameplay rules.

## Local checks

Run python3 tests/pt991.py from gcc with Python Playwright and a fresh demo-rd2 Firestore emulator on 127.0.0.1 port 8133 using graycloak-adnd/firestore.rules. RD2_SDK points to the Firebase compat app.js and firestore.js directory. CHROMIUM can select a custom executable.

The test uses a personal four-PC party, a second tab and a second account. It simulates lost unload transactions with a pending coffer edit, refreshes again normally, checks the saved position, loot and clock, moves the map marker and verifies the original exit and lease release.
