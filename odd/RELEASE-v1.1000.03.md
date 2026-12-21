# OD&D v1.1000.03 — Combat workflow and tracker

Based on GitHub main 3a31b489192a4d5f57590d201c2591c98f627020, labeled v1.1000.02. Its OD&D client displayed v1.717.00. This release continues the repository numbering.

## Install

Extract at the repository root. Publish odd/combat-grid.html and refresh open clients. The other files are release notes and tests. The minimum OD&D server stays v1.716.00. No functions redeploy, rules changes or database migration are required.

## Play

- During movement, End Turn finishes movement for the named figure. During Orders, it commits that figure’s order. Everyone still uses the existing side-based sequence.
- When a figure is marked ready, focus advances to another of your outstanding figures in the same phase. If you inspect someone else, Select returns you to the pending actor before you can commit. The waiting message names the remaining figures.
- Ineffective orders appear inline. Review the problem, correct it and commit, cancel, or explicitly continue anyway. Equipment and spell restrictions appear on relevant disabled buttons.
- Pop out Tracker to keep chat visible. Drag its title bar or resize from the lower-right corner. Arrow keys work with either handle focused. Minus folds it, plus expands it and × docks it. The browser remembers floating mode, position and dimensions. Folded state resets on reopening.
- The tracker shows the selected token and the acting figure. Controlled rows show available movement while moving, weapon and action with target when applicable. Players retain the existing restricted view of other figures.

## Verification

Run from the repository root.

```sh
node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js
```

Local Chromium checks used simulated fight updates. For live verification, have a player control two actors while another player waits. Move one actor, click End Turn and check the next actor. Inspect an enemy and verify Select does not submit an order. Leave one player waiting, then issue a shot without a target, cancel the warning, correct the shot and resolve. Reload with a floating tracker and check referee controls and chat.

## Suggested commit

v1.1000.03 -- feat(odd): clarify End Turn and remember the floating combat tracker
