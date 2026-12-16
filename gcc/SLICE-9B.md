# Graycloak OSRIC v1.890.00 · Discoveries and the Field Book

Apply the included gcc files over v1.889.04. Include the new gcc-discoveries.js module when deploying. Refresh the map. No geography conversion or database migration is required.

## Try it near Hommlet

1. As GM, open the 3-mile map editor and choose Inspect. Click an empty cell near Hommlet. Expand Discoveries.
2. Choose New discovery. Name it “Tracks by the ford”, select Search required, add a description and save. Publish the map edits using the existing publication controls. Avoid adding a public feature or map label for something that should remain hidden.
3. Walk a character to the cell. Click the party name, then Search Area. The button shows the time cost. A successful check reveals every eligible search discovery there.
4. Open Wilderness & field book. Filter by Explored or type “ford”. Click the entry name to center the map. From another cell, Plan route previews a walk without starting it.

## GM controls

A cell can contain multiple discoveries. Use the existing scene dropdown in Discoveries to link one entrance. Use a separate empty cell for a hidden scene if a public entrance already exists. A link uses an existing playable scene and the current cell as its return point.

| Visibility | How a character learns of it |
| --- | --- |
| Always visible | Immediately listed and marked on the local map |
| On arrival | Visit the cell |
| Search required | Succeed at Search Area |
| Rumor or clue required | Receive a clue and visit the cell |
| GM reveal only | Receive a direct GM reveal |

In Map Knowledge, select a character, expand Discoveries and select a place. Give rumor or clue shares its name, exact destination and rumor text. Reveal discovery grants the full entry. Rumors about search sites still require a search. A character already standing there can reopen the party card to process arrival.

To relocate a discovery, inspect the destination cell, expand Discoveries and use Move here. For a named public feature, inspect an empty destination and use Move a map feature here. Publish afterward. Moving retains identity and progress. Deleting and recreating an item creates a new identity. Terrain and roads stay put.

## Search defaults

These are game design choices. Normal ground costs 60 minutes and succeeds on 1–3 on a d6. Rugged and very rugged ground cost 120 minutes and succeed on 1–2. A ranger adds one to the target, once. A repeat attempt costs time again.

The existing wilderness checks apply at 09:00, 15:00 and 23:00. An encounter interrupts the search at its scheduled time. Only the leader initiates a shared party search. The party clock advances and the result goes to party chat. Each character keeps individual knowledge. GM reveals can grant another character the same discovery.

## Data and privacy

Discovery definitions travel with the published map. Visibility is enforced in the interface. Anyone with access to the underlying player map data can inspect those definitions, so keep confidential GM notes outside discovery text. Existing character knowledge uses the local IndexedDB cache and its configured Firestore sync. The original local camp settings, encounter notes and legacy Hidden site field still work. New discoveries should use Inspect instead of the local Hidden site field.
