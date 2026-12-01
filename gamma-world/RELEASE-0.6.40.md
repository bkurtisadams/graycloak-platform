# Gamma World v0.6.40 — Item catalog and stacks

Baseline: v0.6.39. Extract at the graycloak-platform root (File Explorer: right-click the zip › Extract All, choose the repository folder, replace files). Hard refresh (Ctrl+F5) afterwards. Saves are upgraded automatically the first time they load.

## Foundry-style items
- **Catalog.** New `packages/gamma-world-rules/item-catalog.js` (`ITEMS`): one entry per kind of loose item with its name, weight and whether it stacks. It covers everything the old weight table had, the outpost device, antidotes for poison intensities 3 to 18, and Stage I to V identification cards. `ITEM_KG` is now derived from it, so weights live in one place.
- **Random uids.** New items get a 16-character random uid, like Foundry's `_id`, so an item's uid stays unique if it ever moves between survivors or players. The `i1`-style uids from v0.6.39 are kept as they are.
- **id is the catalog kind.** An item's `id` names its catalog entry, like Foundry's compendium source. Loot from the Annex used made-up ids such as `annex:west-locker:antidote-12`; those now point at their kind (`antidote-12`) and keep `sourceId` as before.
- **Stacks.** Stackable kinds (antidotes, cells, supplies, spare parts, rations, salvage, doses and the like) are one record with `qty`. Buying, looting, picking up, taking back from a companion and dismissing a companion all merge into the matching stack. Devices and ID cards never stack, because each has its own state.

## What changed in play
- Gear grid: one row per record; a stack shows its count, and its weight is the whole stack. Delete on a stack asks how many and splits that many off with a new uid.
- Dropped items of the same kind at the same spot form one pile ("Antidote … × 2") and come back as one when recovered.
- The Bag tab shows counts ("× 3"). Its Drop and Give buttons move the whole stack; use Delete on the Gear tab to drop only some.
- Installing a hydrogen cell and robot repairs use one from the stack. In a fight each antidote dose is offered separately as before, and doses used come off the stack.
- Load totals multiply each item's weight by its quantity.

## Validation
- 241 passing application/rules tests. `items.test.js` was rewritten (10 tests: uid format, catalog, migration and stack merging, loot kinds, storage, stack helpers, drop/recover of the device, giving and dismissing, rows, combat write-back of charges and antidote doses). Two older tests now compare item kinds and counts instead of whole objects, since items gain a uid and qty. `scenes.test.js` still cannot load `gcc/gw-authored.js`, which is outside the archive.
- Checked in headless Chrome with a save written in the old shape (three separate antidotes): they load as one stack of 3 with a random uid, dropping 2 splits a pile of 2 onto the ground, the Bag shows it, and recovering merges back to 3. The outpost flag holds. No console errors.
- Not changed: weapons and armour are still an owned list of kinds (one of each), not instances. Selling loose items is still not offered.
