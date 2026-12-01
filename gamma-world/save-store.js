// The save, split into records (schema 2). The game still works on one "entry" per character: joinEntry builds it from
// the records and splitEntry takes it apart again. Each record has its own revision, so a server can later own and
// check each one separately (multiplayer design, 1 Dec 2026: shared overworld and settlements, private copies of
// facilities and fights per party; each character keeps its own clock).
//
//   index                      { version: 2, active, characters: [id], instances: { owner: [sceneId] } }
//   character:<id>             the character: record, progress, pack, purse, clock, position, quests, party, and what
//                              it knows of shared maps (discoveries on scenes that are not private)
//   fight:<owner>              the fight in progress: encounter, pendingEncounter
//   instance:<owner>:<scene>   a private copy of a facility: livingScene, localObjects, discoveries, facility, ground
//   world                      shared scenes: { scenes: { sceneId: { livingScene, localObjects, ground } } }
//
// The owner of fights and instances is the party; until parties of player characters exist, a character is a party
// of one (ownerOf). A scene is private when it is an interior (a facility); every other scene is shared.
export const PREFIX = 'graycloak.gw.v2';
export const LEGACY_KEY = 'graycloak.gw.campaign.v1';
export const keys = {
    index: `${PREFIX}.index`, world: `${PREFIX}.world`,
    character: id => `${PREFIX}.character.${id}`, fight: owner => `${PREFIX}.fight.${owner}`, instance: (owner, scene) => `${PREFIX}.instance.${owner}.${scene}`,
};
export const ownerOf = entry => entry.partyId ?? entry.id;

// Storage: anything with getItem/setItem (localStorage, or a Map in tests). An empty string is a removed record.
export function store(storage) {
    return {
        get(key) { const raw = storage.getItem(key); if (!raw) return null; return JSON.parse(raw); },
        put(key, value) { storage.setItem(key, JSON.stringify(value)); },
        remove(key) { if (storage.removeItem) storage.removeItem(key); else storage.setItem(key, ''); },
    };
}

const MOVED = ['livingScenes', 'localObjects', 'discoveries', 'facilities', 'groundCargo', 'groundCargoSerial', 'encounter', 'pendingEncounter'];
const empty = o => o == null || (typeof o === 'object' && !Array.isArray(o) && !Object.keys(o).length) || (Array.isArray(o) && !o.length);
const compact = o => Object.fromEntries(Object.entries(o).filter(([, v]) => !empty(v)));

// entry -> { character, fight, instances: { scene: data }, shared: { scene: data } }
export function splitEntry(entry, isPrivate) {
    const { livingScenes = {}, localObjects = {}, discoveries = {}, facilities = {}, groundCargo = [], groundCargoSerial, encounter, pendingEncounter, ...rest } = entry;
    const scenes = new Set([...Object.keys(livingScenes), ...Object.keys(localObjects), ...Object.keys(discoveries), ...Object.keys(facilities), ...groundCargo.map(p => p.scene)]);
    const known = {}, instances = {}, shared = {};
    for (const s of scenes) {
        const ground = groundCargo.filter(p => p.scene === s);
        if (isPrivate(s)) { const d = compact({ livingScene: livingScenes[s], localObjects: localObjects[s], discoveries: discoveries[s], facility: facilities[s], ground }); if (!empty(d)) instances[s] = d; }
        else {
            if (!empty(discoveries[s])) known[s] = discoveries[s];
            shared[s] = compact({ livingScene: livingScenes[s], localObjects: localObjects[s], ground });
        }
    }
    const fight = {};
    if ('encounter' in entry) fight.encounter = encounter ?? null;
    if ('pendingEncounter' in entry) fight.pendingEncounter = pendingEncounter ?? null;
    return { character: { ...rest, ...(empty(known) ? {} : { discoveries: known }) }, fight, instances, shared };
}

// The records -> one entry, as the game uses it.
export function joinEntry(character, fight, instances, world) {
    const e = { ...character }, put = (field, scene, value) => { if (!empty(value)) e[field] = { ...(e[field] ?? {}), [scene]: value }; };
    const ground = [];
    for (const [s, d] of Object.entries(world?.scenes ?? {})) { put('livingScenes', s, d.livingScene); put('localObjects', s, d.localObjects); ground.push(...(d.ground ?? [])); }
    for (const [s, d] of Object.entries(instances ?? {})) { put('livingScenes', s, d.livingScene); put('localObjects', s, d.localObjects); put('discoveries', s, d.discoveries); put('facilities', s, d.facility); ground.push(...(d.ground ?? [])); }
    if (ground.length) e.groundCargo = ground;
    if (fight) Object.assign(e, fight);
    return e;
}
