# PT9.9.6 — Distribute among party

Apply v1.1039.49 over 496cc18 at the repository root. Publish both adnd-game.html and adnd-party-loot.js and refresh the game. No Firestore rules or saved data migration are required.

## Collecting a haul

1. Open a treasure pile with at least two eligible personal PCs. Choose amounts and items, or leave everything selected.
2. Choose **Distribute among party**. Review the proposed carriers and adjust coin amounts and item destinations. Each item can go to one character or stay behind.
3. Check each character’s projected load, capacity, encumbrance and movement. Review party movement, the treasure left behind and the first character who will touch the contents.
4. Choose **Confirm distribution**. Back restores the original selection. Cancel leaves the pile untouched. The single-carrier controls remain available.

The suggestion puts heavier items with whoever has the most available capacity, then spreads each denomination across carriers with room. Coins that do not fit stay behind. This is an editable packing suggestion. Existing overload warnings and movement limits still apply to manual changes. A trapped pile uses the existing trap checks before any transfer. A pending trap ruling stops the entire pickup.

Each confirmation uses one scene transaction for the pile and character sheets. Carriers retain the physical load until they transfer or settle it. Only returning characters share the settlement. Pickup does not award XP, convert denominations or change NPC shares. Already settled coins and items do not earn XP again.

## Local tests

Run from gcc with Python Playwright and Chromium. Use the project's Firestore emulator setup for the last two browser tests.

- node tests/pt983.cjs
- python3 tests/pt82.py — validation, cancellation, rollback, manual transfers, reloading, partial pickup, item assignment and stale treasure
- python3 tests/pt83.py — first handler and contact poison, GM review and persistence
- python3 tests/pt983.py — four-PC Copper Vault trip with a controlled 3,100 cp haul, custom loads, return to Hommlet and settlement
