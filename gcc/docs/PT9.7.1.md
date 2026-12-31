# PT9.7.1 — Night travel and voluntary camping

Apply v1.1039.36 over 86d31bd by extracting at the repository root. Publish the updated files and reload both the game and map pages. No Firestore migration or rules change is needed.

On the 3-mile map, select a destination. Ground travel continues after dark by default. Choose **Make Camp** to stop here, or check **Camp overnight · travel 8 AM–8 PM** to use the previous schedule. The browser remembers the preference for the active character in this campaign. Journeys already underway keep their saved schedule, including older journeys without a preference.

Crossing a nighttime encounter period while marching still checks for encounters. It gives no camp, watch or sleep credit. Flight keeps its own landing and rest rules. This update adds no fatigue, forced march or visibility penalties. Individual watch and sleep accounting remain separate work.

## Local checks

Run from gcc with Node and Python Playwright with Chromium installed.

- `node tests/wilderness-clock.cjs` checks encounter periods, timing, weather and delays.
- `python3 tests/pt971.py` exercises four PCs, fixed weather, voluntary camping, automatic stops and a staged night encounter. Set CHROMIUM to a custom browser executable if needed.
- `python3 tests/camp-resume.py` checks interrupted and uninterrupted camping.

The browser fixtures use local storage and simulated account and encounter data. They do not write to a live campaign.
