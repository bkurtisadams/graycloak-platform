# Gamma World v0.6.81 — The new powers in real fights

Every power from v0.6.78 and v0.6.79 was played in browser fights (tactical lab, assisted turn order, the play
screen's mode) against Badders, Arks and the security robotoid. Most worked as built. Fixed:

| Problem | Fix |
|---|---|
| **Reflection** ended at the start of the next round, so foes who won initiative hit you at full and nothing came back. | It now holds until your next action. Foes acting first next round are reflected; doing anything else ends it. |
| **Mental Control** logged "Test survivor is in another body. The companions fight on." and used up the one-time "your survivor is down" notice. | No notice while you are in a host. |
| **Pyrokinesis / Cryokinesis** dropping back to 1d6 gave no reason. | The log says why: hurt since last round, you moved, or a new target. |

Checked and working: Force Field (soaks blows, keeps escalation going), Repulsion Field (self and trap), Density
Control (self and on a foe; refused on robots), Death Field, Life Leech (heals first, then leeched life soaks blows),
Molecular Disruption (too-massive refusal on Arks; 1 HP and half movement after), Mental Control (host's turns,
release), Pyrokinesis and Cryokinesis escalation to 3d6, mind powers refused against robots.

## Files
`packages/gamma-world-rules/`: `encounter.js`, `package.json`, `test/fields-and-defects.test.js`, `test/mind-powers.test.js`;
`gamma-world/`: `version.js`, `README.md`, `RELEASE-0.6.81.md`, `functions/package.json`.
