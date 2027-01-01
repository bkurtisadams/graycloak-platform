# EF9 · Areas and local environmental effects · v1.1039.58

Extract at the repository root over EF8 (3661e35). Deploy the game and scripts together and refresh open tabs. Firestore rules are unchanged.

## Areas

Prayer and Stinking Cloud now have instance IDs, caster IDs, fixed centers and radii in scene squares, cast times and campaign deadlines. The final combat round remains inclusive. Effects expire on the first tick of the following minute. A new fight at the same location uses only the time remaining. A different floor, dungeon site, local seed or road encounter cannot inherit the zone.

A partial dispel records the hole in the zone. A full dispel ends its record. Recasting Prayer replaces that caster's instance. Resistance results and monsters that escaped a cloud survive a combat reload. The existing combat scheduler still determines when to check the cloud and who it affects. No extra attacks or saving throws occur while away. Creature conditions such as Web stay on their EF5 records.

## Environment

Fixed light sources use open-ended records. Extinguishing a flame suppresses it. Relighting resumes the same ID. GM classification and temperature overrides retain the existing scene controls and save path. Clearing an override ends the local temperature effect and restores normal temperature lookup. Environment data is GM-visible. The existing weather generator and instant trap and blast resolutions are unchanged.

## Saves and tests

Records use the current character's campaign effect book, including when leading a personal party. They do not replicate combat between independent players. Legacy zones use their remaining rounds at first adoption. Existing map lights and local settings take their first recorded timestamp when loaded.

From gcc run node tests/ef9.cjs for lifecycle and isolation. The Chromium checks are tests/pt4.py, tests/lighting27r.py and tests/frost27q.py. The four-PC Copper Vault test in tests/pt992.py uses the local Firestore emulator and fixture SDK.
