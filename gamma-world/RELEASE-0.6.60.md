# Gamma World v0.6.60 — Travel on the server

For a character kept on the server, walking the open maps (the region and Eden Valley) is now played by the server:
each step, the clock, camping on the way, wages, the day and night encounter checks, Cryptic Alliance meetings and the
encounter table are all rolled there. Offline play is unchanged.

## How it works
- `travel-rules.js` (new) is the travel code that was inside the play screen: the step and its time, camping, getting
  tired and collapsing, searching for hidden features, and the encounter checks. The browser runs it offline; the server
  runs it online, with its own dice. Inside facilities, movement (searching, sneaking, the creatures that live there)
  stays in the play screen for now.
- `gwCommand { op: 'travel', route, opts }`: a clicked route goes to the server in one call. The server walks it step
  by step and stops at the first thing that interrupts it (an encounter, something kept at a distance, a collapse from
  no rest). The token then follows the steps the server took. A movement key sends a route of one step.
- `gwCommand { op: 'camp' }`: Sleep (two route turns, and the night's check).
- An encounter met on the road goes straight to the fight start on the server (v0.6.59).
- The server refuses: a step that is not to a neighbouring open cell, a route over 200 steps, travel with an encounter
  waiting, travel by a dead character, and travel made on an old copy of the character.
- Pace (travel or search) and forced march are the player's choices and are sent with each route.

## Changes you will notice online
- Once sent, a route is walked to its end or to whatever stops it: Escape no longer stops it partway.
- The log lines for a walk appear when the server answers, with the times they happened.

## Still in the browser (sent up afterwards)
- Moving inside facilities, and stepping between maps (entering and leaving Eden Valley or a facility).

## Console check
`tools/live-check.js` now walks a route and camps with a second test character on the region map (19 checks), and
gives the time of travel commands.

## Deploy
`gamma-world\functions\deploy.bat` (no rules change).
