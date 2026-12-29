# RD8.1 — Faction commissions

Extract over main 5aef5c7 at repository root. Publish adnd-game.html,
adnd-dungeon-council.js and adnd-dungeon-missions.js together and refresh
all game tabs. No database migration or Firestore rules change is required.
This supersedes RD8.md and the suspension described in RD7.1.md.

## At the table

1. In a named dungeon, meet a tribe through Parley. Outside combat, a GM
   can use **Offer a mission** there or select the recorded party and tribe
   under **GM Tools → World → Diplomacy → Party dealings and offers**.
   Enter the objective, required evidence, terms and any promised gold.
   For example, ask for the return of a missing envoy in exchange for a map.
2. Players use Parley with the issuing tribe to accept or decline and later
   report the result. On that floor, Factions and Journal → Quests show
   the agreement to the original PC roster, regardless of leader order.
   Parties can discuss changes through the existing proposal field.
3. The GM reviews the report, asks for more work, closes the matter or
   approves the result. Direct approval is available when the GM has
   witnessed the outcome. Record any goods, information, favors or other
   rewards in the ruling and deliver them manually. Record treaties and
   passage separately in Diplomacy.
4. If approved gold or XP is due, use Parley with the issuing tribe to
   collect. The current leader receives the agreed gp. The optional XP
   pool uses the existing company shares. For an unavailable tribe or a
   different roster, the GM can settle manually and close the record
   before a claim begins. Do not pay manually if a claim is in progress.

The GM and player use the existing exclusive site session in turn. Leave
the dungeon to release it for another account. The controls check campaign
GM status for rulings. As in RD7.1, the floor payload is shared game data,
not a private or server-adjudicated ledger.

## Awards and old saves

OSRIC 3.0 GM Guide §2.1.4 leaves mission XP to the GM. Both numeric fields
default to zero. Gold paid for services adds no automatic treasure XP.
Review qualifying recovered treasure separately under the normal return
and risk rules (AD&D 1e DMG pp. 84–85, Experience). No dungeon-depth
multipliers, reputation scores, automatic treaties, kill credit, timers
or procedural offers apply.

The old ledger remains read-only. Review the archive for pending payments
before reissuing any unfinished objective. A new claim reserves the leader
and browser in Firestore before the character transaction. Retry interrupted
collection with that leader and browser. A character receipt prevents
reapplying the same award after a missed final save. If the original
device is lost, reconcile both records before intervening.

Run node gcc/tests/rd8.cjs and the Chromium / Firestore emulator scenario
in gcc/tests/full-rd2.py to verify party visibility and settlement.
