# D3 · Spell preparation and combat clarity

Apply the gcc folder over D2.1 (909929d). Reload both players’ tabs. The game is v0.74.0. The existing D2 Firestore rules still apply.

## Before leaving Hommlet

Open Character → Spells → Prepare spells. Select **Shared only** to limit additions to Magic Missile and Cure Light, Serious or Critical Wounds. Normal preparation also offers solo spells. Changing the filter never silently removes a prepared spell. Remove solo choices from the draft or turn off the filter before saving a mixed selection.

Reference-only spells remain in the book. They cannot take a new preparation slot. If a saved plan contains one, the sheet shows the current selections and a warning. Edit and save the plan to replace it. Previously memorized entries remain until you correct them during preparation. If preparation is locked, rest for four hours or ask the GM to correct the sheet. A new empty selection cannot use up your preparation opportunity.

## At the Moathouse

From Party → Shared dungeon, check the ready spells before joining. **Review spells** closes the shared window and opens the character sheet. Reopen the shared dungeon when ready. The leader must keep the expedition open during play.

Select a foe to check melee and Magic Missile eligibility. A wounded companion’s cure button shows why a cast is unavailable. Cast before moving. Attacking, guarding or casting advances the turn. Use End turn when passing or after moving without attacking.

The floating tracker hides while the active spell sheet is open so it cannot cover Declare. Closing or minimizing the sheet restores the tracker. Solo play retains declarations, initiative and segment timing. When a slain foe completes a simultaneous action, the log explains why.

## Verification

Run from gcc with the dependencies described in D2-SHARED-DUNGEON.md.

- `python tests/spells_d3.py` uses two mock identities, real spell preparation controls, a local Firestore emulator, and live combat rolls. It loads the Moathouse directly. Start with a fresh emulator. A different combat outcome can change which spells the party has time to cast.
- `node tests/spell_targets_d3.cjs` checks range, line of sight, health and movement restrictions.
- `node tests/shared_dungeon.cjs` checks the existing party and reward behavior.
- `node tools/build-sheet-runtime.cjs --spells-only` rebuilds the world-map spell sections while preserving its existing storage adapter. Use the versions of acorn and esbuild listed in the tool. The default full build pulls unrelated scene dependencies into the map and needs separate review.
