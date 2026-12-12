# Location registry — scope of the first slice

Status: built 12 Dec 2026 (v1.838.00): `gcc/adnd-locations.js`, read by adnd-game.html and greyhawk-map.html. Goal: adding a playable location is one entry, not edits to two or three files.

## What exists today

| | `GH_SITES` (greyhawk-map.html line 3281) | `SCENES` (adnd-game.html line 748) |
|---|---|---|
| Purpose | Where a playable place sits on the world map | How a playable place is loaded and played |
| Key | `scene` (id) | the id |
| Fields | `name`, `label`, `hex`, `hexOff`, `dir`, `kind`, `match` (regex on a subhex feature name) | `name`, `file`, `ground`, `encounters`, `start {level,x,y}`, `lobbyPx`, `cols`, `rows`, `levelNames`, `settlement`, `henchPool`, `miles`, `terrain`, `places` |
| Entries | hommlet, moathouse, abbey | hommlet, moathouse, abbey, plus **road** and **dungeon**, added at run time by adnd-road.js and adnd-dungeon.js |

Shared: the id and the name. Everything else is one side or the other. `SCENES` already takes run-time entries, so the model is half there.

Other files that name these places: hommlet.html, adnd-quests.js, adnd-create.js, adnd-where.js, adnd-party-hud.js, adnd-charwin.js, settlement-editor.html, dungeon-encounter.html, campaign-detail.html, play.html, gcc-world-roads.js, gcc-landmarks.js, gcc-data.js. Most of the 83 mentions in adnd-game.html are content for one place (e.g. `MOATHOUSE_PLACES`, `ABBEY_PLACES`), not a lookup.

## Proposal

One new file, `gcc/adnd-locations.js`, loaded by both pages:

```
ADNDLocations.add({
  id: 'moathouse', name: 'The Moathouse', parent: 'hommlet-region',
  world: { hex: 'N4-96', dir: 'ne', kind: 'ruin', match: /moathouse/i },
  scene: { file: 'maps/moathouse_scene.json', ground: ..., encounters: ..., start: {...}, lobbyPx: 33, cols: 52, rows: 42, levelNames: {...} }
})
ADNDLocations.get(id)   ADNDLocations.all()   ADNDLocations.children(id)   ADNDLocations.onWorldMap()
```

- `GH_SITES` becomes `ADNDLocations.onWorldMap()`; `SCENES` becomes a view of the registry's `scene` data.
- `parent` is recorded now (world → region → site → level) but nothing reads it yet.
- Run-time scenes (road, dungeon) register through the same call.
- Behaviour must not change: same ids, same data, same saved positions.

## Not in this slice

GM editor, saving GM-made locations, campaign-state versus original-design split, moving locations such as the Surprise, the content lists (`MOATHOUSE_PLACES` etc.), the 3-mile and 30-mile map code.

## Decisions (Kurt, 12 Dec 2026)

1. A location a GM adds belongs to its campaign: `campaign` on the entry; built-ins have none and show everywhere. `all(camp)`, `onWorldMap(camp)` and `scenes(camp)` filter by it. Saving GM-made entries is a later slice.
2. Ids stay as saved: `hommlet`, `moathouse`, `abbey`.
3. `parent` is recorded now: greyhawk → hommlet-region (hommlet, moathouse), greyhawk → gnarley-forest (abbey). `path(id)` and `children(id)` read it. The two regions are containers with no map data.

Run-time scenes (road, dungeon) still add themselves to `SCENES` directly; they are transient scenes, not places in the world.

## Test plan

`adnd-locations-test.js` (shape, order, parents, campaign filtering); scenarios `every_scene_loads_from_the_registry` and `world_map_shows_the_same_sites` in `gcc/tests`.
