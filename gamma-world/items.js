// Item instances and quest flags. Every carried, given or dropped item has its own uid, so two devices of the same kind
// are two things. Quest progress lives in entry.quests, never in whether an item happens to be in the bag.
const SERIAL = 'itemSerial';

export const quest = (e, key) => !!e?.quests?.[key];
export const setQuest = (e, key, value = true) => ({ ...e, quests: { ...(e.quests ?? {}), [key]: value } });

// Saves from before v0.6.39 knew the outpost was searched only because its device was carried.
const LEGACY_QUEST_ITEMS = { 'outpost-device': 'outpostSearched' };

// Gives every item without a uid one, and lifts legacy quest items into flags. Returns the same object when nothing changes.
export function withItemIds(e) {
    if (!e || typeof e !== 'object') return e;
    let serial = e[SERIAL] ?? 0, changed = false;
    const flags = {};
    const tag = item => {
        if (!item || typeof item !== 'object') return item;
        const flag = LEGACY_QUEST_ITEMS[item.id];
        if (flag && !e.quests?.[flag]) flags[flag] = true;
        if (item.uid) return item;
        changed = true;
        return { ...item, uid: `i${++serial}` };
    };
    const inventory = Array.isArray(e.inventory) ? e.inventory.map(tag) : e.inventory;
    const party = Array.isArray(e.party) ? e.party.map(m => Array.isArray(m?.inventory) ? { ...m, inventory: m.inventory.map(tag) } : m) : e.party;
    const groundCargo = Array.isArray(e.groundCargo) ? e.groundCargo.map(c => c?.item ? { ...c, item: tag(c.item) } : c) : e.groundCargo;
    if (!changed && !Object.keys(flags).length) return e;
    const next = { ...e, inventory, party, groundCargo, [SERIAL]: serial };
    if (next.party === undefined) delete next.party;
    if (next.groundCargo === undefined) delete next.groundCargo;
    return Object.keys(flags).length ? { ...next, quests: { ...(e.quests ?? {}), ...flags } } : next;
}

export const findItem = (e, uid) => (e?.inventory ?? []).find(i => i.uid === uid) ?? null;
export const mapItem = (e, uid, fn) => ({ ...e, inventory: e.inventory.map(i => i.uid === uid ? fn(i) : i) });
export const artifactItems = e => (e?.inventory ?? []).filter(i => i.artifact);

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
