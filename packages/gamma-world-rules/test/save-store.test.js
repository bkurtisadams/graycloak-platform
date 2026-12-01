import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { readCampaign, writeCampaign, saveRecord, updateEntry, selectRecord } from '../../../gamma-world/campaign.js';
import { keys, LEGACY_KEY } from '../../../gamma-world/save-store.js';
import { dropItems, recoverCargo, groundCargo } from '../../../gamma-world/load-inventory.js';

const storage = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const record = name => { const base = gw.generateCharacter({ species: 'psh', name, rng: () => .5 }); return { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club', armorId: 'none' }, weightKg: 70 }; };
const get = (s, key) => { const raw = s.getItem(key); return raw ? JSON.parse(raw) : null; };
const at = (scene, x, y) => e => ({ ...e, scene, position: { x, y } });

test('an old single-blob save migrates to records and is left in place as a backup', () => {
    const s = storage(), legacy = { version: 1, active: 'a', characters: {
        a: { id: 'a', record: record('Ash'), inventory: [{ id: 'supplies', name: 'Travel supplies' }], position: { x: 1, y: 1 }, scene: 'ancient-annex', encounter: null, domars: 40,
            livingScenes: { 'ancient-annex': { rev: 4, actors: [] } }, discoveries: { 'ancient-annex': { seen: ['1,1'] }, 'eden-valley': { seen: ['5,5'] } },
            groundCargo: [{ id: 1, scene: 'eden-valley', x: 3, y: 3, item: { id: 'rope', name: 'Rope' } }], groundCargoSerial: 1 } } };
    s.setItem(LEGACY_KEY, JSON.stringify(legacy));
    const d = readCampaign(s), a = d.characters.a;
    assert.equal(d.version, 2);
    assert.equal(d.active, 'a');
    assert.equal(a.domars, 40);
    assert.deepEqual(a.livingScenes, { 'ancient-annex': { rev: 4, actors: [] } });
    assert.deepEqual(a.discoveries, { 'eden-valley': { seen: ['5,5'] }, 'ancient-annex': { seen: ['1,1'] } });
    assert.deepEqual(a.groundCargo.map(p => [p.id, p.item.id]), [['a:1', 'rope']], 'pile ids made unique across characters');
    assert.equal(a.groundCargoSerial, undefined);
    assert.equal(s.getItem(LEGACY_KEY), JSON.stringify(legacy), 'the old save is untouched');
});

test('each part of a character goes to its own record', () => {
    const s = storage(), id = saveRecord(record('Ash'), 'a', s);
    updateEntry(id, e => ({ ...at('ancient-annex', 1, 7)(e), domars: 75, livingScenes: { 'ancient-annex': { rev: 4, actors: [{ id: 'g', hp: 3 }] } },
        localObjects: { 'ancient-annex': { 'west-locker': { searched: true } } }, discoveries: { 'ancient-annex': { seen: ['1,7'] }, 'eden-valley': { seen: ['9,9'] } },
        facilities: { 'ancient-annex': { visits: 1 } }, pendingEncounter: { creature: 'badder', count: 1 } }), s);
    const c = get(s, keys.character('a')).data, i = get(s, keys.instance('a', 'ancient-annex')).data, f = get(s, keys.fight('a')).data;
    for (const k of ['livingScenes', 'localObjects', 'facilities', 'encounter', 'pendingEncounter', 'groundCargo']) assert.ok(!(k in c), `${k} is not on the character`);
    assert.deepEqual(c.discoveries, { 'eden-valley': { seen: ['9,9'] } }, 'what it knows of shared maps stays with the character');
    assert.equal(c.domars, 75);
    assert.deepEqual(Object.keys(i), ['livingScene', 'localObjects', 'discoveries', 'facility'], 'the facility copy holds its own state');
    assert.deepEqual(f, { encounter: null, pendingEncounter: { creature: 'badder', count: 1 } });
    assert.deepEqual(get(s, keys.index).instances, { a: ['ancient-annex'] });
});

test('piles in shared places are seen by every character; piles inside a facility belong to that party', () => {
    const s = storage(), a = saveRecord(record('Ash'), 'a', s), b = saveRecord(record('Bo'), 'b', s);
    updateEntry(a, e => at('eden-valley', 4, 4)({ ...e, inventory: [{ id: 'rope', name: 'Rope', uid: 'r1' }] }), s);
    updateEntry(a, e => dropItems(e, 'r1'), s);
    updateEntry(b, at('eden-valley', 4, 4), s);
    const bo = readCampaign(s).characters.b;
    assert.equal(groundCargo(bo).length, 1, 'Bo finds the rope Ash left');
    updateEntry(b, e => recoverCargo(e, groundCargo(e)[0].id), s);
    assert.equal(readCampaign(s).characters.a.groundCargo, undefined, 'and it is gone for Ash too');
    updateEntry(a, e => at('ancient-annex', 4, 4)({ ...e, inventory: [{ id: 'rope', name: 'Rope', uid: 'r2' }] }), s);
    updateEntry(a, e => dropItems(e, 'r2'), s);
    updateEntry(b, at('ancient-annex', 4, 4), s);
    assert.equal(groundCargo(readCampaign(s).characters.b).length, 0, "Bo's copy of the annex does not have Ash's rope");
    assert.equal(groundCargo(readCampaign(s).characters.a).length, 1);
});

test('records carry revisions and are written only when they change', () => {
    const s = storage(), id = saveRecord(record('Ash'), 'a', s), rev = k => get(s, k)?.rev;
    updateEntry(id, e => ({ ...e, livingScenes: { 'ancient-annex': { rev: 4, actors: [] } } }), s);
    const before = { c: rev(keys.character(id)), i: rev(keys.instance(id, 'ancient-annex')), w: rev(keys.world) };
    updateEntry(id, e => ({ ...e, domars: 5 }), s);
    assert.equal(rev(keys.character(id)), before.c + 1);
    assert.equal(rev(keys.instance(id, 'ancient-annex')), before.i, 'the facility copy is not rewritten');
    assert.equal(rev(keys.world), before.w);
    writeCampaign(readCampaign(s), s);
    assert.equal(rev(keys.character(id)), before.c + 1, 'reading and writing back changes nothing');
    assert.equal(selectRecord(id, s).domars, 5);
});

test('removing a character removes its records but not the shared world', () => {
    const s = storage(), a = saveRecord(record('Ash'), 'a', s);
    updateEntry(a, e => ({ ...at('eden-valley', 2, 2)(e), groundCargo: [{ id: 'p', scene: 'eden-valley', x: 2, y: 2, item: { id: 'rope', name: 'Rope' } }], livingScenes: { 'ancient-annex': { rev: 4, actors: [] } }, pendingEncounter: { creature: 'badder' } }), s);
    const d = readCampaign(s);
    delete d.characters.a;
    writeCampaign(d, s);
    assert.equal(get(s, keys.character('a')), null);
    assert.equal(get(s, keys.instance('a', 'ancient-annex')), null);
    assert.equal(get(s, keys.fight('a')), null);
    assert.equal(get(s, keys.world).data.scenes['eden-valley'].ground.length, 1, 'what was left in the world stays there');
    assert.deepEqual(get(s, keys.index).characters, []);
});

test('migrating several characters keeps every pile they left in shared places', () => {
    const s = storage(), pile = (id, n) => ({ id: n, scene: 'eden-valley', x: 3, y: 3, item: { id: 'rope', name: `Rope of ${id}` } });
    const ch = (id, name) => ({ id, record: record(name), inventory: [], position: { x: 3, y: 3 }, scene: 'eden-valley', encounter: null, groundCargo: [pile(id, 1)], groundCargoSerial: 1 });
    s.setItem(LEGACY_KEY, JSON.stringify({ version: 1, active: 'a', characters: { a: ch('a', 'Ash'), b: ch('b', 'Bo') } }));
    const d = readCampaign(s);
    for (const id of ['a', 'b']) assert.deepEqual(groundCargo(d.characters[id]).map(p => p.id).sort(), ['a:1', 'b:1']);
});
