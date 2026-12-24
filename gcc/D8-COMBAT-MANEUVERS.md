# D8 · Shared combat maneuvers

Apply the gcc directory over main at 5cc66e8 (D7). Finish old fights before deployment. Refresh every client, including the leader. Return to solo, ready equipment and rejoin the shared expedition so each PC supplies the new weapon and combat data. No Firestore rule changes. Keep the party leader online.

## Playing a round

1. During declarations, use **Melee or move** for the quick choice, select a prepared spell, or pick a maneuver and click **Declare maneuver**. Equipment, class, range and engagement affect availability. Choose a target for Charge, Close or Missile attack. Blocked shots show the reason.
2. Optionally expand **Contingency** before declaring. Choose one condition and a fallback of melee, guard, flight or passing. The leader checks it once at action time or when charged. A fallback still needs a legal destination or target.
3. On your segment, confirm a targeted maneuver, click a map destination, or select an enemy and attack. Parry and Set against charge resolve automatically. Use End turn if the planned action has become impossible. The designated player advances enemy and spell resolution.
4. A melee shift of at most ten feet must stay in reach. A longer move spends the action. Flee exposes you to free attacks at +4 and moves only your PC. Leader withdrawal ends the expedition fight for everyone.

## Adjudication and scope

- Combat uses the existing game profiles and shared five-foot grid. A charge follows a reachable path and resolves on its arrival segment or initiative, whichever comes later. It gives +2 to hit, reduces defense and has a ten-round cooldown. Charging foes can trigger a longer weapon or a set spear. Setting doubles a successful interception. Enemy movement resolves on the enemy segment.
- Heroic assault attacks eligible weak enemies on segment one. Multiple melee blows use segments 1 and 10, with 5 added for a third. Fractional rates alternate. Hold delays until segment 10.
- Only the weapon readied at entry is profiled. Bows and thrown weapons use range, ammunition, rate of fire and a risk of hitting friends in melee. A volley resolves together. Empty hands can punch. Thrown weapons are recovered on victory and lost on defeat or withdrawal. Avoid editing inventory while in the expedition.
- Negotiation is a campaign ruling using the road reaction bands, Charisma and a −25 hostility modifier. One attempt per encounter with people. Turn undead uses the bundled OSRIC table once per eligible character per encounter. Fleeing undead and enemies granting passage leave the encounter permanently. They give no kill credit or loot. Destroyed undead count as kills.
- Door interaction remains available. Solo utility actions for bandaging, drinking potions, lighting lamps and extinguishing flames remain outside this patch. There is no mid-combat equipment switch. The full solo contingency menu and timed routing are also outside this release.

## Verification

Run node tests/maneuvers_d8.cjs with Node 24 from gcc. The D2 through D7 reducer checks also passed. The D8 checks include an inserted zombie using the actual turn table for a level 5 and a level 14 cleric.

Follow the D2 emulator setup with a fresh demo-d2 database for each run. Use python tests/spells_d4.py for the spellcaster party and add --martial for the spear and longbow party. The tests use live rolls, two isolated Chromium sessions, mocked identities, local sheet storage and the Firestore emulator with the project rules. Outcomes vary. The ammunition assertion requires at least one successful firing opportunity.

The spellcaster run cleared the Moathouse frogs and courtyard bandits with Nera at 7 HP and Bryn down. The final fighter run ended at 59 and 56 HP. Bryn's bow interrupted Hold Person. Five arrows were spent and 19 remained after reconnecting. Both clients agreed on board and log state. No live campaign was accessed.
