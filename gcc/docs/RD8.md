# RD8 • Faction missions and rewards

Extract at the repository root over RD7 (c200817). Publish all changed GCC
files together, including adnd-dungeon-missions.js. Refresh open game tabs.
No Firestore rule changes or migrations are required.

## Taking a job

In a named dungeon, inspect an organized resident within 60 feet and in direct
sight. Choose **Parley**. First-time passage grants the +1 standing required
to see work. Available jobs depend on the living population, treaties and
your standing. One signed-in player may have one mission per named floor.
Changing the lead PC before hand-in keeps that player's progress.

Open **Factions** or **Journal → Quests** on that floor for the current
objective. The Factions panel also supports abandonment and shows the last
six outcomes. Return to any surviving member of the issuing banner and
choose **Parley → Collect reward**. If the issuer disappears after the
objective is complete, use Factions to collect directly.

| Job | Objective | First-floor payment | Standing |
| --- | --- | --- | --- |
| Beyond the watch | Walk into two different rooms after accepting. The starting room, landings and stairs do not count. | 4 gp and 20 XP | +1 |
| Under a white flag | Parley with the named faction and deliver the letter. This creates a shared three-week truce immediately. | 8 gp and 40 XP | +2 |
| Break the raiders | Defeat at least one member of the named rival in a victorious battle. | 10 gp and 60 XP | +1 |
| Cut off the head | At +3 standing, hunt the named rival's leader. Defeating a rank-and-file member cannot finish the job. | 15 gp and 100 XP | +2 |

Gold and XP scale by dungeon level. The current leader receives the gold.
Personal parties share XP under the existing town quest rules. The standing
bonus is separate from RD7 battle adjustments and respects the +6 cap.
Routed or surrendered foes count when newly overcome in a player victory.
Background warfare gives no bounty credit.

## Campaign house rules

* Unfinished missions expire after six processed weeks away. A lost target,
  a new pact between the factions or a hostile issuer can close a contract.
  Completed objectives have no deadline. Betraying the issuer forfeits
  unclaimed work. Renouncing passage alone does not cancel a job.
* After payment, that issuer offers new work after two processed weeks.
  Other friendly banners may still have work.
* Progress and payment reservations use the existing leased Firestore floor
  record. A reservation binds to the collecting leader and browser before
  local payment. The game saves the character receipt with gold and party XP.
  If interrupted, retry from Factions with the same leader and browser.
  Keep browser storage intact until payment is complete. Character data and
  campaign floors use separate saves, so a pending payment cannot be moved
  freely between devices.

## Verification

Run `node gcc/tests/rd8.cjs` for mission lifecycle checks. The existing
`gcc/tests/full-rd2.py` Chromium harness stages four-PC encounters and room
positions against a disposable Firestore emulator. It exercises bounty
credit, duplicate visits, reopening the floor, failed payment and retry,
repeat clicks, cooldown and delivery to a second faction.
