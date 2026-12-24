# D2 shared expeditions · v1.1027.00

## Install

Copy both folders to the repository root. Publish the updated Firestore rules for the AD&D project separately from the web files. The two rules files are identical. Refresh both browsers and check for adnd-game v0.73.0.

## Play together

1. Use two separate browser profiles with different campaign players and assigned PCs. Form a party and accept the invite. Equip melee weapons and prepare spells before joining.
2. Travel to the same dungeon independently. At the Moathouse or Abbey, open Party (P). The party leader opens **Shared dungeon** first. Each player clicks **Join expedition**. Check the joined count before moving. A fight blocks new entrants.
3. Click a reachable empty square to move. Click a nearby door to open or close it. Search near hidden doors. Gather at stairs for the leader to move the group.
4. Check the name beside the round. Select a foe on the map or in the list. Attack, cast before moving, guard or end the turn. Attacking or casting finishes your turn automatically. To heal, choose the cure beside a wounded ally within 10 feet.
5. Keep the leader's expedition open. If the leader disconnects, resolution waits for their return. Reopen the same site and party to resume. Check the log before retrying. The leader can pass a missing turn or withdraw the party. Pause view leaves your token in play.
6. Outside combat, choose **Return to solo** and then Close. The leader should close last. Shared doors, kills and monsters persist for that party and site. Your solo position and encounters stay separate. HP, prepared spell uses and awards follow your PC. A downed PC leaves with 1 HP and a recovery period.

## Scope

This first shared mode uses a simpler side-initiative fight with fixed dungeon groups, melee, monster attacks, Magic Missile and the three cure wounds spells. It does not mirror solo declarations, segments, special abilities, missiles for PCs, followers, personal fog, traps, wandering monsters or the entire spell library. One group fights at a time. Eligible monster treasure is divided automatically on victory. The frogs carry none. Individual advancement modifiers can change XP credited to the sheet.

Only use one active session per PC. Keep party membership stable during the expedition. The leader is trusted to resolve combat and players provide their own character stats. This is cooperative play with no automatic host migration. Firestore stores revisioned snapshots and player orders. Each browser applies its own cumulative reward receipt to its character. Cloud character sync is separate from the expedition transaction.

## Repeat the local playthrough

Use an empty Firestore emulator for project demo-d2 on 127.0.0.1 port 8242 with gcc/firestore.rules loaded. Install Python Playwright and Chromium. Point D2_SDK at a folder containing Firebase 10.12.2 compat browser scripts named app.js and firestore.js. Run `python tests/shared_dungeon.py` from gcc. Optionally set D2_CHROMIUM to a Chromium executable. Restart the emulator with empty data between runs.

The test uses mock identities and loads the scene directly. It exercises the Party window, orders, denied writes, combat, reconnects, rewards and a shared door. Dice are live. A loss or an obstructed approach can require another route. Use the manual steps above to check production sign-in and real campaign sync.

For an offline check, run `node tests/shared_dungeon.cjs` from gcc. It loads both maps, checks turn and withdrawal restrictions, and simulates replaying a bandit reward with a test sheet. The browser playthrough also checks withdrawal if the gate alerts the bandits.
