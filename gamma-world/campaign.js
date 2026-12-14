// Local campaign persistence, split into records ready for a server (save-store.js). No server authority yet.
import { startOf, FIRST_SCENE, addMinutes, hasScene, getScene } from './scenes.js';
import { keys, store, splitEntry, joinEntry, ownerOf, LEGACY_KEY, FEED_PREFIX } from './save-store.js';
import { withItemIds, readiedArtifactIndex } from './items.js';
import { thresholdsCrossed, rollExperienceBonus, radiationMutation, artifactModifier, itemQty, helplessOf } from '../packages/gamma-world-rules/index.js';
// Saves are kept as separate records (save-store.js, schema 2): character, fight, facility instances and the shared
// world. These functions keep the old shape for callers: readCampaign gives { version, active, characters: { id: entry } }.
export const KEY = keys.index;
const isPrivate = id => hasScene(id) && !!getScene(id).interior;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function putRecord(st, key, data) { const old = st.get(key); if (old && same(old.data, data)) return; st.put(key, { rev: (old?.rev ?? 0) + 1, data }); }
function loadIndex(st, storage) {
    const idx = st.get(keys.index);
    if (idx) return idx;
    const fresh = { version: 2, active: null, characters: [], instances: {} }, raw = storage.getItem(LEGACY_KEY);
    if (!raw) return fresh;
    // Schema 1: one blob. It is left in place, untouched, as a backup. Ground piles get ids unique across characters.
    const v1 = JSON.parse(raw);
    fresh.active = v1.active ?? null;
    for (const [id, e0] of Object.entries(v1.characters ?? {})) {
        const { groundCargoSerial, ...e } = withItemIds(e0);
        if (e.groundCargo) e.groundCargo = e.groundCargo.map(p => ({ ...p, id: `${id}:${p.id}` }));
        writeEntry(st, fresh, { ...e, id }, { merge: true });
    }
    st.put(keys.index, fresh);
    return fresh;
}
function compose(st, idx, id) {
    const c = st.get(keys.character(id));
    if (!c) return null;
    const owner = ownerOf(c.data), inst = {};
    for (const s of idx.instances?.[owner] ?? []) { const r = st.get(keys.instance(owner, s)); if (r) inst[s] = r.data; }
    return withItemIds(joinEntry(c.data, st.get(keys.fight(owner))?.data ?? null, inst, st.get(keys.world)?.data));
}
// One entry back into its records; only records whose contents changed are written, each with its revision raised.
// An entry read from the records carries the whole shared world as it saw it, so a shared scene missing from it has been
// emptied. An entry that was not (a migrated save, a new character) only adds to the world: merge.
function writeEntry(st, idx, entry, { merge = false } = {}) {
    if (!idx.characters.includes(entry.id)) idx.characters.push(entry.id);
    const parts = splitEntry(entry, isPrivate), owner = ownerOf(entry);
    putRecord(st, keys.character(entry.id), parts.character);
    if (Object.keys(parts.fight).length) putRecord(st, keys.fight(owner), parts.fight); else st.remove(keys.fight(owner));
    for (const s of idx.instances[owner] ?? []) if (!parts.instances[s]) st.remove(keys.instance(owner, s));
    for (const [s, d] of Object.entries(parts.instances)) putRecord(st, keys.instance(owner, s), d);
    if (Object.keys(parts.instances).length) idx.instances[owner] = Object.keys(parts.instances); else delete idx.instances[owner];
    const world = st.get(keys.world)?.data ?? { scenes: {} }, scenes = {};
    for (const s of new Set([...Object.keys(world.scenes ?? {}), ...Object.keys(parts.shared)])) {
        const old = world.scenes?.[s], d = !merge ? parts.shared[s] : !parts.shared[s] ? old : { ...old, ...parts.shared[s], ground: [...(old?.ground ?? []), ...(parts.shared[s].ground ?? [])] };
        if (d && Object.keys(d).length) scenes[s] = Object.fromEntries(Object.entries(d).filter(([, v]) => !(Array.isArray(v) && !v.length)));
    }
    putRecord(st, keys.world, { ...world, scenes });
}
function removeCharacter(st, idx, id) {
    const c = st.get(keys.character(id)), owner = c ? ownerOf(c.data) : id;
    for (const s of idx.instances[owner] ?? []) st.remove(keys.instance(owner, s));
    delete idx.instances[owner];
    st.remove(keys.fight(owner));
    st.remove(keys.character(id));
    st.remove(FEED_PREFIX + id);
    st.remove(`graycloak.gw.aim.${id}`);
    st.remove(`graycloak.gw.bar.${id}`);
    idx.characters = idx.characters.filter(x => x !== id);
}
export function readCampaign(storage = localStorage) {
    const st = store(storage), idx = loadIndex(st, storage), characters = {};
    for (const id of idx.characters) { const e = compose(st, idx, id); if (e) characters[id] = e; }
    return { version: 2, active: idx.active ?? null, characters };
}
// Writes what differs from the stored records: changed characters are written, missing ones removed.
export function writeCampaign(data, storage = localStorage) {
    const st = store(storage), idx = loadIndex(st, storage);
    for (const id of [...idx.characters]) if (!data.characters?.[id]) removeCharacter(st, idx, id);
    for (const [id, e] of Object.entries(data.characters ?? {})) { const now = withItemIds({ ...e, id }), was = compose(st, idx, id); if (!same(was, now)) writeEntry(st, idx, now, { merge: !was }); }
    idx.active = data.active ?? null;
    st.put(keys.index, idx);
    return data;
}
export function saveRecord(record, id, storage = localStorage) { const data = readCampaign(storage); id = id || (globalThis.crypto?.randomUUID?.() ?? ('local-' + Date.now() + '-' + Math.random().toString(36).slice(2))); const old = data.characters[id]; if (old?.encounter || old?.pendingEncounter)
    throw Error('Resume and finish the active encounter before editing this character.'); if (old?.started) {
    const comparable = r => JSON.stringify([Object.fromEntries(Object.entries(r.base).filter(([k]) => k !== 'name')), r.generation, r.choices, r.equipment, r.weightKg]);
    if (comparable(old.record) !== comparable(record))
        throw Error('Adventuring characters cannot be rebuilt in the workshop. Equip owned gear in the world, or create a new character.');
} data.characters[id] = { ...old, id, record: structuredClone(record), progress: old?.progress ?? null, inventory: old?.inventory ?? [], ...(old ? { position: old.position ?? { x: 2, y: 5 } } : startOf(FIRST_SCENE)), encounter: old?.encounter ?? null }; data.active = id; writeCampaign(data, storage); return id; }
export function selectRecord(id, storage = localStorage) { const st = store(storage), idx = loadIndex(st, storage), e = compose(st, idx, id); if (!e)
    throw Error('Character not found'); idx.active = id; st.put(keys.index, idx); return e; }
// One character's records: read, change, write back.
export function updateEntry(id, fn, storage = localStorage) { const st = store(storage), idx = loadIndex(st, storage), e = compose(st, idx, id); if (!e)
    throw Error('Character not found'); const next = withItemIds(fn(structuredClone(e))); writeEntry(st, idx, { ...next, id }); st.put(keys.index, idx); saved(id); return next; }
// Online play (online-sync.js): told after each save, so a character kept on the server can send what changed.
const listeners = new Set();
export function onSaved(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function saved(id) { for (const fn of listeners) { try { fn(id); } catch (e) { console.error(e); } } }
// One character's records as plain data, the shape the server sends: { character, fight, instances: { scene }, world }.
export function localRecords(id, storage = localStorage) {
    const st = store(storage), idx = loadIndex(st, storage), c = st.get(keys.character(id));
    if (!c) return null;
    const owner = ownerOf(c.data), instances = {};
    for (const s of idx.instances?.[owner] ?? []) { const r = st.get(keys.instance(owner, s)); if (r) instances[s] = r.data; }
    return { character: c.data, fight: st.get(keys.fight(owner))?.data ?? null, instances, world: st.get(keys.world)?.data ?? { scenes: {} } };
}
// The server's records for one character replace the local ones (after an upload, a trade, or a refused push).
export function applyRecords(id, records, storage = localStorage) {
    const st = store(storage), idx = loadIndex(st, storage), owner = ownerOf({ ...records.character.data, id });
    if (!idx.characters.includes(id)) idx.characters.push(id);
    putRecord(st, keys.character(id), records.character.data);
    if (records.fight?.data) putRecord(st, keys.fight(owner), records.fight.data); else st.remove(keys.fight(owner));
    const scenes = Object.keys(records.instances ?? {});
    for (const s of idx.instances[owner] ?? []) if (!scenes.includes(s)) st.remove(keys.instance(owner, s));
    for (const s of scenes) putRecord(st, keys.instance(owner, s), records.instances[s].data);
    if (scenes.length) idx.instances[owner] = scenes; else delete idx.instances[owner];
    if (records.world) putRecord(st, keys.world, records.world.data);
    st.put(keys.index, idx);
}
export function applyProgress(c, p) { if (!p)
    return c; return { ...c, hp: Math.max(0, c.maxHp - p.damage), experience: p.experience, attributes: { ...c.attributes, MS: p.MS }, effects: { ...c.effects, mentalResistance: p.mentalResistance }, bleeding: p.bleeding, totalHealingUses: p.totalHealingUses ?? [], willForceUses: p.willForceUses ?? [], powerUses: p.powerUses ?? {}, leechLog: p.leechLog ?? [], ...(p.leech ? { leech: p.leech } : {}), ...(p.disruptReadyAt ? { disruptReadyAt: p.disruptReadyAt } : {}), ...(p.weakUntil ? { weakUntil: p.weakUntil } : {}), ...(p.absorbed ? { absorbed: Math.max(0, p.absorbed - Math.max(0, (p.absorbedDamage ?? p.damage) - p.damage)) } : {}), ...(p.lasting?.length ? { lasting: p.lasting } : {}) }; }
// Experience bonuses (printed p.42). Mental Strength gains live in progress because combat already carries them;
// the rest are replayed onto the derived character. Constitution gained this way does not reroll hit points.
export function applyAdvancement(c, entry) {
    const bonuses = entry?.advancement?.bonuses;
    if (!bonuses?.length) return c;
    const attributes = { ...c.attributes }, effects = { ...c.effects };
    for (const b of bonuses) {
        if (b.kind === 'attribute' && b.attribute !== 'MS' && attributes[b.attribute] < 18) {
            attributes[b.attribute]++;
            if (b.attribute === 'CN') { if (effects.poisonResistance < 18) effects.poisonResistance++; effects.radiationResistance = Math.min(18, effects.radiationResistance + 1); }
        }
        else if (b.kind === 'hit') effects.hitModifier = (effects.hitModifier ?? 0) + 1;
        else if (b.kind === 'damage') effects.damagePerDie = (effects.damagePerDie ?? 0) + 1;
    }
    effects.artifactModifier = artifactModifier({ IN: attributes.IN, mutations: c.mutations, scientificGenius: effects.scientificGenius });
    return { ...c, attributes, effects };
}
export function settleExperience(entry, before, attributes, rng = Math.random) {
    const after = entry.progress?.experience ?? 0;
    const crossed = after > before ? thresholdsCrossed(before, after) : [];
    if (!crossed.length) return entry;
    const e = structuredClone(entry), current = { ...attributes };
    e.advancement = { bonuses: [...(e.advancement?.bonuses ?? [])], news: [...(e.advancement?.news ?? [])] };
    for (const threshold of crossed) {
        const b = rollExperienceBonus(current, rng);
        if (b.kind === 'attribute') {
            current[b.attribute]++;
            if (b.attribute === 'MS') { e.progress.MS = Math.min(18, e.progress.MS + 1); e.progress.mentalResistance = Math.min(18, e.progress.mentalResistance + 1); }
        }
        e.advancement.bonuses.push({ threshold, ...b });
        e.advancement.news.push(`Reached ${threshold.toLocaleString('en-US')} experience: d10 ${b.roll}, ${b.text}.`);
    }
    return e;
}
// Antidotes used in the fight leave the bag; radiation results (M, or a survived D) are filed to appear a week later.
function afterCombat(entry, state, p) {
    // Doses left after the fight, by intensity; each antidote stack keeps at most what is left of its intensity.
    const left = p.antidotes ? p.antidotes.reduce((m, n) => m.set(n, (m.get(n) ?? 0) + 1), new Map()) : null;
    const inventory = entry.inventory.flatMap(i => { if (!i.antidote || !left) return [i]; const keep = Math.min(itemQty(i), left.get(i.antidote) ?? 0); left.set(i.antidote, (left.get(i.antidote) ?? 0) - keep); return keep ? [{ ...i, qty: keep }] : []; });
    const stamp = `${entry.days ?? 0}:${entry.minutes ?? 360}:${entry.steps ?? 0}`, known = new Set((entry.radiation ?? []).map(r => r.id));
    const fresh = (state.pendingEffects ?? []).map((e, i) => ({ id: `${stamp}:${i}`, kind: e.kind, due: (entry.days ?? 0) + 7 })).filter(r => !known.has(r.id));
    // Companions carry their wounds out of the fight. The dead are struck from the party once it is over; one who broke and fled rejoins (policy).
    const over = state.status !== 'active', fallen = [];
    const members = (entry.party ?? []).map(m => { const a = state.actors.find(x => x.companionId === m.id); if (!a) return m; if (a.hp <= 0 && over) fallen.push(m.name); return { ...m, damage: a.maxHp - a.hp, dead: a.hp <= 0 }; }).filter(m => !(over && m.dead));
    return { inventory, radiation: [...(entry.radiation ?? []), ...fresh], party: members, fallen };
}
export function manifestRadiation(entry, rng = Math.random) {
    const due = (entry.radiation ?? []).filter(r => !r.done && (entry.days ?? 0) >= r.due);
    if (!due.length) return entry;
    const acquired = [...(entry.acquired ?? [])], news = [];
    for (const r of due) {
        const what = r.kind === 'defect' ? 'mutational defect' : 'new mutation', got = radiationMutation(entry.record.base.species, r.kind, [...(entry.record.choices ?? []), ...acquired], rng);
        if (got) { const wasPure = entry.record.base.species === 'psh' && !acquired.length; acquired.push(got.id); news.push(`A week after the radiation, a ${what} appears: ${got.name}.${wasPure ? ` ${entry.record.base.name || 'The survivor'} is no longer a Pure Strain Human, but a mutated humanoid.` : ''}`); }
        else news.push(`A week after the radiation a ${what} was due, but this character type has no mutation chart in the game. Referee ruling needed.`);
    }
    return { ...entry, acquired, radiation: entry.radiation.map(r => due.includes(r) ? { ...r, done: true } : r), advancement: { bonuses: entry.advancement?.bonuses ?? [], news: [...(entry.advancement?.news ?? []), ...news] } };
}
// Subdued (a security robotoid's work): the party lies helpless, then the day goes on; stunning damage is gone.
// Fields and density changes outlast the fight on the campaign clock (an hour); kept as absolute campaign seconds.
const lastingOf = (state, p) => (p.conditions ?? []).filter(c => ['forceField', 'density'].includes(c.kind) && c.ends?.seconds > (state.seconds ?? 0)).map(c => ({ ...c, untilClock: (state.clock ?? 0) + c.ends.seconds }));
export function storeCombat(entry, state) { if (state.feared) entry = addMinutes(entry, state.feared.minutes); if (state.status === 'subdued') entry = addMinutes(entry, state.subdued?.minutes ?? 1);
    // Won (or left) with someone on the survivor's side still helpless, knocked out or paralysed: that time passes
    // before the party goes on (effects on the campaign clock, v0.6.76).
    else if (state.status !== 'active') { const m = Math.max(0, ...state.actors.filter(a => a.side === 'left' && a.hp > 0 && helplessOf(a)).map(a => Math.ceil((helplessOf(a).until - (state.seconds ?? 0)) / 60))); if (m > 0) entry = addMinutes(entry, m); }
    // A finished fight's rounds go on the clock, rounded up to the minute (v0.6.65).
    if (state.status !== 'active' && state.seconds > 0) entry = addMinutes(entry, Math.ceil(state.seconds / 60)); const p = state.actors.find(a => a.id === 'player'); if (!p)
    throw Error('Missing player'); const kept = afterCombat(entry, state, p); return { ...entry, radiation: kept.radiation, party: kept.party, advancement: kept.fallen.length ? { bonuses: entry.advancement?.bonuses ?? [], news: [...(entry.advancement?.news ?? []), ...kept.fallen.map(n => `${n} was killed in the fight.`)] } : entry.advancement, inventory: (r => kept.inventory.map((i, n) => n === r && p.artifact ? { ...i, artifact: p.artifact } : i))(readiedArtifactIndex(kept.inventory)), encounter: state.status === 'active' ? structuredClone(state) : null, pendingEncounter: null, clearingResolved: entry.clearingResolved || state.site === 'clearing' && ['victory', 'peaceful'].includes(state.status), progress: { damage: p.maxHp - p.hp, experience: p.experience, MS: p.attributes.MS, mentalResistance: p.effects.mentalResistance, bleeding: p.bleeding, totalHealingUses: p.totalHealingUses, willForceUses: p.willForceUses ?? [], powerUses: p.powerUses ?? {}, leechLog: p.leechLog ?? [], ...(p.leech ? { leech: p.leech } : {}), ...(p.disruptReadyAt ? { disruptReadyAt: p.disruptReadyAt } : {}), ...(p.weakUntil ? { weakUntil: p.weakUntil } : {}), ...(p.absorbed ? { absorbed: p.absorbed, absorbedDamage: p.maxHp - p.hp } : {}), lasting: lastingOf(state, p) } }; }
// Prototype settlement map, not the existing authored campaign geography.
export const WORLD = { width: 20, height: 12, sites: [{ x: 2, y: 5, name: 'Eden Valley', kind: 'town' }, { x: 10, y: 5, name: 'Forest clearing', kind: 'encounter' }, { x: 17, y: 8, name: 'Ancient outpost', kind: 'ruin' }], walls: [[7, 3], [7, 4], [7, 6], [7, 7], [13, 2], [13, 3], [13, 4], [13, 5], [16, 7], [17, 7], [18, 7]] };
export function worldPath(start, end) { if (!Number.isInteger(end.x) || !Number.isInteger(end.y) || end.x < 0 || end.y < 0 || end.x >= WORLD.width || end.y >= WORLD.height)
    return null; const q = [[start, []]], seen = new Set([`${start.x},${start.y}`]), walls = new Set(WORLD.walls.map(p => p.join(','))); while (q.length) {
    const [p, path] = q.shift();
    if (p.x === end.x && p.y === end.y)
        return path;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = p.x + dx, y = p.y + dy, k = `${x},${y}`;
        if (x < 0 || y < 0 || x >= WORLD.width || y >= WORLD.height || seen.has(k) || walls.has(k))
            continue;
        seen.add(k);
        q.push([{ x, y }, [...path, { x, y }]]);
    }
} return null; }
