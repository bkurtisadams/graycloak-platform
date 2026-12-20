# Gameplay regression checks — v1.966.00

From the gcc directory, run `python tests/regression22h.py` with Node.js, Python 3, Playwright for Python and its Chromium browser installed. Use `--jobs 3` to run up to three separate suites at a time. Exit status is nonzero on any failure. The runner prints the failing script and its output. To repeat just the connected journey, run `python tests/gameplay22h.py`.

## Connected journey

The test uses a local character fixture and the actual Hommlet and Moathouse pages. It starts at the final barn rat with surprise suppressed, reloads during declaration and fixes the dice for the Heroic Assault opportunity. It commits actions, uses the toolbar, acknowledges victory and takes the trader's lantern reward. It then starts the trip at 8 PM, reloads outdoors, resumes with random encounters suppressed and enters the Moathouse after a night's rest. A third reload verifies the actor ID, XP, money, inventory, spent spell recovery and refusal of a duplicate reward.

## Other coverage

- Entry and defeat, recovery at the inn, combat reloads and commanded henchmen
- Interrupted dungeon camps, failed payment writes and retrying victory rewards
- Combat prompts, detachable tracker, Heroic Assault and layout
- Embedded map encounter return and the previous camp sidebar failure
- Root JavaScript test scripts and tests/*.cjs, including flight, encounter data, inventory, actor access and session privacy

The release checks use isolated saves. They do not validate live Firestore, cross-device races, multiplayer play or all legacy scenarios. To run the separate legacy suite use `python tests/run.py`.
