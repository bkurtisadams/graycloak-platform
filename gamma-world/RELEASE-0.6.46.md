# Gamma World v0.6.46 — The security robotoid; no free supplies

Baseline: v0.6.45.

## Mara's free travel supplies removed
The "Supplies" button at Eden Valley is gone (referee ruling, 1 Dec 2026). Travel supplies are bought at the trading post (5 domars, 2e). The one-at-a-time limit on buying them is lifted; they stack like other goods.

## Robots as combatants: the security robotoid
A Robotic Unit result on the encounter table now rolls the ROBOTIC UNITS list (the book's two-dice read, an even 1-18). A security robotoid (12) is met and can be fought. Any other unit is a sighting the party keeps clear of, as before, but the journal now names it.

**As printed:** 12 hit dice (72 hit points), AC 2, 96 kph (about 269 m a melee round; it moves and fires in the same round), 2200 experience. Robots take no fatigue, ignore mental blasts, never check morale, and get no dying stroke.

**Its devices** (new `content/robot-foes.js`, played by `encounter.js`):
- **Paralysis tentacles and rods.** Two blows a round against anyone adjacent, to hit as a 12 hit-dice creature. A hit paralyses the target for 20 minutes less one per point of Constitution.
- **Slug projector.** 3d6 stunning damage, 60 m. When stunning damage reaches half the target's hit points, the target is knocked out for 1-6 minutes. It wakes with the stunning damage gone, and its hit points are never touched.
- **Stun gas grenades** (4). 50 m, 10 m cloud. It fires one when two or more foes stand inside one cloud. Each being in the cloud makes a poison save against intensity 3d6; a D stuns for 20 minutes less one per point of Constitution.

**Modes.** A d6 of 6 is a wild unit, which attacks on sight. Otherwise it is programmed: it makes no reaction roll, scans the party and waits ("Attack or back away"). Backing away always works.

## New in the engine: helpless, and subdued
- **Helpless.** Paralysed, stunned or unconscious. A helpless character is out of the fight: it takes no actions, foes leave it alone, and it recovers when its time runs out on the fight clock. Robots are not affected.
- **Subdued.** When everyone on the survivor's side is helpless and no one is dead, the fight ends **Subdued**, not Defeat. The robot moves on, the party lies helpless for the longest of their times, and the game clock moves on by that much. Companions who fall to it are helpless, not killed.
- A creature definition may now give `kit` (robot devices), `xp` (experience value in place of hit points), and `meeting: 'programmed'`. `fearless` now means never checking morale at all, for robots and androids alike.

## Files
- New `packages/gamma-world-rules/content/robot-foes.js` (`ROBOT_KITS`, `robotDefinition`, `robotEncounter`, `playableRobot`), exported from `content/index.js`.
- `encounter.js`: helpless state, robot devices and AI, the programmed meeting, the subdued ending, `xpValue`, fearless, no dying stroke for robots.
- `content/specials.js`: Robotic Unit results.
- `play.js`: robot encounters on the road; Supplies button removed. `play.html`: Supplies button removed. `settlement.js`: supplies stack. `actions.js`: no supply action.
- `campaign.js`: the clock moves on after a subdued fight. `combat-scene.js`, `combat-tracker.js`: "Subdued" result, helpless shown on tokens and frames, the programmed robot's waiting text.
- New `test/robots.test.js` (7 tests). Suite: 281 passing.

## Rulings to review
1. The tentacles and rods have no printed effect. They paralyse as the stun ray does, with no save; the to-hit roll is the only defence.
2. Slug projector: the largest slug thrower (.75, 3d6, 60 m). Stunning damage is kept apart from hit points rather than subtracted and added back.
3. "Sleep" grenades are read as the book's stun grenade; there is no sleep grenade in 1e. The random intensity is 3d6. The cloud stuns once on bursting and does not linger.
4. Not yet played: the 5 tear-gas grenades, the tractor/pressor beams, summoning medical robotoids and engineering bots, and vocal control with a Stage IV I.D.
5. Programmed or wild: d6, 6 is wild. The book gives no odds.
6. The robotoid fights only those who fight it. If the party attacks, it subdues the whole party.
