# Gamma World v0.6.49 — The save split into records

Baseline: v0.6.48. The save is no longer one blob. It is kept as separate records, one for each thing a server will later own: a character, a fight, a party's copy of a facility, and the shared world. Gameplay code is unchanged; it still works on one "entry" per character, built from the records on reading and taken apart again on writing.

## The records (`gamma-world/save-store.js`, schema 2)
| Record | Key | Holds |
|---|---|---|
| Index | `graycloak.gw.v2.index` | the character list, the active character, which facility copies each owner has |
| Character | `graycloak.gw.v2.character.<id>` | record, progress, pack, purse, clock, position, quests, party, and what it knows of shared maps (fog of war) |
| Fight | `graycloak.gw.v2.fight.<owner>` | the fight in progress and the one about to start |
| Facility copy | `graycloak.gw.v2.instance.<owner>.<scene>` | everything a private copy remembers: its inhabitants, opened doors and searched containers, what was found, the visit record, items dropped there |
| World | `graycloak.gw.v2.world` | shared scenes: items dropped there, and any inhabitants or objects that live there |

- **Revisions.** Every record carries its own revision, raised only when its contents change. A change to the purse rewrites the character record, not the world or a facility copy. A server can check these one record at a time.
- **Owner.** Fights and facility copies belong to the party. Until parties of player characters exist, each character is a party of one.
- **Private and shared scenes.** A scene is private when it is an interior (a facility); every other scene is shared, per the "mixed areas" decision.

## Shared ground (follows from the shared-overworld decision)
- Items dropped in Eden Valley, the Ape Village or out on the region are now in the shared world. Another character who goes there finds them and can pick them up.
- Items dropped inside a facility stay in that party's copy.
- Pile ids are now random rather than counted per character, so they stay unique when everyone can see them.

## Migration
An old save (`graycloak.gw.campaign.v1`) is split into records the first time any page reads it. The old blob is left in place, untouched, as a backup. Existing piles get ids unique across characters (`<character>:<old id>`), and every character's piles in shared places are kept.

## Files
- New `gamma-world/save-store.js`: record keys, `splitEntry`, `joinEntry`, `ownerOf`, `store`.
- `gamma-world/campaign.js`: `readCampaign`, `writeCampaign`, `saveRecord`, `selectRecord`, `updateEntry` on the records, plus the migration. The signatures are unchanged.
- `gamma-world/load-inventory.js`: random pile ids.
- New `test/save-store.test.js` (6 tests); `test/encumbrance.test.js` uses the pile's own id. Suite: 299 passing.

## Next
- A server API with the same five records: Cloud Functions that check a record's revision and resolve rules (travel, trade, fights) server-side, so the browser only sends commands.
- Parties of player characters: `partyId` on a character makes fights and facility copies belong to the party.
