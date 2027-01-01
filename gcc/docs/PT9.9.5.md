# PT9.9.5 — Campaign timestamps in the activity feed

Apply v1.1039.48 over a380b25 at the repository root. Publish the scripts and HTML together. Refresh open game and world map tabs. No database migration or Firestore rule changes are needed.

Gameplay entries show the Greyhawk date and 12-hour campaign time. Party chat and private notes show the reader's local time with a local label. Party journal notes use their stored campaign minute. Gameplay entries without a known campaign time stay undated. No historical time is inferred from a player's computer clock.

The saved feed retains its real-time ordering key. New gameplay entries also store the event minute. Dungeon checks use each half-hour boundary, camps use their completion or interruption time, and march results use the midnight that closed the travel day. Wilderness fuel reports use the travel checkpoint that processed the inventory change. The journal reads the stored time, including after a refresh.

From gcc run python3 tests/pt982.py with the existing Firestore emulator and Playwright setup. The four-PC test checks dungeon rolls, midnight, camping, Hommlet and reload. Run tests/chat18d.py, tests/chat23a.py and tests/chat24f.py with Playwright Chromium for local and party messages, old feed entries, combat details, filtering and the map handoff.
