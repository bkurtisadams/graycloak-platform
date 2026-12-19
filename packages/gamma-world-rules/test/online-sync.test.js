import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { saveRecord, updateEntry, readCampaign } from '../../../gamma-world/campaign.js';
import { createSync } from '../../../gamma-world/online-sync.js';
import { createGammaService, memoryStore, paths } from '../../../gamma-world/functions/gw-service.mjs';
import { game } from '../../../gamma-world/functions/game.mjs';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const record = name => { const base = gw.generateCharacter({ species: 'psh', name, rng: () => .5 }); return { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club', armorId: 'none' }, weightKg: 70 }; };
// One server; each browser is its own storage with its own sync, signed in as uid.
const server = () => { const store = memoryStore(), service = createGammaService({ store, game }); return { store, as: uid => data => service.command(uid, structuredClone(data)) }; };
const browser = (srv, uid) => { const s = storage(); return { s, uid, sync: createSync({ call: srv.as(uid), storage: s }) }; };
const started = (b, id) => { saveRecord(record(id), id, b.s); return updateEntry(id, e => ({ ...e, started: true, domars: 100 }), b.s); };

test('a character played offline goes online once, and stays playable from the browser copy', async () => {
    const srv = server(), b = browser(srv, 'u1');
    started(b, 'ash');
    assert.equal(b.sync.isLinked('ash'), false);
    assert.equal((await b.sync.upload('ash', 'u1')).ok, true);
    assert.ok(b.sync.isLinked('ash', 'u1'));
    assert.equal(b.sync.pending('ash'), null, 'nothing to send straight after');
    // v0.6.93: the character joins fresh, so no purse is carried in (it has its starting money).
    assert.equal(srv.store.docs.get(paths.character('ash')).data.domars, undefined);
});

test('a change made in the browser to a character kept on the server is not kept: the server copy comes back', async () => {
    const srv = server(), b = browser(srv, 'u1');
    started(b, 'ash');
    await b.sync.upload('ash', 'u1');
    updateEntry('ash', e => ({ ...e, domars: 9999, position: { x: 7, y: 7 } }), b.s);
    assert.deepEqual(Object.keys(b.sync.pending('ash')), ['character']);
    assert.deepEqual(await b.sync.push('ash'), { ok: true, sent: false, discarded: true });
    assert.equal(b.sync.pending('ash'), null);
    assert.equal(readCampaign(b.s).characters.ash.domars, undefined, 'the server copy is back in the browser');
    assert.equal(srv.store.docs.get(paths.character('ash')).data.domars, undefined);
});

test("trading is the server's: the result comes back and replaces the browser's copy", async () => {
    const srv = server(), b = browser(srv, 'u1');
    started(b, 'ash');
    await b.sync.upload('ash', 'u1');
    updateEntry('ash', e => ({ ...e, minutes: 400 }), b.s);
    const r = await b.sync.trade('ash', 'buy', { item: 'dagger' });
    assert.equal(r.ok, true);
    const ash = readCampaign(b.s).characters.ash;
    assert.equal(ash.domars, 85);
    assert.ok(ash.owned.weapon.includes('dagger'));
    assert.notEqual(ash.minutes, 400, 'what the browser changed by itself was not kept');
    assert.equal((await b.sync.trade('ash', 'buy', { item: 'dagger' })).code, 'failed-precondition');
});

test('two browsers: the one acting on an old copy is refused and gets the server copy', async () => {
    const srv = server(), home = browser(srv, 'u1'), laptop = browser(srv, 'u1');
    started(home, 'ash');
    await home.sync.upload('ash', 'u1');
    // The laptop signs in and takes the server's copy, then buys a dagger.
    saveRecord(record('ash'), 'ash', laptop.s);
    laptop.s.setItem('graycloak.gw.v2.online', home.s.getItem('graycloak.gw.v2.online'));
    await laptop.sync.pull('ash', 'u1');
    assert.equal((await laptop.sync.trade('ash', 'buy', { item: 'dagger' })).ok, true);
    // Home still has the old copy: its action is refused, and it now has the laptop's dagger.
    const r = await home.sync.act('ash', 'rename', { name: 'Ashe' });
    assert.equal(r.code, 'stale');
    assert.ok(readCampaign(home.s).characters.ash.owned.weapon.includes('dagger'), 'the server copy wins');
    assert.equal((await home.sync.act('ash', 'rename', { name: 'Ashe' })).ok, true, 'and the next action goes through');
});

test('a character kept on the server, played signed out, is the server\'s again on the next sign-in', async () => {
    const srv = server(), b = browser(srv, 'u1');
    started(b, 'ash');
    await b.sync.upload('ash', 'u1');
    updateEntry('ash', e => ({ ...e, days: 3 }), b.s);
    const out = await b.sync.signedIn('u1');
    assert.deepEqual(out, { ash: { ok: true } });
    assert.equal(srv.store.docs.get(paths.character('ash')).data.days ?? 0, 0);
    assert.equal(readCampaign(b.s).characters.ash.days ?? 0, 0);
});

test("another account's sign-in leaves this account's characters alone", async () => {
    const srv = server(), b = browser(srv, 'u1');
    started(b, 'ash');
    await b.sync.upload('ash', 'u1');
    assert.deepEqual(b.sync.linkedFor('u2'), []);
    assert.equal(b.sync.isLinked('ash', 'u2'), false);
});
