# Gamma World v0.6.70 — Will Force by 2e

## Rulings (3 Dec 2026)
- **Will Force follows GW 2e:** 1d4 minutes (6 rounds a minute, so 6-24 rounds), once a day (kept as once in 24 hours
  by the campaign clock). The player chooses: +1 to hit, or the effect of every mutation used while it lasts doubled.
- **Quills/Spines stays on 1e** as built in v0.6.69 (1d4 quills or 1d12 spines a hit, thrown up to 3 m, d2 at
  creation). 2e's counted quills at 1 damage each are not used.

## In the game
- Two slots on the combat bar: **Will Force: +1 to hit**, and **Will Force: double mutations** (offered when the
  fighter has an attack mutation). Neither takes the round's action.
- Doubling: an attack mutation rolls twice its dice (Heat Generation 8d6, Electrical Generation 6d6, Mental Blast 6d6,
  quills 2d4 or spines 2d12, a plant's charge), and a radiation intensity is doubled to at most 18. The log says
  "Will Force doubles …". Passive mutations (resistances, extra damage dice) are not doubled: listed under Not modelled.

## Files
`packages/gamma-world-rules/encounter.js`, `actions.js`, `character-mechanics.js` (`physicalPower(…, multiplier)`),
`mutation-rules.js`; `gamma-world/sheet.js`; test `test/easy-mutations.test.js`.

## Deploy
`gamma-world\functions\deploy.bat`.
