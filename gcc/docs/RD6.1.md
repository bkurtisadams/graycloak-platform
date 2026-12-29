# RD6.1 — Meetings, warfare and territorial control

Apply over RD5.2 at 93e6c20. Extract at repository root. Publish the five
runtime files together, including gcc/adnd-dungeon-conflict.js, and refresh
open tabs. No Firestore rules update or manual migration is required.

## GM tools → World → Territorial conflicts

Use the panel outside combat in a named campaign dungeon. The game checks
campaign GM authority before saving. Choose groups from two distinct resident
tribes on this floor. Room numbers identify the groups' home holdings. The
GM establishes whether they actually meet, including routes, doors, patrols,
and what each side can see or hear.

* **Mark hostile** and **End hostility** record a continuing dispute between
  the two tribes. The map marks hostile borders red. Adjacency and past
  fighting alone do not confer enemy status. A current pact takes precedence.
  Rival reputation awards and new raid and leader-target missions use declared
  hostilities. Previously accepted missions retain their existing terms.
* **Roll orc meeting** is specific to different orc tribes actually meeting.
  The AD&D 1e Monster Manual entry for Orc gives a 75% chance of fighting.
  Use **Under common control** instead if a powerful leader on hand has the
  force to restrain both tribes. The OSRIC 3.0 GM's Guide Orc entry (p. 211)
  describes horde rivalry and outside control. The percentage comes from AD&D.
  No other monster uses this roll. A roll records the encounter only.
* For other encounters use the monster descriptions and adjudicate the
  circumstances. **No fighting** records a peaceful meeting. For a fight,
  resolve the action at the table, then expand the groups and enter remaining
  HP or mark individual residents as fled. Zero HP records a death. Save the
  battle result with an optional note. The shared floor retains the last 12
  GM reports separately from automatic battles. No PC XP, mission credit or
  body loot is awarded for GM-recorded losses.
* Clearing a holding does not transfer ownership. Under **Monster population**
  use **Move residents** to occupy a vacant room with surviving troops. RD5.2
  checks occupants, available personnel and space. Original hoards stay put.

## Optional house rule

**Automatic warfare** starts off in new and existing dungeons. It is saved
per dungeon and independent of automatic restocking. Enabling it restores the
RD6 weekly simulation detailed in the historical RD6.md, including attacks
between adjacent groups without a pact, the abstract combat formula, losses,
cooldowns and occupation. It does not require a declared feud. Time accrued
while disabled is excluded. Turning it off preserves prior outcomes and stops
new simulated battles. RD7 diplomacy and RD8 mission clocks are unchanged.

## Verification

Run node gcc/tests/rd6.cjs and the other RD tests. The four-PC Chromium
scenario in gcc/tests/full-rd2.py uses disposable Firestore emulator data.
It checks a year of inactivity, opt-in warfare, GM authority, orc control,
saved losses, territorial occupation and downstream reputation and missions.
