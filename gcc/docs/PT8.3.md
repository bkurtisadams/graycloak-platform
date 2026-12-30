# PT8.3 — Treasure traps and GM rulings

Extract at the repository root over 2b20d9a. Deploy all five runtime
files together, including adnd-treasure-traps.js. Refresh open game tabs.
No Firestore rules or schema migration is needed.

## GM preparation

In a generated dungeon, use GM tools → World → Treasure traps to set
effects on the current level. The list includes container IDs. Choose
Review, enter the effect, then Save effect. The same control is available
from GM review beside the container.

The supplied AD&D DMG table V.I and OSRIC D-10 cover the same guards
in different orders. Existing OSRIC die ranges and stored rolls remain
unchanged. The game uses the actual guard description. A blade cuts,
a projectile pierces, a stone block crushes, and a trapdoor risks a fall.
Automatic weapon dice and lethal poison are not assumed.

Gas, poison, a venomous creature, a Symbol or an unknown guard requires
a GM description before interaction. Set these before play to avoid
interruptions. A campaign GM can use a manual description, specify
direct damage dice, or choose a save vs poison and the consequence of
failure. Poisoned needles and contact poison require the poison save.
Damage input accepts forms such as 1d6 or 2d4+1. The GM must determine
the details of other saves and area effects.

## Playing

Search the room to discover hidden treasure. Click the container and
choose an acting character. An available thief is selected by default.
A routine room search does not identify the guard. A personal PC or
classed companion must be conscious, nearby and able to act.

Choose Check for traps. If a mechanism is found, choose Remove trap
or leave it alone. Opening a container is a separate choice. A failed
inspection does not fire a trap and does not guarantee safety. Each
character has one attempt at each task for that container. Attempts,
pending incidents and cleared mechanisms persist with the hoard.

A failed removal always activates the trap. This is the campaign's
approved house rule. Opening a guarded container pauses collection.
Contact poison on the treasure itself intercepts Take selected before
coins, items or XP move. The selected carrier is recorded as the handler.
A pending incident cannot be rerolled by closing the window.

## GM workflow

Use GM review at the container, or GM tools → World → Treasure trap
rulings on the affected floor. A campaign requires GM access. Named
dungeons still use a single active expedition. If a different GM needs
to enter the site, the first expedition must release it first.

A failed removal targets the character who attempted it. An opening
incident names the opener. Contact poison on treasure targets the first
carrier. The poison save uses the victim's sheet or best trained class save
and the game's protection modifiers. A missing save requires a ruling.
The stored save and any specified damage dice are rolled once at activation.

Confirm or adjust the HP amount in GM review. Record a ruling and select
Safe to collect or Still guarded. Recording the ruling applies entered HP
damage to the original victim in the same party. No damage is applied
to another expedition's PC. Resolve remote victims, non-HP effects,
other targets and spell conditions separately. A ruling never moves loot
automatically. Closing without submitting leaves the incident pending.
Explosive Runes uses the 1e Players Handbook spell description. The GM
confirms reading and handles the area effect and any destroyed writing.

## Rules and scope

* OSRIC 3.0 Player Guide, Traps and table 1.3.10.4B. Use the existing
  thief skill profile and assassin progression. Detection and removal
  are distinct checks. The game charges one round per action using
  its exploration clock and Search encounter checks.
* AD&D 1e Players Handbook, Finding/Removing Traps. Keep individual
  attempts separate. Detection applies to mechanisms. A thief cannot
  remove a spell, animal or contact poison by rolling Traps.
* OSRIC 3.0 Gamemaster Guide, D-10 and D-11. Preserve generated guards
  and hiding places. Unspecified effects remain for GM adjudication.
  For symbols, runes and trapdoor geometry the GM determines whether
  the attempted interaction met the trigger. No invented proximity zones.
* This update covers generated dungeon treasure, including surviving
  guarded hoards in older saves. It does not regenerate previously
  collected treasure, change floor traps or modify restocking.

The GM check protects the game UI. The existing Firestore floor payload
is still client-managed by the active expedition. No new server-side
authorization or secret storage is introduced.

## Regression

Run gcc/tests/pt83.py using the PT8.1 Playwright and Firestore emulator
setup on a clean database. The test places four PCs beside the generated
gas container in PT8-95, controls skill rolls and isolates patrols.
Additional fixtures exercise the D-10 table and GM decisions.
Run gcc/tests/pt82.py and gcc/tests/pt7.py for ordinary loot and exits.
