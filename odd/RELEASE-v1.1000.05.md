# OD&D MMO v1.1000.05
## Combat controls and dungeon aftermath

Based on graycloak-platform main at 76bf2ce6241315f78313734044aed246f1761b8b. The shared rules package remains 0.49.0.

## Installation

1. Extract the ZIP over the repository root. Keep the odd/ folder structure.
2. Run odd/functions/deploy.bat from Windows to build and deploy the OD&D functions. Check that the build reports rules 0.49.0.
3. Publish the updated odd/combat-grid.html through the normal web workflow. Reload open tabs. The page and world server should both show v1.1000.05.
4. If the server still reports rules 0.47.0, check that the deployment used the updated repository and the Firebase project serving this game. The version check remains in force.

## Playing

- Click a friend to select and an enemy to target. The tracker supports the same interaction. T over a token toggles targeting. Use right-click for the context menu. The desktop tracker opens automatically at widths of 1000 px or greater unless previously docked.
- Drag to move, then hold position or finish movement. During orders, choose a target on the map, in the tracker or from the action bar. Check the primary button before submitting.
- Area spells show affected enemies and name allies at risk. Reposition changes the template before committing. An aimed spell with allies in its area shows Confirm Risk.
- A sleeping opponent requires a deliberate target or an explicit party decision. The party caller or referee can resolve a dungeon room when all remaining opponents are helpless. Continue manually keeps ordinary rounds available.
- Dispatch sleepers uses normal melee resolution. Bind prisoners records living prisoners in the room and removes them from its active defender count. Both require adjacent party members and allow one opponent per available character per round. Binding is a game ruling. It consumes no inventory, grants no kill XP and adds no prisoner escort or ransom system.
- Leave them preserves surviving defenders and their wounds for a future fight. The room remains uncleared. Wandering encounters and referee-created battles keep their existing flow.

## Verification

Run from the repository root.

    node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js
    npm run build --prefix odd/functions

The seeded Fosscraig tests cover all three party outcomes, authorization, stale submissions, duplicate settlement, HP, XP and spell use. Browser checks used local in-memory services and simulated network delivery. Live Firebase deployment and network timing were outside this test.

## Commit message

    feat(odd): streamline combat turns and dungeon aftermath (v1.1000.05)

    Keep the attacker selected when targeting from the map or tracker.
    Stabilize the camera, show legal attacks and warn about friendly fire.
    Summarize rounds and let the caller resolve helpless room defenders.
    Cover targeting, spell previews and all three outcomes with regression tests.
