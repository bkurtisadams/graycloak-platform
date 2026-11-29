# Gamma World v0.6.33 — Tactical Foundation

## Install

Extract the combined ZIP at the root of graycloak-platform, merging `gamma-world/` and `packages/gamma-world-rules/` into their existing locations. Do not delete the existing `gcc/` directory or replace its map data. Both application and rules package must be updated together. Existing local campaign saves use the same schema and keys; no migration is introduced. Back up your browser saves and repository before deploying.

## Try the new Tactical Laboratory

1. From Rules Lab, open Tactical Laboratory (`gamma-world/practice.html`).
2. Open Scenario settings. Select a generated or saved survivor, opponent, number, ground, companions and optional weapons. The default seed is 12345. Blank means random.
3. Expand Custom test survivor to select mutations by name, override attributes, HP, weapon or armor. Attribute/mutation overrides require the generated survivor; saved/Workshop copies support HP and equipment overrides. Generated overrides deliberately bypass normal creation mutation-slot rules (a generated PSH becomes a humanoid when mutations are acquired; the original rolled Charisma is retained unless overridden). Mutations not implemented in the engine still cannot be used mechanically. Plant-specific overrides require a Workshop plant, and are not provided by the generated-character controls.
4. Click New encounter / reset. Leave Place tokens before combat checked to stage the fight.
5. Click any token, then an empty square to move it in setup. The tracker can select placement tokens. Target an enemy on the board, via the tracker Target button, or by hovering and pressing T (T otherwise cycles enemies). Esc clears selection and target. Walls and occupied squares are rejected. No game time passes.
6. Click Begin Combat. The same board and actor coordinates are passed to the existing rules engine. Enemy actions may then occur immediately if its side goes first. The selected enemy remains targeted if still alive.
7. Combat actions, automatic repeat attacks, Space and the new Pass round tracker button resolve the current rules. Selecting another enemy cancels repeat attack rather than redirecting it. Walking toward an occupied enemy square now targets it without automatically attacking.
8. Reopen Scenario settings and click New encounter / reset to reproduce the original deployment using the same seed and unchanged inputs. Reapply the same manual placements and commands for identical results. Practice never saves the encounter to the campaign. A blank seed produces a fresh random scenario.

## Changes

- `combat-tracker.js`: shared tracker, reflecting side initiative and actual acted/down/fled flags. Enemy DX/HP are hidden in discovery mode. Pass round is available in the tracker outside a meeting.
- `tactical-setup.js`: injectable seeded random generator and validated manual placement. The seed drives generated survivor, companions, terrain, encounter generation and interactive combat rolls in practice only.
- `game-log.js`: extraction of the gameplay feed and classification from play.js.
- `action-slots.js`: stable exploration hotkeys (1 Interact, 2 Resume, 3 Trade, 4 Rest, 5 Supplies, 6 Sleep, 7 Pace, 8 Forced march, 9 Stop, 0 Total Healing). Hidden actions cannot be activated by shortcuts.
- `assets.js` and `assets/manifest.json`: optional local art by existing IDs. Missing assets keep the existing letter/icon fallback. No new image files are included.
- `sheet.js`: display live combat attributes/AC, full non-powered weapon damage expression and shared artifact modifier; clarify same-type follower count.
- `equipment.js`, `technology.js`, `character-mechanics.js`, `campaign.js`: shared weapon damage and artifact modifier helpers. Existing attack and identification resolution formulas preserved; derived artifact modifier now matches actual identification rules, including Dual Brain and Molecular Understanding.
- Practice uses current campaign character derivation (progress, acquired mutations and advancement), rather than only the original creation record. Regional bestiary load failures are reported instead of silently ignored.

## Artwork manifest

Example only (add the corresponding image files before enabling the entries):

```json
{
  "portraits": {"psh": "portraits/psh.webp", "badder": "portraits/badder.webp"},
  "tokens": {"badder": "tokens/badder.webp"},
  "icons": {"physical-17": "icons/mutations/heightened-strength.webp", "long-sword": "icons/weapons/long-sword.webp"}
}
```

Paths are relative to `gamma-world/assets/`; supported extensions are WebP, PNG and JPEG. Campaign portraits can use survivor ID with species fallback. Creature tokens use creature key. The initial implementation covers tactical tokens, player/target portraits and sheet gear/mutation icons; world-map illustrations and individual companion portrait selection are future work.

## Test status

- Rules/application: 163 tests passed (154 existing runnable tests plus 9 new tests).
- Lobby: 3 tests passed.
- `scenes.test.js` cannot load the existing `gcc/gw-authored.js` and related dependencies in the supplied archive. That suite must be run against the full repository. No substitute map data was fabricated.
- Headless Chromium launch succeeded, but local HTTP navigation returned `ERR_BLOCKED_BY_ADMINISTRATOR`. A browser visual walkthrough was therefore not completed. The new staging and tracker workflows have automated DOM contract coverage, not browser end-to-end certification.

Run from the repository root:

```sh
cd packages/gamma-world-rules
npm test
cd ../../gamma-world/functions
npm test
```

## Not in this release

Persistent NPCs on exploration maps, automatic detection/patrols, manual campaign/referee scene editing, enemy AI controls, custom mixed enemy groups, recorded/reimportable manual deployment, arbitrary manual dice overrides, noncombat test scenario editor, companion orders, and separate single/repeat/automated fight controls remain follow-up work. The laboratory is a foundation, not a replacement for the full planned living encounter system. The existing mutation audit coverage is unchanged. No remote repository changes were made.
