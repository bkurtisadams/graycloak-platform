# OD&D v1.1000.12 — Combat withdrawal, flight and pursuit

Based on graycloak-platform main c8ee02bb28a297daf76f4af8fa6419b6672f4a95. This is a changed-files archive.

## Install together

1. Finish any active battle before upgrading. Earlier fights lack the recorded route and map origin used by the new controls.
2. Extract at the root of graycloak-platform. Include odd/ and packages/odd-chainmail-rules/ and commit the new flight.mjs module.
3. Run odd\functions\deploy.bat on Windows. Wait for the odd Firebase Functions deployment to finish. Publish the updated browser files and shared rules together.
4. Hard refresh all clients. The version tooltip should show v1.1000.12 and rules 0.51.0 on both client and server. No database migration is required.

## At the table

During party movement select a mobile character and choose Retreat. Select the figures leaving. Only controlled figures can join your order. Players can issue separate orders or the referee can coordinate everyone.

- **Run back** uses a shared pursuit roll for the selected group. Choose this before moving or marking ready. Regroup along the known route if necessary. Occupied or closed passages block it. Force a door from an adjacent cell first. Flight can continue beyond the combat board along the recorded trail. Compare the slowest runner with the fastest pursuer. A failed breakout keeps the group in place and spends the move.
- **Withdraw on map** clears targets and sets Hold. Move each figure normally. Characters can escape separately while a rearguard keeps fighting. Moving through a door, rounding a walled corner or reaching stairs can break pursuit. Stop withdrawing from the same panel. A map move is resolved to its endpoint. Passing the same obstacle repeatedly does not grant extra rolls.
- **Distance** ends the fight automatically when every remaining mobile party member is over 90 feet from every pursuer and nobody is left helpless. A withdrawing individual can break away at that distance independently.
- **Doors** can be shut beside an empty ordinary doorway. Adjacent pursuers can reopen an unspiked door. Spiking consumes one iron spike. A spike that cuts off every route ends pursuit. Door changes last for the fight.
- **After escape** use Back to the dungeon to save the result. Escaped characters get no victory XP. Flight advances the dungeon clock one turn and doubles the next rest. Characters at different destinations form separate groups. If a tactical exit is off the original trail, the new trail starts at that square. Surviving room defenders retain wounds. A fleeing party can encounter the surviving wandering band again at its encounter square.

## Rules and implementation choices

Book III, page 12 gives the distance and obstacle checks. Pursuit continues on 1–2 on a d6 at corners, ordinary doors and stairs, and only on 1 at secret doors. Reaching stairs checks pursuit on this level. Use the existing stairs action for travel after settlement.

Run back offers a distraction from the selected character's pack. A food drop costs one ration pack, treasure costs 1 gp and burning oil costs one flask. These amounts and the failed-breakout movement cost are gameplay choices. The existing reaction tables resolve distractions. Food chances are 90%, 50% and 10% for mindless, bestial and intelligent pursuers. Treasure reverses those chances. The existing oil ruling gives 75% for mindless and bestial pursuers. A failed distraction still spends the item.

## Verification

    node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js

Suggested commit

    v1.1000.12 Add dungeon retreat, pursuit checks and persistent escape outcomes
