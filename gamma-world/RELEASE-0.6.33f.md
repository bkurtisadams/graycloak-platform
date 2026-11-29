# Gamma World v0.6.33f: Unified Canvas and Token Controls

Install at the graycloak-platform root over v0.6.33e. The combined archive contains both application and rules package; the incremental archive contains changed/new files. GCC files and existing campaign saves are not replaced.

## Controls
- Click a token to select; click empty ground to deselect. Selected frame remains mounted with an empty state. Combat targeting remains independent of selection and activation.
- Left-drag a token to preview and request movement; release to commit legal movement. Escape cancels a drag. Right/middle drag pans whether selected or not. Right-click a token for its menu; double-click opens its permitted sheet.
- Square movement: WASD, Q/E/Z/C diagonals, arrows and numeric keypad. Flat-top hex movement: W/S north/south, Q/E northwest/northeast, Z/C southwest/southeast, A/D aliases southwest/southeast; arrow left/right keep to the row. Controls dialog allows custom letter keys per grid. K opens sheet (formerly C).
- Combat pace selector: Normal/Trot/Charge/Maximum. Shift requests trot; Ctrl requests charge where the browser delivers those combinations. Movement already spent and fastest pace used remain authoritative. Scene setup positions are free overrides. Only authorized active actors may move in combat.
- Exploration dragging requests a route, not teleportation. Each step processes travel time and existing encounters. Named landmarks retain click-to-select and explicit Go/Enter or second-click travel. Exploration currently has a survivor/party token, not a persistent NPC population. Combat remains on square tactical maps.

## Rules
- Normal, trot, charge and maximum multipliers are 1, 4/3, 2 and 5. Human baseline is 12 m per 10-second round, giving 12/16/24/60 m. Creature rates and mutation multipliers apply. Diagonal movement uses geometric distance and cannot cut blocked corners.
- Configured robot speed uses kph × 2.8 per round (30 kph = 84 m), not a biological pace multiplier. Generic experimental robot PCs retain a 12 m fallback unless configured. The lab inspector exposes normal movement, referee movement multiplier, and robot kph where applicable. No new robot bestiary or complete encumbrance calculation.
- Physical missile/energy attacks are blocked after trot/charge. Maximum-speed restriction for biological actors and applying the restriction to implemented physical projected mutations are automated-referee policies. Robots retain their printed move/fire exemption. Mental Blast is no longer incorrectly classified as a physical ranged weapon. Existing mental/physical action restrictions remain.
- Existing side initiative, activation queue, fatigue, round timing, melee reach and campaign consequences remain. No mandatory micro-movement for adjacent melee attacks. No automatic detection or patrol simulation in this release.

## Verification
- 186 application/rules tests passed, including six new movement/control tests and updated DOM contracts for drag-based placement and combat. One scene suite blocked by absent gcc/gw-authored.js in the supplied archive. Three lobby tests passed. JS syntax checks passed.
- Chromium navigation to the local test page failed with ERR_BLOCKED_BY_ADMINISTRATOR. Actual pointer capture, clipping, zoom, map scrolling and campaign exploration are not independently browser-verified. Test these on your deployment before starting v0.6.34.

## Smoke test
1. Open practice.html, choose manual setup and two opponents. Click blank ground, verify empty frame, pan right-drag. Select a token, pan again, and drag it to a free square. Try an occupied destination and Escape cancellation.
2. Begin combat; move the acting token with WASD or diagonals, verify remaining movement. Inspect another token and confirm movement does not affect it. Test all paces using a human with 12 m baseline and a missile weapon. Try a fast move followed by a shot; verify it is blocked. End Turn and check reset.
3. In the inspector set a movement multiplier of 0.5 and confirm reduced allowance. For a robot set 30 kph and verify 84 m and weapon use.
4. On play.html, select the survivor, drag across nearby hexes and use hex keys. Verify game time/encounters, no instant teleport, and selection/panning. Test entering and leaving combat; compare shared combat controls. Custom keys persist locally.
