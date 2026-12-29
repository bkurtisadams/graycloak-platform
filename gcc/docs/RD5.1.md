# RD5.1 — Tribes and monster leadership

Apply the archive at the repository root over RD8 (c3a583c). Publish the four
runtime files together and refresh open game tabs. The named dungeon floor
snapshot still uses the existing Firestore rules. Personal expeditions and
authored dungeons are unchanged.

## Using the GM controls

In a named dungeon, open **GM tools → World → Tribal leadership** outside combat.
Select the room and encounter type, check the listed dice, then choose **Add
leaders**. The control appears for eligible groups. Installation requires the
campaign GM check. Existing room occupants keep their HP and positions.

The command group is added once. If the entire group will not fit, the roster
stays intact. Repeating the same choice in the same holding gives the same roll.
The gold outline in **Factions & territory** shows the living commander's room.
The command group can suffer casualties. There is no automatic election or
replacement of a dead officer. A later, independent settlement is a new group.

## OSRIC 3.0 GM's Guide monster entries

| Entry | Lair leadership | Other supported leadership |
| --- | --- | --- |
| Bugbear | Chieftain and sub-chief | Hunting party of 12 or more |
| Gnoll | Chieftain and 2d6 guards | Raiding party |
| Goblin | Chief and 2d4 guards | Raiding party or war party |
| Hobgoblin | Chief and 5d4 guards | Raiding party or war party |
| Kobold | Chief and 5d4 bodyguards | Raiding party |
| Orc | Chief and 5d6 guards | War party |

These choices provide officer and retinue combat profiles. They do not generate
an entire wilderness population, families, mounts, associated species, extra
hoards or new rewards. Unsupported groups receive no invented officer. The
existing campaign rules for recruitment, diplomacy, conflict and missions
remain in place. A tribe without a living commander cannot initiate actions
that already require a leader, including expansion and border attacks.

## Saved floors

Independent organized groups receive distinct names and identities within the
floor. A new outpost or captured room keeps its originating tribe. A fresh
settlement does not inherit its predecessor's reputation or agreements.

On an older floor, prior banner history stays with the former leader's holding
and recorded outposts. Older saves lack exact parent identifiers for outposts,
so those use their historical banner. If no seat is recorded, the first matching
group retains that banner. Other independent groups start separately. The old
elected monster keeps its original wounds and statistics.

## Verification

Run node gcc/tests/rd51.cjs for the 14 leadership profiles, independent tribes,
legacy records, GM access and space checks. The four-PC Chromium scenario in
gcc/tests/full-rd2.py uses the RD2 disposable Firestore emulator setup. It covers
GM designation, casualties, 52 weeks without succession, two orc tribes,
outposts, conquest, re-entry, diplomacy and mission hand-in.
