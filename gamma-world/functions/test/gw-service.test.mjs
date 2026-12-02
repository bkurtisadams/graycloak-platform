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

// ── Fights on the server (v0.6.56) ──
import { characterFor } from '../../settlement.js';
import { fightResult } from '../../fight-rules.js';
// A fight begun in the browser (as combat-scene.js begins it), saved into the entry.
function inFight(id, seed = 1) {
    let x = seed; const rng = () => (x = (x * 9301 + 49297) % 233280) / 233280;
    const e = entry(id), base = characterFor(e);
    const fresh = gw.createEncounter(base, { allies: [], rng, creature: 'badder', count: 1, meeting: false, surprisePossible: false, intelligentMorale: true, clock: 0, field: gw.generateField('clear') });
    return fightResult(e, gw.beginSequenced(fresh, { rng }), null);
}
// Plays the fight to its end through the server: the AI acts for whoever is active (the player's side may ask for it too).
async function playOut(call, uid, id, limit = 400) {
    let last;
    for (let i = 0; i < limit; i++) {
        const fight = (await call(uid, { op: 'mine' })).characters.find(c => c.id === id).records.fight?.data?.encounter;
        if (!fight || fight.status !== 'active') return { fight, last };
        last = await call(uid, { op: 'fight', id, command: { type: fight.turn?.action ? 'end' : 'ai', expectedRevision: fight.revision } });
        assert.equal(last.ok, true, last.error);
    }
    throw Error('fight did not end');
}

test('a fight command is played by the server with its own dice, and the fight is saved', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: inFight('ash') });
    const before = store.docs.get(paths.fight('ash'));
    const enc = before.data.encounter;
    const r = await call('u1', { op: 'fight', id: 'ash', command: { type: enc.turn?.action ? 'end' : 'ai', expectedRevision: enc.revision }, base: before.rev });
    assert.equal(r.ok, true, r.error);
    assert.equal(r.records.fight.rev, before.rev + 1);
    assert.ok(r.records.fight.data.encounter.revision > enc.revision);
    assert.ok(r.records.fight.data.encounter.log.length > enc.log.length, 'the server logged what happened');
});

test('a fight command made on an old copy is refused as stale and the server copy comes back', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: inFight('ash') });
    const enc = store.docs.get(paths.fight('ash')).data.encounter, cmd = { type: enc.turn?.action ? 'end' : 'ai', expectedRevision: enc.revision };
    assert.equal((await call('u1', { op: 'fight', id: 'ash', command: cmd })).ok, true);
    const again = await call('u1', { op: 'fight', id: 'ash', command: cmd });
    assert.equal(again.code, 'stale');
    assert.ok(again.records.fight.data.encounter.revision > enc.revision);
    assert.equal((await call('u1', { op: 'fight', id: 'ash', command: cmd, base: 1 })).code, 'stale', 'an old fight revision too');
});

test("the server refuses fight commands that are not the player's to give", async () => {
    const { call, store } = setup();
    assert.equal((await call('u1', { op: 'fight', id: 'ash', command: { type: 'ai' } })).code, 'not-found');
    await call('u1', { op: 'upload', entry: entry('bo') });
    assert.equal((await call('u1', { op: 'fight', id: 'bo', command: { type: 'ai' } })).code, 'failed-precondition', 'no fight');
    await call('u1', { op: 'upload', entry: inFight('ash') });
    assert.equal((await call('u2', { op: 'fight', id: 'ash', command: { type: 'ai' } })).code, 'permission-denied');
    assert.equal((await call('u1', { op: 'fight', id: 'ash', command: 'attack' })).code, 'invalid-argument');
    // On a foe's turn, only its own action or the end of its turn may be asked for.
    for (let i = 0; i < 20; i++) {
        const enc = store.docs.get(paths.fight('ash')).data.encounter;
        const active = enc.actors.find(a => a.id === enc.sequence?.activeId);
        if (active?.side === 'right' && !enc.turn?.action) {
            const r = await call('u1', { op: 'fight', id: 'ash', command: { type: 'move', x: active.x, y: Math.max(0, active.y - 1), expectedRevision: enc.revision } });
            assert.equal(r.code, 'failed-precondition'); assert.match(r.error, /turn/);
            return;
        }
        await call('u1', { op: 'fight', id: 'ash', command: { type: enc.turn?.action ? 'end' : 'ai', expectedRevision: enc.revision } });
    }
    assert.fail('no foe turn came up');
});

test('a fight played out on the server ends there: the fight record closes and the character keeps the result', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: inFight('ash', 7) });
    const { fight, last } = await playOut(call, 'u1', 'ash');
    assert.notEqual(last.status, 'active', 'the last command ended the fight');
    assert.equal(fight?.status === 'active', false);
    assert.equal(store.docs.has(paths.fight('ash')) && store.docs.get(paths.fight('ash')).data.encounter?.status === 'active', false, 'no fight left in progress');
    const ch = store.docs.get(paths.character('ash')).data;
    assert.ok(ch.progress, 'the fight\'s wounds and experience are kept on the character');
    assert.equal(ch.progress.experience, ch.progress.experience ?? 0);
    assert.deepEqual(last.records.character.data, ch, 'the browser is sent the character as the server keeps it');
});

// ── Fights begun on the server (v0.6.59) ──
import { sitePosition } from '../../scenes.js';
const waiting = (id, more = {}) => entry(id, { pendingEncounter: { creature: 'badder', count: 2, site: 'wandering', hostile: true }, ...more });

test('a fight begins on the server from the encounter waiting for the character', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: waiting('ash') });
    const r = await call('u1', { op: 'begin', id: 'ash' });
    assert.equal(r.ok, true, r.error);
    const enc = store.docs.get(paths.fight('ash')).data.encounter;
    assert.equal(enc.status, 'active');
    assert.equal(enc.actors.filter(a => a.side === 'right').length, 2, 'both badders placed');
    assert.ok(enc.sequence, 'in turn order, as the play screen fights');
    assert.equal(store.docs.get(paths.fight('ash')).data.pendingEncounter, null, 'the waiting encounter is used up');
    assert.deepEqual(r.state.actors.map(a => a.id), enc.actors.map(a => a.id));
    // It plays on through the fight command.
    const go = await call('u1', { op: 'fight', id: 'ash', command: { type: enc.turn?.action ? 'end' : 'ai', expectedRevision: enc.revision } });
    assert.equal(go.ok, true, go.error);
});

test('a fight cannot be begun twice, or with nothing waiting', async () => {
    const { call } = setup();
    await call('u1', { op: 'upload', entry: entry('bo') });
    assert.equal((await call('u1', { op: 'begin', id: 'bo' })).error, 'No encounter is waiting.');
    await call('u1', { op: 'upload', entry: waiting('ash') });
    assert.equal((await call('u1', { op: 'begin', id: 'ash' })).ok, true);
    assert.equal((await call('u1', { op: 'begin', id: 'ash' })).code, 'failed-precondition');
    assert.equal((await call('u2', { op: 'begin', id: 'ash' })).code, 'permission-denied');
});

test('out on the region map the server makes the battlefield from the terrain underfoot', async () => {
    const region = await game.ready;
    assert.ok(region, 'the server built the region from the gcc map scripts');
    const { call, store } = setup();
    const home = sitePosition(region, 'eden-valley'), at = { x: home.x + 1, y: home.y };
    await call('u1', { op: 'upload', entry: waiting('ash', { scene: region.id, sceneRev: region.rev ?? null, position: at }) });
    const r = await call('u1', { op: 'begin', id: 'ash' });
    assert.equal(r.ok, true, r.error);
    const enc = store.docs.get(paths.fight('ash')).data.encounter;
    const t = region.terrain[at.y * region.cols + at.x];
    assert.equal(enc.field.ground, gw.generateField(t).ground, `the field matches the ${t} underfoot`);
    assert.ok(enc.width >= 10 && enc.height >= 10);
});

// ── Travel on the server (v0.6.60) ──
import { scenePath, getScene } from '../../scenes.js';
async function onRegion(call, id, more = {}) {
    const region = getScene((await game.ready).id), home = sitePosition(region, 'eden-valley');
    await call('u1', { op: 'upload', entry: entry(id, { scene: region.id, sceneRev: region.rev ?? null, position: home, ...more }) });
    return { region, home };
}
const clock = e => (e.days ?? 0) * 1440 + (e.minutes ?? 360);

test('the server walks a route on the region: steps, clock and encounter checks are its own', async () => {
    const { call, store } = setup();
    const { region, home } = await onRegion(call, 'ash');
    const far = { x: Math.min(region.cols - 1, home.x + 4), y: home.y };
    const route = scenePath(region, home, far);
    assert.ok(route?.length >= 3, 'a route of several steps');
    const before = store.docs.get(paths.character('ash')).data;
    const r = await call('u1', { op: 'travel', id: 'ash', route, opts: { pace: 'travel' } });
    assert.equal(r.ok, true, r.error);
    assert.ok(r.walked.length >= 1 && r.walked.length <= route.length);
    const after = store.docs.get(paths.character('ash')).data;
    assert.deepEqual(after.position, r.walked.at(-1), 'the character stands where the walk ended');
    assert.ok(clock(after) > clock(before), 'time passed');
    assert.ok(r.logs.every(l => typeof l.text === 'string'));
    if (r.walked.length < route.length) assert.ok(['encounter', 'avoided', 'collapse'].includes(r.stop), `stopped early for a reason: ${r.stop}`);
    if (r.stop === 'encounter') assert.ok(store.docs.get(paths.fight('ash')).data.pendingEncounter, 'a fight waits for the begin command');
});

test('the server refuses travel that is not a walk of neighbouring steps', async () => {
    const { call } = setup();
    const { home } = await onRegion(call, 'ash');
    assert.equal((await call('u1', { op: 'travel', id: 'ash', route: [{ x: home.x + 5, y: home.y }] })).code, 'failed-precondition', 'no leaping across the map');
    assert.equal((await call('u1', { op: 'travel', id: 'ash', route: [] })).code, 'invalid-argument');
    assert.equal((await call('u1', { op: 'travel', id: 'ash', route: 'east' })).code, 'invalid-argument');
    assert.equal((await call('u2', { op: 'travel', id: 'ash', route: [{ x: home.x + 1, y: home.y }] })).code, 'permission-denied');
    assert.equal((await call('u1', { op: 'travel', id: 'ash', route: [{ x: home.x + 1, y: home.y }], base: 99 })).code, 'stale');
});

test('no travel while an encounter waits', async () => {
    const { call } = setup();
    const { home } = await onRegion(call, 'ash', { pendingEncounter: { creature: 'badder', count: 1, site: 'wandering', hostile: true } });
    const r = await call('u1', { op: 'travel', id: 'ash', route: [{ x: home.x + 1, y: home.y }] });
    assert.equal(r.code, 'failed-precondition');
    assert.match(r.error, /encounter/);
});

test('a booked encounter comes due on the road at its hour (the server rolls it)', async () => {
    const { call, store } = setup();
    const { region, home } = await onRegion(call, 'ash');
    const e = store.docs.get(paths.character('ash')).data, now = clock(e);
    // An encounter booked for an hour from now, as a six on the period's check books one.
    const booked = { ...e, wandering: { period: gw.travelPeriod(now).index, at: now + 60 } };
    store.docs.set(paths.character('ash'), { ...store.docs.get(paths.character('ash')), data: booked });
    const route = scenePath(region, home, { x: Math.min(region.cols - 1, home.x + 3), y: home.y });
    const r = await call('u1', { op: 'travel', id: 'ash', route });
    assert.equal(r.ok, true, r.error);
    assert.ok(['encounter', 'avoided'].includes(r.stop), `the walk stopped at the encounter (${r.stop})`);
    assert.ok(r.logs.some(l => /^Encounter \(/.test(l.text)), 'the encounter table roll is logged');
    assert.equal(r.walked.length, 1, 'met on the first step, which takes longer than an hour');
});

test('camping on the server: two route turns of sleep, rested, and the night\'s check', async () => {
    const { call, store } = setup();
    await onRegion(call, 'ash', { awake: 300 });
    const before = store.docs.get(paths.character('ash')).data;
    const r = await call('u1', { op: 'camp', id: 'ash', opts: {} });
    assert.equal(r.ok, true, r.error);
    const after = store.docs.get(paths.character('ash')).data;
    assert.equal(after.awake, 0);
    assert.ok(clock(after) >= clock(before) + gw.REST_MINUTES || r.stop === 'encounter');
    assert.ok(r.logs.some(l => /Slept for two route turns/.test(l.text)));
});
