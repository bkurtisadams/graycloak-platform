# PT9.2 — Campaign dungeons on the 3-mile map

Apply the ZIP at the repository root over main eaef4df (PT9.1).
Deploy both pages and their updated scripts and stylesheet together.
Both Firestore rules files contain the same change. Review production-only
differences first, then run this from graycloak-adnd before publishing Pages.

    firebase deploy --only firestore:rules --project graycloaks-campaign-corner

No data migration or new index is needed. Existing PT9.1 records work
without the optional details map. Refresh open tabs after deployment.

## Create

1. Open the Greyhawk map in a campaign as the campaign owner or a platform GM.
2. Open **GM → Campaign dungeons**. Campaign owners without a platform GM
   menu have a **Dungeons** button. Alternatively, on **Local · 3 mi**,
   right-click or long-press a hex and choose **Campaign dungeons here**.
3. Choose **New dungeon**. Enter a unique campaign name, size and entrance
   type. Choose levels and rooms per level, or leave the variable fields
   blank to roll. Expand **Generation seed** to inspect or replace the seed.
   The preview uses the same seeded room targets as the game.
4. Use **Choose on map** and click or tap a cell. A right-click selection
   is already filled in. Escape cancels picking and keeps the draft.
5. Review the parent hex and subhex, then choose **Create & place**.
   The dungeon and its entrance save together.

## Manage

- **Place** assigns an entrance to an existing dungeon. Multiple sites
  can occupy one subhex. The list puts sites in the selected cell first.
- **Edit** changes the GM entrance label, symbol and notes. A blank label
  uses the original dungeon name. To move, choose a subhex on the map or
  use **Use selected hex** after opening the list from a different cell.
  Review the location before choosing **Move & save**.
- **Remove entrance** clears its placement after confirmation. The saved
  dungeon, floors and last saved details remain available for re-placement.
- Use **Refresh** for another GM's changes. On a conflicting edit, return
  to the list and refresh before editing again.

Pins are private editing aids. One pin represents a cell, so use the list
to distinguish entrances in the same hex. Names used for the original site
identity, generation settings, floor progress and expedition leases are
preserved. This release adds no player entry, discovery, travel or house
rules. The Road East dialog is unchanged.

## Verification

Run node tests/rd1.cjs and node tests/pt91.cjs from gcc. Use the setup in
tests/pt91.py with a fresh demo-rd2 Firestore emulator on 127.0.0.1:8133
for tests/pt92.py. The browser test loads the actual map and requires
greyhawk-map.jpg from the repository. Optional CHROMIUM selects an
executable. Run tests/pt91.py and tests/pt81.py for storage and return
regressions.
