# PT9.3 — Player map markers for campaign dungeons

Apply at the repository root over PT9.2 (7ac7ec4). Deploy the updated
Firestore rules before publishing the web files. The two rules copies
are identical. Check for production-only differences. In graycloak-adnd run

    firebase deploy --only firestore:rules --project graycloaks-campaign-corner

Publish the updated gcc files together and refresh previously opened pages.
No index or data migration is needed. An older GM editor cannot safely
move a published entrance. Refresh the page before editing one.

## GM

Open Local · 3 mi and right-click or long-press a subhex. Choose Campaign
dungeons here. Use Edit for an existing entrance or create a new one.
Check **Show on player maps** and save. The checkbox starts off for new
and legacy entrances. Sharing deliberately reveals the exact location,
type and label to the campaign even in unexplored country. The original
dungeon name is used if the entrance label is blank. No surrounding terrain
is revealed. Automatic discovery and personal visibility rules are unchanged.

Uncheck and save to withdraw a marker. Removing the entrance also withdraws
it, keeping the dungeon and its floors. Re-placing a removed entrance starts
private. Shared changes reach connected campaign maps through Firestore.

## Player

On Local · 3 mi, select a shared symbol or label to inspect the location.
Overlapping entrances share one symbol with a count. The card lists the
entrances and types. Choose **Plan route** with foot travel selected, then
review the usual journey controls. No movement starts when you inspect a
marker or plan a route. At the destination, **Party & location** shows the
party card with local entrances. PT9.4 covers entering and returning through
a map entrance. The Road East menu is unchanged.

## Data and verification

The GM-only dungeonEntrances document and a separate dungeonMarkers document
are updated in one transaction. The latter contains only cell, label and kind.
Rules enforce consistency in both directions. Shared markers have no GM notes,
seed or floor data. Existing RD2 access to the dungeon catalog is unchanged.

From gcc, run node tests/pt91.cjs. Run tests/pt93.py (publication and access)
and tests/pt93map.py (player map interactions) with Python Playwright and a
fresh demo-rd2 emulator on port 8133 for each test. Use RD2_SDK and CHROMIUM
as in tests/pt91.py. The browser tests use the repository's greyhawk-map.jpg.
Existing tests/pt91.py and tests/pt92.py cover storage and GM editing.
