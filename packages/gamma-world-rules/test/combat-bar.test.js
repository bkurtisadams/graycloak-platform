import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const powers = ids => ids.map(id => ({ id, label: id, visible: true, enabled: true, reason: '' }));

test('combat layout: placed slots win, a slot kept empty stays empty, the rest fill in order, overflow goes to More', () => {
    const acts = powers(['mental-1', 'mental-2', 'physical-3']);
    const l = gw.combatLayout(acts, { layout: { '9': 'physical-3', '7': null } });
    const at = k => l.special.find(s => s.key === k).id;
    assert.equal(at('9'), 'physical-3');
    assert.equal(at('7'), null);
    assert.equal(at('8'), 'mental-1');
    assert.equal(at('0'), 'mental-2');
    assert.equal(l.more.length, 0);
    assert.deepEqual(l.powers.map(p => p.id), ['mental-1', 'mental-2', 'physical-3']);
    const many = gw.combatLayout(powers(Array.from({ length: 7 }, (_, i) => `mental-${i + 1}`)), { layout: { s3: 'mental-7' } });
    assert.deepEqual(many.special.filter(s => s.id).map(s => s.key), ['7', '8', '9', '0', 's3'], 'the second row holds only what was put there');
    assert.deepEqual(many.more.map(s => s.id), ['mental-5', 'mental-6']);
    assert.equal(many.special.find(s => s.key === 's3').row, 2);
});

test('combat keys: defaults, Shift for the second row, reserved and doubled keys refused, layouts per character', async () => {
    const prior = globalThis.localStorage;
    globalThis.localStorage = storage();
    try {
        const k = await import('../../../gamma-world/combat-keys.js');
        assert.equal(k.slotForEvent({ key: '7', code: 'Digit7' }), '7');
        assert.equal(k.slotForEvent({ key: '!', code: 'Digit1', shiftKey: true }), 's1');
        assert.equal(k.slotForEvent({ key: '1' }), '1');
        assert.equal(k.slotForEvent({ key: 'x' }), null);
        assert.throws(() => k.saveCombatKeys({ ...k.DEFAULT_COMBAT_KEYS, 7: 'w' }), /moving/);
        assert.throws(() => k.saveCombatKeys({ ...k.DEFAULT_COMBAT_KEYS, 7: 'Digit1' }), /two slots/);
        k.saveCombatKeys({ ...k.DEFAULT_COMBAT_KEYS, 7: 'r', 8: '' });
        assert.equal(k.slotForEvent({ key: 'r' }), '7');
        assert.equal(k.slotForEvent({ key: '7', code: 'Digit7' }), null);
        assert.equal(k.keyLabel('Shift+Digit1'), '⇧1');
        k.resetCombatKeys();
        assert.equal(k.slotForEvent({ key: '7' }), '7');
        k.assignSlot('a', '7', 'mental-1');
        k.assignSlot('a', 's1', 'mental-1');
        assert.deepEqual(k.loadBarLayout('a').slots, { 7: null, s1: 'mental-1' }, 'an action moves to its new slot');
        k.assignSlot('a', '7', undefined);
        assert.deepEqual(k.loadBarLayout('a').slots, { s1: 'mental-1' });
        assert.deepEqual(k.loadBarLayout('b').slots, {});
    } finally { globalThis.localStorage = prior; if (prior === undefined) delete globalThis.localStorage; }
});
