# PT9.8.1 — Campaign clocks

Extract v1.1039.39 over commit 0e064f5 at the repository root. Publish the changed files together, then refresh the game and world map. No Firestore migration is required.

New OSRIC clocks begin on Fireseek 1, 570 CY at the existing Hommlet start time of 5 PM. Needfest accounts for the first seven days of the year. The first Fireseek date is therefore stored as day index 7.

The scene, character sheet, map, travel planner, field book and party setup use the same starting clock. Entering play persists that clock before the first trip. Personal parties use the latest saved time among the PCs traveling together. A reserve PC or a companion stranded elsewhere does not determine departure time. Travel, searching and camping advance the traveling PCs together.

Existing valid clocks are authoritative, even before 570 CY. If every saved clock already rolled back in an earlier build, the original time cannot be reconstructed from those clocks. This patch does not guess it or reset an established campaign. Separate parties keep separate timelines.

## Local checks

From gcc, run node tests/pt981.cjs for calendar conversions, old saves, campaign isolation and mixed party times. Run node tests/wilderness-clock.cjs and node tests/land-weather.cjs for travel checks.

The Chromium tests require Python Playwright. The CHROMIUM environment variable can point to a custom executable. Run tests/pt971.py, tests/pt972.py and tests/pt973.py individually. The two tests that reset the simulated clock to an earlier hour now set all four test clocks together.

For tests/pt981.py run the Firestore emulator on 127.0.0.1 port 8133 with project demo-rd2 and graycloak-adnd/firestore.rules. Set RD2_SDK to the folder containing the Firebase compat scripts app.js and firestore.js. The test creates a four-PC personal party with a fifth PC in reserve, enters the Copper Vault, advances the dungeon clock, exits, camps overnight and returns to Hommlet. It checks each clock again after reload. Weather and encounters are controlled for reproducibility.
