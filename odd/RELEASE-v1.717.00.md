# OD&D MMO v1.717.00 — Character sheets

Built against graycloak-platform main at 8a3cfa4d6d5221847978bff0d8feaed9121e0c78 (v1.716.00).

Extract at the repository root and publish odd/combat-grid.html and odd/roster-ui.mjs together. Keep the v1.716.00 server and matching rules package. No functions redeploy or data migration is required. Reload open tabs after publishing.

## Player changes

- Open an actor to see HP, armour class, movement, carried weight and experience on every tab. Load measures the current speed band. XP measures progress from the current level threshold.
- In a fight, controlled characters show live equipment, target, ammunition, HP and conditions. Other participants use their saved records. Use combat controls to change weapons during combat.
- Gear shows actual gp-weight and the margin before movement changes. Cargo is itemized below its subtotal. The estate stays separate.
- Spells separates remaining preparations from spent spells. The existing preparation system supports first-level spells. Effects shows recorded conditions and magic without estimating durations.
- Notes drafts survive switching tabs and actors in this page. Save notes before leaving or reloading. The GM editor stays separate from live combat updates.

## Verification

Run from the repository root with Node.

```sh
node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js
```

For a multiplayer smoke test, open an archer's sheet during a fight. Fire a shot, compare the ammunition count with Gear, then check the saved count after combat. Repeat with a caster and check that a spent spell returns after resting. Confirm that a second player with observer rights sees no editing controls.

## Suggested commit

feat(odd): show live combat, encumbrance, spells and advancement on character sheets (v1.717.00)
