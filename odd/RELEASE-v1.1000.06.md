# OD&D MMO v1.1000.06 — Phone combat controls

This cumulative patch includes v1.1000.05. It was prepared against main at 76bf2ce6241315f78313734044aed246f1761b8b.

## Installation

Extract over the repository root. If the OD&D server is still at v1.1000.04 or earlier, run odd/functions/deploy.bat first. Publish odd/combat-grid.html through the normal website workflow, then reload open tabs. The expected versions are page v1.1000.06, server v1.1000.05 and shared rules 0.49.0. No new server deployment is needed if the v1.1000.05 functions are already deployed.

The included v1.1000.05 notes describe the earlier changes. The versions here supersede the page version in those notes.

## Playing on a phone

- Tap Tracker on the map. Tap a character to select or an enemy to target and close the tracker. Phone sizing stays independent of desktop preferences.
- Tap Cast, then tap a square to preview the area. Tap another square to move it. Place Spell saves the aim. Confirm Spell or Confirm Risk commits the order.
- After combat, the dungeon turn controls sit above the party list. Expand a nearby door to listen or force it.

## Verification

Tested through local Chromium touch emulation at 320, 375 and 390 CSS pixels wide with a seeded Fosscraig encounter. Tests included a victory with dungeon return, a total party loss, and a rejected aim in rock. Live Firebase and physical mobile devices remain untested.

## Commit message

    feat(odd): streamline combat and adapt dungeon controls for phones

    Keep targeting on the acting character and show spell risks before commitment.
    Add round summaries and validated choices for helpless dungeon defenders.
    Fit combat controls to narrow screens and restore dungeon actions after battle.
    Include v1.1000.05 functions and v1.1000.06 client regression tests.
