# RD5.2 — Monster populations and reinforcements

Apply this package over GitHub main at 1cc79f5. Extract at the repository root,
publish the seven runtime files together and refresh open tabs. The new script
is gcc/adnd-dungeon-population.js. The existing campaign floor payload stores
the changes. No Firestore rules deployment or manual conversion is needed.

## GM tools → World → Monster population

Use these controls outside combat in a shared, named random dungeon. The game
checks campaign GM access before applying a change.

* **Restock room** rolls replacement inhabitants for the selected cleared
  monster room on the current floor.
* **Restock dungeon** asks for confirmation and processes all eligible cleared
  holdings on explored floors. A saved floor whose map is unloaded receives a
  pending order that runs once when its geometry loads. Unexplored floors keep
  normal initial generation.
* **Move residents** transfers the requested number of ordinary, available
  residents from their home room to a cleared holding or a holding of the same
  tribe and monster kind on that floor. A new outpost keeps the source tribe.
  Officers, their retinues, prisoners, incapacitated monsters and patrols are
  unavailable. The GM decides whether the route and circumstances allow the move.
  This is a GM edit, not simulated movement through doors or walls.
* **Automatic restocking · house rule** defaults to **Off**, including on
  older saves. The setting applies to one dungeon across all its floors.
  Turning it on retains RD3's 1-in-6 check per vacant room per full week away,
  up to two placements per floor per week and 52 weeks per visit. Reopening
  a saved expedition does not trigger extra rolls on the resumed floor.
  The switch does not disable the separate RD6–RD8 clocks.

A cleared holding has a previous resident group whose members are all dead or
gone. Surviving patrol members, prisoners and visitors prevent replacement.
Scripted, quest, unique, boss, sealed, entry and stair rooms are excluded.
Fresh groups must fit in full. Dungeon-wide orders skip unsuitable rooms. A
single-room order reports insufficient space. The dungeon layout, surviving
groups and original hoard receipts are preserved. True replacement encounters
use the existing RD3 cache system. Moving residents never creates a new cache.

## Rules and scope

The AD&D 1e Dungeon Masters Guide section “Monster Populations and Placement”
describes slow migration, nearby excess population and deliberate restocking.
OSRIC 3.0 GM's Guide sections 2.7.3.1 and 2.7.3.2 supply dungeon encounter
counts by level. Restocking uses the existing room (Lair) column. Wandering
encounters use Wandering and no longer have an eight-creature cap. If the
entire wandering group cannot fit on the qualifying approach, it is not placed.
The separate manual monster book placement limit is unchanged.

There is no weekly grant of replacement troops. A transfer preserves current
and maximum HP and XP payment status. The source slot is retired to preserve
existing indices. Pre-update recruits and claims remain in saved rosters.
This update does not rewrite original seeded layouts, wilderness population
rolls, the RD5.1 leadership profiles, RD6 battle resolution, RD7 diplomacy,
RD8 missions or treasure awards.

## Checks

Run the Node suites in gcc/tests (rd1, rd3 through rd8 and rd51). The rd2.py
and full-rd2.py tests use disposable Firestore emulator data and Chromium.
The latter uses four PCs and exercises room and whole-dungeon orders, the
weekly toggle, migration and reinforcement, casualty persistence and reloads.
