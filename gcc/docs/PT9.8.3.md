# PT9.8.3 — Divide recovered coins in Hommlet

Apply v1.1039.41 over 9707b5e at the repository root. Publish adnd-game.html and adnd-party-loot.js together and refresh the game. No Firestore rules or schema changes are needed. Previously completed payouts are unchanged.

## Settlement

Only returning characters contribute treasure or receive shares. A carried PC returns with the party. A stranded PC retains pending treasure until recovered. Existing NPC share payments come out of the recovered coins first. The game divides the remaining physical coins by denomination among returning personal PCs. A PC's pre-existing coins are excluded from the split.

The player assigns each indivisible extra coin in the Hommlet dialog. Confirm division saves the purses and XP together. Reloading before confirmation prompts again with the choices reset. Party → Party loads can redistribute treasure afterward. The settlement log shows the coins received and their weight, excluding personal gear.

Gems and jewelry stay with their carriers. Their recovered value counts once for party treasure XP, following OSRIC 3.0 Gamemaster Guide §2.1.4. No sale or cash buyout between PCs occurs. See also the AD&D 1e Dungeon Masters Guide section on experience and the Players Handbook's suggested treasure agreements. Existing whole XP rounding, NPC terms and ten coins per pound remain unchanged.

## Local verification

Run node tests/pt983.cjs from gcc. The test covers gems, a stranded PC, a carried PC, NPC shares and repeat settlement. Run tests/pt82.py and tests/economy22f.py using Python Playwright for inventory and payment regressions.

Run tests/pt983.py using Python Playwright and the PT9.8.1 Firestore emulator setup. The test inserts the two recovered copper lots at the Copper Vault exit, controls weather and encounters, camps and travels back to Hommlet. All four PCs receive 775 cp (77.5 lb) and 7 XP each. The second fixture tests all five denominations, reload before confirmation and a simulated failed save.
