import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { withItemIds, quest, readiedArtifact, readiedArtifactIndex } from '../../../gamma-world/items.js';
import { readCampaign, writeCampaign, updateEntry, storeCombat } from '../../../gamma-world/campaign.js';
import { dropItem, dropCargo, recoverCargo, groundCargo, transferLoad } from '../../../gamma-world/load-inventory.js';
import { gearRows } from '../../../gamma-world/sheet.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const laser = (charges = 0, identified = true) => ({ ...gw.discoverArtifact(gw.TECHNOLOGY.laserPistol, () => .99), identified, charges });
const legacy = () => ({ id: 'a', scene: 'eden', position: { x: 1, y: 1 }, record: { equipment: { weaponId: 'club', armorId: 'none' } },
    inventory: [{ id: 'outpost-device', name: 'Unidentified Ancient device', artifact: laser(0, false) }, { id: 'hydrogen-cell', name: 'Charged hydrogen cell' }, { id: 'supplies', name: 'Travel supplies' }],
    party: [{ id: 'm1', name: 'Gruk', inventory: [{ id: 'rope', name: 'Rope' }] }] });

test('legacy saves gain item uids everywhere and the outpost flag from the carried device', () => {
    const e = withItemIds(legacy());
    assert.equal(quest(e, 'outpostSearched'), true);
    const uids = [...e.inventory, ...e.party[0].inventory].map(i => i.uid);
    assert.equal(new Set(uids).size, 4);
    assert.ok(uids.every(Boolean));
    assert.equal(withItemIds(e), e, 'already migrated entries are returned unchanged');
    const more = withItemIds({ ...e, inventory: [...e.inventory, { id: 'rope', name: 'Rope' }] });
    assert.ok(!uids.includes(more.inventory.at(-1).uid), 'new items never reuse a uid');
});

test('campaign storage migrates on read and keeps uids on every update', () => {
    const s = storage();
    writeCampaign({ version: 1, active: 'a', characters: { a: legacy() } }, s);
    const read = readCampaign(s).characters.a;
    assert.equal(read.quests.outpostSearched, true);
    const next = updateEntry('a', e => ({ ...e, inventory: [...e.inventory, { id: 'antidote-8', name: 'Antidote', antidote: 8 }] }), s);
    assert.ok(next.inventory.every(i => i.uid));
    assert.equal(next.inventory[0].uid, read.inventory[0].uid);
});

test('dropping the outpost device keeps the outpost searched, and the device comes back with its own state', () => {
    let e = withItemIds(legacy());
    const uid = e.inventory[0].uid;
    e = dropItem(e, uid);
    assert.equal(e.inventory.some(i => i.artifact), false);
    assert.equal(quest(e, 'outpostSearched'), true);
    const acts = gw.worldActions({ entry: e, character: { hp: 10 }, site: { kind: 'ruin' } });
    assert.equal(acts.find(a => a.id === 'interact').visible, false, 'no second device from the same outpost');
    e = recoverCargo(e, groundCargo(e)[0].id);
    assert.equal(e.inventory.at(-1).uid, uid);
    assert.equal(e.inventory.at(-1).artifact.identified, false);
    assert.throws(() => dropItem(e, 'nope'), /unavailable/);
});

test('devices, supplies, cells and antidotes can be given to a companion', () => {
    const e = withItemIds(legacy());
    for (const i of [0, 0, 0]) assert.doesNotThrow(() => transferLoad(e, 'm1', i));
    const given = transferLoad(e, 'm1', 0);
    assert.equal(given.party[0].inventory.at(-1).artifact.identified, false);
    assert.doesNotThrow(() => dropCargo(e, 2));
});

test('two devices are two rows and two things; the readied one is a laser that can fire', () => {
    const e = withItemIds({ ...legacy(), inventory: [{ id: 'outpost-device', name: 'Device', artifact: laser(0, false) }, { id: 'found-laser', name: 'Device', artifact: laser(0) }, { id: 'found-laser-2', name: 'Device', artifact: laser(4) }] });
    const rows = gearRows(e, { weapon: ['club'], armor: ['none'] }).filter(r => r.kind === 'artifact');
    assert.equal(rows.length, 3);
    assert.equal(new Set(rows.map(r => r.key)).size, 3);
    assert.equal(readiedArtifactIndex(e.inventory), 2);
    assert.equal(readiedArtifact(e).artifact.charges, 4);
    assert.equal(readiedArtifactIndex([{ id: 'x' }]), -1);
    const acts = gw.worldActions({ entry: { ...e, inventory: [...e.inventory, { id: 'hydrogen-cell' }] }, character: { hp: 10 }, site: null });
    assert.equal(acts.find(a => a.id === 'experiment').visible, true);
    assert.equal(acts.find(a => a.id === 'install').visible, true);
});

test('combat writes spent laser charges back to the readied device only', () => {
    const ready = gw.installCell(laser(0), 'hydrogen');
    const e = withItemIds({ inventory: [{ id: 'spare', name: 'Device', artifact: laser(0) }, { id: 'mine', name: 'Device', artifact: ready }] });
    const fake = { status: 'victory', actors: [{ id: 'player', maxHp: 10, hp: 10, experience: 0, attributes: { MS: 10 }, effects: { mentalResistance: 10 }, artifact: { ...ready, charges: ready.charges - 1 } }] };
    const after = storeCombat(e, fake);
    assert.equal(after.inventory[1].artifact.charges, ready.charges - 1);
    assert.equal(after.inventory[0].artifact.charges, 0);
});
