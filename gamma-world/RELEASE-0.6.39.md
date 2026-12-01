# Gamma World v0.6.39 — Item instances and quest flags

Baseline: v0.6.38. Extract at the graycloak-platform root (File Explorer: right-click the zip › Extract All, choose the repository folder, replace files). Hard refresh (Ctrl+F5) afterwards. Existing saves are upgraded automatically the first time they load.

## Quest progress is no longer an item
- New `items.js`. Quest progress is kept in `entry.quests`. The first flag is `outpostSearched`: the Ancient outpost gives up its device once, whether or not you still carry it.
- Old saves: a carried, given or dropped outpost device sets `outpostSearched` on load, so the outpost cannot be searched a second time.

## Every item is its own thing
- Every item in the bag, in a companion's pack or on the ground gets a uid (`i1`, `i2`, …) on load and on every save. Dropped and recovered items keep theirs.
- Experiment, Restart identification, Ask Mara, Install cell and experience for identifying all act on the one device chosen, by uid. Two devices are two rows on the Gear tab with their own identification progress and charges.
- The world bar's Experiment works on the first unidentified device; Install hydrogen cell fits the first identified one. Per-device buttons are on each device's Edit panel and in the Bag tab.
- Combat takes one Ancient weapon (the engine's limit): a laser that can fire, else any identified laser, else the first device. Shots spent are written back to that device only.

## Restrictions lifted
- Ancient devices, travel supplies, hydrogen cells, spare parts and antidotes can now be dropped and given to companions, from the Gear grid and the Bag tab. A device or cell given away is not usable by the survivor until taken back (combat, repair and antidotes only look in the survivor's own bag).
- Still blocked: dropping what is in hand or worn, and any item change during a fight.

## Validation
- 238 passing application/rules tests (6 new in `items.test.js`: migration, storage, drop/recover of the device with the outpost staying searched, giving functional items, two devices, combat write-back), with the v0.6.38 grid tests updated for the lifted restrictions. `scenes.test.js` still cannot load `gcc/gw-authored.js`, which is outside the archive.
- Checked in headless Chrome with a save written in the old shape: uids and the outpost flag appear on load, the device drops from the Gear grid and is recovered from the Bag with the same uid, and Experiment on it from its Edit panel advances its own identification. No console errors.
- Not yet: more than one Ancient weapon in a fight, choosing which device is readied, and other quests moved to flags (the forest clearing already used a flag, `clearingResolved`, and is unchanged).
