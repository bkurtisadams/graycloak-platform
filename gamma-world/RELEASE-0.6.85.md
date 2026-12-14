# Gamma World v0.6.85 — Moving in a fight

From the playtest of 13 Dec 2026: Torto could not move, though he had movement left. Clicking a highlighted square
never moved anyone (a click does not commit movement), and it deselected the survivor, which then locked out the keys
and the bar.

## Dragging
- Drag your token. While you drag, the board shades your normal move green and extra movement (Trot, Charge, Maximum)
  yellow, and a ruler runs along the route: green as far as the normal move, yellow beyond.
- The tag at the end gives the distance for the turn and the pace it needs, e.g. "21.7 m · Charge · no ranged or beam
  attacks this turn". Where the token cannot go, the square is red and the tag says so.
- The pace is read from the distance; there is nothing to choose first.

## Movement keys
- Each step leaves a footprint, green within the normal move and yellow beyond, and a tally floats over the token for a
  moment: "6 m · 6 m left at Normal".
- The keys stop at the edge of the pace in use: "Normal move used. Hold Shift with the movement keys to trot on".
  Shift with a key goes on into extra movement.

## The bar and the strip
- Pace on the bar is now a readout of the pace in use and how far each reaches; hover it for how to move.
- The strip's meter is green to the normal move and yellow beyond, with a tick at each pace.
- No more always-on green squares.

## Other fixes
- In a campaign fight, a click on open ground no longer deselects your survivor.
- During the foes' turns your own frame stays in the top-left (it showed the acting foe).
- When the foes hold the first strike and hold back at a meeting, the log says so: "The Iron Society stragglers had the
  first strike but hold back: you have the first move."
- The strip no longer says "Space: End Turn" while others act ("Waiting: keys 1–0 plan your next turn"), and with
  auto-attack out of reach it says Space ends the turn with no attack yet.

The extra-movement cost is unchanged: after Trot, Charge or Maximum, no missile or beam attacks that turn.

## Files
`gamma-world/`: `combat-scene.js`, `movement-controller.js`, `combat-bar.css`, `sheet.js`, `version.js`, `README.md`,
`RELEASE-0.6.85.md`, `functions/package.json`; `packages/gamma-world-rules/`: `encounter.js`, `package.json`,
`test/combat-scene.test.js`.
