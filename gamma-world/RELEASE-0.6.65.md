# Gamma World v0.6.65 — Time on the clock, Interact within reach, Experiment on the row

More fixes from the new-player playtest (3 Dec 2026).

## Changes
- **Experimenting takes time.** Each Experiment puts its minutes on the clock (12 minutes for one survivor
  working alone). The log says "Experimentation continues: 12 minutes, 24 in all." Before, the minutes were counted but the
  clock never moved.
- **Fights take time.** A finished fight's rounds go on the clock, rounded up to the minute (10 seconds a round).
- **Interact (key 1) works inside a facility.** Next to one thing it names it and does it: Talk to an NPC, Open or
  Close a door, Present ID, Search a container. Next to several it opens Nearby interactions. A searched container no
  longer counts. Diagonal neighbours count for talking, as they already did for objects.
- **NPC talk goes in the chat pane**, like Mara's, instead of the hint box and a pop-up.
- **Experiment and Install cell sit on the device's row** in the Gear tab, not only behind the Edit (pencil) button.
  The recovery message says "Open Inventory (I) and press Experiment on its row."

## How it works
- `actions.js` (experiment) and `campaign.js` (storeCombat) add the minutes with `addMinutes`; the server runs the
  same files, so redeploy the functions for characters kept online.
- `play.js`: `interactNearby()` and `nearbyVerb()` drive the Interact button where there is no place; `talkLocal()`
  posts to the chat.
- `sheet.js` + `hud.css`: the `sh-quick` button on artifact rows.
- Tests: `test/clock.test.js`.

## Still open
- Moving inside a facility costs no time (its squares are 0 minutes each). Searching the area is also free.
