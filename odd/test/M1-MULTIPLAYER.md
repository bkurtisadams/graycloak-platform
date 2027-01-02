# v1.1040.01 (ODD) M1 — Independent encounters

Base commit 010ad91dd6f86fad3c5021ac8b853c3f8f01d528 includes M0. The
separate G12 onboarding archive is outside this patch. Extract at the repository
root and include the hidden .github workflow in the commit. Publish matching
Functions and Pages, then refresh any open clients.

## Playing

Independent parties can fight in the wilderness and on dungeon levels at the
same time. A party facing an occupied room cannot open a second copy of that
fight. Other players can stay in town, assemble their own company or travel.
Use the Tracker fight selector to switch between active battles as referee.
Changing that selection affects only the current browser. A player with
characters in multiple battles can also switch among their own battles.

## Compatibility and scope

The first active encounter remains in the existing live field. Additional
encounters use parallel on the same campaign document. The opening transaction
records the participating player IDs alongside each fight reference. Settlement
and cancellation remove just the matching reference and promote the next
entry if needed. Fight state, revisions, control, private feeds and actions
remain on the existing fight paths. This adds no collection or index.

Older single-board saves and manually staged referee boards retain exclusive
operation. Finish those boards before running concurrent expeditions. Older
clients lack participant routing and must reload. The shared registry still
serializes changes to the list of battles. Roster scans, general campaign
chat and exploration knowledge remain separate work.

## Verification

From the repository root with Node 22, run

```sh
node .github/odd/check-version.mjs
node --test odd/test/multiplayer-baseline.test.mjs
node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js
node odd/functions/scripts/build.mjs
```

With Playwright Core and Chromium configured as in the expedition workflow,
run the additional browser scenario with

```sh
TEST_M1=1 node odd/functions/test/browser-expedition.mjs
```

The M0 document is a historical record. M1 replaces its blocking expectations
and retains the isolation and recovery checks. The memory store serializes
commits. Browser tests intercept Firebase requests locally. Neither measures
production latency or Firestore contention.
