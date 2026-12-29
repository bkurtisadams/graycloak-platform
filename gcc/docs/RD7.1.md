# RD7.1 — Negotiated diplomacy

Apply over main at 5658975 (RD6.1). Extract at the repository root. Publish
all five runtime files together, including adnd-dungeon-council.js, and
refresh open game tabs. Do not mix old and new clients on the same site.
No Firestore rules change or manual conversion is required.

## At the table

In a named dungeon, inspect a visible organized resident within the existing
60-foot interface range and choose **Parley**. The first-round declaration
panel also offers parley for a single visible tribe. Select a conscious PC as
speaker. The GM determines whether communication is possible and whether the
circumstances already establish the response. Use **Record offer** to leave
a proposal for review. Use **Roll reaction** when the response is uncertain.

The roll uses OSRIC 3.0 Player Guide tables 1.1.7a and 1.6.2.8a. The game
shows the d100, the speaker's Charisma adjustment, any GM adjustment, the
total and the reaction. The GM may enter applicable situational or loyalty
adjustments under AD&D 1e Dungeon Masters Guide, Encounter Reactions, p. 63.
The number is guidance. It grants no automatic passage or alliance. The
panel retains the last check for the party and tribe, with the home group
identified. Use **New meeting** to clear the current check for a fresh roll.

The GM may decide without rolling. Save a reputation note or negotiated terms
and grant or revoke passage. A GM grant during parley ends the encounter
without a victory award. Attacking after confirming the warning ends passage
and records the incident. There are no numerical standing changes.

## GM tools → World → Diplomacy

* **Tribal agreements** records a truce, alliance or termination for two
  resident tribes on the current floor. A pact clears an existing declaration
  of hostility. The territory map and optional RD6 warfare respect it. An
  alliance can provide mutual assistance but never transmits PC passage.
* **Party dealings and offers** lists proposals, reaction results, reputation
  notes and passage rulings. Conditions and duration are GM adjudicated.
  Update or end the agreement when the circumstances change.
* The party record uses the participating PC identities on this floor.
  Changing the party leader preserves it. Changing the PC roster selects
  a different record. Shared floor records are not private GM notes.
* The existing single-expedition lease still applies. A different GM client
  can review saved offers when it next holds the dungeon. This change does
  not add simultaneous remote adjudication.

## Archived records and RD8

RD7's automated score ledger, promotion thresholds, sponsorship, automatic
treaties and timers have been removed. There is no switch to restore them.
The first load of an older saved floor moves its complete diplomacy data
into renewal.factions.diplomacyArchive with the pre-processing week. The
next campaign save persists that conversion. The archived data has no
gameplay effects. The GM panel reports the number of paused missions.

RD8 offers, objectives, deadlines, cooldowns and payment processing are
suspended. The recorded deadline, snapshot week, objective progress,
pending claims and work history remain available for RD8.1. Paid rewards
and existing character receipts are untouched. Regular adventure quests,
RD5.2 automatic restocking and RD6.1 optional warfare are independent.

## Verification

Run the Node tests in gcc/tests (rd1, rd3 through rd8 and rd51). Use the
disposable Firestore emulator and Chromium for rd2.py and full-rd2.py.
The tests cover all 100 unmodified outcomes, applied modifiers, cross-account
isolation, party and treaty records, parley before and during combat, breaking
passage, archived deadlines and payment claims, and repeated visits.
