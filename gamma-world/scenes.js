import { facility } from './facility.js';
import { NPCS } from './quest-data.js';
import { robotDefinition } from '../packages/gamma-world-rules/content/index.js';
// Scenes: every map the survivor can stand on. A scene is a background image (optional), a grid laid over it (squares, or
// hexes when layout is 'hex': flat-topped, odd columns set half a hex lower, as on the campaign map),
// the cells that cannot be entered, the sites placed on it, and exits that lead to other scenes.
// Scale is part of the scene: cellMeters says how much ground one cell covers and minutesPerCell how long a step takes.
// Travel rates are referee policy drawn from the printed route-movement guidance (p.17): about 8 km in a four-hour
// turn over clear ground, less in rough country.

const KM_PER_MILE = 1.609344;

function insidePolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}

const ROOT3 = Math.sqrt(3);
// Where a cell's centre falls on the scene image, in image pixels. pixelsPerCell is the column step: the side of a
// square, or on a hex map three quarters of a hex's width (so rows are pixelsPerCell x 2/root 3 apart).
export function cellPixel(scene, x, y) {
    const p = scene.pixelsPerCell;
    return scene.layout === 'hex' ? { x: x * p + p * 2 / 3, y: (y + (x & 1) / 2 + 0.5) * p * 2 / ROOT3 } : { x: (x + 0.5) * p, y: (y + 0.5) * p };
}
function cellAt(scene, px, py) {
    const p = scene.pixelsPerCell;
    if (scene.layout !== 'hex') return { x: Math.floor(px / p), y: Math.floor(py / p) };
    const x = Math.round((px - p * 2 / 3) / p);
    return { x, y: Math.round(py / (p * 2 / ROOT3) - 0.5 - (x & 1) / 2) };
}
function build(scene) {
    const hex = scene.layout === 'hex', p = scene.pixelsPerCell;
    const cols = scene.image ? (hex ? Math.floor(scene.image.width / p - 1 / 3) : Math.ceil(scene.image.width / p)) : scene.cols;
    const rows = scene.image ? (hex ? Math.floor(scene.image.height / (p * 2 / ROOT3) - 0.5) : Math.ceil(scene.image.height / p)) : scene.rows;
    // A site may be placed by a point on the image (at: [px, py]) and lands on the cell under it.
    const sites = scene.sites.map(s => s.at ? { ...s, ...cellAt(scene, ...s.at) } : s).map(s => s.npc && NPCS[s.npc] ? { ...s, talkLabel: `Talk to ${NPCS[s.npc].name}` } : s);
    const blocked = new Set((scene.walls ?? []).map(q => q.join(',')));
    if (scene.bounds)
        for (let y = 0; y < rows; y++)
            for (let x = 0; x < cols; x++) {
                const c = cellPixel(scene, x, y);
                if (!insidePolygon(c.x, c.y, scene.bounds)) blocked.add(`${x},${y}`);
            }
    for (const s of sites) blocked.delete(`${s.x},${s.y}`);
    // The part of the grid that can be walked, used to frame the view.
    let x0 = cols, y0 = rows, x1 = -1, y1 = -1;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!blocked.has(`${x},${y}`)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    const pad = blocked.size ? 2 : 0, open = { x: Math.max(0, x0 - pad), y: Math.max(0, y0 - pad), cols: Math.min(cols, x1 + pad + 1) - Math.max(0, x0 - pad), rows: Math.min(rows, y1 + pad + 1) - Math.max(0, y0 - pad) };
    // Cover squares can be stood in: [x, y, 'light' | 'heavy'].
    const cover = Object.freeze((scene.cover ?? []).map(([x, y, kind]) => Object.freeze({ x, y, kind })));
    return Object.freeze({ ...scene, cols, rows, blocked, open, cover, sites: Object.freeze(sites.map(Object.freeze)) });
}
// Eden Valley on 200 m hexes over the referee's map. The image is 200 m to 32.26 px, so hex centres are that far
// apart: rows 32.26 px, columns 27.94 px. Sites are placed by their point on the image, from the referee's key.
const EDEN_VALLEY = build({
    id: 'eden-valley',
    rev: 2,
    name: 'Eden Valley',
    parent: 'eden-region',
    layout: 'hex',
    image: { src: 'maps/eden-valley.webp', width: 1337, height: 1176 },
    pixelsPerCell: 200 / 6.2 * ROOT3 / 2,
    cellMeters: 200,
    minutesPerCell: 6,
    scale: { cells: 5 * 2 / ROOT3, label: '1 km' },
    bounds: [[462, 136], [697, 112], [760, 178], [773, 241], [889, 340], [1109, 683], [1017, 790], [677, 901], [481, 568], [358, 385], [358, 301]],
    sites: [
        // The trading post is a placeholder on the old road north of the gate.
        { id: 'trading-post', at: [984, 694], name: 'Trading post', kind: 'town', npc: 'whisker' },
        { id: 'apes', at: [573, 225], name: 'Ape Village', kind: 'exit', to: 'ape-village', arrive: 'gate', label: 'Enter the Ape Village' },
        { id: 'complex', at: [727, 187], name: 'Complex entrance', kind: 'exit', to: 'ancient-annex', arrive: 'entrance', label: 'Enter the Ancient annex' },
        // The tribes' homes (Kurt's maps, 4 Dec 2026). The Bears have no map yet: Bramble meets visitors on the valley map.
        { id: 'rats', at: [576, 401], name: 'Rats', kind: 'exit', to: 'rats-home', arrive: 'gate', label: 'Enter the Rats\u2019 home' },
        { id: 'bears', at: [771, 298], name: 'Bears', kind: 'place', npc: 'bramble' },
        { id: 'badgers', at: [562, 523], name: 'Badgers', kind: 'exit', to: 'badgers-home', arrive: 'gate', label: 'Enter the Badgers\u2019 home' },
        { id: 'reptiles', at: [866, 446], name: 'Reptiles', kind: 'exit', to: 'reptiles-home', arrive: 'gate', label: 'Enter the Reptiles\u2019 home' },
        { id: 'cats', at: [625, 641], name: 'Cats', kind: 'exit', to: 'cats-home', arrive: 'gate', label: 'Enter the Cats\u2019 home' },
        { id: 'rabbits', at: [958, 590], name: 'Rabbits', kind: 'exit', to: 'rabbits-home', arrive: 'gate', label: 'Enter the Rabbits\u2019 warren' },
        { id: 'dogs', at: [890, 745], name: 'Dogs', kind: 'exit', to: 'dogs-home', arrive: 'gate', label: 'Enter the Dogs\u2019 camp' },
        { id: 'mud-patch', at: [520, 330], name: 'Mud patch', kind: 'exit', to: 'mud-patch', arrive: 'trail', label: 'Go down to the mud patch' },
        { id: 'north-bridge', at: [686, 379], name: 'Bridge', kind: 'place' },
        { id: 'south-bridge', at: [860, 826], name: 'Bridge', kind: 'place' },
        { id: 'gate', at: [990, 785], name: 'Valley gate', kind: 'exit', to: 'eden-region', arrive: 'eden-valley', label: 'Leave Eden Valley' },
    ],
    start: 'trading-post',
});

// Ape Village uses a 64 px image grid at 3 m per square. Sites sit on approaches to the buildings.
const APE_VILLAGE = build({
    id: 'ape-village',
    rev: 2,
    name: 'Ape Village',
    parent: 'eden-valley',
    interior: true,
    image: { src: 'maps/ape-village.webp', width: 2048, height: 2048 },
    pixelsPerCell: 64,
    cellMeters: 3,
    minutesPerCell: 0,
    scale: { cells: 2, label: '6 m' },
    bounds: [[600, 300], [1010, 325], [1350, 400], [1850, 420], [2048, 348],
        [2048, 690], [1930, 875], [1900, 1450], [1560, 1780], [975, 1840],
        [585, 1780], [300, 1620], [0, 1420], [0, 1110], [280, 1040], [395, 880],
        [460, 680], [515, 465]],
    walls: [[11, 9], [12, 9], [11, 10], [12, 10], [16, 7], [17, 7], [21, 8], [21, 9], [22, 9],
        [25, 12], [25, 13], [27, 16], [27, 17], [25, 21], [26, 21], [26, 22],
        [21, 24], [22, 24], [22, 25], [23, 25], [21, 26], [22, 26], [23, 26],
        [16, 24], [17, 24], [18, 24], [16, 25], [17, 25], [18, 25], [16, 26], [17, 26], [18, 26],
        [10, 24], [10, 25], [10, 26], [7, 22], [6, 23], [7, 23], [11, 19], [10, 20], [11, 20], [12, 20],
        [4, 19], [5, 19], [18, 16]],
    sites: [
        { id: 'gate', at: [2000, 450], name: 'Village gate', kind: 'exit', to: 'eden-valley', arrive: 'apes', label: 'Leave the Ape Village' },
        { id: 'watch', at: [1870, 500], name: 'Lookout', kind: 'place', villageAction: 'watch' },
        { id: 'fire', at: [1170, 978], name: 'Communal fire', kind: 'place', villageAction: 'fire', npc: 'kondo' },
        { id: 'store', at: [1470, 705], name: 'Storehouse', kind: 'place', villageAction: 'store' },
    ],
    start: 'gate',
});

// An explicitly provisional, authored demonstration site for living encounters, built from the facility template
// (facility.js). Inhabitants come back after 7 days away unless all the stragglers are killed (referee policy).
const ANCIENT_ANNEX = build(facility({
    id: 'ancient-annex', rev: 6, name: 'Ancient annex', parent: 'eden-valley',
    map: [
        '########################',
        '#.......#.......#......#',
        '#.....p.#.......#....l.#',
        '#....w..d.......#......#',
        '#...k.c.#.......#......#',
        '#......t#..,.....#s#####',
        '#................g.b.C.#',
        'E...........Ha.........#',
        '#...............#......#',
        '#.......#.....;.#......#',
        '#.......#.......#....x.#',
        '#.......#..###..#..rr..#',
        '#.......#..###..#..rr..#',
        '#.......#.......#......#',
        '#.......#.......#......#',
        '########################',
    ],
    legend: {
        E: { site: { id: 'entrance', name: 'Valley exit', kind: 'exit', to: 'eden-valley', arrive: 'complex', label: 'Leave the Ancient annex' } },
        H: { site: { id: 'hall', name: 'Central hall', kind: 'place' } },
        C: { site: { id: 'cache', name: 'Ancient equipment cache', kind: 'ruin' } },
        p: { object: { id: 'hidden-panel', kind: 'container', name: 'Concealed service panel', hidden: true, items: [{ id: 'service-notes', name: 'Ancient maintenance notes' }] } },
        d: { object: { id: 'service-door', kind: 'door', name: 'Service door', open: false } },
        w: { object: { id: 'west-locker', kind: 'container', name: 'Abandoned locker', items: [{ id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'dagger', name: 'Dagger', weaponId: 'dagger' }] } },
        c: { object: { id: 'credential-desk', kind: 'container', name: 'Abandoned security desk', items: [{ id: 'stage-iv-id', name: 'Stage IV identification card', credential: { stage: 4, valid: true } }] } },
        s: { object: { id: 'security-door', kind: 'door', name: 'Ancient security door', open: false, security: { unit: 'security', guard: 'annex-robotoid' } } },
        l: { object: { id: 'security-locker', kind: 'container', name: 'Secured equipment locker', items: [{ id: 'duralloy-sheet', name: 'Duralloy sheet' }, { id: 'backpack', name: 'Ancient backpack' }] } },
        x: { object: { id: 'east-crate', kind: 'container', name: 'Maintenance crate', items: [{ id: 'salvage', name: 'Ancient mechanical salvage' }] } },
        t: { hazard: { id: 'floor-pit', kind: 'pit', name: 'Collapsed floor trap', hidden: true, damage: 6 } },
        r: { area: true, hazard: { id: 'residual-radiation', kind: 'radiation', name: 'Residual radiation', hidden: true, notice: 'A faded radiation warning placard marks the contaminated floor.', intensity: 3 } },
        a: { spawn: { id: 'annex-straggler-1', route: [[0, 0], [0, -1], [1, -1], [1, 0]] } },
        b: { spawn: { id: 'annex-straggler-2', route: [[0, 0], [1, 0], [1, 1], [0, 1]] } },
        k: { spawn: { id: 'annex-scavenger', group: 'scavenger', name: 'Ark scavenger' } },
        g: { spawn: { id: 'annex-robotoid', group: 'robotoid', name: 'Security robotoid' } },
    },
    groups: [
        // Iron Society stragglers who were away from Ironhold when it fell (Kurt, 4 Dec 2026: the annex need not hold Badders).
        { id: 'default', creature: 'straggler', disposition: 'hostile', detectionMeters: 12 },
        { id: 'scavenger', creature: 'ark', disposition: 'neutral', detectionMeters: 12, dialogue: 'The scavenger points toward the old service door. Keep clear of the Iron Society stragglers in the central hall. They came here after Ironhold fell.' },
        // The security robotoid guarding the security door (Kurt, 3 Dec 2026). Programmed mode: it stands its post, does
        // not speak and acts only on violence (attacking it opens the fight; the meeting rules in encounter.js).
        { id: 'robotoid', creature: 'security-robotoid', definition: robotDefinition('security-robotoid'), disposition: 'neutral', intervenes: 9, detectionMeters: 6, dialogue: 'The security robotoid stands before the security door, its sensors tracking you. It does not speak. It is programmed to subdue anyone who turns to violence, and the door beside it wants a valid clearance card.' },
    ],
    respawn: { creatures: 7, containers: null },
    clearedFlag: 'annexCleared',
}));

// ── Illustrated places (Kurt's maps, 4 Dec 2026). Each map has a 5 ft grid (squarePixels, measured: the Dogs' camp
// has its grid drawn on; the others are judged from beds and doors). A cell here is two of those squares, 10 ft, about
// the 3 m square the tactical engine fights on, so a fight happens on the map itself (as in the Ape Village). Sites,
// objects and creatures are placed by their point on the image (at: [px, py]); buildings that cannot be entered are
// blocked by their outline on the image (blocks: [[x0, y0, x1, y1]] in pixels: the cells whose centres fall inside).
function illustrated(spec) {
    const p = spec.squarePixels * 2, cell = at => ({ x: Math.floor(at[0] / p), y: Math.floor(at[1] / p) });
    const walls = (spec.blocks ?? []).flatMap(([x0, y0, x1, y1]) => { const out = []; for (let y = 0; (y + .5) * p <= y1; y++) for (let x = 0; (x + .5) * p <= x1; x++) if ((x + .5) * p >= x0 && (y + .5) * p >= y0) out.push([x, y]); return out; });
    const place = o => o.at ? (({ at, ...rest }) => ({ ...rest, ...cell(at) }))(o) : o;
    const groups = spec.groups ?? [];
    const living = groups.length ? { groups: groups.map(({ spawns, ...g }) => ({ ...g, spawns: spawns.map(place) })) } : null;
    return {
        id: spec.id, rev: spec.rev ?? 1, name: spec.name, parent: spec.parent, interior: true, layout: 'square',
        image: spec.image, pixelsPerCell: p, cellMeters: 3, minutesPerCell: 0, scale: { cells: 2, label: '20 ft' },
        bounds: spec.bounds, walls, sites: spec.sites, start: spec.start ?? 'gate',
        objects: (spec.objects ?? []).map(place), exploration: { hazards: [] },
        ...(living ? { living } : {}),
        ...(spec.facility ? { facility: spec.facility } : {}),
    };
}
// A tribe's home: a way back to the valley and the leader who speaks for the tribe.
const home = (tribe, name, file, size, p, gate, leader, leaderAt, extra = {}) => build(illustrated({
    id: `${tribe}-home`, name, parent: 'eden-valley', image: { src: `maps/${file}`, width: size[0], height: size[1] }, squarePixels: p,
    sites: [
        { id: 'gate', at: gate, name: 'Way out', kind: 'exit', to: 'eden-valley', arrive: tribe, label: `Leave the ${name}` },
        { id: 'leader', at: leaderAt, name: leader.where, kind: 'place', npc: leader.npc },
    ], ...extra,
}));
const RATS_HOME = home('rats', 'Rats’ home', 'rats-home.webp', [2576, 1405], 50, [110, 700], { npc: 'rat-clerk', where: 'Storehouse yard' }, [920, 700]);
const BADGERS_HOME = home('badgers', 'Badgers’ home', 'badgers-home.webp', [2048, 2048], 90, [1000, 1990], { npc: 'digger', where: 'Meeting hut' }, [1020, 1230]);
const REPTILES_HOME = home('reptiles', 'Reptiles’ home', 'reptiles-home.webp', [2576, 2576], 50, [736, 1619], { npc: 'varn', where: 'Fire pit' }, [865, 1030], {
    // Everything but the lake.
    bounds: [[0, 0], [2576, 0], [2576, 1030], [1800, 1110], [1564, 1288], [1325, 1619], [1104, 1840], [1030, 2576], [0, 2576]],
});
const CATS_HOME = home('cats', 'Cats’ home', 'cats-home.webp', [2576, 2075], 50, [1288, 2040], { npc: 'lynara', where: 'Great platform' }, [1288, 1012]);
const RABBITS_HOME = home('rabbits', 'Rabbits’ warren', 'rabbits-home.webp', [2576, 1405], 50, [2450, 700], { npc: 'longear', where: 'Warren mouth' }, [1700, 700]);
const DOGS_HOME = home('dogs', 'Dogs’ camp', 'dogs-home.webp', [2576, 1438], 43, [1290, 60], { npc: 'prince', where: 'Parade ground' }, [1290, 720]);

// The mud patch below the north lake: a crep leaf has burrowed into the ground here and is growing again (quest
// 'The Seedling'). Cleared for good once the seedling is dead.
const CREP_SEEDLING = { name: 'Crep seedling', meeting: 'roll', speaks: false, ac: 3, hd: 5, move: 1, ms: 10, dx: 6, intelligent: false, large: false, fearless: true, natural: [2, 6],
    notes: 'A young crep plant regrown from a burrowed leaf: parasitic vines lash anything within reach. It barely moves. Its grown mutations (Death Field, Life Leech, Molecular Disruption) have not come in yet.' };
const MUD_PATCH = build(illustrated({
    id: 'mud-patch', name: 'Mud patch', parent: 'eden-valley', image: { src: 'maps/mud-patch.webp', width: 1698, height: 926 }, squarePixels: 50,
    bounds: [[700, 0], [1698, 0], [1698, 926], [510, 926], [520, 500], [620, 250]],
    sites: [{ id: 'trail', at: [1660, 470], name: 'Trail up to the valley', kind: 'exit', to: 'eden-valley', arrive: 'mud-patch', label: 'Climb back up to the valley' }],
    start: 'trail',
    groups: [{ id: 'crep', creature: 'crep-seedling', definition: CREP_SEEDLING, disposition: 'hostile', detectionMeters: 6, spawns: [{ id: 'crep-seedling', at: [1007, 473], name: 'Crep seedling' }] }],
    facility: { respawn: { creatures: null, containers: null }, clearedFlag: 'mudPatchCleared' },
}));

// Fort Marsh, on the old road west of the valley (campaign map). The party cleared it in the campaign; the Marshal AI
// still holds the Iron Society prisoners in its holding block, and Pike the security robotoid keeps the checkpoint.
// Buildings are blocked; their doors are the sites and objects.
const FORT_MARSH = build(illustrated({
    id: 'fort-marsh', name: 'Fort Marsh', parent: 'eden-region', image: { src: 'maps/fort-marsh.webp', width: 1208, height: 880 }, squarePixels: 23,
    bounds: [[230, 46], [1035, 46], [1035, 300], [1208, 300], [1208, 390], [1035, 390], [1035, 517], [230, 517], [230, 390], [0, 390], [0, 300], [230, 300]],
    blocks: [[299, 115, 552, 299], [598, 115, 759, 253], [782, 92, 1012, 253], [299, 437, 575, 598], [621, 437, 713, 529]],
    sites: [
        { id: 'road-west', at: [20, 345], name: 'Old road west', kind: 'exit', to: 'eden-region', arrive: 'fort-marsh', label: 'Leave Fort Marsh' },
        { id: 'road-east', at: [1190, 345], name: 'Old road east', kind: 'exit', to: 'eden-region', arrive: 'fort-marsh', label: 'Leave Fort Marsh' },
        { id: 'holding', at: [414, 391], name: 'Holding block', kind: 'place' },
    ],
    start: 'road-east',
    objects: [{ id: 'marshal-terminal', at: [667, 391], kind: 'container', name: 'Marshal’s command terminal', items: [{ id: 'release-order', name: 'Marshal’s release order' }] }],
    groups: [{ id: 'robotoid', creature: 'security-robotoid', definition: robotDefinition('security-robotoid'), disposition: 'neutral', intervenes: 9, detectionMeters: 6,
        dialogue: 'Pike, the fort’s security robotoid, stands before the holding block. "Checkpoint. Detainees await disposition."',
        spawns: [{ id: 'pike', at: [506, 391], name: 'Pike' }] }],
    facility: { respawn: { creatures: null, containers: null }, clearedFlag: null },
}));

// The original 20 x 12 test grid, kept so saves and tests from before scenes still resolve.
const LEGACY = build({
    id: 'legacy',
    name: 'Eden Valley',
    parent: null,
    cols: 20,
    rows: 12,
    cellMeters: 3,
    minutesPerCell: 0,
    scale: { cells: 2, label: '6 m' },
    walls: [[7, 3], [7, 4], [7, 6], [7, 7], [13, 2], [13, 3], [13, 4], [13, 5], [16, 7], [17, 7], [18, 7]],
    sites: [
        { id: 'town', x: 2, y: 5, name: 'Eden Valley', kind: 'town' },
        { id: 'clearing', x: 10, y: 5, name: 'Forest clearing', kind: 'encounter' },
        { id: 'outpost', x: 17, y: 8, name: 'Ancient outpost', kind: 'ruin' },
    ],
    start: 'town',
});

// The country outside the valley comes from the campaign map (world.js) and is registered once that has loaded.
export const SCENES = Object.fromEntries([EDEN_VALLEY, APE_VILLAGE, LEGACY, ANCIENT_ANNEX, RATS_HOME, BADGERS_HOME, REPTILES_HOME, CATS_HOME, RABBITS_HOME, DOGS_HOME, MUD_PATCH, FORT_MARSH].map(sc => [sc.id, sc]));
export function registerScene(definition) { return SCENES[definition.id] = build(definition); }
export const hasScene = id => Object.hasOwn(SCENES, id);
export const FIRST_SCENE = EDEN_VALLEY.id;

export function getScene(id) {
    const scene = SCENES[id];
    if (!scene) throw Error('Unknown scene');
    return scene;
}
// An entry saved before scenes existed has no scene id and stands on the legacy grid.
export const sceneOf = entry => getScene(entry?.scene ?? 'legacy');
export const siteAt = entry => !hasScene(entry?.scene ?? 'legacy') ? null : sceneOf(entry).sites.find(s => s.x === entry.position?.x && s.y === entry.position?.y) ?? null;
// A scene that is not loaded on this page (the character list does not load the campaign map) still gets a name.
export const placeName = entry => !hasScene(entry?.scene ?? 'legacy') ? 'Beyond Eden Valley' : siteAt(entry)?.name ?? (sceneOf(entry).parent ? sceneOf(entry).name : 'Wilderness');
export function sitePosition(scene, siteId) {
    const site = scene.sites.find(s => s.id === siteId) ?? scene.sites.find(s => s.id === scene.start);
    return { x: site.x, y: site.y };
}
export const startOf = sceneId => ({ scene: sceneId, sceneRev: getScene(sceneId).rev ?? null, position: sitePosition(getScene(sceneId), getScene(sceneId).start) });
export const isBlocked = (scene, x, y) => x < 0 || y < 0 || x >= scene.cols || y >= scene.rows || scene.blocked.has(`${x},${y}`);
// The chain of scenes from the outermost down to this one.
export function ancestry(scene) {
    const chain = [scene];
    while (chain[0].parent && hasScene(chain[0].parent)) chain.unshift(getScene(chain[0].parent));
    return chain;
}
export const exitTo = (scene, targetId) => scene.sites.find(s => s.kind === 'exit' && s.to === targetId) ?? null;

const SQUARE = [[1, 0], [-1, 0], [0, 1], [0, -1], [1,1], [1,-1], [-1,1], [-1,-1]], HEX_EVEN = [[0, -1], [0, 1], [1, -1], [1, 0], [-1, -1], [-1, 0]], HEX_ODD = [[0, -1], [0, 1], [1, 0], [1, 1], [-1, 0], [-1, 1]];
export const stepsFrom = (scene, x) => scene.layout === 'hex' ? (x & 1 ? HEX_ODD : HEX_EVEN) : SQUARE;
// One step in a compass direction, for the movement keys. On hexes: n, s, ne, se, nw, sw, plus e and w, which keep to
// the row (the map's columns are staggered, so a sideways step alternates up and down). On squares: all eight directions, no blocked-corner diagonal.
export function stepToward(scene, from, direction) {
    const odd = from.x & 1, hex = scene.layout === 'hex';
    const d = hex ? { n: [0, -1], s: [0, 1], ne: [1, odd ? 0 : -1], se: [1, odd ? 1 : 0], nw: [-1, odd ? 0 : -1], sw: [-1, odd ? 1 : 0], e: [1, 0], w: [-1, 0] }[direction] : { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne:[1,-1],nw:[-1,-1],se:[1,1],sw:[-1,1] }[direction];
    if (!d) return null;
    const to = { x: from.x + d[0], y: from.y + d[1] };
    return isBlocked(scene,to.x,to.y)||!hex&&d[0]&&d[1]&&(isBlocked(scene,to.x,from.y)||isBlocked(scene,from.x,to.y)) ? null : to;
}
// Shortest path of steps to adjacent cells, or null when the destination cannot be reached.
export function scenePath(scene, start, end, cost = null) {
    if (!Number.isInteger(end.x) || !Number.isInteger(end.y) || isBlocked(scene, end.x, end.y)) return null;
    if (cost || scene.layout!=='hex') return quickestPath(scene,start,end,cost??((a,b)=>Math.hypot(a.x-b.x,a.y-b.y)));
    const queue = [[start, []]], seen = new Set([`${start.x},${start.y}`]);
    while (queue.length) {
        const [p, path] = queue.shift();
        if (p.x === end.x && p.y === end.y) return path;
        for (const [dx, dy] of stepsFrom(scene, p.x)) {
            const x = p.x + dx, y = p.y + dy, k = `${x},${y}`;
            if (seen.has(k) || isBlocked(scene, x, y) || scene.layout!=='hex'&&dx&&dy&&(isBlocked(scene,p.x+dx,p.y)||isBlocked(scene,p.x,p.y+dy))) continue;
            seen.add(k);
            queue.push([{ x, y }, [...path, { x, y }]]);
        }
    }
    return null;
}
// The way that takes least time when steps differ in cost (terrain, roads): cost(from, to) is the time of one step.
function quickestPath(scene, start, end, cost) {
    const key = p => `${p.x},${p.y}`, best = new Map([[key(start), 0]]), prev = new Map(), open = [start];
    while (open.length) {
        let i = 0;
        for (let j = 1; j < open.length; j++) if (best.get(key(open[j])) < best.get(key(open[i]))) i = j;
        const p = open.splice(i, 1)[0], at = best.get(key(p));
        if (p.x === end.x && p.y === end.y) { const path = []; for (let q = p; key(q) !== key(start); q = prev.get(key(q))) path.unshift(q); return path; }
        for (const [dx, dy] of stepsFrom(scene, p.x)) {
            const q = { x: p.x + dx, y: p.y + dy };
            if (isBlocked(scene, q.x, q.y) || scene.layout!=='hex'&&dx&&dy&&(isBlocked(scene,p.x+dx,p.y)||isBlocked(scene,p.x,p.y+dy))) continue;
            const t = at + cost(p, q);
            if (t < (best.get(key(q)) ?? Infinity)) { if (!best.has(key(q))) open.push(q); best.set(key(q), t); prev.set(key(q), p); }
        }
    }
    return null;
}

// Game time. Rest already counts whole days in entry.days; travel adds minutes. Day 1 begins at 06:00.
export const DAY_START = 360;
export function clockOf(entry) {
    const total = (entry?.days ?? 0) * 1440 + (entry?.minutes ?? DAY_START), minute = total % 1440, hour = Math.floor(minute / 60);
    const period = hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : hour < 21 ? 'evening' : 'night';
    return { day: Math.floor(total / 1440) + 1, hour, minute: minute % 60, period, text: `Day ${Math.floor(total / 1440) + 1}, ${String(hour).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')} (${period})` };
}
export function addMinutes(entry, minutes) {
    const total = (entry.minutes ?? DAY_START) + minutes;
    // Negative minutes step the clock back (an encounter met partway through a step).
    return { ...entry, days: (entry.days ?? 0) + Math.floor(total / 1440), minutes: ((total % 1440) + 1440) % 1440 };
}
export function describeDistance(scene, cells) {
    const meters = cells * scene.cellMeters;
    return scene.cellMeters >= 1000 ? `${Math.round(meters / (KM_PER_MILE * 1000))} miles` : meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}
export function describeTime(minutes) {
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : m ? `${h} h ${m} min` : `${h} h`;
}
