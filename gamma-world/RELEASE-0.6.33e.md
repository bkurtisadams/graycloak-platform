# Gamma World v0.6.33e — Compact Combat Tracker and Shared Combat HUD

Built on the supplied v0.6.33d combined archive. Install by extracting the combined archive, or the incremental archive if already on v0.6.33d, into the graycloak-platform root. No GCC files or campaign saves need to be replaced. No changes to initiative, action resolution, round timing, or save format.

## Tracker

- Shared 36-pixel rows with a 28-pixel portrait or initial fallback, combatant name, and target crosshair.
- Round header, independently scrollable combatant list, and footer with End Turn (legacy encounters retain Pass round).
- Full-row gold acting highlight, side-color strip, subtle selection state, target indicator, completed-turn check, defeated/fled styling. Dying-stroke actors remain eligible and are not styled as defeated before resolution.
- No per-row HP, DX, fatigue, verbose status text, or sheet button. Status remains available via tooltips and accessible labels.
- Click a name to select; click its crosshair to toggle target. Hover to highlight map token; double-click for an eligible sheet; right-click for context menu. Tracker follows activation order and scrolls to a newly active actor.

## Shared combat presentation

- Both practice.html and play.html use combat-tracker.js, combat-scene.js, unit-frames.js, and shared HUD styling. Campaign combat uses the selected-unit frame and compact action bar; new sequenced encounters share independent token selection and targeting. Legacy campaign encounters retain their older map-click targeting for compatibility.
- Lab: full inspector when open statistics are enabled, manual enemy control, weapon/HP/fatigue overrides, staging and deterministic reset.
- Campaign: player portrait opens normal survivor sheet; companion opens Company tab; an enemy has a read-only summary only in open-statistics mode. No campaign HP/fatigue or free weapon overrides. Exploration retains its normal survivor and party frames.
- Campaign and lab retain distinct outer shells and character sheet implementations. Shared combat presentation is not a complete merger of the two pages. Living Encounters is deferred.

## Verification

- 180 application and rules tests pass, plus 3 lobby tests. Two new DOM contract regression tests cover compact tracker interactions and campaign permission boundaries. Existing tracker tests adjusted for the compact display.
- One existing scene suite cannot load because gcc/gw-authored.js is absent from the supplied combined archive. No rule-engine implementation was changed; only version metadata and tests.
- Chromium navigation to the test origin failed with ERR_BLOCKED_BY_ADMINISTRATOR. Visual layout, hover behavior in a real browser, and scrolling measurements need browser verification. JavaScript syntax checks passed.

## Suggested browser checks

1. In Tactical Laboratory, choose eight opponents and four companions, then reset with manual setup enabled. The tracker should scroll independently, with header and footer still accessible.
2. Select one token by name, target another via crosshair, then toggle that target off. Hover a row and check the map token highlights. Double-click or right-click to open the inspector. Change HP/fatigue and confirm the state updates.
3. Begin combat in Manual mode. Verify the gold row follows the activation queue and scrolls into view, and End Turn advances one combatant. Reset after victory.
4. In campaign combat, confirm the same tracker, unit frames and compact combat actions. Select allied and enemy units without changing the active turn; switch creature statistics between discovery and open. Confirm no enemy sheet appears in discovery mode, and no lab-only editing controls appear.
5. Return to exploration and confirm the normal survivor frame and world actions return.
