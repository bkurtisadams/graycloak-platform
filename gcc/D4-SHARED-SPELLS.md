# D4 · Shared dungeon spells · v1.1029.00

Apply the gcc folder over D3 (0b369e5). Keep the enclosed runtime alongside the sheet source. No Firestore rule changes are needed. Have everyone refresh, including the party leader. Existing party members should finish combat, return to solo and rejoin to refresh their prepared spell list.

## Playing

Open Character → Spells → Prepare spells and check **Shared only**. Review your ready spells in Party before joining the Moathouse or Abbey. Cast before moving. A successful order spends one use and ends your turn, even when every target saves. The leader validates the choice at the current revision.

| Spell | Choose | Result |
| --- | --- | --- |
| Sleep | Select an enemy as the center | Rolls capacity separately for each eligible hit-die band within 15 ft. Weakest first. Lasts 5 rounds per level. |
| Hold Person | Select a person, then a list of targets | Nearest eligible additional persons are listed. Fewer targets improve the odds. Each saves separately. Clerics get up to three for 4 + level rounds, magic-users up to four for 2 rounds per level. |
| Bless | Check the names on the action | Allies within 25 ft outside melee gain +1 to hit for 6 rounds. |
| Shield | Cast on yourself | Base AC improves to 4 in melee, 3 against missiles or 2 against hurled weapons for 5 rounds per level. Better armor and Dexterity bonuses still apply. |
| Protection from Evil | Choose yourself or a nearby ally under Party | Evil attackers take −2 to hit for 3 rounds per cleric level or 2 per magic-user level. |

Zz means asleep and Ⅱ means held. These foes miss their actions but count as living until defeated. A melee attack finishes a helpless foe unless another active enemy threatens the attacker, in which case the attacker deals up to two full-damage blows.

The shared encounter uses turns. Effects include the casting round, persist through reconnects, refresh without stacking and end with the encounter. Shared enemies currently attack with weapons or natural attacks. There is no incoming enemy spell save or facing system for the other protective benefits. These five spells are combat-only in shared play. Solo rules are unchanged.

## Verification

From gcc, run node tests/spell_effects_d4.cjs, node tests/spell_targets_d3.cjs and node tests/shared_dungeon.cjs. Run python tests/run.py prepare_in_sheet for the solo sheet.

For python tests/spells_d4.py use the D2 setup with a fresh demo-d2 Firestore emulator on port 8242 and the repository rules. Set D2_SDK to the local directory with app.js and firestore.js, and D2_CHROMIUM to a compatible browser executable. Two isolated browser contexts use mock identities and local character storage with cloud sheet sync disabled. The script enters the Moathouse directly, uses the spell preparation and party controls, fights the frogs, reconnects, then casts Hold Person in the courtyard. Combat rolls are random and can change the sequence.
