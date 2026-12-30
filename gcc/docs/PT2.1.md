# PT2.1 — Optional rescue and emergency care

Based on graycloak-platform main e447160 (PT2). Extract at repository root.
This supersedes PT2's unconditional rescue. Existing recoveries continue.

## Installation

Both copies of firestore.rules are included. Compare with any unpublished
Firebase changes. From graycloak-adnd deploy the rules before publishing
the game files through Pages.

```sh
firebase deploy --only firestore:rules --project graycloaks-campaign-corner
```

Refresh existing game and map tabs. There is no migration or initial
document to create.

## GM controls

Open GM Tools → Powers → House rule. Check **Automatic rescue and free
emergency care** and wait for Saved · On. Uncheck to disable. Only the
campaign owner or a platform GM can write campaigns/{campaignId}/osricRules/rescue.
Registered campaign players can read the setting. A game opened without a
campaign uses a separate browser-only GM preference.

- Off by default. A nonfatal defeat that would have triggered rescue
  pauses for GM adjudication. The party receives no automatic transport,
  binding, healing or time advance. Use Return to lobby before reopening
  a named dungeon to release its expedition lock. An abrupt refresh can
  leave the normal two-minute lease in place.
- The GM adjudicates aid and updates the affected sheets manually. Reopen
  after updating the leader above zero HP. If the GM instead enables the
  house rule, Recheck rule or reopening can rescue a pending party too.
  A failed campaign read keeps the defeat paused.
- On. PT2 brings the survivors to Hommlet and covers emergency care until
  the leader reaches 1 HP. Normal inn charges and individual recovery
  requirements continue afterward. This does not resurrect dead characters.
- Road defeats remain at the encounter while pending. A fatal road result
  ends the journey without reporting a recovery at the inn.

## Regression checks

Run gcc/tests/pt2.py using the PT2 setup with a fresh emulator on port
8133 and the new rules. The four-PC scenario checks default off, resume,
GM opt-in, denied player writes, save retry, individual recovery, partial
funds, reload and opt-out. The offline tests defeat22b.py, recovery22d.py
and prompts22g.py cover road and combat outcomes and opt-in care.
