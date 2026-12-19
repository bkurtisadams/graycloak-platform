# Slice 14F — Named creatures in encounters

Install over v1.914.00 and hard-refresh both pages. No save conversion or Firestore rule changes are required.

## Playing

1. With GM tools enabled, create an actor from Monsters. Save the creature and close its sheet.
2. In a settlement or dungeon, drag its Actors row to an open square. Placement is hostile and uses normal encounter detection. A creature needs a playable combat profile, positive HP and no existing assignment. Road encounters and the outdoor hex map do not accept drops.
3. Switch off GM tools to play. Reopening the same character, scene and level restores the creature. Its actor record holds HP, position, defeat, flight, surrender and XP payment. Mid-round actions and temporary effects still follow the existing combat engine.
4. To edit or reassign it, use the GM's Actors tab in that scene outside combat. Open the sheet and choose **Remove from scene**. HP and the XP payment flag survive removal. Restoring HP does not grant another XP award. Assigned mounts remain in the mount system until released.

Dragging a monster template from Monsters still creates an ordinary encounter group. Undo placement applies to those groups. Named individuals use their own removal action.

## Sync scope

The signed-in GM's independent creature records use the private document at `users/{uid}/data/osric-creatures/campaigns/{campaignId}`. Sync runs on edits and checks about every 30 seconds while GM controls are available and combat is inactive. Local play works without a connection. The Actors pane shows sync status. Check for a successful sync before switching devices.

The last acknowledged list is compared with the local and remote versions. Concurrent edits to the same creature stop the transaction. Both versions remain in their respective stores. The conflict blocks further list sync until reconciled. Do not clear browser data to resolve it. The list must fit in one Firestore document.

This covers independent creatures, including their encounter placements. Existing company data, assigned mounts and active combat sessions keep their existing storage. It does not broadcast encounters between players. Local tests exercise the encounter engine and a simulated Firestore transaction.
