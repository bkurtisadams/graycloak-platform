# PT9.7.2 — Individual camp accounting

Extract v1.1039.37 at the repository root over 419a49e, publish and reload both pages. No Firestore rules or migration changes are required.

On the 3-mile map choose Make Camp. Assign the three existing night watches or leave them unguarded. The preview lists each eligible traveler's sleep, watch duty and spell study separately. Confirm to save the schedule. The schedule belongs to the leader. Each personal PC's most recent rest and sleepless history belong to that character's campaign field book on this device.

- The authenticated personal travel manifest supplies companion PCs. The leader's existing retinue remains available. Reserve and absent characters do not gain recovery.
- All traveling PC clocks advance to the same end or interruption time, including carried characters. Unconscious and carried characters cannot stand watch.
- The existing four uninterrupted hours plus study requirement still applies individually. A middle watch can split an eight-hour sleep total into two four-hour blocks with no time left to study.
- A disturbed camp reports the guard and elapsed time without restoring spells. When an automatic overnight stop continues, the elapsed blocks are combined, excluding the reported encounter duration.
- Existing watch lengths, spell costs, sleepless-night restrictions and encounter odds are unchanged. This patch does not introduce forced marching, additional fatigue penalties or cross-player control of another player's PCs.

## Verification

Run from gcc with Node, Python Playwright and Chromium installed. The PT scripts accept CHROMIUM for a custom executable.

- python3 tests/pt972.py — personal party, watch handoff, spell recovery, year rollover, partial camp, serialized interruption, reserve and unavailable guards
- python3 tests/pt971.py — travel through night and opted-in camps
- python3 tests/camp-resume.py — local map reload and uninterrupted camp
- node tests/wilderness-clock.cjs — movement, weather, timing and encounter periods

These are local tests with controlled campaign and encounter data. They do not change a live campaign.
