# Gamma World v0.6.69 — Seven more mutations in play

From the printed descriptions (GW 1e MUTATIONS, supplied 3 Dec 2026). All are Partly in play: what is not coded is
listed under Not modelled in the Mutations window.

| Mutation | In the game |
| --- | --- |
| Radar/Sonar (mental 36) | +2 on every roll to hit. |
| Intuition (mental 19) | +1 to hit and +3 per damage die with any weapon, the laser included. |
| Taller (physical 44) | 2 m + d6, rolled at creation: +1 per damage die with non-powered weapons for each metre over 2; −1 to hit for each full 2 m over 2. |
| Weight Decrease (physical 48) | Physical Strength cut by a quarter (rounded down, never below 3); movement three-quarters. |
| Skin Structure Change (physical 41) | d4 at creation among the book's four suggestions; thin skin takes 1 extra damage per die. The other three are the referee's. |
| Quills/Spines (physical 36) | d2 at creation: quills 1d4 (as a dagger) or spines 1d12; a power on the combat bar, touch or thrown up to 3 m, every round, rolled to hit. |
| Will Force (mental 49) | On the combat bar: +1 to hit for 1d10 rounds, once in 24 hours by the campaign clock. It does not use the round's action. |

## Policies to confirm
- **Skin Structure Change** and **Quills/Spines** are rolled at creation (d4, d2): the book gives suggestions and
  "some mutants" without a method.
- **Every** holder of quills or spines can throw them (3 m); the book says "some".
- **Will Force's** other use, doubling one ability, is left to the referee.
- **Characters made before this version** have no height, skin or quills roll: the sheet says so and the referee sets
  it (those mutations have no effect until then).

## How it works
- `mutations.js`: `tallerRoll`, `skinRoll`, `quillRoll` rolled with `geniusRoll` for every new humanoid or animal.
- `character-mechanics.js`: effects (`damagePerDie`, `intuitionHit`, `heightM`, `skin`, `thinSkin`, `quills`,
  `quillSides`, `willForce`), thin skin in `receiveDamage`, the `physical-36` power rule.
- `equipment.js`, `encounter.js`: intuition's to-hit (shown on the attack card as "intuition"), laser +15, the quills
  action, the `willForce` command and its fading at the end of its last round. `actions.js`: Will Force on the bar.
- `campaign.js`: Will Force's use time carried between fights (`willForceUses`, like Total Healing).
- `mutation-rules.js`, `mutation-text.js` (`rolledText`), `sheet.js`, `app.js`: entries, and what was rolled shown in
  the creator and the Mutations window.
- Test: `test/easy-mutations.test.js`.

## Deploy
`gamma-world\functions\deploy.bat`: fights and characters online use the new rules.
