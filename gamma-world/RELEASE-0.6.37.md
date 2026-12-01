# Gamma World v0.6.37 — Gear weights and initial Ancient Security

Baseline: supplied v0.6.36a archive. Extract at the graycloak-platform root, preserve GCC and unrelated applications, hard refresh after deployment.

## Gear
- Every listed weapon, armor, supply and Ancient device displays its weight in kilograms. Repeated supplies show unit and combined weight. Unknown weights are explicitly marked. Equipped armor shows physical weight and the portion counted toward carried load; carried shields still count. The selected item's details show both values.
- `equipmentLoad()` is shared by the sheet and encumbrance engine; equipped items omitted from a legacy owned list still appear and count once. No changes to source weight tables, 1e damage, prices or movement.
- Grouped supplies with inconsistent unit weights indicate mixed unit weights rather than an invented common weight. Unknown weights continue to make load totals incomplete as in 0.6.36a.

## Initial Ancient Security
- The Annex contains an abandoned security desk with a valid Stage IV ID and a locked equipment room with a duralloy sheet and backpack. The door uses the existing `authorizeRobot` clearance/phenotype logic as a scanner policy. A Pure Strain Human or humanoid without physical mutations and with valid Stage IV or V credentials can open it. Mutated animals and invalid/insufficient credentials are denied. For this initial scanner all physical mutations count as visible (conservative referee policy, not a universal 1e rule).
- Opening successfully unlocks the door permanently; it can be closed and reopened afterward without presenting credentials. Closed doors still block movement and sight. The room has a single ordinary walking entrance. No power supply, reprogramming or alarm simulation yet. The Annex revision is bumped, preserving existing creature records and object/discovery state through the existing migration. A character standing on newly blocked terrain is repositioned by existing scene migration.
- Local World Laboratory offers an Ancient security fixture outside the door with hostile groups pacified, and add/remove test ID controls. Use the mutation fixture to test scanner denial. The lab does not affect campaign saves.

## Validation
- 228 passing application/rules tests (3 new), 3 passing lobby tests. One regional scene suite cannot load missing `gcc/gw-authored.js` in the supplied archive. Changed JavaScript syntax checks pass. No live browser playtest performed.
- The Gear change is complete at data/model level; browser layout and interactions need local verification. The technology/security milestone is an initial slice, not the entire previously proposed scope: functioning security robots, terminals/computers, power systems, alarms, alternate bypasses and generalized artifact use remain outstanding. No push to GitHub.
