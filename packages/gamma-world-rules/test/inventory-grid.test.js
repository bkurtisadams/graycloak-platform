import test from 'node:test';
import assert from 'node:assert/strict';
import { dropItems, dropGear, recoverCargo, groundCargo } from '../../../gamma-world/load-inventory.js';
import { gearRows, dropBlock } from '../../../gamma-world/sheet.js';

const base = () => ({ scene: 'eden', position: { x: 3, y: 4 }, record: { equipment: { weaponId: 'long-sword', armorId: 'hide' } },
    owned: { weapon: ['long-sword', 'dagger'], armor: ['none', 'hide', 'shield'] },
    inventory: [{ id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'supplies', name: 'Travel supplies' }, { id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }] });

test('grid drop takes n of a grouped item, leaves the rest and other items in place', () => {
    const e = base(), d = dropItems(e, 'antidote-12', 2);
    assert.equal(d.inventory.filter(i => i.id === 'antidote-12').length, 1);
    assert.ok(d.inventory.some(i => i.id === 'supplies'));
    assert.equal(groundCargo(d).length, 2);
    assert.throws(() => dropItems(e, 'antidote-12', 4), /carry 3/);
    assert.throws(() => dropItems(e, 'antidote-12', 0), /carry/);
    assert.throws(() => dropItems(e, 'supplies', 1), /cannot yet be dropped/);
    assert.equal(e.inventory.length, 4, 'original entry untouched');
});

test('dropping owned gear removes it from owned and recovering returns it to owned, not loose inventory', () => {
    const e = base(), d = dropGear(e, 'weapon', 'dagger');
    assert.deepEqual(d.owned.weapon, ['long-sword']);
    const [cargo] = groundCargo(d);
    assert.equal(cargo.item.weaponId, 'dagger');
    const back = recoverCargo(d, cargo.id);
    assert.deepEqual(back.owned.weapon, ['long-sword', 'dagger']);
    assert.equal(back.inventory.length, e.inventory.length);
    assert.throws(() => dropGear(e, 'weapon', 'long-sword'), /Equip another|Put the weapon away/);
    assert.throws(() => dropGear(e, 'armor', 'hide'), /Take the armour off/);
    assert.throws(() => dropGear(e, 'armor', 'none'), /Nothing/);
    assert.throws(() => dropGear({ ...e, encounter: {} }, 'weapon', 'dagger'), /encounter/);
});

test('grid rows: one row per kind with count, and Delete is blocked for equipped, artifacts, supplies and fights', () => {
    const e = { ...base(), inventory: [...base().inventory, { id: 'outpost-device', name: 'Unidentified Ancient device', artifact: { identified: false } }] };
    const rows = gearRows(e, e.owned), anti = rows.find(r => r.id === 'antidote-12');
    assert.equal(anti.count, 3);
    assert.equal(rows.filter(r => r.id === 'antidote-12').length, 1);
    assert.match(dropBlock(rows.find(r => r.id === 'long-sword')), /Equip another/);
    assert.match(dropBlock(rows.find(r => r.id === 'hide')), /Take the armour off/);
    assert.match(dropBlock(rows.find(r => r.kind === 'artifact')), /Ancient devices/);
    assert.match(dropBlock(rows.find(r => r.id === 'supplies')), /supplies/);
    assert.equal(dropBlock(rows.find(r => r.id === 'dagger')), '');
    assert.equal(dropBlock(anti), '');
    assert.equal(dropBlock(anti, true, 'In a fight'), 'In a fight');
});
