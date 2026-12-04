# Gamma World v0.6.78 — Mind powers (first batch)

Six 1e mental mutations put into play, with 2e filling what 1e leaves to the referee (Kurt's rulings, 3 Dec 2026).
None affects robots except Molecular Disruption. Each is on the combat bar for a survivor who has it.

| Mutation | In play |
|---|---|
| **Death Field Generation** | Everyone within 20 m, friend and foe, is drained to 1 hit point. The user lies nearly unconscious for d20 rounds (cannot be roused). Twice a day (2e). |
| **Life Leech** | An action each round (2e): 6 points from every intelligent being within 10 m + 3 m per 4 MS (1e), friend and foe; beasts are spared. Drained points heal the user's damage first; the rest is leeched life that soaks damage first and fades after 24 hours. At most 300 points a day (2e). |
| **Pyrokinesis / Cryokinesis** | One target within 25 m: 1d6 the first round, a die more each round of unbroken concentration on the same target, 10d6 from the 10th round on (2e). Moving, any other action or being hurt breaks it. Fires and freezing solid are left out. |
| **Molecular Disruption** | One target within 30 m, up to 50 kg (large creatures are too massive): living 5% per point of MS, robots 3%. Disrupted: nothing remains, not even remains to search. Whether it works or not the user drops to 1 hit point and half movement for a day, and it has no chance again for a hidden d6 days. |
| **Mental Control** | Once a day, a mental attack (matrix) within 15 m, in turn-by-turn fights. The host fights on your side and you play its turns while your own body lies motionless. You share its knock-out or its death. "Release control" on the host's turn lets it go; the fight ending frees it. |

Will Force's doubling applies to Pyrokinesis and Cryokinesis dice.

Daily uses, leeched life, Molecular Disruption's recharge and the day of half movement are kept between fights.

## Next (second batch)
Force Field Generation, Repulsion Field, Reflection (2e), Absorption (lasers are heat), Density Control (self and
others, 2e), and the defects Hostility Field, Fear Impulse and Epilepsy (2e Seizures).

## Files
`packages/gamma-world-rules/`: `encounter.js`, `mutation-rules.js`, `package.json`, `test/mind-powers.test.js` (new);
`gamma-world/`: `campaign.js`, `local-interactions.js`, `version.js`, `README.md`, `RELEASE-0.6.78.md`;
`gamma-world/functions/package.json`.

## Deploy
`gamma-world\functions\deploy.bat`.
