# PT8.2 — Party treasure and encumbrance

Apply over abfde4f (PT8.1). Extract at the repository root. Deploy all four
runtime files in gcc together, including the new adnd-party-loot.js.
Refresh open tabs. No database migration or Firestore rules change.

## In play

Open a chest or pile. Choose a personal PC in Carrier. The selector
shows free weight and movement. Change coin counts and tick items to
preview the resulting load. Fit to carrier selects items in list order,
then coins from platinum down to copper, up to the maximum load.
Take selected commits this carrier's portion. The window stays open
for the next PC while treasure remains. Close it to leave the balance.

Open Party → Party loads outside combat while stationary. Pick a source
and destination, enter coin counts and select treasure. Give selected
moves it directly. Drop selected leaves a recoverable pile. Use Gear
for other equipment. Direct sheet transfers still protect unbanked
treasure outside this party workflow.

The list covers the leader and conscious, walking PCs in the personal
party. A carried or stranded PC cannot receive a handoff. Dungeon
exploration uses the slowest walking PC's loaded speed. A confirmed
overload stops walking, voluntary stairs and climbing out until relieved.
Combat still uses each actor's own movement.

Only treasure that comes home settles. The existing Hommlet payout
uses the recovered coins from returning PCs and keeps items with their
carriers. The game totals value before rounding to whole gp. A gem or
jewel is not sold by settlement. Existing shares, purse rates, payment
limits and XP adjustments still apply. A casualty's unbanked loot remains
on that sheet until recovered. Transfers and drops grant no XP.

## Checks

Run gcc/tests/pt82.py with Python Playwright and CHROMIUM pointing to
a Chromium executable. It inserts a controlled hoard at the exit of a
generated crypt, tests rollback, distribution, overload, recovery,
settlement and reload. The extended gcc/tests/pt81.py uses the Firestore
emulator setup in PT8.1.md to test a stranded carrier and later rescue.
