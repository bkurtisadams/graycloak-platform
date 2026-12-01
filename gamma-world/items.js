// Item instances and quest flags, modelled on Foundry's embedded items: every instance has a random uid (Foundry's _id),
// an id naming its catalog kind (Foundry's compendium source; see packages/gamma-world-rules/item-catalog.js) and only
// its own state. Stackable kinds are one record with qty. Quest progress lives in entry.quests, never in the bag.
import { itemKind, itemQty, isStackable, catalogItem } from '../packages/gamma-world-rules/index.js';

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export function randomID(length = 16) {
    const bytes = new Uint8Array(length);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    return Array.from(bytes, b => CHARS[b % CHARS.length]).join('');
}

export const quest = (e, key) => !!e?.quests?.[key];
export const setQuest = (e, key, value = true) => ({ ...e, quests: { ...(e.quests ?? {}), [key]: value } });

// Saves from before v0.6.39 knew the outpost was searched only because its device was carried.
const LEGACY_QUEST_ITEMS = { 'outpost-device': 'outpostSearched' };

// One instance in its current shape: uid, id = catalog kind, qty on stackables, name filled from the catalog if missing.
// Returns the same object when it is already in shape.
export function normalItem(item) {
    if (!item || typeof item !== 'object') return item;
    const kind = itemKind(item), def = catalogItem(kind), stack = isStackable(item);
    const want = { uid: item.uid ?? randomID(), id: kind, ...(item.name ? {} : def ? { name: def.name } : {}), ...(stack ? { qty: itemQty(item) } : {}) };
    if (Object.entries(want).every(([k, v]) => item[k] === v) && (stack || !('qty' in item))) return item;
    const next = { ...item, ...want };
    if (!stack) delete next.qty;
    return next;
}
// Normalizes every instance in a list and merges alike stackable instances (the first one keeps its uid).
export function normalList(list) {
    if (!Array.isArray(list)) return list;
    const out = [], stacks = new Map();
    let changed = false;
    for (const raw of list) {
        const item = normalItem(raw);
        if (item !== raw) changed = true;
        if (isStackable(item) && stacks.has(item.id)) { const at = stacks.get(item.id); out[at] = { ...out[at], qty: out[at].qty + item.qty }; changed = true; continue; }
        if (isStackable(item)) stacks.set(item.id, out.length);
        out.push(item);
    }
    return changed ? out : list;
}

// Brings an entry's bag, companions' packs and dropped cargo into shape, and lifts legacy quest items into flags.
// Returns the same object when nothing changes.
export function withItemIds(e) {
    if (!e || typeof e !== 'object') return e;
    const flags = {};
    const scan = item => { const f = LEGACY_QUEST_ITEMS[itemKind(item)]; if (f && !e.quests?.[f]) flags[f] = true; };
    for (const i of e.inventory ?? []) scan(i);
    for (const m of e.party ?? []) for (const i of m?.inventory ?? []) scan(i);
    for (const c of e.groundCargo ?? []) if (c?.item) scan(c.item);
    const inventory = normalList(e.inventory);
    const party = Array.isArray(e.party) ? e.party.map(m => { const inv = normalList(m?.inventory); return inv === m?.inventory ? m : { ...m, inventory: inv }; }) : e.party;
    const partyChanged = Array.isArray(e.party) && party.some((m, i) => m !== e.party[i]);
    const groundCargo = Array.isArray(e.groundCargo) ? e.groundCargo.map(c => { const item = c?.item ? normalItem(c.item) : c?.item; return item === c?.item ? c : { ...c, item }; }) : e.groundCargo;
    const cargoChanged = Array.isArray(e.groundCargo) && groundCargo.some((c, i) => c !== e.groundCargo[i]);
    if (inventory === e.inventory && !partyChanged && !cargoChanged && !Object.keys(flags).length) return e;
    const next = { ...e };
    if (inventory !== e.inventory) next.inventory = inventory;
    if (partyChanged) next.party = party;
    if (cargoChanged) next.groundCargo = groundCargo;
    delete next.itemSerial; // v0.6.39 counter, replaced by random uids
    return Object.keys(flags).length ? { ...next, quests: { ...(e.quests ?? {}), ...flags } } : next;
}

export const findItem = (e, uid) => (e?.inventory ?? []).find(i => i.uid === uid) ?? null;
export const mapItem = (e, uid, fn) => ({ ...e, inventory: e.inventory.map(i => i.uid === uid ? fn(i) : i) });
export const artifactItems = e => (e?.inventory ?? []).filter(i => i.artifact);
export const countOf = (e, kind) => (e?.inventory ?? []).filter(i => i.id === kind && !i.artifact).reduce((n, i) => n + itemQty(i), 0);
// Adds items to a list, merging into stacks as normalList does.
export const addItems = (list = [], ...items) => normalList([...list, ...items]);
// Takes n out of one instance. Returns the remaining list and the taken part (a new uid when a stack is split).
export function takeFrom(list = [], uid, n = 1) {
    const at = list.findIndex(i => i.uid === uid), item = list[at];
    if (!item) throw Error('Item unavailable');
    const have = itemQty(item);
    if (!Number.isInteger(n) || n < 1 || n > have) throw Error(`You carry ${have} of these`);
    if (n === have) return { list: list.filter((_, i) => i !== at), taken: item };
    return { list: list.map((x, i) => i === at ? { ...x, qty: have - n } : x), taken: { ...item, uid: randomID(), qty: n } };
}
// Uses up n of a kind (cells, spare parts), from the first stacks found.
export function consume(e, kind, n = 1) {
    if (countOf(e, kind) < n) throw Error('Not enough carried');
    let left = n, inventory = e.inventory;
    for (const item of e.inventory.filter(i => i.id === kind && !i.artifact)) { if (!left) break; const k = Math.min(left, itemQty(item)); inventory = takeFrom(inventory, item.uid, k).list; left -= k; }
    return { ...e, inventory };
}

// The Ancient weapon carried into a fight (the combat engine takes one): a laser that can fire, then any identified laser,
// then the first device of any kind. Index into inventory, or -1.
export function readiedArtifactIndex(inventory = []) {
    const laser = i => i.artifact?.identified && i.artifact.definition?.name === 'Laser pistol';
    const ready = inventory.findIndex(i => laser(i) && i.artifact.functioning !== false && (i.artifact.charges ?? 0) > 0);
    if (ready >= 0) return ready;
    const any = inventory.findIndex(laser);
    return any >= 0 ? any : inventory.findIndex(i => i.artifact);
}
export const readiedArtifact = e => { const i = readiedArtifactIndex(e?.inventory ?? []); return i >= 0 ? e.inventory[i] : null; };
// One entry per antidote dose, by intensity, for the combat engine.
export const antidoteDoses = e => (e?.inventory ?? []).filter(i => i.antidote).flatMap(i => Array(itemQty(i)).fill(i.antidote));
