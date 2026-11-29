# Gamma World v0.6.33c — Combat UI refinement

Apply the combined archive at the graycloak-platform repository root. It includes v0.6.33 and both preceding hotfixes. No GCC files or campaign saves are changed. The incremental archive assumes the v0.6.33 inspector hotfix is installed.

## Tactical Laboratory

- The selected unit card follows the selected token, including opponents and companions; it disappears when selection is cleared. The target card is independent.
- Left-click selects; hover + T targets; Tab cycles hostile targets when focus is not on an interactive control. Tracker rows select; their Target button targets separately.
- Green selection and red target outlines can appear on the same token. Selection does not initiate combat or change target.
- Click either unit portrait or the small sheet icon, press C, or double-click a token to inspect it. Right-click opens a compact context menu with Select, Target, and sheet/edit access. The inspector retains HP, fatigue and weapon editing. Creature inspection/override access requires Show creature statistics.
- A compact selected-unit weapon picker is available in setup and combat, for living editable weapon users. Changes are lab-only overrides; no time passes. Natural attacks remain locked.
- The action bar remains driven by the existing rules and has an explicit Pass round button. Inspection of non-player units does not grant control of those units; select the survivor again to act. During setup, any selected combatant can be placed. During combat, companions and opponents remain engine-controlled.
- Escape closes the token menu; during active combat it cancels pending movement, clears targeting/auto-attack, then clears selection on subsequent presses. During setup it clears selection and target.
- The original side-based rounds, combat matrices and campaign mechanics are unchanged. No new artwork is bundled.
- Modularized unit selection, unit frame rendering and token menu. Previous reset, inspector and scroll fixes are included.

## Testing

From packages/gamma-world-rules, run `node --test`. 166 tests passed; the existing scenes suite could not load `gcc/gw-authored.js`, which is absent from the supplied archives. From gamma-world/functions, `node --test` passed all 3 lobby tests. The updated DOM contract tests cover independent selection/targeting, map outlines, weapon switching, menu inspection, preservation of target during selection, inspection not controlling combat, reset, campaign isolation, and the previous victory reset fix.

Chromium navigation was blocked by the environment (`ERR_BLOCKED_BY_ADMINISTRATOR`) for both local HTTP and intercepted test HTTPS; no live browser walkthrough or visual validation was possible.

### Manual verification

1. Open `gamma-world/practice.html` with Show creature statistics and Place tokens before combat checked. Use two Badders.
2. Select Badder 1: the selected frame changes; no target appears. Hover Badder 2 and press T: target frame changes independently. Both outlines appear. Click the survivor: target remains Badder 2.
3. Use the weapon picker to choose a bow. Check the inspector via portrait, sheet icon, C, double-click and right-click menu. Edit HP or fatigue and verify the displayed values.
4. Start combat; select an enemy to inspect it. Movement and combat actions should be disabled for that selection. Select the survivor to act. Complete a fight and reset.
5. Toggle Show creature statistics off. Opponent exact HP, AC, DX, fatigue and sheet controls should not be exposed through the selected frame or tracker. Existing coarse injury indicators remain.
6. Check the sidebar at your normal screen resolution and scroll to the bottom. Confirm ordinary campaign combat still behaves as previously.

Not part of this refinement: controlling enemy or companion turns, new inventory UI or B shortcut, direct armor/condition editing, adding/removing actors mid-fight, automatic enemy detection or persistent living scenes. Those need additional mechanics and are intentionally deferred.
