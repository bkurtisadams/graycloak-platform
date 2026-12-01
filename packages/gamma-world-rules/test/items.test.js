import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { withItemIds, quest, readiedArtifact, readiedArtifactIndex, randomID, addItems, takeFrom, consume, countOf, antidoteDoses } from '../../../gamma-world/items.js';
import { readCampaign, writeCampaign, updateEntry, storeCombat } from '../../../gamma-world/campaign.js';
import { dropItem, dropCargo, recoverCargo, groundCargo, transferLoad } from '../../../gamma-world/load-inventory.js';
import { gearRows } from '../../../gamma-world/sheet.js';
import { dismiss } from '../../../gamma-world/party.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const laser = (charges = 0, identified = true) => ({ ...gw.discoverArtifact(gw.TECHNOLOGY.laserPistol, () => .99), identified, charges });
const anti = n => ({ id: `antidote-${n}`, name: `Antidote, poison intensity ${n}`, antidote: n });
const legacy = () => ({ id: 'a', scene: 'eden', position: { x: 1, y: 1 }, record: { equipment: { weaponId: 'club', armorId: 'none' } },
    inventory: [{ id: 'outpost-device', name: 'Unidentified Ancient device', artifact: laser(0, false) }, { id: 'hydrogen-cell', name: 'Charged hydrogen cell' }, { id: 'supplies', name: 'Travel supplies' }, anti(12), anti(12), anti(8)],
    party: [{ id: 'm1', name: 'Gruk', inventory: [{ id: 'rope', name: 'Rope' }, anti(12)] }] });

test('random uids are Foundry-style: 16 letters and digits, and do not repeat', () => {
    const ids = new Set(Array.from({ length: 500 }, () => randomID()));
    assert.equal(ids.size, 500);
    for (const id of ids) assert.match(id, /^[A-Za-z0-9]{16}$/);
});

test('catalog: every kind has a name and weight, stackables stack, devices and credentials never do', () => {
    for (const [id, def] of Object.entries(gw.ITEMS)) { assert.ok(def.name, id); assert.ok(Number.isFinite(def.kg), id); }
    assert.equal(gw.ITEM_KG.supplies, 2);
    assert.equal(gw.isStackable({ id: 'antidote-12' }), true);
    assert.equal(gw.isStackable({ id: 'outpost-device', artifact: {} }), false);
    assert.equal(gw.isStackable({ id: 'stage-iv-id', credential: { stage: 4 } }), false);
    assert.equal(gw.carriedLoad({}, {}, [{ id: 'supplies', qty: 3 }]).kg, 6);
});

test('legacy saves: uids everywhere, alike items merged into stacks, the outpost flag set', () => {
    const e = withItemIds(legacy());
    assert.equal(quest(e, 'outpostSearched'), true);
    assert.deepEqual(e.inventory.map(i => [i.id, i.qty]), [['outpost-device', undefined], ['hydrogen-cell', 1], ['supplies', 1], ['antidote-12', 2], ['antidote-8', 1]]);
    assert.ok([...e.inventory, ...e.party[0].inventory].every(i => /^[A-Za-z0-9]{16}$/.test(i.uid)));
    assert.equal(withItemIds(e), e, 'already migrated entries are returned unchanged');
    const old = withItemIds({ ...legacy(), inventory: [{ id: 'rope', uid: 'i3' }] });
    assert.equal(old.inventory[0].uid, 'i3', 'v0.6.39 uids are kept');
    const loot = withItemIds({ inventory: [{ id: 'annex:west-locker:antidote-12', sourceId: 'antidote-12', name: 'Antidote', antidote: 12 }, anti(12)] });
    assert.deepEqual(loot.inventory.map(i => [i.id, i.qty]), [['antidote-12', 2]], 'loot points at its catalog kind and stacks');
});

test('campaign storage migrates on read and keeps uids on every update', () => {
    const s = storage();
    writeCampaign({ version: 1, active: 'a', characters: { a: legacy() } }, s);
    const read = readCampaign(s).characters.a;
    assert.equal(read.quests.outpostSearched, true);
    const next = updateEntry('a', e => ({ ...e, inventory: [...e.inventory, anti(8)] }), s);
    assert.equal(next.inventory.find(i => i.id === 'antidote-8').qty, 2, 'a bought or looted dose joins its stack');
    assert.ok(next.inventory.every(i => i.uid));
});

test('stack helpers: add merges, take splits with a new uid, consume spends across stacks', () => {
    let list = addItems([], anti(12), anti(12), { id: 'supplies' });
    assert.deepEqual(list.map(i => [i.id, i.qty]), [['antidote-12', 2], ['supplies', 1]]);
    const { list: rest, taken } = takeFrom(list, list[0].uid, 1);
    assert.equal(rest[0].qty, 1);
    assert.notEqual(taken.uid, list[0].uid);
    assert.equal(takeFrom(list, list[1].uid, 1).taken.uid, list[1].uid, 'taking all keeps the uid');
    const e = { inventory: addItems([], { id: 'hydrogen-cell', qty: 2 }) };
    assert.equal(countOf(consume(e, 'hydrogen-cell'), 'hydrogen-cell'), 1);
    assert.throws(() => consume(e, 'hydrogen-cell', 3), /Not enough/);
    assert.deepEqual(antidoteDoses(withItemIds(legacy())).sort(), [12, 12, 8].sort());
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

test('giving and dismissing move stacks whole and merge them on the other side', () => {
    const e = withItemIds(legacy()), at = e.inventory.findIndex(i => i.id === 'antidote-12');
    const given = transferLoad(e, 'm1', at);
    assert.equal(given.party[0].inventory.find(i => i.id === 'antidote-12').qty, 3);
    assert.equal(given.inventory.some(i => i.id === 'antidote-12'), false);
    assert.doesNotThrow(() => transferLoad(e, 'm1', 0));
    assert.doesNotThrow(() => dropCargo(e, 2));
    const back = dismiss(given, 'm1');
    assert.equal(back.inventory.find(i => i.id === 'antidote-12').qty, 3);
});

test('two devices are two rows and two things; a stack is one row with its count; the readied device can fire', () => {
    const e = withItemIds({ ...legacy(), inventory: [{ id: 'outpost-device', name: 'Device', artifact: laser(0, false) }, { id: 'found-laser', name: 'Device', artifact: laser(0) }, { id: 'found-laser-2', name: 'Device', artifact: laser(4) }, anti(12), anti(12)] });
    const rows = gearRows(e, { weapon: ['club'], armor: ['none'] });
    assert.equal(rows.filter(r => r.kind === 'artifact').length, 3);
    assert.deepEqual(rows.filter(r => r.kind === 'item').map(r => [r.id, r.count, r.loadKg]), [['antidote-12', 2, .2]]);
    assert.equal(readiedArtifactIndex(e.inventory), 2);
    assert.equal(readiedArtifact(e).artifact.charges, 4);
    assert.equal(readiedArtifactIndex([{ id: 'x' }]), -1);
    const acts = gw.worldActions({ entry: { ...e, inventory: [...e.inventory, { id: 'hydrogen-cell' }] }, character: { hp: 10 }, site: null });
    assert.equal(acts.find(a => a.id === 'experiment').visible, true);
    assert.equal(acts.find(a => a.id === 'install').visible, true);
});

test('combat: spent charges go to the readied device only, and used doses come off the antidote stack', () => {
    const ready = gw.installCell(laser(0), 'hydrogen');
    const e = withItemIds({ inventory: [{ id: 'spare', name: 'Device', artifact: laser(0) }, { id: 'mine', name: 'Device', artifact: ready }, anti(12), anti(12), anti(12), anti(8)] });
    const fake = { status: 'victory', actors: [{ id: 'player', maxHp: 10, hp: 10, experience: 0, attributes: { MS: 10 }, effects: { mentalResistance: 10 }, antidotes: [12, 8], artifact: { ...ready, charges: ready.charges - 1 } }] };
    const after = storeCombat(e, fake);
    assert.equal(after.inventory[1].artifact.charges, ready.charges - 1);
    assert.equal(after.inventory[0].artifact.charges, 0);
    assert.equal(after.inventory.find(i => i.id === 'antidote-12').qty, 1);
    assert.equal(after.inventory.find(i => i.id === 'antidote-8').qty, 1);
});
