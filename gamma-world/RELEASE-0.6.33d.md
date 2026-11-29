# Gamma World v0.6.33d — Combat Activation and Turn Sequencing

## Install
Extract the combined archive into the root of graycloak-platform, merging `gamma-world/` and `packages/gamma-world-rules/`. The incremental archive contains the changed and new files relative to v0.6.33c. GCC is unchanged. Do not remove your GCC data or campaign saves.

## Tactical Laboratory
- Default combat control: Manual (control every combatant). Assisted controls the allied side manually, enemies by AI; Automatic uses the existing AI policy on both sides. Set AI pace to Fast, Normal, or Slow. The Hostile checkbox now defaults to checked for deliberate combat testing; uncheck it to test reactions and diplomacy.
- Begin Combat establishes the queue without executing an unseen enemy half-round. Side first strike/initiative remains authoritative. Within a side, descending Dexterity, then stable actor ID, is a documented automated-referee convention. In a simultaneous round, allied declarations are collected first, then hostile declarations; damage resolution is deferred until the last activation ends.
- The active combatant is selected automatically; the camera attempts to center on it, its token has a gold ring, and the tracker indicates the active row. Selection, target and active actor remain distinct. Inspect another unit without changing the activation; select the acting unit again or click Acting unit to resume. Hover+T targets either side in the lab; Tab cycles opponents of the active side.
- Each actor has its own movement and action budget, independent of the previous actor. Move, attack, use an implemented mutation/item, rest, or withdraw. Attacks no longer auto-end turns in sequenced combat. End Turn (Space) is explicit. Ending with no attack records movement-only or rest/wait, as appropriate. Natural and radiation attacks are exposed where implemented.
- AI action and advancement are separated by a display delay so the result remains visible. Pause AI halts automatic progression; AI action/Next actor steps a paused AI turn. Reactions still require player decisions when a meeting is open. Automatic mode does not imply newly implemented AI strategies for unimplemented powers.
- HP/fatigue/weapon inspector and scenario reset remain available. Weapons used by queued simultaneous declarations are locked until resolution, to avoid changing declared attacks retroactively. Practice never saves campaign progress.
- Turn chip tracks the actual action bar height to avoid overlapping wrapped controls. Tracker scrolls to newly activated actor when necessary.

## Campaign
New encounters opened by play.js use Assisted sequencing: manual survivor and companion activations, one AI enemy at a time. No GM overrides are allowed in campaign. The existing survivor frame remains the persistent campaign HUD, with active companion highlighted in the party frame and active actor named in the turn chip and tracker. Previously saved legacy half-round encounters retain their prior controls until concluded; sequenced saves resume the current activation, including a spent action or a pending simultaneous declaration. This prevents restarting existing fights or consuming an action twice. AI is canceled when leaving a scene and re-created on resume. The player may pause enemy AI; the pause toggle is local UI state, not part of the saved encounter.

## Rules notes
Existing combat matrices, attack validators, effects, fatigue, dying-stroke rule, movement paths, AI decisions, and round-end processing are reused. All living members of a side now contribute to the high-DX initiative bonus (once per side). The 10-second melee clock, bleeding, poison deadlines, plant recharge, victory/defeat and initiative reroll occur at round completion, not after individual activations. Increased Speed retains the existing policy of a second eligible physical attack against the same target within an activation. A dying stroke can be chosen if the existing close-range eligibility test permits it. Skipped casualties and fleeing actors cannot receive normal turns.

The activation order is an interface/referee convention rather than a claim that the printed rules specify an individual Dexterity initiative system. Non-tied attacks resolve as each actor acts; the original description has side-based attack declarations. For a tie, ordinary attack plans are collected and resolved together using the existing attack resolver, including mutual lethal counterattacks. Simultaneous movement and non-attack item/meeting effects are still sequential, and the existing resolver does not implement a complete atomic snapshot for all multi-target/area-effect edge cases. No new mutations, enemy AI strategy, or living-world detection are introduced.

## Suggested acceptance test
1. Open practice.html, choose Manual, 2 Badders and 1 companion, keep Hostile and Place tokens before combat enabled. New encounter / reset.
2. Arrange combatants close to each other if desired. Begin Combat; check the top acting row, selected card and gold outline all match.
3. Move, target an enemy of that actor via hover+T, attack, then End Turn. Verify the next combatant activates and has fresh allowances. Inspect a different token and verify it does not become the active actor.
4. Complete the queue. Verify the round number advances and initiative is recalculated only once. Change weapons/HP/fatigue as needed using the inspector. Repeat with a fixed seed.
5. Repeat in Assisted mode; watch enemy actions and transitions. Pause AI and step one action or advance. Reset during AI activity; there should be no stray AI turns after reset.
6. Try a fresh campaign encounter and resume after leaving mid-fight. Existing old encounters can finish with legacy controls.

## Validation
- Rules and application tests: 178 passed, including 12 new regression tests relative to v0.6.33c.
- Lobby: 3 passed.
- One pre-existing scene suite blocked by missing GCC `gw-authored.js` (not included in source archives). The other GCC dependencies were not added.
- Chromium navigation is blocked by the execution environment (`ERR_BLOCKED_BY_ADMINISTRATOR`). DOM contract tests exercised the actual combat scene handlers with simulated elements and timers, but camera, rendering and wrapping behavior still need an interactive browser walkthrough.
- No GitHub commit or deployment was performed.
