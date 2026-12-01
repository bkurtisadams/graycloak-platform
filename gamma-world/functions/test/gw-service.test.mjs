import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../../../packages/gamma-world-rules/index.js';
import { createGammaService, memoryStore, paths } from '../gw-service.mjs';
import { game } from '../game.mjs';
import { startOf } from '../../scenes.js';

const record = name => { const base = gw.generateCharacter({ species: 'psh', name, rng: () => .5 }); return { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club', armorId: 'none' }, weightKg: 70 }; };
// A character at the Eden Valley trading post, as the browser keeps it.
const entry = (id, more = {}) => ({ id, record: record(id), inventory: [], progress: null, encounter: null, started: true, domars: 100, ...startOf('eden-valley'), ...more });
const setup = () => { const store = memoryStore(), service = createGammaService({ store, game, now: () => 1 }); return { store, service, call: (uid, data) => service.command(uid, data) }; };

test('only a signed-in player may call', async () => {
    const { call } = setup();
    assert.equal((await call(null, { op: 'mine' })).code, 'unauthenticated');
    assert.equal((await call('u1', { op: 'nonsense' })).code, 'invalid-argument');
});

test('a character played offline is uploaded once, into its records; its shared piles join the world', async () => {
    const { call, store } = setup();
    const ash = entry('ash', { groundCargo: [{ id: 'p1', scene: 'eden-valley', x: 3, y: 3, item: { id: 'rope', name: 'Rope' } }], livingScenes: { 'ancient-annex': { rev: 4, actors: [] } }, pendingEncounter: null });
    const up = await call('u1', { op: 'upload', entry: ash });
    assert.equal(up.ok, true);
    assert.equal(up.records.character.rev, 1);
    assert.equal((await call('u1', { op: 'upload', entry: ash })).code, 'already-exists');
    assert.equal(store.docs.get(paths.character('ash')).ownerUid, 'u1');
    assert.deepEqual(store.docs.get(paths.instance('ash', 'ancient-annex')).data, { livingScene: { rev: 4, actors: [] } });
    assert.equal(store.docs.get(paths.world()).data.scenes['eden-valley'].ground.length, 1);
    await call('u2', { op: 'upload', entry: entry('bo', { groundCargo: [{ id: 'p2', scene: 'eden-valley', x: 3, y: 3, item: { id: 'rope', name: 'Rope' } }] }) });
    assert.equal(store.docs.get(paths.world()).data.scenes['eden-valley'].ground.length, 2, 'both piles kept');
    const mine = await call('u1', { op: 'mine' });
    assert.deepEqual(mine.characters.map(c => c.id), ['ash']);
    assert.equal(mine.characters[0].records.world.data.scenes['eden-valley'].ground.length, 2);
});

test("a player cannot touch another player's character", async () => {
    const { call } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    for (const data of [{ op: 'trade', id: 'ash', action: 'buy', args: { item: 'dagger' } }, { op: 'push', id: 'ash', records: {} }, { op: 'remove', id: 'ash' }])
        assert.equal((await call('u2', data)).code, 'permission-denied');
});

test('trading runs on the server: the purse is the server\'s, not the browser\'s', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    const bought = await call('u1', { op: 'trade', id: 'ash', action: 'buy', args: { item: 'dagger' }, base: 1 });
    assert.equal(bought.ok, true);
    assert.equal(bought.records.character.data.domars, 85);
    assert.equal(bought.records.character.rev, 2);
    assert.equal(store.docs.get(paths.character('ash')).data.domars, 85);
    assert.equal((await call('u1', { op: 'trade', id: 'ash', action: 'buy', args: { item: 'dagger' } })).code, 'failed-precondition', 'the rules still apply');
    assert.equal((await call('u1', { op: 'trade', id: 'ash', action: 'buy', args: { item: 'long-sword' }, base: 1 })).code, 'stale', 'based on an old revision');
    const sold = await call('u1', { op: 'trade', id: 'ash', action: 'sell', args: { item: 'dagger' } });
    assert.equal(sold.records.character.data.domars, 92);
    assert.equal((await call('u1', { op: 'trade', id: 'ash', action: 'launder', args: {} })).code, 'invalid-argument');
});

test('a push is refused whole if any record moved on since the browser read it', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    const c = store.docs.get(paths.character('ash'));
    const moved = await call('u1', { op: 'push', id: 'ash', records: { character: { base: 1, data: { ...c.data, position: { x: 9, y: 9 } } }, instances: { 'ancient-annex': { base: 0, data: { livingScene: { rev: 4, actors: [] } } } } } });
    assert.deepEqual(moved, { ok: true, revs: { character: 2, instances: { 'ancient-annex': 1 } } });
    const stale = await call('u1', { op: 'push', id: 'ash', records: { character: { base: 1, data: { ...c.data, domars: 9999 } } } });
    assert.equal(stale.code, 'stale');
    assert.equal(stale.records.character.rev, 2, 'the current records come back so the browser can reload');
    assert.equal(store.docs.get(paths.character('ash')).data.position.x, 9);
    assert.equal(store.docs.get(paths.character('ash')).data.domars, 100);
});

test('removing a character takes its records but leaves the world', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash', { groundCargo: [{ id: 'p1', scene: 'eden-valley', x: 3, y: 3, item: { id: 'rope', name: 'Rope' } }], pendingEncounter: { creature: 'badder' }, livingScenes: { 'ancient-annex': { rev: 4, actors: [] } } }) });
    assert.equal((await call('u1', { op: 'remove', id: 'ash' })).ok, true);
    assert.equal(store.docs.has(paths.character('ash')), false);
    assert.equal(store.docs.has(paths.fight('ash')), false);
    assert.equal(store.docs.has(paths.instance('ash', 'ancient-annex')), false);
    assert.equal(store.docs.get(paths.world()).data.scenes['eden-valley'].ground.length, 1);
    assert.deepEqual(store.docs.get(paths.player('u1')).characters, []);
});

test('the memory store holds the service to Firestore\'s rule: no reads after writes', async () => {
    const store = memoryStore();
    await assert.rejects(store.run(async tx => { tx.set('a/b', { x: 1 }); await tx.get('a/b'); }), /reads before all writes/);
});
