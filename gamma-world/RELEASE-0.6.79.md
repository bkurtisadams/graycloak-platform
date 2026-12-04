# Gamma World v0.6.79 — Fields, Reflection, Absorption, Density Control, defects

The second batch of 1e mutations, with 2e where Kurt ruled (3 Dec 2026).

| Mutation | In play |
|---|---|
| **Force Field Generation** | An action: a field that takes 5d6 damage from weapons and energy before collapsing, for an hour, once a day (shared with Repulsion Field). Mental attacks, leeching and poison pass through; you can attack out of it. It keeps paralysis rods off. |
| **Repulsion Field** | Once a day (shared with Force Field): **(self)** as a force field, or **(trap)** around one being within 15 m. A trapped being cannot move, and its blows and any blows at it go into the field's 5d6 until it is battered down. An hour. |
| **Reflection** (2e) | Stand still and concentrate as the round's action. All the damage of the first turn you are attacked goes back at the attacker, half the second, a quarter after; a turn without attacks starts over. Always immune to Life Leech. |
| **Absorption** | The damage type is rolled at creation (cold, heat, light, paralysis rays, radiation, mental blasts; **lasers are heat**). That damage goes into a separate store as large as your hit point score; it clears as ordinary damage heals (2e). |
| **Density Control** (self) | Twice a day for an hour: two steps (20%) denser: -2 to be hit, 20% slower, and -3 more against arrows, crossbows, spears, javelins, lances and pole arms (and the robotoid's slug thrower). |
| **Density Control (others)** | Twice a day for an hour, within 30 m: a companion two steps denser, or a foe two steps lighter (+2 to be hit, 20% faster). No effect on robots. |
| **Hostility Field** (defect) | -3 to reaction rolls; at a meeting each creature within 30 m checks 2 x IN or picks a fight. |
| **Fear Impulse** (defect) | The feared kind is rolled at creation (a type of mutated animal, mutated insects, robots, and kinds not in the game yet). Meeting it you flee for 1d20 minutes (the fight is left, the time passes); surprised, unable to flee, you are unconscious for 1d8 minutes. |
| **Epilepsy** (defect) | Surprised in a fight: 2% chance of a seizure, 1d10 minutes unable to act. |

Fields and density changes last their hour across fights. Absorbed damage is kept between fights.

## Notes
- Density Control offers two steps (20%) on the bar; choosing other steps, growing yourself larger and the armour
  limit past 20% are not built yet.
- Survivors made before this release who hold Absorption or Fear Impulse have no roll for its type: the character
  review says "referee to set", and the mutation does nothing until it is set.

## Files
`packages/gamma-world-rules/`: `encounter.js`, `character-mechanics.js`, `mutations.js`, `mutation-rules.js`,
`package.json`, `test/fields-and-defects.test.js` (new), `test/mechanics.test.js`; `gamma-world/`: `campaign.js`,
`version.js`, `README.md`, `RELEASE-0.6.79.md`; `gamma-world/functions/package.json`.

## Deploy
`gamma-world\functions\deploy.bat`.
