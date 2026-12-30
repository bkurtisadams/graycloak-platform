# PT4 — Monster defenses and special attacks

Extract over repository root at 7eb5db1 (PT3). Publish the updated gcc files
together and refresh game and map tabs. No Firestore migration or rules change.

## Dungeon and road combat

The exact bestiary ID supplies combat traits. See the PT4 table in
adnd-bestiary.js and OSRIC 3.0 GM Guide chapter 10, corresponding monster
entries. The existing MMII Barghest supplement retains its own form rules.
Named rooms use generated stats. Previously placed standard groups and
wanderers get missing traits in memory on an exact book match. Custom
snapshots are exempt. HP, HD and equipment are not rerolled by this upgrade.

* Skeletons halve cutting and piercing damage. Blunt weapons deal full damage.
  The game uses its existing half-damage rounding. For unknown types or
  mixed blunt and edged types the GM determines damage manually.
* Weapon thresholds, silver ammunition, partial silver damage, magical
  blunt weapons and mummy weapon resistance apply to leader and companion
  strikes. Check the combat log for a reason when a hit is ineffective.
* Supported spells use individual defenses including magic resistance,
  fire and lightning immunity, reduced damage and specific golem reactions.
  Cold traits are data for future use. This patch adds no new cold spells.
* Ghoul, ghast, cube and lich paralysis use individual timers. Shadow
  Strength loss expires separately per wound. Cockatrice petrification
  disables combat actions until restoration is adjudicated. Use Effects
  to remove the condition after restoration. Travel and statue transport
  still require GM oversight.
* Selected venomous bites use poison saves with their own adjustments.
  Shared Moathouse and Abbey combat reports failed deadly venom saves to
  the GM because its HP model stops at zero.

## Manual adjudication

This is a targeted pass, not complete automation of the bestiary. Special-only
attacks already marked for GM resolution retain the rolled creature and do
no substitute damage. For a normal attack with a separate unresolved effect,
resolve the indicated effect manually in addition to the rolled damage.
Examples include level drain, mummy rot, corrosion and lycanthropy. The
prompts do not automatically edit equipment, class levels or diseases.

## Local checks

From gcc run python3 tests/pt4.py with Playwright and Chromium installed
(set CHROMIUM to the executable path). It starts a three-PC battle and
substitutes deterministic stat blocks and rolls to test strikes, spells,
wound effects and snapshot restoration. It uses local fixtures.
Run node tests/shared_dungeon.cjs, node tests/pt1.cjs and node tests/pt11.cjs
for the shared reducer, encounter generation and Barghest regressions.
