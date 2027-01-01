# PT9.9.2 — Wilderness light consumption

Extract v1.1039.45 over 21d02de at the repository root. Publish both HTML pages and all changed scripts together, including the new gcc-travel-lights.js. Refresh open game and map tabs. No database migration or Firestore rule changes are needed.

The world map charges lit torches and lanterns for elapsed campaign minutes. It uses the existing scene durations of 60 minutes per torch and 240 minutes per pint. A spent torch is removed and the next torch remains unlit. A burning lantern draws spare lamp oil from its owner's carried supplies, loose oil first. An empty lantern goes out. The activity log reports exhausted lights and refills.

Map travel, search and outdoor camping can all advance the clock. A light left burning continues to consume fuel. Route previews, clock alignment and real-world waiting cost no fuel. The travelThrough minute on a burning item prevents a saved travel interval from being charged again at arrival. The embedded map updates its parent scene and open sheets so a later save cannot restore spent fuel. Already completed trips are unchanged.

## Tests

- From gcc run node tests/pt992.cjs for boundaries, replay, held and stored gear, reserve exclusion and failed-save retry.
- Run python3 tests/pt992.py using the Firestore emulator and Python Playwright setup in PT9.8.1. The four-PC Copper Vault test controls light inventories, recovered coins, encounters and weather. It checks the 210-minute loaded return, an eight-hour camp, settlement and reload.
- Run python3 tests/pt992-local.py with the Playwright Chromium browser installed to verify the embedded map and subsequent game save.
