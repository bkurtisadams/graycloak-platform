# PT9.4 — Enter and leave campaign dungeons on the 3-mile map

Apply at the repository root over PT9.3 (f6494f6). Publish the updated
gcc files together and refresh open game and map pages. This uses the
PT9.3 Firestore rules. No additional rules deployment or migration is needed.

## Playing

1. Have the GM place an entrance and enable **Show on player maps**.
2. On Local · 3 mi, select the marker and use **Plan route**. Finish the
   journey at the entrance with your solo PC or assembled personal party.
3. Select the marker again, or open the party card and choose
   **View entrances**. Click **Enter dungeon** beside the desired name.
4. To leave, reach a surface exit on level one and choose **Climb out**.
   The map opens at the original subhex. Travel back to Hommlet normally
   for treasure settlement.

The game checks the current public marker in the transaction that reserves
the dungeon. The return point travels with the character's saved scene
and stays independent of later GM edits. The shared floors do not store
a party's return point. Ordinary saves and stair changes retain it.
An occupied site uses the existing expedition lock. After an abrupt
disconnect, the last lock can take up to two minutes to expire.

The Road East, local expeditions and older saves without a map origin
retain their previous exits. This update does not add entry for synchronized
multiplayer parties or change travel rates, recovery, loot or encounter rules.

## Verification

From gcc run node tests/pt91.cjs. Run tests/pt94.py with Python Playwright,
CHROMIUM and RD2_SDK as in PT9.1 and a fresh demo-rd2 Firestore emulator
on port 8133 with the repository rules. The test uses separate GM and
player emulator identities, four local sheets, the actual map and a named
crypt. It moves the shared entrance while the party is underground, closes
the session cleanly before reloading, exits, checks all four locations and
rejects stale and private markers. Run tests/pt81.py and tests/pt93map.py
for departure and marker regressions.
