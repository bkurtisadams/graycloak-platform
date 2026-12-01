# Gamma World v0.6.51 — No mutation twice

Baseline: v0.6.50 (with its fix: gw.bat on port 8000).

## Ruling (referee, 1 Dec 2026)
A character never holds the same mutation twice. A duplicate roll is discarded and a new roll is made.

## What changed
- **Random creation:** each slot's roll is checked against what the character has already rolled. A repeat is rolled again, for physical, mental and plant mutations alike.
- **Referee-assigned defects** never repeat a rolled mutation or each other.
- **Player-chosen slots:** a new character can't pick a mutation it already has, whichever method made it. Previously this was checked only for the "selected" method.
- **Older characters** saved before this ruling keep what they rolled and still load. New characters carry a `uniqueMutations` flag that switches the check on.
- **Radiation** already skipped mutations the character holds. Unchanged.

## Files
- `packages/gamma-world-rules/mutations.js`: duplicate rerolls; defects skip held mutations.
- `packages/gamma-world-rules/character-mechanics.js`: the duplicate check for `uniqueMutations`.
- New `test/mutation-duplicates.test.js` (3 tests, including 900 random characters). Suite: 308 passing.
