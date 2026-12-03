# Gamma World v0.6.71 — Playtest leftovers

The rest of the new-player playtest list (3 Dec 2026).

## Rules
- **Being seen in a facility opens a meeting.** When the annex Badders (or any facility creatures) spot the survivor,
  the reaction roll is made and the player gets Talk / Gift / Attack / Back away, as in the Forest clearing, instead of
  combat starting at once. Applies the reaction-at-every-meeting ruling (27 Nov 2026) to facilities. A group authored
  as hostile no longer skips the roll; only the player's own Initiate encounter starts a fight outright.
  **To confirm:** should an authored hostile group roll with a penalty?

## Play screen
- **Fog of war holds during a facility fight.** Only ground the survivor has seen, or sees from where they now stand,
  is drawn; the fighters always show. Fogged squares hide walls, labels and their hover text.
- **A reload keeps the fight's target and auto-attack**, and **the chat feed** (the last 150 lines, per character, in
  this browser).
- **A new survivor is greeted, not welcomed back:** "Welcome to Eden Valley … press Talk (1) to ask her where to begin."
- **Clearer hints:** no more "drag"; the movement keys and click-to-target are named; "Use Enter on the action bar
  (key 1)" replaces "Press Enter (key 1)".
- **Encounter lines no longer say "Not yet played"**: "Left to the referee: …".
- **Rest until healed asks first** when it takes more than a day ("takes 35 days, to Day 36"), with Rest one day
  instead and Cancel; hirelings' pay is mentioned.
- **A route plans around creatures** that step into it while walking a facility; a blocked single step names who is
  in the way.

## Files
`living-encounters.js`, `combat-scene.js`, `hud.css`, `game-log.js`, `play.js`; rules package `wandering.js`,
`encounter.js`; tests `living-encounters.test.js`, `scenes.test.js`.

## Deploy
`gamma-world\functions\deploy.bat` (facility meetings and the encounter text are server rules too).
