import test from 'node:test';
import assert from 'node:assert/strict';
import { dropItems, dropGear, recoverCargo, groundCargo } from '../../../gamma-world/load-inventory.js';
import { gearRows, dropBlock } from '../../../gamma-world/sheet.js';
import { withItemIds } from '../../../gamma-world/items.js';

const base = () => ({ scene: 'eden', position: { x: 3, y: 4 }, record: { equipment: { weaponId: 'long-sword', armorId: 'hide' } },
    owned: { weapon: ['long-sword', 'dagger'], armor: ['none', 'hide', 'shield'] },
    inventory: [{ id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'supplies', name: 'Travel supplies' }, { id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }] });

test('grid drop takes n out of a stack, leaves the rest, and piles alike drops together on the ground', () => {
    const e = withItemIds(base()), stack = e.inventory.find(i => i.id === 'antidote-12');
    assert.equal(stack.qty, 3);
    const d = dropItems(e, stack.uid, 2);
    assert.equal(d.inventory.find(i => i.id === 'antidote-12').qty, 1);
    assert.equal(groundCargo(d).length, 1);
    assert.equal(groundCargo(d)[0].item.qty, 2);
    assert.notEqual(groundCargo(d)[0].item.uid, stack.uid);
    const again = dropItems(d, stack.uid, 1);
    assert.equal(again.inventory.some(i => i.id === 'antidote-12'), false);
    assert.deepEqual(groundCargo(again).map(c => c.item.qty), [3], 'joins the pile already here');
    const back = recoverCargo(again, groundCargo(again)[0].id);
    assert.equal(back.inventory.find(i => i.id === 'antidote-12').qty, 3);
    assert.throws(() => dropItems(e, stack.uid, 4), /carry 3/);
    assert.throws(() => dropItems(e, stack.uid, 0), /carry/);
    assert.equal(groundCargo(dropItems(e, e.inventory.find(i => i.id === 'supplies').uid, 1)).length, 1);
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

test('grid rows: one row per kind with count, and Delete is blocked only for equipped gear and fights', () => {
    const e = { ...base(), inventory: [...base().inventory, { id: 'outpost-device', name: 'Unidentified Ancient device', artifact: { identified: false } }] };
    const rows = gearRows(withItemIds(e), e.owned), anti = rows.find(r => r.id === 'antidote-12');
    assert.equal(anti.count, 3);
    assert.equal(rows.filter(r => r.id === 'antidote-12').length, 1);
    assert.match(dropBlock(rows.find(r => r.id === 'long-sword')), /Equip another/);
    assert.match(dropBlock(rows.find(r => r.id === 'hide')), /Take the armour off/);
    assert.equal(dropBlock(rows.find(r => r.kind === 'artifact')), '');
    assert.equal(dropBlock(rows.find(r => r.id === 'supplies')), '');
    assert.equal(dropBlock(rows.find(r => r.id === 'dagger')), '');
    assert.equal(dropBlock(anti), '');
    assert.equal(dropBlock(anti, true, 'In a fight'), 'In a fight');
});
