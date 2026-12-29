# RD5 • Factions, territory and population

Extract at the repository root over RD4 (9c88c3d) and publish the GCC files together.
Refresh open tabs before entering a named site. Existing campaign floors
initialize automatically. The lease, floor payload and Firestore rules stay in place.
Personal dungeons and authored adventures keep their existing encounter rules.

## At the table

In a named dungeon, open GM tools → World → Factions & territory. The diagram
shows home rooms, passage connections, and leader seats outlined in gold.
Arrows mark landings and stairs. Gray rooms have no active faction residents.
Lost includes deaths, flight and surrender in the current generation of each
lair. The eight most recent changes use cumulative full weeks checked on that
floor. Open the panel again to refresh after a fight.

Each floor has its own bands. Goblins, hobgoblins and bugbears share the Red
Spear banner. Orcs, kobolds, gnolls, outlaws, ogres, trolls, dwarves, gnomes
and elves have their own banners. Other creatures appear by species and
remain independent. Roaming visitors, GM placements and NPC parties have no
claims. A resident on patrol still counts once in its home room.

Players see the banner on contact. Visible organized allies within 60 feet
of the party can join an encounter. Other groups within 20 feet may still
join at contact. Inside a held room the nearest reachable mobile defender
of that faction gets first call on a successful RD4 patrol check. Normal
open-path and sight checks still apply.

## Campaign house rules

- The largest holding supplies the initial leader. The leader participates
  in existing home-group morale checks. Loss suspends expansion until the
  end of the next processed week, when survivors can choose a successor.
- Only RD3 vacancies roll for new groups. Each gets a one-in-six chance per
  full week away, up to two arrivals per floor per week and 52 weeks per visit.
  A saved expedition can resume safely without running those checks.
- A led faction can send one to four new settlers from a holding with two
  or more active members. Bigger groups get more weight up to eight. Direct
  neighbors get twice the weight of those across one empty room. Expansion
  uses generated connections, independent of temporary door positions.
  Uncontested vacancies without a source use the RD3 encounter table.
- One floor-wide one-in-six roll each week can add one recruit to a surviving
  organized group with casualties and space. Recovery stops at starting
  strength or four recruits per lair generation, whichever comes first.
  Existing member indices, wounds, bodies and XP flags stay in place.
  Only new groups qualify for RD3 replacement caches.
- Competition happens over vacancies. Factions do not resolve battles against
  other occupied rooms while the party is away.

## Verification

Run node gcc/tests/rd1.cjs, rd3.cjs, rd4.cjs and rd5.cjs from the corresponding
paths. The RD2 browser harnesses use a local Firestore emulator and Chromium.
The four-PC test creates Goblin outpost with seed clan1, stages casualties,
advances 52 weeks and verifies succession, recruitment, expansion and an
immediate return. Use a disposable emulator project for these tests.
