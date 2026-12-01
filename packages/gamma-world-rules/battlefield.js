// Battlefields: the ground a fight is fought on. The book gives no tactical terrain or cover rules; everything here is
// automated-referee policy or the referee's house ruling, listed in the README. Squares are 3 m.

// 2e UNDER COVER (referee's ruling, 1 Dec 2026, replacing the 28 Nov light/heavy house rule): a character "wholly or
// partially hidden by something solid (door, wall, etc.)" is harder to hit with ranged or thrown weapons: 3 is taken
// from the attacker's to-hit roll. The character in cover takes no penalty. Melee ignores cover. Light cover (brush)
// hides but is not solid: no protection. `hit` is the attacker's modifier.
export const COVER = Object.freeze({
    light: Object.freeze({ kind: 'light', solid: false, hit: 0, label: 'light cover', effect: 'brush: hides, but no protection' }),
    heavy: Object.freeze({ kind: 'heavy', solid: true, hit: -3, label: 'solid cover', effect: '-3 to be hit by ranged and thrown attacks' }),
});

const GROUNDS = {
    forest: ['forest', 'woods', 'heavy-forest', 'forested-hill', 'forested-mountains'],
    ruins: ['ruins', 'city'],
    rough: ['hills', 'mountains', 'snow-mountains', 'badlands', 'wasteland'],
    marsh: ['marsh', 'swamp'],
};
export const groundFor = terrain => Object.keys(GROUNDS).find(g => g === terrain || GROUNDS[g].includes(terrain)) ?? 'open';

// What each kind of ground puts on a generated field: blockers stop movement and sight; cover squares can be stood in.
export const GROUND_FEATURES = Object.freeze({
    open: { blocker: 'Rock', light: 'Brush', heavy: 'Boulder', blockers: 2, lights: 3, heavies: 0, runs: 1 },
    forest: { blocker: 'Tree', light: 'Undergrowth', heavy: 'Fallen trunk', blockers: 12, lights: 10, heavies: 2, runs: 1 },
    ruins: { blocker: 'Wall', light: 'Low wall', heavy: 'Rubble', blockers: 5, lights: 4, heavies: 7, runs: 3 },
    rough: { blocker: 'Rock outcrop', light: 'Scrub', heavy: 'Boulders', blockers: 7, lights: 4, heavies: 5, runs: 2 },
    marsh: { blocker: 'Deep pool', light: 'Reeds', heavy: 'Hummock', blockers: 5, lights: 12, heavies: 0, runs: 2 },
});

const key = (x, y) => `${x},${y}`;
const NEAR = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// Steps from a square to every square that can be walked to, around blockers. Diagonals may not cut a corner.
export function flood({ width, height, blocked }, from) {
    const wall = blocked instanceof Set ? blocked : new Set([...blocked].map(p => typeof p === 'string' ? p : key(p.x, p.y)));
    const steps = new Map([[key(from.x, from.y), 0]]), queue = [from];
    for (let i = 0; i < queue.length; i++) {
        const c = queue[i], n = steps.get(key(c.x, c.y));
        for (const [dx, dy] of NEAR) {
            const x = c.x + dx, y = c.y + dy, k = key(x, y);
            if (x < 0 || y < 0 || x >= width || y >= height || wall.has(k) || steps.has(k)) continue;
            if (dx && dy && (wall.has(key(c.x + dx, c.y)) || wall.has(key(c.x, c.y + dy)))) continue;
            steps.set(k, n + 1);
            queue.push({ x, y });
        }
    }
    return steps;
}
function clearSight(wall, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, n = Math.max(Math.abs(dx), Math.abs(dy)) * 2;
    for (let i = 1; i < n; i++) if (wall.has(key(Math.round(a.x + dx * i / n), Math.round(a.y + dy * i / n)))) return false;
    return true;
}

// A field for a fight in open country: 15 x 11 squares, the two sides' ends kept clear, features by the ground.
export function generateField(terrain = 'clear', { rng = Math.random, width = 15, height = 11 } = {}) {
    const ground = groundFor(terrain), f = GROUND_FEATURES[ground], blocked = new Set(), cover = new Map();
    const pick = n => Math.min(n - 1, Math.floor(rng() * n)), inside = (x, y) => x >= 4 && x <= width - 5 && y >= 0 && y < height;
    const free = (x, y) => inside(x, y) && !blocked.has(key(x, y)) && !cover.has(key(x, y));
    const place = (count, runs, put) => {
        for (let i = 0, tries = 0; i < count && tries < 400; tries++) {
            let x = 4 + pick(width - 8), y = pick(height);
            const [dx, dy] = rng() < .5 ? [1, 0] : [0, 1], length = 1 + pick(runs);
            for (let n = 0; n < length && i < count && free(x, y); n++, x += dx, y += dy) { put(x, y); i++; }
        }
    };
    place(f.blockers, f.runs, (x, y) => blocked.add(key(x, y)));
    place(f.heavies, f.runs, (x, y) => cover.set(key(x, y), 'heavy'));
    place(f.lights, 1, (x, y) => cover.set(key(x, y), 'light'));
    // Both ends must be able to reach each other: open the middle row if the features closed the field.
    const from = { x: 2, y: Math.floor(height / 2) }, reach = () => flood({ width, height, blocked }, from);
    if (!reach().has(key(width - 4, from.y))) for (let x = 0; x < width; x++) blocked.delete(key(x, from.y));
    const cell = k => { const [x, y] = k.split(',').map(Number); return { x, y }; };
    return { width, height, ground, terrain, sceneId: null, blocked: [...blocked].map(cell), cover: [...cover].map(([k, kind]) => ({ ...cell(k), kind })), labels: [] };
}

// A fight on a map already drawn at 3 m squares uses that map as it stands: its walls, its cover, the survivor where they stood.
export function sceneField(scene, position) {
    const cell = p => typeof p === 'string' ? { x: +p.split(',')[0], y: +p.split(',')[1] } : { x: p.x, y: p.y };
    return {
        width: scene.cols, height: scene.rows, ground: 'interior', terrain: null, sceneId: scene.id,
        blocked: [...scene.blocked].map(cell),
        cover: (scene.cover ?? []).map(c => ({ x: c.x, y: c.y, kind: c.kind })),
        labels: (scene.sites ?? []).map(s => ({ x: s.x, y: s.y, name: s.name })),
        player: { x: position.x, y: position.y },
    };
}

// Where everyone stands when a fight opens on a map. Companions gather round the survivor. The creatures appear where
// the survivor can see them, 30 m off or more when the map allows it and otherwise as far off as it allows (policy).
export function deploy(field, { allies = 0, enemies = 1, rng = Math.random } = {}) {
    const wall = new Set(field.blocked.map(p => key(p.x, p.y))), me = field.player, steps = flood({ ...field, blocked: wall }, me);
    const cells = [...steps.keys()].map(k => { const [x, y] = k.split(',').map(Number); return { x, y, steps: steps.get(k), m: Math.hypot(x - me.x, y - me.y) * 3 }; });
    const taken = new Set([key(me.x, me.y)]), take = c => { taken.add(key(c.x, c.y)); return { x: c.x, y: c.y }; }, open = c => !taken.has(key(c.x, c.y));
    // Reserve pre-existing scene actors before placing followers; never redeploy enemies.
    const fixed = field.sceneActors;
    if (fixed) {
        if (fixed.length !== enemies) throw Error('Scene actor count mismatch');
        const foes = fixed.map(a => {
            if (!Number.isInteger(a.x) || !Number.isInteger(a.y) || a.x < 0 || a.y < 0 || a.x >= field.width || a.y >= field.height || wall.has(key(a.x,a.y)) || !open(a)) throw Error('Scene actor position is blocked or occupied');
            return take(a);
        });
        const near=[...cells].sort((a,b)=>a.steps-b.steps||a.m-b.m), friends=Array(allies).fill(null);
        for(let i=0;i<allies;i++){const p=field.allyPositions?.[i];if(p&&open(p)&&steps.has(key(p.x,p.y)))friends[i]=take(p);}
        for(let i=0;i<allies;i++)if(!friends[i]){const p=near.find(open);if(p)friends[i]=take(p);}
        if(friends.some(p=>!p))throw Error('No room for companions on this map');
        if(friends.length!==allies) throw Error('No room for companions on this map');
        return {player:{x:me.x,y:me.y},allies:friends,enemies:foes};
    }
    const near = [...cells].sort((a, b) => a.steps - b.steps || a.m - b.m);
    const friends = near.filter(open).slice(0, allies).map(take);
    const seen = cells.filter(c => open(c) && clearSight(wall, me, c)), far = seen.filter(c => c.m >= 30);
    const least = Math.min(...far.map(c => c.m)), band = far.filter(c => c.m <= least + 9);
    const first = band.length ? band[Math.min(band.length - 1, Math.floor(rng() * band.length))] : [...(seen.length ? seen : cells.filter(open))].sort((a, b) => b.m - a.m)[0];
    if (!first) throw Error('No room on this map for a fight');
    const foes = [take(first)];
    const around = [...cells].sort((a, b) => Math.hypot(a.x - first.x, a.y - first.y) - Math.hypot(b.x - first.x, b.y - first.y));
    for (const c of around) { if (foes.length >= enemies) break; if (open(c) && c.m >= Math.min(first.m, 9)) foes.push(take(c)); }
    for (const c of around) { if (foes.length >= enemies) break; if (open(c)) foes.push(take(c)); }
    if (friends.length < allies || foes.length < enemies) throw Error('No room on this map for a fight');
    return { player: { x: me.x, y: me.y }, allies: friends, enemies: foes };
}
