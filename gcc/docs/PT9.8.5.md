# PT9.8.5 — Separate Copper Vault and Moathouse entrances

Extract v1.1039.43 at the repository root over 5949e02. Publish greyhawk-map.html and adnd-map-dungeons.js together and refresh open map tabs. No Firestore rules, migration or gameplay rule changes are required.

The Copper Vault is a campaign dungeon created by the playthrough tests. In the standard map fixtures, Hommlet is at (-160, 70), the Moathouse at (-159, 69), and the Copper Vault now at (-159, 70). Both dungeons are one three-mile step from Hommlet. Terrain affects travel time.

## Existing games

The GM dungeon list flags shared subhexes. The placement form shows which mapped scene or campaign entrance shares the proposed location and asks before saving a new overlap. Deliberately shared sites remain possible. This is an editor check against the loaded map and dungeon list, not a database uniqueness constraint.

The patch preserves saved coordinates. To relocate an existing Vault, open Local · 3 mi, right-click the destination and choose **Campaign dungeons here**. Select **Edit** beside the Vault, then **Use selected hex** and **Move & save**. This preserves its dungeon ID, recipe and floors. A party already underground still exits where it entered.

## Verification

Run tests/pt92.py, tests/pt94.py, tests/pt981.py, tests/pt982.py and tests/pt983.py separately with fresh local Firestore emulators and Python Playwright per PT9.8.1. These cover placement warnings, authorized moves, four-PC entry and return, map time, exhaustion and coin settlement.
