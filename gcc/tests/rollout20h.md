# Seamless solo travel • v1.949.00

In Settings → Display & controls, Seamless solo travel defaults to on. An existing off preference remains off. The original storage key is retained for upgrades. Turn the setting off before leaving a site to use separate pages. Direct map links and the standalone editor still work.

## Offline verification

Run the Python scripts from gcc/tests with Playwright and Chromium installed. Run the Node checks from gcc.

- Run `python run.py` for the scenario suite and its four Node checks.
- Run `python rollout20h.py` for the new default, party lookup, failed lookup, changed identity, outdoor settings, journal cleanup and switching characters. The party API is simulated.
- Run `python cycles20g.py` for 20 consecutive round trips and listener counts. Chromium's debugging protocol counts window and document listeners after the first trip. It cannot measure billed Firestore operations.
- Run `python pilot20d.py`, `python encounters20e.py`, `python reconnect20e.py`, `python receipt20f.py` and `python reload20f.py` for recovery and compatibility.
- Run `node tests/session20b.cjs` for listener lifetime and stale account replies.

## Firestore audit

- A signed-in departure with a known campaign checks the PC's party seat before opening the embedded map. A duplicate click shares the pending transition. With no campaign ID the game may need to resolve the campaign from the roster. An unavailable lookup or an existing party uses the separate map.
- The mock departure test counts one seat lookup, no party-card writes and no new party or log subscriptions for a double click. These counts exclude authentication, company data, map layers, map knowledge, backup and general sync.
- The parent owns the company and general sync while travelling. The embedded map skips its standalone party HUD, standalone sheet listeners and second sync bootstrap. A cold outdoor start restores the company listener. Company changes wait during combat and travel.
- Map knowledge can open a Firestore document listener. Closing the renderer releases it and cancels its retry timer. A new visit can read that document again. Publishing geography and loading layer chunks are separate operations.
- Travel backups can run a transaction to read the previous revision and write a checkpoint. Pending local backups, edits to the field book, changes to henchmen and reconnects can add operations.

## Live checks still needed

Use a test campaign and the same character and route for both settings. Record the idle read/write rate first. Compare five town-to-map round trips without moving, then one identical journey and encounter per setting. Check active listeners after each return and allow queued saves to finish. Check the signed-in multiplayer leader and follower on separate accounts, including a join during solo play and sign-out while outdoors. Confirm the correct account, location, company, party chat and clock after reconnect. Keep separate-page multiplayer until these tests pass.
