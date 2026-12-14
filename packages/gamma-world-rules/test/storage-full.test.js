import test from 'node:test';
import assert from 'node:assert/strict';
import { store, keys, FEED_PREFIX, LEGACY_KEY } from '../../../gamma-world/save-store.js';

function limited(cap) {
    const m = new Map(), size = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
    return {
        get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => m.get(k) ?? null, removeItem: k => m.delete(k),
        setItem(k, v) { const old = m.get(k); m.set(k, String(v)); if (size() > cap) { if (old == null) m.delete(k); else m.set(k, old); const e = Error('quota'); e.name = 'QuotaExceededError'; throw e; } },
        has: k => m.has(k),
    };
}

test('a save that hits the storage limit drops feeds, the local chat and the old backup, then saves', () => {
    const s = limited(3000);
    s.setItem(keys.index, '{}');
    s.setItem(FEED_PREFIX + 'old', 'x'.repeat(1500));
    s.setItem('graycloak.gw.chat.local', 'y'.repeat(500));
    s.setItem(LEGACY_KEY, 'z'.repeat(500));
    s.setItem('graycloak.gw.pace', 'travel');
    store(s).put(keys.instance('me', 'dogs-home'), { data: 'w'.repeat(1500) });
    assert.ok(s.has(keys.instance('me', 'dogs-home')));
    assert.ok(!s.has(FEED_PREFIX + 'old') && !s.has('graycloak.gw.chat.local') && !s.has(LEGACY_KEY));
    assert.equal(s.getItem('graycloak.gw.pace'), 'travel');
});

test('a save too big even after freeing space says storage is full', () => {
    const s = limited(500);
    assert.throws(() => store(s).put('k', 'v'.repeat(1000)), /storage for this site is full/);
});
