# EF4 · Character spell effects · v1.1039.53

Extract the ZIP at the repository root over EF3 (8cc1d86). Deploy the game, map, and scripts together and reload open tabs. No Firestore rules change is required.

Bless, Protection from Evil, Shield, Resist Fire, Haste, Strength, Invisibility and Mirror Image use the unified effects engine. The affected character carries the effect ID, source and target information, campaign timing and spell data. The engine reconciles the saved record with the campaign clock. Existing combat and sheet fields remain available for compatibility.

Invisibility lasts until broken or removed. Mirror Image keeps its remaining image count. Recasting replaces the prior instance of the same spell. The GM can inspect, suppress and remove effects and adjust timed durations. Prayer remains an area effect. Monster effects and shared multiplayer combat are outside this migration.

Older character saves migrate on load. The migration keeps remaining time, rolled bonuses, image counts and known caster names. Missing caster IDs remain unknown. Loading does not repeat casting side effects such as Haste aging.

## Verification

From gcc, run `node tests/ef4.cjs` for lifecycle and migration checks. The existing Chromium and local Firestore emulator fixture in `tests/pt992.py` also checks party spell identity and expiry during the Copper Vault return, camp, settlement and reload.
