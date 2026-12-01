# Gamma World v0.6.54 — Map movement: keys and clicked hexes

On the region map only dragging the token moved the survivor. The keys and clicks needed the token to be selected, and clicking a plain hex deselected it.

## Fixed
- The movement keys always move the survivor when nothing else is happening. Nothing needs to be selected first. If another unit is selected (a follower), the keys still go to that unit.
- Clicking any hex or square you know about makes it the destination. The card shows the terrain, distance, travel time, arrival and encounter checks. Click it again, double-click it, press Enter, or use Go to set off.
- Clicking a hex no longer deselects your survivor, so the keys keep working after a click.
- The empty destination card now says "Click a place or a hex to plan travel".

Unexplored hexes still can't be chosen.
