# EF6 · Injuries, poison and disease · v1.1039.55

Apply this ZIP at the repository root over EF5 (f8b5d30). Deploy the game and map files together and reload open tabs. No Firestore rules change is required.

## What players see

The Effects tab shows missing HP as a passive wound summary. A character at zero or negative HP who is still alive has an unconsciousness record and either bleeding or bound wounds. Binding stops bleeding while leaving unconsciousness intact. The separate recovery record uses the existing campaign deadline, so it can continue after the character regains consciousness.

A failed disease save from a giant rat bite leaves a serious disease entry. The GM can use the checkmark beside that entry to mark it resolved. Treatment, symptoms and consequences remain GM decisions. Healing HP alone does not clear the diagnosis.

Monster venom, ordinary dungeon poison traps and treasure poison saves leave individual history records. An exposure records its source, target, campaign time and save outcome. A pending treasure trap still requires its normal GM ruling. Reloading a receipt never rolls a save or applies damage.

## Persistence

The actor stores healthFx alongside existing HP, binding and recovery fields. The campaign effects book indexes each instance. Legacy wounds use the first observed campaign time when their actual onset is unknown. Previously logged diseases cannot be reconstructed from an old sheet. Character, company and economy saves publish health records after their normal save paths. Existing combat, rescue and resting procedures continue to determine HP changes and deadlines. Automatic rescue remains optional and off by default.

This migration covers personal play and personal parties. The independent shared dungeon combat simulation retains its existing state.

## Verification

From gcc run `node tests/ef6.cjs`. The Playwright scenarios in tests/pt4.py, tests/pt2.py, tests/pt83.py and tests/pt992.py cover the rat barn, four-PC rescue, treasure trap rulings and Copper Vault travel. The latter three use the local Firestore emulator.
