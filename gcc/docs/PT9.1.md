# PT9.1 — Persistent campaign dungeon entrances

Apply at the repository root over main 20efc2a (PT8.4). The game and
Greyhawk map load the same storage module. This release adds no markers,
placement dialog, discovery rules or travel changes. The existing east
road menu still works. No existing dungeon is automatically placed.

## Deployment

Both firestore.rules copies must stay identical. Review any production-only
rule changes before publishing. From graycloak-adnd run:

    firebase deploy --only firestore:rules --project graycloaks-campaign-corner

Publish the changed gcc files together via the normal Pages workflow.
Pages alone does not deploy Firestore rules. No index or migration is needed.

## Storage and integration

Store one entrance record per named site at
`campaigns/{campaign}/dungeonEntrances/{site}`. The ID is the document ID
from randomDungeons. Never match by seed or display label. A site may share
its cell with another dungeon. An absent record means unplaced at revision
zero. Clearing saves a null cell and advances the revision so an older GM
tab cannot re-create a cleared entrance without refreshing.

The stored cell uses signed integer Q and R on GCCSubhexData's 3-mile
axial grid. col and row are the derived 30-mile parent, using the map's
lower-column then lower-row edge convention. Reconstruct the world position
with GCCSubhexData.subhexSvgCenter(Q,R) and the travel key with
`[Q,R].join(',')`. No zoom, screen pixels or character positions are stored.
Version 1 includes the cell, revision, server timestamp and editor UID.
Campaign owners and platform GMs alone can read or edit raw placements.
Do not expose private records to players when implementing visible markers.

The following API examples are for future GM controls. Use the revision
returned by the read or last successful write. On conflict refresh and let
the GM review the current location.

```js
const old = await DungeonEntrances.get(site);
const placed = await DungeonEntrances.place(site, {Q, R}, old.revision);
const entries = await DungeonEntrances.list();
const cleared = await DungeonEntrances.clear(site, placed.revision);
```

List returns saved placements including cleared records. Join by site ID
with randomDungeons to include never-placed sites. On the game page,
`CampaignDungeons.create(name,seed,size,rooms,depth,{Q,R})` creates the
dungeon and placement atomically. Omitting the last argument preserves
the original creation flow. Placement changes never rewrite dungeon
recipes, floor snapshots, leases, map terrain or party locations.

## Verification

From gcc run `node tests/pt91.cjs`. With a fresh demo-rd2 Firestore
emulator on 127.0.0.1:8133 running these rules, run
`python3 tests/pt91.py` with Playwright, Chromium and RD2_SDK set as in
tests/rd2.py. The test seeds an emulator-only GM identity. Run
tests/pt81.py against a fresh emulator for the existing named-dungeon
departure, reload and carried-return regression.
