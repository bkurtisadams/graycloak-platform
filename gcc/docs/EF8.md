# EF8 · Equipment and passive effects · v1.1039.57

Extract at the repository root over EF7 (b8d1e31). Publish the two pages and their scripts together and refresh open tabs. No Firestore rules changes are required.

## What changed

The existing item rules still decide which benefits apply. The unified engine now records worn armor, shields, protection items, fire resistance, wielded weapon powers, timed artifact neutralization and non-normal encumbrance. Combat uses the same item calculations once. The Effects tab uses the saved encumbrance record, including for companions, alongside the existing magic equipment breakdown.

A record has its own ID, source item ID (or actor ID for load), wearer, campaign start tick, status and modifiers. Passive durations stay open while equipped. Suppressing and resuming a worn item preserves its ID. Removing it ends the record. Re-equipping starts another. Each PC owns a timeline. Henchmen have distinct targets on the employer's timeline. Unidentified gear uses GM visibility and generic effect names. Command words stay out of the effect records.

Changing gear recalculates which items contribute. When an artifact is temporarily neutralized, the engine also records which modifiers will change at each known deadline. Advancing the campaign clock applies those changes even with the sheet closed. Changing equipment before a deadline replaces the pending changes.

## Existing saves and limits

Legacy gear starts at first reconciliation because the previous inventory did not record an equip time. Existing suppression deadlines are retained. Items require stable inventory IDs. Legacy items without IDs acquire them during game setup or save. Inventory remains the source of truth for charges, commands, slot occupancy and item ownership. No new item powers or house rules were introduced.

## Checks

Run node tests/ef8.cjs from gcc for lifecycle, ownership, timing and command tests. Run python tests/breakdown27h.py with Playwright Chromium for the PC, henchman and map sheet checks. The four-PC Copper Vault regression uses tests/pt992.py with the local Firestore emulator and test SDK setup.
