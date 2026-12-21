# OD&D v1.716.00 · Dungeon treasure and advancement

Built on graycloak-platform main 10d82f2f7a0612841a8278dfc553239d97ffad5d, including v1.715.00. Shared rules are now 0.49.0.

## Installation

Finish active fights first. Merge the ZIP at the repository root, keeping the odd and packages paths intact. Use the existing odd/functions/deploy.bat to deploy functions. Publish the odd client and packages/odd-chainmail-rules together through your normal website process and reload clients. No database migration or dungeon restocking is required. New fields are added on use. Existing room stock supplies the actual treasure. This update does not reconstruct past losses or awards.

## Play

1. Stand inside a room, clear its guards and choose **Search here** on a fresh turn. The same search checks nearby secret doors. A peaceful encounter alone gives no permission to take the inhabitants' property. A referee may resolve the room as cleared.
2. Use **Room treasure** to adjust gold and silver, check items and choose a carrier or split the load. **Take selected** takes a full turn. Both search and loading include wandering checks. If monsters interrupt, what you loaded stays in the pack. Unclaimed treasure stays in the room.
3. **Gear** separates your haul from your purse. All of it weighs something according to the existing item tables. Changes affect the slowest mover and combat movement. Split mode assigns heavy items first to whoever has the most space and shares coins among carriers with space. If the selected load cannot fit, nothing moves. Choose less or a specific carrier.
4. The stairs show estimated XP and advancement for the party as currently formed. **Climb out** settles each exiting carrier's haul once. The carrier keeps the physical items and coins. XP is shared by the living party exiting together. Split groups settle only the contents of their own packs. A dead carrier's cargo remains on that record and needs referee handling.
5. Check the journal and the sheet's **Last haul** line. Sell gems and jewellery at full value in a market. A payout too heavy for the seller goes to that town's inn strongbox if available. Resale awards no new XP. The referee can match an unidentified item ID on Gear to the private log, then use **Reveal**. Magic item powers and prices are outside this update.

## Rulings and accounting

- Discovery and loading each use one full turn. A room search from any room floor square finds available stock. The leader or referee allocates the physical treasure. Taking a load is transactional. The room revision rejects stale selections. Undoing a map edit cannot refill a claimed cache.
- Use 10 sp per gp, face value of gems and jewellery, and zero automatic magic-item XP. An unidentified item's true record stays with the server until revealed. The party journal records the haul and individual awards.
- Each source uses the existing individual opposition ratio, with the dungeon level as fallback for unguarded stock. Retainers receive half shares. Add fractional credit across loads before flooring each member's base award at exit. Apply the prime modifier and the same advancement rules as combat. No second kill XP is attached to room stock.
- Repeated descents share the same one-level ceiling until qualifying town rest. Racial limits still apply. Roll only additional hit dice and apply the change in fixed bonus. HP growth cannot be negative. Previewing awards spends no dice.
- Room stock is separate from loose battlefield loot. Existing combat proceeds from coins use the party's net gain, so circulating party money cannot generate treasure XP. This release does not convert all battlefield objects into permanent equipment.

## Verify

From the repository root run

    node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js

The added tests in odd/functions/test/delve-service.test.mjs exercise in-memory service transactions, including guarded stock after a controlled combat outcome. For a live smoke test, have a referee stock one empty room with treasure. Have a party search, leave some silver, exit, return for the remainder and verify both awards. Then sell a gem and confirm that the XP total is unchanged.

Suggested commit

    v1.716.00 Recover dungeon treasure, track carried loads and settle XP at the stairs
