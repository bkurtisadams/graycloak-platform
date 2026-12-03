# Gamma World v0.6.64 — Click to target, auto-attack in turn order

Fixes from the new-player playtest (3 Dec 2026).

## Changes
- **Left-click on an opponent targets it.** On the play screen, in a fight or out exploring, clicking a hostile or
  neutral creature sets it as the target and keeps your survivor selected, as in an MMO. Your own frame stays in the
  top-left; the target frame shows the creature. Companions are still selected by clicking. Hover + T and the
  right-click menu still work. The laboratory keeps its click-to-select behaviour (it plays both sides).
- **Auto-attack works in turn order.** Attack (1), Throw (2) or the laser pistol marks the target; after that, Space
  on each of your turns attacks it again, then ends the turn. A step that brings the target into range swings at
  once. Escape or the Stop button clears it. Before, play-screen fights cleared it every turn, so Space only rested.
- The turn chip and guidance say what Space will do ("attack, then end turn").

## How it works
- `combat-scene.js`: auto-attack belongs to the unit that set it (`auto.unit`) and is no longer cleared when a turn
  starts; `pass()` swings first, then ends the turn in turn order; `foeOf(id)` decides whether a click targets.
- `play.js`: a click (or the start of a drag) on a creature that is not a companion targets it instead of selecting it.
- Test: `combat-scene.test.js`, "campaign turn order: clicking a foe targets it ... Space repeats the attack".
