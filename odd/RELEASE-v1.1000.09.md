# OD&D MMO v1.1000.09 — Return to the dungeon

Apply this client update to main at 2f39e9654b77db17b5e0e6a11475342fae3b3dd6 (v1.1000.08). Extract at the repository root, commit and publish the site, then reload open tabs. The server remains v1.1000.07 with shared rules 0.49.0. No Firebase Functions deployment is needed for this update.

## After a fight

- Back to the dungeon keeps the surviving character you were playing. The compact result names a single casualty or counts multiple losses. It flags survivors at one-third HP or less, with the current character first.
- Battle report shows HP at settlement and XP for your participating characters. Dismiss the summary with × to reclaim the space.
- Recover gear lets you choose a surviving carrier. The server checks that character's location and permissions. After a partial transfer the remaining items refresh in place. The character sheet retains its pack action.
- Actors offers replacement, heir and unfinished draft choices when applicable. A player with no survivors still has the existing replacement flow.
- Tap the active party on the map to check the names in marching order. Open Referee to change visibility or visit the referee map.

## Commit message

    v1.1000.09 Compact the post-combat report and simplify gear recovery

    Keep surviving characters in the dungeon and flag casualties and low HP.
    Choose a carrier in one recovery dialog and refresh partial transfers.
    Move optional replacements into Actors and collapse referee controls.
    Test return selection, party markers and movement after a casualty.
