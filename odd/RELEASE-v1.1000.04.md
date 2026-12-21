# OD&D v1.1000.04 — Post-combat recovery and persistent consequences

Built against graycloak-platform main 310f7bf001648b23da113906996964702e4e530e (v1.1000.03). The rules package remains 0.49.0.

## Deployment

1. Finish active fights. Merge the ZIP at the repository root, including the new aftermath.mjs server module and the updated build script.
2. Deploy the OD&D functions using odd/functions/deploy.bat. The client checks for server v1.1000.04.
3. Publish odd/combat-grid.html and odd/roster-ui.mjs together and reload the table. No database migration is needed. Prior fights cannot reconstruct previously lost equipment or wounds.

## After a fight

The campaign journal and Fight filter include settlement entries. Last battle appears on the character sheet. The result distinguishes withdrawal, defeat, surrender, retreat, victory, a draw and total loss. Only living party members receive new XP. Settlement and later attempts to change a settled fight are mutually exclusive.

A returning player follows the surviving participant they were playing, or another controlled survivor. The camera is remembered within the same browser tab when the fight opens from exploration. After a defeat, use the summary to continue with a survivor, finish an existing draft, roll a new character or choose an available named heir.

Room defenders keep current and maximum HP, including when a different party arrives. Unplaced reserves still count. This applies to the room population of automatic dungeon fights. Random encounters do not create permanent roaming monster records. The party returns to its exploration position, not a tactical token square.

## Recovering a pack

Open a living carrier’s Gear tab and choose **Check fallen companions**. Stand on the same dungeon square or surface hex as the fallen character, outside an encounter. The referee, an owner of the fallen character, or a surviving companion from that battle may recover items using a carrier they control. The campaign must be between fights.

Choose quantities for coins and stacks. Each unrecovered dungeon bag moves intact. A stale or overweight request transfers nothing. The body retains everything unclaimed. Recovery itself awards no XP. Original dungeon haul is credited on exit. Items taken during combat cannot also be recovered from the body.

Weapon draws, broken weapons, remaining ammunition and acquired equipment persist. Extra armour and class-incompatible equipment count as packed weight. Unpack compatible gear when its slot is available. Identification of an unidentified battlefield find uses the original archived fight, so keep that fight until identification. Magical powers are outside this update.

## Campaign rulings

- Level drain uses the combat engine’s reduced maximum HP. XP moves to the lower level’s minimum before new awards. Spell lists are trimmed to the reduced first-level capacity. A character drained to zero dies and retains a level-one record.
- A named heir starts at first level. The estate transfers once, on completing the draft. Each inn keeps 10% of the stored gold, rounding the heir’s share down to whole gp. Stored items pass intact. Carried possessions remain on the body.
- Referee adjudication remains available for consequences such as captivity and transformation.

## Checks

Run these from the repository root.

```sh
node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js
npm run build --prefix odd/functions
```

Local tests exercise transactional settlement, return visits, drain, gear, identification, repeated requests, overload, inheritance and retreat. Chromium checks use simulated campaign responses. A live two-account check should include concurrent attempts to take one pack, a player returning after another player settles, and a second party entering a room after a wipe.

## Suggested commit

v1.1000.04 -- feat(odd): persist battle consequences, recover fallen companions’ gear and support heirs
