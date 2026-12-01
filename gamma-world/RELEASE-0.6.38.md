# Gamma World v0.6.38 — Site navigation and inventory grid

Baseline: supplied v0.6.37 archive. Extract at the graycloak-platform root (File Explorer: right-click the zip › Extract All, choose the repository folder, replace files). Hard refresh (Ctrl+F5) afterwards.

## One header on every page
- New `site-nav.js` builds the navigation from one list of pages: Character Select, Create Survivor, Play, and a **Rules Lab** drop-down holding the overview, Rules workshop, Tactical laboratory, Local world laboratory, Ancient technology, Networking lobby and Style guide. The page you are on is highlighted (and its drop-down, for lab pages).
- Character Select now has the bar in its header. The style guide gained a header. The Tactical laboratory keeps its Controls button beside the bar.
- The play screen keeps its game controls; the same pages appear as a **Go to** list in its Menu, above Exit to Character Select.
- Keyboard: the drop-down opens on click or Enter, arrow keys move through it, Escape closes it.
- The old per-page `data-nav` highlight rules in `shell.css` are gone; highlighting comes from `aria-current`.

## Inventory grid (character sheet, Gear tab)
- The Gear tab is now one grid: **Name · Weight · Qty · Edit · Delete**, one row per item, with a sticky header and a total row. Alike supplies are one row with a count. "In hand" and "Worn" tags sit beside the name.
- Weight is what counts toward load, so the column adds up to the total. Worn armour shows 0 kg plus its own weight in small print ("9 kg worn"). Hover a row for the full detail.
- **Edit** opens a panel under the row with what used to be the right-hand detail: weapon comparison and Equip, armour Wear/Take off, artifact Examine/Experiment, antidote Use, and weights. Double-clicking a row does the same. The Bag tab's Examine button opens the device's row directly.
- **Delete** asks for confirmation in the row, with a quantity box for grouped items. Dropped things lie on the ground where you stand and are picked up again from the Bag tab's "Dropped cargo here", as before.
- New: owned weapons and armour can be dropped too (`dropGear`), and come back to the owned list when recovered. Delete is disabled, with the reason on hover, for: anything in hand or worn, Ancient devices, travel supplies, and anything during a fight or after death.

## Validation
- 232 passing application/rules tests (5 new: site navigation covers every page; grouped drop; gear drop and recovery; Delete blocking). The nav markup test was updated to the new header. One pre-existing suite (`scenes.test.js`) still cannot load `gcc/gw-authored.js`, which is outside the supplied archive.
- Checked in headless Chrome: Rules Lab drop-down, Character Select header, play-screen Go to menu, Gear grid, Edit panel, dropping 2 of 3 antidotes and dropping a dagger, Bag tab afterwards. No new console errors. Not checked: narrow/mobile widths, Firefox.
- No push to GitHub.
