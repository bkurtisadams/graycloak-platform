# RD7 • Diplomacy, alliances and player reputation

Extract over RD6 (87c9917) at the repository root. Publish all changed GCC
files together and refresh open game tabs. Existing named dungeon floors
initialize automatically. No Firestore rules changes are needed.

## Playing

Select your lead PC and open **Factions** to see the banners you know,
current agreements and the last six reputation changes. Inspect an organized
resident within 60 feet and direct sight, then choose **Parley**. During
first-round declarations, you can also ask for passage if all opponents
are active members of one banner and a representative is in sight and range.
A successful agreement ends the encounter without a combat reward.

One sponsor can grant the party passage for two full weeks away. Protected
residents stand down during patrols, detection and nearby combat. Attacking
one directly requires confirmation. Renouncing the agreement bars renewal
with that sponsor for two weeks. Sworn alliances last until renounced,
betrayed or lost through negative standing. They also grant passage with
the sponsor's current allies if those allies have nonnegative standing.
Faction allies remain independent residents and do not join the PC roster.

| Event | Standing |
| --- | --- |
| First agreement with a banner | +1 once |
| Complete a two-week passage agreement | +1 |
| Victory over a faction | −2 with the defeated banner |
| Victory over a known banner's rival | +2 with that banner |
| Victory over a known banner's ally | −1 with that banner |
| Attack a protected group | Set to −6 and break the agreement |
| Betray a sponsor's ally | Also −3 with the sponsor |
| Each fourth processed week away | +1 toward zero for negative scores |

Scores range from −6 to +6. Negative standing blocks negotiation. A rival
has a shared territorial border or a recorded conflict and no active pact.
The victory adjustment uses newly overcome enemies and counts each banner
once per victory. At +3, parley with your current sponsor to **Swear
alliance**. To earn trust peacefully, honor two successive passage agreements,
then request passage and swear allegiance.

## Treaties on a floor

At +1 with each of two active banners, parley with one to broker an eight-week
alliance if they have no pact. This affects everyone using this floor. Under
**GM Tools → World → Factions & territory**, green connections show alliances,
blue shows truces and red shows rival borders. The diplomacy section lists
remaining terms and recent treaty changes.

Before each weekly conflict check, factions with at least two recent clashes
may make a three-week truce. Factions with a common active enemy and no
recent fights against each other can ally for eight weeks. The floor has a
one-in-three chance of adopting one eligible proposal per week. Both kinds
of agreement suspend border warfare. Allies can reinforce each other within
the existing 60-foot sight rule. Truce partners do not reinforce each other.

These are campaign house rules. Each signed-in player's standing is scoped
to the campaign, named dungeon and floor. Changing lead PCs keeps that
account's agreements. The floor's shared Firestore payload includes the
per-account records, so separate standings do not imply private storage.
The existing expedition lease, campaign clock and 52-week catch-up limit
apply. Personal and authored dungeons keep their previous behavior.

## Checks

Run `node gcc/tests/rd7.cjs` for diplomatic terms, reputation and 200
protected border scenarios. The local Firestore and Chromium tests in
`gcc/tests/rd2.py` and `gcc/tests/full-rd2.py` cover separate accounts and
a four-PC expedition with staged encounters. Use a disposable emulator.
