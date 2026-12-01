// FACILITY TEMPLATE. A facility (ruin, complex, installation, lair) is authored as data: an ASCII map and a legend.
// facility(spec) turns it into a scene definition for scenes.js; the instance rules below decide what comes back
// between visits. Each character (later, each party) has its own copy: what it found, opened, looted and killed is kept
// on its save (discoveries, localObjects, livingScenes), keyed by the scene id.
//
// MAP: one string per row, all the same length.
//   '#' wall (a blank is also a wall)   '.' floor   ',' light cover   ';' heavy cover
//   any other character: a legend entry placed on that square (the square is floor).
// LEGEND: one entry per character.
//   { site: {...} }     a site: an exit (kind 'exit', to, arrive, label), a place, a ruin. Sites are walkable.
//   { object: {...} }   a door (kind 'door', security?) or a container (items, hidden?, restock?).
//   { hazard: {...} }   a pit or radiation; with area: true the same character may mark several squares, and the hazard
//                       covers them all (cells), placed at the first one in reading order.
//   { spawn: {...} }    a creature of a group: { group, id, name?, route? }. route: offsets from the spawn square
//                       ([[0,0],[0,-1],[1,-1],[1,0]]), walked as a patrol.
// Every legend character but an area hazard is placed exactly once; mistakes are reported with the square.
//
// INSTANCE RULES (referee policy, 1 Dec 2026; facilities are private copies per party, "mixed areas"):
//   respawn.creatures: days away after which inhabitants come back, fully, with fresh hit points (null: never). A
//     facility whose hostile inhabitants were all killed is cleared for good: they do not come back.
//   respawn.containers: days after which containers marked restock: true fill again (null: never). Authored loot
//     never comes back.
//   clearedFlag: the quest flag set when the last hostile inhabitant falls (entry.quests), a lasting change.
// Doors stay as they were left, and what was found by searching stays found.
import { quest, setQuest } from './items.js';

const BUILT_IN = { '#': 'wall', ' ': 'wall', '.': 'floor', ',': 'light', ';': 'heavy' };

export function facility(spec) {
    const { id, name, map, legend = {}, groups = [] } = spec;
    const fail = msg => { throw Error(`Facility ${id}: ${msg}`); };
    if (!id || !name || !Array.isArray(map) || !map.length) fail('needs an id, a name and a map');
    const cols = map[0].length, rows = map.length;
    map.forEach((r, y) => { if (r.length !== cols) fail(`row ${y} is ${r.length} wide, not ${cols}`); });
    const walls = [], cover = [], sites = [], objects = [], hazards = [], spawns = [], seen = new Map();
    for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++) {
            const ch = map[y][x], kind = BUILT_IN[ch];
            if (kind === 'wall') { walls.push([x, y]); continue; }
            if (kind === 'light' || kind === 'heavy') { cover.push([x, y, kind]); continue; }
            if (kind === 'floor') continue;
            const def = legend[ch];
            if (!def) fail(`'${ch}' at ${x},${y} is not in the legend`);
            if (seen.has(ch) && !def.area) fail(`'${ch}' is placed twice (${seen.get(ch)} and ${x},${y})`);
            if (!seen.has(ch)) seen.set(ch, `${x},${y}`);
            if (def.site) sites.push({ char: ch, ...def.site, x, y });
            else if (def.object) objects.push({ char: ch, ...def.object, x, y });
            else if (def.hazard) {
                const h = hazards.find(h => h.char === ch);
                if (h) h.cells.push({ x, y });
                else hazards.push({ char: ch, area: !!def.area, ...def.hazard, x, y, cells: [{ x, y }] });
            }
            else if (def.spawn) spawns.push({ char: ch, ...def.spawn, x, y });
            else fail(`legend '${ch}' is not a site, object, hazard or spawn`);
        }
    for (const ch of Object.keys(legend)) if (!seen.has(ch)) fail(`legend '${ch}' is not on the map`);
    // Things keep the order they are written in the legend (it names the creatures: "Badder 1", "Badder 2").
    const order = Object.keys(legend), byLegend = list => list.sort((a, b) => order.indexOf(a.char) - order.indexOf(b.char)).map(({ char, ...o }) => o);
    const placed = { sites: byLegend(sites), objects: byLegend(objects), hazards: byLegend([...hazards]).map((h, i) => ({ ...h, area: hazards.find(x => x.id === h.id).area })) };
    spawns.sort((a, b) => order.indexOf(a.char) - order.indexOf(b.char));
    const start = spec.start ?? placed.sites.find(s => s.kind === 'exit')?.id;
    if (!start || !placed.sites.some(s => s.id === start)) fail('needs a start site (an exit)');
    for (const g of groups) if (!spawns.some(s => (s.group ?? 'default') === g.id)) fail(`group '${g.id}' has no one on the map`);
    for (const s of spawns) if (!groups.some(g => g.id === (s.group ?? 'default'))) fail(`spawn '${s.id}' belongs to no group`);
    const living = groups.length ? { groups: groups.map(g => ({ ...g, spawns: spawns.filter(s => (s.group ?? 'default') === g.id).map(({ char, group, route, ...s }) => ({ ...s, ...(route ? { patrol: route.map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy })) } : {}) })) })) } : undefined;
    return {
        id, rev: spec.rev ?? 1, name, parent: spec.parent ?? null, interior: true, layout: 'square',
        cols, rows, cellMeters: spec.cellMeters ?? 3, minutesPerCell: 0, scale: spec.scale ?? { cells: 2, label: `${2 * (spec.cellMeters ?? 3)} m` },
        walls, cover, sites: placed.sites, start, objects: placed.objects,
        exploration: { hazards: placed.hazards.map(({ area, cells, ...h }) => area ? { ...h, cells } : h) },
        ...(living ? { living } : {}),
        facility: { respawn: { creatures: spec.respawn?.creatures ?? null, containers: spec.respawn?.containers ?? null }, clearedFlag: spec.clearedFlag ?? null },
    };
}

// Instance bookkeeping on the save: entry.facilities[id] = { leftDay, visits }.
export const facilityState = (e, scene) => e?.facilities?.[scene.id] ?? {};
const hostileIds = scene => (scene.living?.groups ?? []).filter(g => g.disposition === 'hostile').flatMap(g => g.spawns.map(s => s.id));
export function isCleared(e, scene) {
    const f = scene.facility;
    if (f?.clearedFlag && quest(e, f.clearedFlag)) return true;
    const ids = hostileIds(scene), actors = e?.livingScenes?.[scene.id]?.actors ?? [];
    return ids.length > 0 && ids.every(id => { const a = actors.find(a => a.id === id); return a && a.hp <= 0; });
}
// Arriving: the instance rules run against the days spent away. Returns { entry, news }.
export function enterFacility(e, scene, day = e.days ?? 0) {
    const f = scene.facility;
    if (!f) return { entry: e, news: [] };
    const st = facilityState(e, scene), away = st.leftDay == null ? null : day - st.leftDay, news = [];
    let next = e;
    if (away != null && f.respawn.creatures != null && away >= f.respawn.creatures && next.livingScenes?.[scene.id] && !isCleared(next, scene)) {
        const { [scene.id]: _, ...rest } = next.livingScenes;
        const objects = Object.fromEntries(Object.entries(next.localObjects?.[scene.id] ?? {}).filter(([k]) => !k.startsWith('corpse:')));
        next = { ...next, livingScenes: rest, localObjects: { ...next.localObjects, [scene.id]: objects } };
        news.push(`${scene.name}: its inhabitants have come back.`);
    }
    if (away != null && f.respawn.containers != null && away >= f.respawn.containers) {
        const restock = new Set((scene.objects ?? []).filter(o => o.restock).map(o => o.id)), saved = next.localObjects?.[scene.id] ?? {};
        if ([...restock].some(id => saved[id]?.searched)) {
            next = { ...next, localObjects: { ...next.localObjects, [scene.id]: Object.fromEntries(Object.entries(saved).filter(([k]) => !restock.has(k))) } };
            news.push(`${scene.name}: some of its stores have been filled again.`);
        }
    }
    return { entry: { ...next, facilities: { ...next.facilities, [scene.id]: { ...st, visits: (st.visits ?? 0) + 1, enteredDay: day } } }, news };
}
export function leaveFacility(e, scene, day = e.days ?? 0) {
    if (!scene.facility) return e;
    return { ...e, facilities: { ...e.facilities, [scene.id]: { ...facilityState(e, scene), leftDay: day } } };
}
// After a fight: the last hostile inhabitant fallen sets the facility's lasting flag. Returns { entry, news }.
export function markCleared(e, scene) {
    const flag = scene.facility?.clearedFlag;
    if (!flag || quest(e, flag) || !isCleared(e, scene)) return { entry: e, news: [] };
    return { entry: setQuest(e, flag), news: [`${scene.name} is cleared: its inhabitants will not come back.`] };
}
