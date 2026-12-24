# D7 · Surprise segments and weapon speed

Apply the gcc folder over D6, commit 15375c5. No Firestore changes. Refresh every browser, including the party leader. Finish any active fight, return to solo and rejoin to refresh the expedition's equipped weapon, Dexterity reaction and party traits. Older seats without these fields get neutral reaction and no speed comparison. Surprise is rolled only when starting a new encounter.

## Before round one

Each side rolls a d6. The normal surprise range is 1–2. Giant frogs surprise on 1–4. The party uses the highest surprise threshold among living enemies in the encounter. A successful surprise roll against a side costs that side the number of segments shown on its die. Each character's Dexterity reaction adjustment reduces or increases their own delay only if their side was surprised. A present brownie familiar warns the party. An all-lightfoot party of eligible lightly armored elves or halflings surprises enemies on 1–4. This shared check uses the whole active party. Solo follower spacing, scouting and door-opening exceptions are outside this slice.

The opening tracker shows the delays and who has recovered in each segment. Segments with nobody able to act are skipped. When only enemies act, one player advances the shared clock. An eligible PC may move, attack, cast or guard. Movement uses a tenth of a round, rounded to the nearest five-foot square with a one-square minimum. A move uses the action. Spells can carry into round one. First-round initiative is rolled normally after surprise.

## Tied melee

On an ordinary initiative tie, select an enemy in melee reach to see the speed comparison. Lower is faster. A faster enemy exchanges its pending action for the first blow against the attacking PC. If the slower combatant falls, its blow is canceled. Equal factors and attacks without a rated melee weapon retain simultaneous resolution. Weapon speed does not modify spell completion, missile attacks, surprise actions or unequal initiative. It grants no bonus attacks.

## Checks

Run node tests/surprise_d7.cjs from gcc for deterministic surprise and weapon comparisons. The D2 through D6 Node suites cover the earlier shared combat behavior.

Run python tests/spells_d4.py with the demo-d2 Firestore emulator, SDK and Playwright setup described in D2 and D4. The two simulated accounts use isolated Chromium sessions, local sheets, mock authentication and real combat dice. The scenario enters the Moathouse directly and tests both the moat and courtyard. Results depend on the rolls.

In the D7 playthrough the frogs surprised both players for four segments. Bryn reconnected during the first. At the courtyard both sides rolled initiative 4 in round six. Nera's dagger (2) killed the acolyte before his long sword (5) could strike. Both players survived. The clients agreed on the board and log, and all spent spells matched the character sheets.
