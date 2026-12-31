# PT9.7.3 — Forced marching and endurance

Apply v1.1039.38 over b4ffd21 at the repository root. Publish the updated files including gcc-march.js and refresh both the game and map pages. No Firestore rule change is needed.

## Using the map

Choose a destination on the 3-mile map and select a March pace. Normal is the default. Forced speeds increase in 10% steps through double speed. The preview uses the route solver with the party's current movement, load, terrain, road and weather data. The choice carries through stops on that route. A new destination defaults to normal.

The campaign uses OSRIC 3.0 Player Guide, chapter 5, Outdoor Movement, Forced Marches (p. 87). The chance of exhaustion equals the percentage increase. The separate AD&D 1e DMG forced movement rest table does not stack with it. The map's DMG encounter toggle only affects encounter checks.

The approved campaign timing convention is one group d100 per travel day using that day's highest extra speed. The day follows the campaign clock from midnight to midnight. The first actual forced movement saves a hidden die. Faster legs raise the threshold without rerolling. The day closes at midnight or when travel or rest next processes the clock. A result at or below the threshold exhausts the group. Inspect the party marker or route card for the current risk and last result.

Make Camp offers a 24-hour rest. A full day of rest clears exhaustion. Ordinary elapsed time, marching and interrupted camp do not count as a completed rest. The game also recognizes a full day of rest in Hommlet. An overnight march tracks missed nights under OSRIC 3.0 GM Guide §2.4.1.4 and the existing three-watch schedule. A fourth sleepless night requires sleep. Night travel alone adds no percentage penalty.

If the journey pauses, halt via the party card to camp or review the warning to push on. The GM adjudicates effective level or Hit Die loss, death at zero and the 10% risk to ridden horses and mules unless allowed to walk unencumbered. In GM map view, click the party marker and choose Record exhaustion ruling. The note does not edit character or mount sheets.

## Scope

The 3-mile ground travel path uses the current character and personal party manifest. The field book records a pending ruling locally. This is not a live request to a remote GM. Multiplayer clients do not gain authority to write another account's sheets. Flight and voyages use separate rules. No extra hourly damage, fatigue modifier or forced bedtime is applied.

## Local verification

From gcc, run node tests/pt973.cjs and node tests/wilderness-clock.cjs. Run tests/pt973.py, tests/pt972.py and tests/pt971.py with Python Playwright and Chromium. Set CHROMIUM to an alternate executable if needed. Tests use simulated campaigns and controlled encounters.
