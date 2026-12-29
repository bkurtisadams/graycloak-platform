# RD4 • Wandering monsters, patrols and noise

Extract at the repository root on top of RD3 (7ea55c4) and publish the
updated GCC files. Refresh old browser tabs. These changes use existing
RD2 and RD3 floor records and permissions.

## Playing

In a generated dungeon, open the rest window for the next check and sound
ranges. Watch the log for wandering checks. The existing one-in-six check
runs at each half-hour boundary during walking, searching, camping and spell
study. Exploration already paid for its time. Interrupted rest and study
advance only to the encounter. A rotating lookout retains the existing
surprise benefit.

On a successful check, up to three mobile residents from one reachable
group within 120 feet investigate along open paths. They keep their wounds,
identities, XP records and positions. Other creatures in sight can join.
There is no extra lair treasure for a patrol. Patrols can pass out of sight
without combat. Movement uses encounter checks and noise events, without
a background simulation.

With no available patrol, a wandering group needs an unseen approach at
least 50 feet away and a reachable contact point. It uses the dungeon
level matrix and wandering numbers, skipping unsupported results. House
limits are eight figures or fewer if space is tight, one live visiting
group per floor and at least 24 hours on the visiting character's game
clock between new arrivals. A sealed area can therefore stay quiet on a
successful roll. Named sites use Firestore. Local generated dungeons use
the existing expedition save. Authored sites retain their earlier rules.

## Sound

- Normal footfalls carry 10 feet. Sneaking silences footfalls while the
  existing stealth, light and vision rules still apply.
- Searching carries 20 feet and opening a door carries 30 feet.
- After a fight, sound carries 90 feet and can draw a nearby group to
  investigate. It cannot start a second combat directly.

Sound follows open passages around corners. Walls and closed doors block
it. Patrol routes also avoid known and hidden floor traps, stairs, party
positions and other occupied cells.

## Verification

Run node gcc/tests/rd4.cjs for the corridor and table tests. Follow the
local emulator setup in RD2.md to run the expanded gcc/tests/full-rd2.py
test. It clears an existing floor, opens its doors and forces a successful
check during camp. It checks four combat declarations and saves a wounded
wanderer before leaving and returning. No production data is required.
