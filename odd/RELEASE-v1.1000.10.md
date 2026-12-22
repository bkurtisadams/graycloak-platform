# OD&D v1.1000.10

Extract at the graycloak-platform repository root. Deploy all five client files together, including the new desktop.css and desktop-ui.mjs in odd/. Reload the game. The server requirement is unchanged from .09 (v1.1000.07, rules 0.49.0). No database migration or Functions update is needed for a compatible server.

- The desktop dungeon has a dedicated status row, map controls, class markers, party health and a compact marching order. Required rest puts Rest one turn first.
- Drag the desktop sidebar divider to resize it or use the arrow keys with the divider focused. Double-click to reset. Scroll up to review history and use the latest-message control to return.
- Filter chat by activity. Expand combat reports and door rolls for details. Consecutive public attempts are grouped by location, turn, direction and participants until success. Existing messages lack door coordinates, so two similar doors can share a summary. Individual rolls remain available.
- Click a visible threshold to select the original door square. Placement is inferred from visible passages and can shift as the map is revealed. Existing door, trap, front rank and movement rules still apply.

## Suggested commit

v1.1000.10 Improve desktop dungeon controls, clickable thresholds and turn-grouped chat
