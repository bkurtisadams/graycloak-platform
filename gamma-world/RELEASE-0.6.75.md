# Gamma World v0.6.75 — Timed effects in combat

The first step of the effects system (agreed 3 Dec 2026): one list of timed effects on each combatant, in the manner of
Foundry's active effects but with a fixed set of changes. Behaviour is unchanged; this is the groundwork for the
knockout rule, the remaining combat mutations, stun and tear-gas grenades.

## Changed
- **Conditions** (`packages/gamma-world-rules/conditions.js`): each combatant carries `conditions`, a list of
  `{ kind, label, source, ends, changes, data }`. A condition ends on the fight clock, by round or by seconds; its
  changes (so far `hitModifier`) are added into every attack roll and listed on the attack card by name.
- **Moved onto it, unchanged in play:** Will Force (its +1 now shows on the card as "Will Force +1" rather than inside
  "mutation"), helpless (paralysed, stunned, unconscious: the paralysis rods, stun gas, the slug thrower's stunning
  damage) and poison awaiting an antidote.
- **Older saves:** a fight saved mid-way keeps working. Its old single fields are read as before and turned into
  conditions at the next command.

## Added
- **Effect marks on combat tokens:** a small icon at the token's corner for each timed effect, with the time left in
  the tooltip ("Will Force: +1 to hit, 6 rounds left", "Paralysed: 2 hours 10 minutes left").
- **The unit frames list every timed effect** with its time left (they showed poison only).

## Not yet (next)
- Effects that outlast the fight on the campaign clock (paralysis's hours, a knockout's minutes). Today the subdued
  rule still covers a party left helpless.
- The knockout blow and attribute checks, then the robotoid stepping into fights.

## Files
`packages/gamma-world-rules/`: `conditions.js` (new), `encounter.js`, `actions.js`, `index.js`, `package.json`,
`test/conditions.test.js` (new), `test/combat-sequence.test.js`, `test/matrices.test.js`, `test/robots.test.js`,
`test/easy-mutations.test.js`; `gamma-world/`: `combat-scene.js`, `unit-frames.js`, `play.js`, `sheet.js`, `hud.css`,
`version.js`, `README.md`, `RELEASE-0.6.75.md`; `gamma-world/functions/package.json`.

## Deploy
`gamma-world\functions\deploy.bat` (the fight engine runs on the server).
