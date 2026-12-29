# RD9.1 — Trade and services during parley

Extract at the repository root over e9a7f86 (RD8.1). Publish adnd-game.html,
adnd-dungeon-council.js and adnd-dungeon-bargains.js together. Refresh open
tabs. No Firestore rules change or data migration is needed. The earlier
RD9 draft is absent from this baseline and should stay unloaded.

## Example encounter

1. Outside combat, inspect a visible resident of an organized tribe and
   choose **Parley → Trade and services → Discuss an exchange**. A player
   might offer rope for directions to a ford.
2. The GM can offer terms directly there or respond to a request under
   **GM Tools → World → Diplomacy → Party dealings and offers**. Select
   the correct party and tribe. Under **GM response**, identify the NPC,
   enter what each side provides, and reply or refuse.
3. The original party can accept or decline in Parley with that resident.
   **Factions** shows a read-only history on this floor. A different
   leader can speak for the same PC roster. Another member of the same
   tribe cannot take the resident's place automatically.
4. Resolve delivery at the table. Apply any actual coins, gear, spells,
   time or other effects separately. In **GM response**, enter the outcome
   and choose **Record delivery** or **Cancel agreement**. Recording delivery
   never charges the party, grants XP, heals a PC or reveals the map.

If a resident dies or disappears, the GM can still refuse pending requests,
withdraw offers and close agreements through the party dealings screen.
The GM and players on different accounts take turns holding the existing
named dungeon session. Leave the dungeon to release it for the other account.
Like diplomacy, records are part of the shared floor payload. The app checks
campaign GM access for NPC decisions. Firestore does not adjudicate individual
terms within that payload.

## Rules and scope

Use the existing reaction procedure when the outcome is uncertain (AD&D 1e
Dungeon Masters Guide, Encounter Reactions, and OSRIC 3.0, NPC and Monster
Reaction). The GM decides whether the parties can communicate, whether an
NPC has a reason to bargain, and what the NPC knows, owns or can actually
do. Use the appropriate rules for any agreed service, including the OSRIC
3.0 Gamemaster Guide section 2.2 for hirelings where applicable.

No shop inventories, price schedules, weekly resets, reputation benefits,
automatic intelligence, passage or treatment are generated. The exchange
record is a play aid. Town shops, hirelings and RD8.1 awards remain separate.

## Verification

Run node gcc/tests/rd9.cjs for transition and visibility checks. Run
gcc/tests/full-rd2.py with local Chromium and a disposable Firestore emulator
for the four-PC request, GM check, response, acceptance, manual delivery,
refusal by the party and reload scenario.
