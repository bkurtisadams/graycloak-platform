# OD&D MMO v1.1000.07 — Dungeon exploration and party movement

This cumulative update includes the .05 and .06 combat changes. The GitHub baseline is main at 76bf2ce6241315f78313734044aed246f1761b8b (v1.1000.04).

## Install

Extract at the repository root. Deploy the OD&D server first using odd/functions/deploy.bat, even if .05 is already deployed. Publish odd/combat-grid.html, odd/exploration-ui.mjs and odd/treasure-ui.mjs together. Reload open tabs. Confirm page and server both show v1.1000.07 and use shared rules 0.49.0. These instructions supersede the earlier release notes.

## Explore

- Hover over reachable squares to preview the path and cost. Click to walk. On touch, tap to preview, then choose Walk or cancel. Encounters and traps can interrupt travel.
- Drag on touch or right-drag with a mouse to pan. Party recenters the view. Map fits the explored level.
- Open Marching order to move members earlier or later. Giving another character the lead transfers movement control separately. Combat now uses the saved order and preserves player ownership.
- Tap an adjacent door to see the cost of listening or forcing. Required rest blocks both actions. The turn display shows remaining movement and when rest is due.
- Search, then open Room treasure. Select a carrier or split the load. Fit coins reserves selected items and takes gold before silver. Check the new pace after loading. Treasure left behind stays in the room.
- The server checks submitted routes and party state to reject outdated commands from another tab. If the map changes, review it before trying again.

## Commit message

    v1.1000.07 Improve dungeon exploration and carry marching order into combat

    Preview routes and movement costs, add touch controls and clarify rest and door actions.
    Fit treasure to carrier capacity and reject stale movement and turn requests.
    Preserve character ownership when entering combat in marching order.
