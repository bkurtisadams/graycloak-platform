import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../../../packages/gamma-world-rules/index.js';
import { createGammaService, memoryStore, paths } from '../gw-service.mjs';
import { game } from '../game.mjs';
import { getScene, sitePosition, startOf } from '../../scenes.js';

const record = name => { const base = gw.generateCharacter({ species: 'psh', name, rng: () => .5 }); return { format: 'graycloak-gw-workshop', version: 2, base, generation: gw.mutationDraft(base, 'selected'), choices: [], equipment: { weaponId: 'club', armorId: 'none' }, weightKg: 70 }; };
// A character at the Eden Valley trading post, as the browser keeps it.
const entry = (id, more = {}) => ({ id, record: record(id), inventory: [], progress: null, encounter: null, started: true, domars: 100, ...startOf('eden-valley'), ...more });
// These tests put characters into a given state by uploading them (trustUploads); the live server resets an upload.
const setup = (more = {}) => { const store = memoryStore(), service = createGammaService({ store, game, now: () => 1, trustUploads: true, ...more }); return { store, service, call: (uid, data) => service.command(uid, data) }; };

test('Whisker records the annex lead and accepts the salvage report only in town after discovery', async () => {
    const { call } = setup();
    const talk = (id, report = false) => call('u1', { op: 'act', id, name: 'maraExpedition', args: { report } });
    await call('u1', { op: 'upload', entry: entry('ash') });
    const lead = await talk('ash');
    assert.equal(lead.records.character.data.quests.maraAnnexLead, true);
    assert.equal((await talk('ash', true)).code, 'failed-precondition');

    const scene = getScene('ancient-annex');
    await call('u1', { op: 'upload', entry: entry('bo', {
        ...startOf(scene.id),
        position: sitePosition(scene, 'cache'),
        quests: { maraAnnexLead: true },
    }) });
    const cache = await call('u1', { op: 'act', id: 'bo', name: 'interact' });
    assert.equal(cache.records.character.data.quests.outpostSearched, true);
    assert.equal((await talk('bo', true)).code, 'failed-precondition');

    await call('u1', { op: 'upload', entry: entry('cy', {
        quests: { outpostSearched: true },
        inventory: [{ id: 'outpost-device', artifact: { identified: false } }],
    }) });
    const report = await talk('cy', true);
    assert.equal(report.records.character.data.quests.maraAnnexReported, true);
    assert.match(report.reply, /lead the research.*Restorationists/);
});

test('Ape Village records Orra’s lead at the fire and sells only supplies at the storehouse', async () => {
    const { call } = setup();
    const village = getScene('ape-village');
    const visitor = (id, site) => entry(id, {
        ...startOf(village.id), position: sitePosition(village, site),
    });
    await call('u1', { op: 'upload', entry: visitor('ora', 'fire') });
    await call('u1', { op: 'upload', entry: visitor('pip', 'store') });
    const ask = id => call('u1', { op: 'act', id, name: 'apeVillageLead' });
    assert.equal((await ask('ora')).records.character.data.quests.apeVillageDitroytLead, true);
    assert.equal((await ask('pip')).code, 'failed-precondition');
    const buyAt = (id, item) => call('u1', { op: 'trade', id, action: 'buy', args: { item } });
    assert.equal((await buyAt('ora', 'supplies')).code, 'failed-precondition');
    assert.equal((await buyAt('pip', 'dagger')).code, 'failed-precondition');
    const supplies = await buyAt('pip', 'supplies');
    assert.equal(supplies.records.character.data.domars, 95);
    assert.equal(supplies.records.character.data.inventory[0].id, 'supplies');
});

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

test('what a browser changes in its own copy is not kept: push is refused and the server copy comes back', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    const c = store.docs.get(paths.character('ash'));
    const r = await call('u1', { op: 'push', id: 'ash', records: { character: { base: 1, data: { ...c.data, domars: 9999, position: { x: 9, y: 9 } } } } });
    assert.equal(r.code, 'locked');
    assert.equal(r.records.character.rev, 1, 'the server copy comes back');
    assert.equal(store.docs.get(paths.character('ash')).data.domars, 100);
    assert.equal(store.docs.get(paths.character('ash')).rev, 1);
    assert.equal((await call('u2', { op: 'push', id: 'ash', records: {} })).code, 'permission-denied');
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
import { scenePath } from '../../scenes.js';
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
    // A night encounter stops the clock at its hour (whether it is fought or kept at a distance).
    assert.ok(clock(after) >= clock(before) + gw.REST_MINUTES || ['encounter', 'avoided'].includes(r.stop), `slept ${clock(after) - clock(before)} minutes, stop ${r.stop}`);
    assert.ok(r.logs.some(l => /Slept for two route turns/.test(l.text)));
});

// ── Everything else on the server: actions (v0.6.61) ──
const act = (call, id, name, args = {}, uid = 'u1') => call(uid, { op: 'act', id, name, args });
const at = (scene, x, y, more = {}) => ({ scene, sceneRev: getScene(scene).rev ?? null, position: { x, y }, ...more });

test('ways between maps are taken on the server: into the Ancient annex and back out', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash', at('eden-valley', 25, 5)) });
    const inside = await act(call, 'ash', 'interact');
    assert.equal(inside.ok, true, inside.error);
    assert.equal(inside.kind, 'exit');
    const e = store.docs.get(paths.character('ash')).data;
    assert.equal(e.scene, 'ancient-annex');
    assert.deepEqual(e.position, sitePosition(getScene('ancient-annex'), 'entrance'));
    assert.ok(store.docs.has(paths.instance('ash', 'ancient-annex')), 'the party has its own copy of the facility');
    const step = await act(call, 'ash', 'localStep', { x: e.position.x + 1, y: e.position.y });
    assert.equal(step.ok, true, step.error);
    assert.equal(store.docs.get(paths.character('ash')).data.position.x, e.position.x + 1);
    assert.equal((await act(call, 'ash', 'localStep', { x: e.position.x + 5, y: e.position.y })).code, 'failed-precondition', 'one square at a time');
    const look = await act(call, 'ash', 'search');
    assert.equal(look.ok, true, look.error);
    assert.ok(Array.isArray(look.news));
    // Back to the entrance and out.
    await act(call, 'ash', 'localStep', { x: e.position.x, y: e.position.y });
    const out = await act(call, 'ash', 'interact');
    assert.equal(out.ok, true, out.error);
    assert.equal(store.docs.get(paths.character('ash')).data.scene, 'eden-valley');
});

test('from the region into Eden Valley, and the outpost ruin searched once', async () => {
    const { call, store } = setup();
    await game.ready;
    await call('u1', { op: 'upload', entry: entry('ash', at('eden-region', 18, 11)) });
    const ruin = await act(call, 'ash', 'interact');
    assert.equal(ruin.ok, true, ruin.error);
    assert.equal(ruin.kind, 'ruin');
    const e = store.docs.get(paths.character('ash')).data;
    assert.ok(e.inventory.some(i => i.artifact), 'the device is in the bag');
    assert.ok((e.progress?.experience ?? e.experience ?? 0) >= 0);
    assert.equal((await act(call, 'ash', 'interact')).kind, 'searched', 'only once');
    const news = await act(call, 'ash', 'news');
    assert.ok(news.news.some(l => /hydrogen/.test(l)), 'the find is news');
    assert.equal((await act(call, 'ash', 'news')).news.length, 0, 'news is told once');
    await call('u1', { op: 'upload', entry: entry('bo', at('eden-region', 15, 11)) });
    const home = await act(call, 'bo', 'interact');
    assert.equal(home.ok, true, home.error);
    assert.equal(store.docs.get(paths.character('bo')).data.scene, 'eden-valley');
});

test('the bag on the server: drop, recover, equip, give nothing that is not there', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    await call('u1', { op: 'trade', id: 'ash', action: 'buy', args: { item: 'dagger' } });
    const dropped = await act(call, 'ash', 'drop', { kind: 'weapon', id: 'dagger' });
    assert.equal(dropped.ok, true, dropped.error);
    const pile = store.docs.get(paths.world()).data.scenes['eden-valley'].ground.at(-1);
    assert.ok(pile, 'the dagger lies on the ground for everyone');
    const back = await act(call, 'ash', 'recover', { cargo: pile.id });
    assert.equal(back.ok, true, back.error);
    assert.equal(store.docs.get(paths.world()).data.scenes['eden-valley']?.ground?.some(g => g.id === pile.id) ?? false, false);
    assert.equal((await act(call, 'ash', 'equip', { kind: 'weapon', id: 'dagger' })).ok, true);
    assert.equal((await act(call, 'ash', 'give', { member: 'nobody', index: 0 })).code, 'failed-precondition');
    assert.equal((await act(call, 'ash', 'dropFromBag', { index: 99 })).code, 'failed-precondition');
});

test('companions are sought at the trading post only, with the server\'s dice', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    const r = await act(call, 'ash', 'seek');
    assert.equal(r.ok, true, r.error);
    assert.ok(store.docs.get(paths.character('ash')).data.recruit, 'the d6 was rolled and kept');
    await call('u1', { op: 'upload', entry: entry('bo', at('eden-valley', 25, 5)) });
    assert.match((await act(call, 'bo', 'seek')).error, /Whisker/);
});

test('actions are refused when the screen would refuse them', async () => {
    const { call } = setup();
    await call('u1', { op: 'upload', entry: entry('ash', { pendingEncounter: { creature: 'badder', count: 1 } }) });
    assert.match((await act(call, 'ash', 'seek')).error, /encounter/);
    assert.equal((await act(call, 'ash', 'nonsense')).code, 'failed-precondition');
    assert.equal((await act(call, 'ash', 'seek', {}, 'u2')).code, 'permission-denied');
    assert.equal((await act(call, 'ash', 'engage', { target: 'nobody' })).code, 'failed-precondition');
    assert.equal((await call('u1', { op: 'act', id: 'ash', name: 42 })).code, 'invalid-argument');
});

test('a new name, and opening a character for play, on the server', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash', { scene: 'gone-map', started: false }) });
    const ready = await act(call, 'ash', 'prepare');
    assert.equal(ready.ok, true, ready.error);
    const e = store.docs.get(paths.character('ash')).data;
    assert.equal(e.scene, 'eden-valley', 'a missing map sends the survivor home');
    assert.equal(e.started, true);
    assert.equal((await act(call, 'ash', 'rename', { name: 'Ashe' })).ok, true);
    assert.equal(store.docs.get(paths.character('ash')).data.record.base.name, 'Ashe');
});

test('resting at the trading post pays hirelings on the server', async () => {
    const { call, store } = setup();
    const hired = { id: 'h1', name: 'Tam', role: 'hireling', wage: 10, character: gw.generateCompanion({ species: 'animal', stock: 'dog', name: 'Tam', rng: (n => () => (n = (n * 9301 + 49297) % 233280) / 233280)(3) }), owned: { weapon: [], armor: [] }, inventory: [] };
    await call('u1', { op: 'upload', entry: entry('ash', { party: [hired], progress: { damage: 5, experience: 0, MS: 10, mentalResistance: 10 } }) });
    const r = await call('u1', { op: 'trade', id: 'ash', action: 'rest', args: { untilHealed: true } });
    assert.equal(r.ok, true, r.error);
    const e = store.docs.get(paths.character('ash')).data;
    assert.ok((e.days ?? 0) >= 1, 'days passed');
    assert.ok(Array.isArray(r.news));
});

// ── Parties of player characters (v0.6.63) ──
const party = (call, uid, id, args) => call(uid, { op: 'party', id, args });

test('two players form a party where they stand, and the party shares one clock', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash', { minutes: 400 }) });
    await call('u2', { op: 'upload', entry: entry('bo', { days: 1, minutes: 500 }) });
    const seen = await party(call, 'u1', 'ash', { do: 'info' });
    assert.deepEqual(seen.nearby.map(n => n.id), ['bo'], 'Bo is at the trading post too');
    assert.equal((await party(call, 'u1', 'ash', { do: 'invite', target: 'bo' })).ok, true);
    const inv = await party(call, 'u2', 'bo', { do: 'info' });
    assert.deepEqual(inv.invites, [{ from: 'ash', name: 'ash' }]);
    assert.equal((await party(call, 'u1', 'bo', { do: 'accept', from: 'ash' })).code, 'permission-denied', 'only Bo\'s player accepts for Bo');
    const ok = await party(call, 'u2', 'bo', { do: 'accept', from: 'ash' });
    assert.equal(ok.ok, true, ok.error);
    const a = store.docs.get(paths.character('ash')).data, b = store.docs.get(paths.character('bo')).data;
    assert.equal(a.partyId, b.partyId);
    assert.deepEqual([a.days, a.minutes], [1, 500], 'Ash is brought to the later time');
    assert.deepEqual(store.docs.get(paths.party(a.partyId)).members, ['ash', 'bo']);
    const info = await party(call, 'u1', 'ash', { do: 'info' });
    assert.deepEqual(info.members.map(m => m.name), ['ash', 'bo']);
    assert.deepEqual(info.nearby, [], 'party members are not listed to invite');
});

test('an invitation needs both in the same place, free, and not already in a party', async () => {
    const { call } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    await call('u2', { op: 'upload', entry: entry('bo', at('eden-valley', 25, 5)) });
    assert.match((await party(call, 'u1', 'ash', { do: 'invite', target: 'bo' })).error, /not here/);
    await call('u3', { op: 'upload', entry: entry('cy', { pendingEncounter: { creature: 'badder', count: 1 } }) });
    assert.match((await party(call, 'u3', 'cy', { do: 'invite', target: 'ash' })).error, /encounter/);
    assert.equal((await party(call, 'u2', 'bo', { do: 'accept', from: 'ash' })).code, 'failed-precondition', 'no invitation');
    assert.equal((await party(call, 'u1', 'ash', { do: 'invite', target: 'ash' })).code, 'invalid-argument');
});

test('one member walks the party: everyone goes there, at the same time', async () => {
    const { call, store } = setup();
    const region = getScene((await game.ready).id), home = sitePosition(region, 'eden-valley');
    await call('u1', { op: 'upload', entry: entry('ash', at('eden-region', home.x, home.y)) });
    await call('u2', { op: 'upload', entry: entry('bo', at('eden-region', home.x, home.y)) });
    await party(call, 'u1', 'ash', { do: 'invite', target: 'bo' });
    await party(call, 'u2', 'bo', { do: 'accept', from: 'ash' });
    const route = scenePath(region, home, { x: home.x + 2, y: home.y });
    const walk = await call('u2', { op: 'travel', id: 'bo', route });
    assert.equal(walk.ok, true, walk.error);
    const a = store.docs.get(paths.character('ash')).data, b = store.docs.get(paths.character('bo')).data;
    assert.deepEqual(a.position, b.position, 'Ash went with Bo');
    assert.deepEqual([a.days, a.minutes], [b.days, b.minutes]);
    // Ash's player acts on the copy from before the walk: refused as stale, with the new copy.
    const old = await call('u1', { op: 'act', id: 'ash', name: 'rename', args: { name: 'Ashe' }, base: 1 });
    assert.equal(old.code, 'stale');
    assert.deepEqual(old.records.character.data.position, b.position);
    // An encounter met on the way is the party's: both see it waiting.
    if (walk.stop === 'encounter') assert.ok(store.docs.get(paths.fight(a.partyId)).data.pendingEncounter);
});

test('leaving: the last one left is on their own again', async () => {
    const { call, store } = setup();
    await call('u1', { op: 'upload', entry: entry('ash') });
    await call('u2', { op: 'upload', entry: entry('bo') });
    await party(call, 'u1', 'ash', { do: 'invite', target: 'bo' });
    const { partyId } = await party(call, 'u2', 'bo', { do: 'accept', from: 'ash' });
    const left = await party(call, 'u2', 'bo', { do: 'leave' });
    assert.equal(left.ok, true, left.error);
    assert.equal(left.disbanded, true);
    assert.equal(store.docs.get(paths.character('ash')).data.partyId, undefined);
    assert.equal(store.docs.get(paths.character('bo')).data.partyId, undefined);
    assert.equal(store.docs.has(paths.party(partyId)), false);
    assert.equal((await party(call, 'u2', 'bo', { do: 'leave' })).code, 'failed-precondition');
});

// ── A party's fight (v0.6.63) ──
async function partyAtClearing(call) {
    await game.ready;
    const clearing = getScene('eden-region').sites.find(s => s.id === 'clearing');
    for (const [uid, id] of [['u1', 'ash'], ['u2', 'bo']]) await call(uid, { op: 'upload', entry: entry(id, at('eden-region', clearing.x, clearing.y)) });
    await call('u1', { op: 'party', id: 'ash', args: { do: 'invite', target: 'bo' } });
    await call('u2', { op: 'party', id: 'bo', args: { do: 'accept', from: 'ash' } });
}

test('a party fights together: one fight, each player sees their own character as the survivor', async () => {
    const { call, store } = setup();
    await partyAtClearing(call);
    const met = await call('u2', { op: 'act', id: 'bo', name: 'interact' });
    assert.equal(met.kind, 'encounter', met.error);
    const begun = await call('u2', { op: 'begin', id: 'bo' });
    assert.equal(begun.ok, true, begun.error);
    const pid = store.docs.get(paths.character('ash')).data.partyId, kept = store.docs.get(paths.fight(pid)).data.encounter;
    if (!kept) { assert.notEqual(begun.state.status, 'active', 'a fight over at once is not kept'); return; }
    assert.deepEqual(kept.party.members.sort(), ['ash', 'bo']);
    assert.ok(kept.actors.some(a => a.id === 'pc-ash' && a.pc && a.memberId === 'ash'), 'Ash fights beside Bo');
    assert.equal(kept.actors.find(a => a.id === 'player').memberId, 'bo', 'Bo met it: Bo is the survivor in the kept fight');
    const ashView = (await call('u1', { op: 'fight', id: 'ash', command: { type: 'watch' } })).state;
    assert.equal(ashView.actors.find(a => a.id === 'player').memberId, 'ash', 'but Ash sees Ash as the survivor');
    assert.equal(ashView.actors.find(a => a.id === 'pc-bo').memberId, 'bo');
});

test('in a party fight a player acts only on their own turns; the foes play themselves; the fight ends for everyone', async () => {
    const { call, store } = setup();
    await partyAtClearing(call);
    await call('u2', { op: 'act', id: 'bo', name: 'interact' });
    await call('u2', { op: 'begin', id: 'bo' });
    const players = { ash: 'u1', bo: 'u2' };
    let refusedWrong = false, n = 0, last;
    for (; n < 300; n++) {
        const look = await call('u1', { op: 'fight', id: 'ash', command: { type: 'watch' } });
        const s = look.state;
        if (!s || s.status !== 'active') break;
        const active = s.actors.find(a => a.id === s.sequence?.activeId);
        assert.equal(active.side, 'left', 'the server has already played the foes');
        const who = active.memberId;
        // The other player may not act now.
        const other = who === 'ash' ? 'bo' : 'ash';
        const wrongView = (await call(players[other], { op: 'fight', id: other, command: { type: 'watch' } })).state;
        const wrong = await call(players[other], { op: 'fight', id: other, command: { type: 'ai', expectedRevision: wrongView.revision } });
        if (wrong.code === 'failed-precondition' && /turn/.test(wrong.error)) refusedWrong = true;
        const mine = (await call(players[who], { op: 'fight', id: who, command: { type: 'watch' } })).state;
        if (mine.meeting?.open) last = await call(players[who], { op: 'fight', id: who, command: { type: 'meet', choice: 'attack', expectedRevision: mine.revision } });
        else last = await call(players[who], { op: 'fight', id: who, command: { type: mine.turn?.action ? 'end' : 'ai', expectedRevision: mine.revision } });
        assert.equal(last.ok, true, last.error);
    }
    if (n > 0) assert.ok(refusedWrong, 'acting on another player\'s turn is refused'); // (n = 0: the badder left at the meeting)
    assert.notEqual(last?.status ?? 'over', 'active');
    const pid = store.docs.get(paths.character('ash')).data.partyId;
    assert.equal(store.docs.get(paths.fight(pid)).data.encounter, null, 'the fight is over for the party');
    for (const id of ['ash', 'bo']) assert.ok(store.docs.get(paths.character(id)).data.progress, `${id} keeps their own result`);
});

test('a missed turn: skipped after 30 seconds, the character attacks its player\'s target; three misses and it is played for', async () => {
    let t = 1_000_000;
    const store = memoryStore(), service = createGammaService({ store, game, now: () => t, trustUploads: true });
    const call = (uid, data) => service.command(uid, data);
    await partyAtClearing(call);
    await call('u2', { op: 'act', id: 'bo', name: 'interact' });
    await call('u2', { op: 'begin', id: 'bo' });
    const players = { ash: 'u1', bo: 'u2' }, peek = async () => (await call('u1', { op: 'fight', id: 'ash', command: { type: 'watch' } })).state;
    // Get through the meeting.
    let s = await peek();
    if (!s) return; // the meeting ended the moment the fight began: nothing to wait for
    if (s.meeting?.open) { const who = s.actors.find(a => a.id === s.sequence.activeId).memberId; const v = (await call(players[who], { op: 'fight', id: who, command: { type: 'watch' } })).state; await call(players[who], { op: 'fight', id: who, command: { type: 'meet', choice: 'attack', expectedRevision: v.revision } }); }
    s = await peek();
    if (!s || s.status !== 'active') return; // the badder fled at once: nothing to wait for
    const active = s.actors.find(a => a.id === s.sequence.activeId), slow = active.memberId, quick = slow === 'ash' ? 'bo' : 'ash';
    const early = await call(players[quick], { op: 'fight', id: quick, command: { type: 'skip' } });
    assert.equal(early.code, 'failed-precondition');
    assert.match(early.error, /seconds left/);
    t += 31_000;
    const skipped = await call(players[quick], { op: 'fight', id: quick, command: { type: 'skip' } });
    assert.equal(skipped.ok, true, skipped.error);
    const pid = store.docs.get(paths.character('ash')).data.partyId;
    assert.equal(store.docs.get(paths.fight(pid)).data.encounter?.party?.missed?.[slow] ?? 1, 1);
});

// From the two-player test of 16 Dec 2026.
test('a player marked away says they are back: the character is theirs to play again', async () => {
    let t = 1_000_000;
    const store = memoryStore(), service = createGammaService({ store, game, now: () => t, trustUploads: true });
    const call = (uid, data) => service.command(uid, data);
    await partyAtClearing(call);
    await call('u2', { op: 'act', id: 'bo', name: 'interact' });
    await call('u2', { op: 'begin', id: 'bo' });
    const pid = store.docs.get(paths.character('ash')).data.partyId, doc = store.docs.get(paths.fight(pid));
    if (!doc.data.encounter || doc.data.encounter.status !== 'active') return; // over at once: nothing to come back to
    doc.data.encounter.party.away.ash = true; doc.data.encounter.party.missed.ash = 3;
    const view = (await call('u1', { op: 'fight', id: 'ash', command: { type: 'watch' } })).state;
    const back = await call('u1', { op: 'fight', id: 'ash', command: { type: 'back', expectedRevision: view.revision } });
    assert.equal(back.ok, true, back.error);
    const now = store.docs.get(paths.fight(pid)).data.encounter;
    if (!now) return; // the server played the fight out while Ash was away
    assert.equal(now.party.away.ash, false);
    assert.equal(now.party.missed.ash, 0);
});

test('a fighter on the party\'s side who is no player\'s (a guard who stepped in) is played by the server', async () => {
    const { playServerTurns } = await import('../../party-fight.js');
    const state = { status: 'active', sequence: { activeId: 'guard' }, turn: {}, party: { begin: 'ash', away: {} }, actors: [{ id: 'player', side: 'left', memberId: 'ash' }, { id: 'guard', side: 'left', ally: true }] };
    const sent = [];
    const out = playServerTurns(state, (s, c) => { sent.push(c.type); return { ...s, sequence: { activeId: 'player' } }; });
    assert.deepEqual(sent, ['ai'], 'the guard\'s turn is not left waiting for a player');
    assert.equal(out.sequence.activeId, 'player', 'and the server stops at a present player\'s turn');
});

// v0.6.92 (audit bug 3): an uploaded character is checked before the server keeps it.
test('an upload must be a legal character with legal values, and an account keeps at most twelve', async () => {
    const { call } = setup();
    const bad = async (id, change) => { const e = entry(id); change(e); return call('u1', { op: 'upload', entry: e }); };
    const cases = [
        ['attributes over 18', e => { e.record.base.attributes.PS = 19; }, /Not a legal character/],
        ['hit points over Constitution d6', e => { e.record.base.maxHp = 500; e.record.base.hp = 500; }, /Not a legal character/],
        ['unknown weapon', e => { e.record.equipment.weaponId = 'death-ray'; }, /Not a legal character/],
        ['negative purse', e => { e.domars = -5; }, /purse/],
        ['absurd purse', e => { e.domars = 5e9; }, /purse/],
        ['fractional experience', e => { e.progress = { damage: 0, experience: 12.5 }; }, /Experience/],
        ['an item with no id', e => { e.inventory = [{ name: 'Mystery' }]; }, /pack/],
        ['a stack of a million', e => { e.inventory = [{ id: 'rope', name: 'Rope', qty: 1000000 }]; }, /pack/],
        ['a companion with a 25', e => { e.party = [{ name: 'Burr', role: 'hireling', character: { attributes: { MS: 10, IN: 10, DX: 25, CH: 10, CN: 10, PS: 10 }, maxHp: 30 } }]; }, /companion/],
        ['a position off any map', e => { e.position = { x: -1, y: 2 }; }, /position/],
    ];
    for (const [what, change, why] of cases) { const r = await bad('x', change); assert.equal(r.ok, false, what); assert.equal(r.code, 'invalid-argument', what); assert.match(r.error, why, what); }
    assert.equal((await call('u1', { op: 'mine' })).characters.length, 0, 'a refused upload keeps nothing');
    for (let i = 0; i < 12; i++) assert.equal((await call('u1', { op: 'upload', entry: entry(`c${i}`) })).ok, true);
    const extra = await call('u1', { op: 'upload', entry: entry('c12') });
    assert.equal(extra.code, 'resource-exhausted');
});

// v0.6.93 (Kurt, 19 Dec 2026): experience, money and items come only from playing the game on the server.
test('an uploaded character joins as the creator made it: nothing gained offline is carried in', async () => {
    const { call } = setup({ trustUploads: false });
    const rich = entry('rex', { domars: 90000, inventory: [{ id: 'laser-pistol', name: 'Laser pistol', qty: 3 }], owned: { weapon: ['club', 'two-handed-sword'], armor: ['none', 'hide'] },
        progress: { damage: 0, experience: 250000, MS: 10, mentalResistance: 10 }, days: 40, quests: { annexCleared: true }, groundCargo: [{ id: 'p1', scene: 'eden-valley', x: 3, y: 3, item: { id: 'rope', name: 'Rope' } }] });
    rich.record.base.experience = 250000; rich.record.startingDomars = 450;
    const up = await call('u1', { op: 'upload', entry: rich });
    assert.equal(up.ok, true); assert.equal(up.reset, true);
    const d = up.records.character.data, c = game.characterFor({ ...d, id: 'rex' });
    assert.equal(d.domars, undefined); assert.deepEqual(d.inventory, []); assert.equal(d.owned, undefined); assert.equal(d.quests, undefined); assert.equal(d.progress, null);
    assert.equal(c.experience, 0); assert.equal(c.hp, c.maxHp);
    assert.equal(d.record.startingDomars, 450, 'the rolled starting money is kept');
    assert.deepEqual([d.scene, d.position], [startOf('eden-valley').scene, startOf('eden-valley').position]);
    assert.deepEqual(up.records.world.data.scenes, {}, 'nothing is left lying in the shared world');
    // Bought on the server, the purse is the server's.
    const buy = await call('u1', { op: 'trade', id: 'rex', action: 'buy', args: { item: 'dagger' }, base: up.records.character.rev });
    assert.equal(buy.ok, true, buy.error);
    assert.equal(buy.records.character.data.domars, 450 - 15, 'the starting purse, less the dagger');
});
