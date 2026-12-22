# OD&D v1.1000.11 — Dungeon combat

## Install

1. Extract into the root of graycloak-platform. Keep both odd/ and packages/odd-chainmail-rules/ together.
2. Between fights, run odd\functions\deploy.bat on Windows. This rebuilds the bundled rules and deploys the odd Firebase Functions. Wait for success.
3. Publish the updated web files including packages/odd-chainmail-rules/ through your normal hosting workflow. Have all players hard refresh their game tabs. Confirm the version tooltip shows page and server v1.1000.11 with rules 0.50.0. A mismatched page will be refused until both deployments and refresh are complete.

No database migration. Existing fights retain their old terrain data. Start a new dungeon encounter to see thresholds and stairs.

## Play

- Dungeon fights share exploration stonework, floor and class symbols. Three tactical cells span a ten-foot square. Hover a token for its name or use the Tracker. Use Fit fight after moving the tracker.
- Wandering encounters place the party three abreast along its recorded path. Pairs use the two outside cells. Tight corners, short trails and occupied spaces can require a fallback position. Stocked room deployments are unchanged.
- During movement select a party member, move alongside a closed ordinary door, click the door and choose Force. The server rolls once per character per round. Humans and other standard characters succeed on 1–2, halflings on 1. This combat timing is a game convention. No extra movement cost is added for the attempt. The roll locks ordinary move undo. An opened door stays open to both sides for this fight. Monsters can pursue through it.
- The battlefield still covers 180 by 100 feet. One-way doors, unknown passages and exits beyond that battlefield cannot be forced using this control. An open corridor permits tactical movement. It does not automatically end the fight or relocate the party after settlement.
- Defeat shows the round and downed characters, with the existing return, successor or replacement action for the current user.

## Check

Run from the project root with Node.js.

    node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js

For an in-game check, walk through a door and trigger a fight with both sides of the threshold explored. Select an adjacent figure during movement. Check the roll in chat and the corridor after success. Confirm another player sees the same door state.
