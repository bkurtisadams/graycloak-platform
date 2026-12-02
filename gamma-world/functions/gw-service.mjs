// ---------------------------------------------------------------------------
// gamma-world/functions/gw-service.mjs: the Gamma World server (v0.6.50, first slice).
//
// The ODD pattern (odd/functions): no Firebase in here. The store and the game modules are handed in, so tests run it
// on a memory store and index.js runs it on Firestore. Every call is one transaction. A refused call writes nothing.
//
// One shared world (referee decision, 1 Dec 2026). The records are the ones the browser keeps since v0.6.49
// (gamma-world/save-store.js), each with its own revision:
//   gwPlayers/{uid}                    { characters: [id] }
//   gwCharacters/{id}                  { ownerUid, rev, data }   the character
//   gwFights/{owner}                   { ownerUid, rev, data }   the fight in progress
//   gwInstances/{owner}__{scene}       { ownerUid, owner, scene, rev, data }   a party's copy of a facility
//   gwWorld/{world}                    { rev, data }             shared scenes: { scenes }
// Clients read their own documents (firestore.rules); only this service writes.
//
// Commands (gwCommand { op, ... }), each returning { ok: true, ... } or { ok: false, code, error }:
//   mine      the caller's characters, every record with its revision
//   upload    a character played offline joins the server (once); its piles in shared places join the world
//   push      refused (v0.6.61): a character kept on the server is played only by the server. The refusal sends the
//             server's records back, so a browser that changed its copy anyway takes the server's again
//   act       any other action in the world (actions.js): the bag, Ancient devices, companions, healing, the place the
//             survivor stands at (ways to other maps, the clearing, the ruin), moving and searching inside facilities,
//             confronting a creature, a new name, and opening the character for play
//   trade     buy, sell, sellItem, equip, rest, repair: the server runs the trading-post rules on its own copy
//   begin     the encounter waiting for the character becomes a fight (v0.6.59): the server places the foes and rolls
//             surprise and initiative, on the map the character stands on
//   travel    a route walked on an open map (v0.6.60): the server takes each step, keeps the clock, makes camp, rolls
//             the encounter checks, and stops at the first encounter; returns the steps taken and what happened
//   camp      two route turns of sleep where the character stands (and the night's encounter check)
//   fight     one command in the fight in progress (v0.6.56): the server rolls the dice, saves the fight and anything
//             it changed in the character (wounds, purse, experience at the end), and sends back the records
//   remove    a character and its records leave the server (the world keeps what was left in it)
// Everything a character kept on the server does is played here. Offline play is for characters not on the server.
// ---------------------------------------------------------------------------

export const WORLD_ID = 'eden';
const ID = /^[A-Za-z0-9:_-]{1,80}$/;
const clean = v => JSON.parse(JSON.stringify(v ?? null));
export const paths = {
    player: uid => `gwPlayers/${uid}`,
    character: id => `gwCharacters/${id}`,
    fight: owner => `gwFights/${owner}`,
    instance: (owner, scene) => `gwInstances/${owner}__${scene}`,
    world: () => `gwWorld/${WORLD_ID}`,
};
const TRADE = ['buy', 'sell', 'sellItem', 'equip', 'rest', 'repair'];

// game: { splitEntry, joinEntry, ownerOf, withItemIds, isPrivate, settlement: { ... }, fight: { step } }
export function createGammaService({ store, game, now = () => Date.now(), random = Math.random, lockedPush = true }) {
    const refuse = (code, error, extra = {}) => ({ ok: false, code, error, ...extra });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // Everything stored for one character, as { character, fight, instances: { scene: rec }, world } with revisions.
    async function load(tx, id) {
        const character = await tx.get(paths.character(id));
        if (!character) return null;
        const owner = game.ownerOf({ ...character.data, id });
        const instances = {};
        for (const doc of await tx.query('gwInstances', 'owner', owner)) instances[doc.scene] = doc;
        return { character, fight: await tx.get(paths.fight(owner)), instances, world: await tx.get(paths.world()), owner };
    }
    const records = r => ({
        character: { rev: r.character.rev, data: r.character.data },
        fight: r.fight ? { rev: r.fight.rev, data: r.fight.data } : null,
        instances: Object.fromEntries(Object.entries(r.instances).map(([s, d]) => [s, { rev: d.rev, data: d.data }])),
        world: r.world ? { rev: r.world.rev, data: r.world.data } : { rev: 0, data: { scenes: {} } },
    });
    const entryOf = r => game.withItemIds(game.joinEntry(r.character.data, r.fight?.data ?? null, Object.fromEntries(Object.entries(r.instances).map(([s, d]) => [s, d.data])), r.world?.data));
    async function mayUse(tx, uid, id) {
        if (!ID.test(String(id ?? ''))) return refuse('invalid-argument', 'No such character');
        const r = await load(tx, id);
        if (!r) return refuse('not-found', 'No such character on the server');
        if (r.character.ownerUid !== uid) return refuse('permission-denied', 'That character is not yours');
        return r;
    }
    // Writes an entry back as records: only those that changed, each at its revision + 1, and returns the records as
    // they now stand (Firestore allows no reads after writes in a transaction). `mergeWorld` adds the entry's shared
    // piles to the world instead of taking its view as the whole world (an upload).
    function writeEntry(tx, uid, r, entry, { mergeWorld = false } = {}) {
        const parts = game.splitEntry(entry, game.isPrivate), owner = game.ownerOf(entry), out = { instances: {} };
        const put = (path, old, data, extra = {}) => { if (old && same(old.data, data)) return { rev: old.rev, data: old.data }; const rev = (old?.rev ?? 0) + 1; tx.set(path, clean({ ...extra, ownerUid: uid, rev, data, updatedAt: now() })); return { rev, data: clean(data) }; };
        out.character = put(paths.character(entry.id), r?.character, parts.character);
        out.fight = null;
        if (Object.keys(parts.fight).length) out.fight = put(paths.fight(owner), r?.fight, parts.fight);
        else if (r?.fight) tx.delete(paths.fight(owner));
        for (const s of Object.keys(r?.instances ?? {})) if (!parts.instances[s]) tx.delete(paths.instance(owner, s));
        for (const [s, d] of Object.entries(parts.instances)) out.instances[s] = put(paths.instance(owner, s), r?.instances?.[s], d, { owner, scene: s });
        const world = r?.world?.data ?? { scenes: {} }, scenes = {};
        for (const s of new Set([...Object.keys(world.scenes ?? {}), ...Object.keys(parts.shared)])) {
            const old = world.scenes?.[s], d = !mergeWorld ? parts.shared[s] : !parts.shared[s] ? old : { ...old, ...parts.shared[s], ground: [...(old?.ground ?? []), ...(parts.shared[s].ground ?? [])] };
            if (d && Object.keys(d).length) scenes[s] = Object.fromEntries(Object.entries(d).filter(([, v]) => !(Array.isArray(v) && !v.length)));
        }
        const next = { ...world, scenes };
        if (!r?.world || !same(r.world.data, next)) { const rev = (r?.world?.rev ?? 0) + 1; tx.set(paths.world(), clean({ rev, data: next, updatedAt: now() })); out.world = { rev, data: clean(next) }; }
        else out.world = { rev: r.world.rev, data: r.world.data };
        return out;
    }

    async function mine(uid) {
        return store.run(async tx => {
            const player = await tx.get(paths.player(uid)), out = [];
            for (const id of player?.characters ?? []) { const r = await load(tx, id); if (r && r.character.ownerUid === uid) out.push({ id, records: records(r) }); }
            return { ok: true, characters: out };
        });
    }
    async function upload(uid, entry) {
        if (!entry || !ID.test(String(entry.id ?? '')) || !entry.record?.base) return refuse('invalid-argument', 'Not a character');
        return store.run(async tx => {
            if (await tx.get(paths.character(entry.id))) return refuse('already-exists', 'That character is already on the server');
            const player = await tx.get(paths.player(uid)), world = await tx.get(paths.world());
            const fresh = game.withItemIds(clean(entry)), written = writeEntry(tx, uid, { world }, fresh, { mergeWorld: true });
            tx.set(paths.player(uid), { characters: [...new Set([...(player?.characters ?? []), entry.id])], updatedAt: now() });
            return { ok: true, id: entry.id, records: written };
        });
    }
    // records: { character?: { base, data }, fight?: { base, data|null }, instances?: { scene: { base, data|null } }, world?: { base, data } }
    async function push(uid, id, sent) {
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (lockedPush) return refuse('locked', 'This character is kept on the server: what was changed in this browser is not kept, and the server\'s copy has been brought back.', { records: records(r) });
            const stale = (have, s) => s && (have?.rev ?? 0) !== (s.base ?? 0);
            if (stale(r.character, sent.character) || stale(r.fight, sent.fight) || stale(r.world, sent.world) || Object.entries(sent.instances ?? {}).some(([s, x]) => stale(r.instances[s], x)))
                return refuse('stale', 'This character was changed elsewhere; reload it from the server', { records: records(r) });
            const owner = r.owner, revs = {};
            const put = (path, old, data, extra = {}) => { const rev = (old?.rev ?? 0) + 1; tx.set(path, clean({ ...extra, ownerUid: uid, rev, data, updatedAt: now() })); return rev; };
            if (sent.character) { if (sent.character.data?.id !== id && sent.character.data?.id != null) return refuse('invalid-argument', 'Character id mismatch'); revs.character = put(paths.character(id), r.character, sent.character.data); }
            if (sent.fight) { if (sent.fight.data) revs.fight = put(paths.fight(owner), r.fight, sent.fight.data); else { tx.delete(paths.fight(owner)); revs.fight = 0; } }
            for (const [s, x] of Object.entries(sent.instances ?? {})) { revs.instances ??= {}; if (x.data) revs.instances[s] = put(paths.instance(owner, s), r.instances[s], x.data, { owner, scene: s }); else { tx.delete(paths.instance(owner, s)); revs.instances[s] = 0; } }
            if (sent.world) { revs.world = (r.world?.rev ?? 0) + 1; tx.set(paths.world(), clean({ rev: revs.world, data: sent.world.data, updatedAt: now() })); }
            return { ok: true, revs };
        });
    }
    async function trade(uid, id, action, args = {}, base = null) {
        if (!TRADE.includes(action)) return refuse('invalid-argument', 'Unknown trade');
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== r.character.rev) return refuse('stale', 'This character was changed elsewhere; reload it from the server', { records: records(r) });
            const e = entryOf(r), s = game.settlement, day = Math.floor(((e.days ?? 0) * 1440 + (e.minutes ?? 360)) / 1440);
            let next, paid = [];
            try {
                next = action === 'buy' ? s.buy(e, String(args.item))
                    : action === 'sell' ? s.sell(e, String(args.item))
                    : action === 'sellItem' ? s.sellItem(e, String(args.uid), 1)
                    : action === 'equip' ? s.equip(e, String(args.kind), String(args.item))
                    : action === 'rest' ? s.rest(e, !!args.untilHealed)
                    : s.repair(e);
            } catch (err) { return refuse('failed-precondition', err.message); }
            // Days spent resting are days of wages for hirelings.
            if ((action === 'rest' || action === 'repair') && game.payDays) next = game.payDays(next, day, paid);
            return { ok: true, news: paid.map(l => l.text), records: writeEntry(tx, uid, r, game.withItemIds(next)) };
        });
    }
    // command: an encounter command (encounter.js) with expectedRevision; base: the fight record's revision it was made on.
    async function fight(uid, id, command, base = null) {
        if (!command || typeof command !== 'object' || typeof command.type !== 'string') return refuse('invalid-argument', 'Not a fight command');
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (!r.fight?.data?.encounter) return refuse('failed-precondition', 'No fight in progress', { records: records(r) });
            if (base != null && base !== r.fight.rev || command.expectedRevision != null && command.expectedRevision !== (r.fight.data.encounter.revision ?? 0)) return refuse('stale', 'This fight was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            let step;
            try { step = game.fight.step(entryOf(r), clean(command), random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            return { ok: true, status: step.state.status, state: clean(step.state), records: writeEntry(tx, uid, r, game.withItemIds(step.entry)) };
        });
    }
    async function begin(uid, id, base = null) {
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== (r.fight?.rev ?? 0)) return refuse('stale', 'This character was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            let step;
            try { step = game.fight.begin(entryOf(r), random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            return { ok: true, status: step.state.status, state: clean(step.state), records: writeEntry(tx, uid, r, game.withItemIds(step.entry)) };
        });
    }
    // route: [{ x, y }] of neighbouring cells, at most MAX_ROUTE; opts: { pace: 'travel'|'search', forced }.
    const MAX_ROUTE = 200;
    const travelOpts = o => ({ pace: o?.pace === 'search' ? 'search' : 'travel', forced: !!o?.forced });
    async function travel(uid, id, route, opts, base = null) {
        if (!Array.isArray(route) || !route.length || route.length > MAX_ROUTE || !route.every(p => Number.isInteger(p?.x) && Number.isInteger(p?.y)))
            return refuse('invalid-argument', `A route is 1 to ${MAX_ROUTE} steps`);
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== r.character.rev) return refuse('stale', 'This character was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            const e = entryOf(r), sc = game.sceneFor(e);
            if (!sc) return refuse('failed-precondition', 'That map is not on the server', { records: records(r) });
            if (sc.interior) return refuse('failed-precondition', 'Moving inside a facility is played in the browser', { records: records(r) });
            let walk;
            try { walk = game.travel.walk(e, sc, route.map(p => ({ x: p.x, y: p.y })), travelOpts(opts), random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            if (!walk.walked.length) return refuse('failed-precondition', walk.say ?? 'You cannot go that way.', { records: records(r) });
            return { ok: true, walked: walk.walked, logs: walk.logs, stop: walk.stop, say: walk.say, records: writeEntry(tx, uid, r, game.withItemIds(walk.entry)) };
        });
    }
    async function campHere(uid, id, opts, base = null) {
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== r.character.rev) return refuse('stale', 'This character was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            const e = entryOf(r), sc = game.sceneFor(e);
            if (!sc) return refuse('failed-precondition', 'That map is not on the server', { records: records(r) });
            let rest;
            try { rest = game.travel.camp(e, sc, travelOpts(opts), random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            if (rest.stop === 'blocked') return refuse('failed-precondition', rest.say, { records: records(r) });
            return { ok: true, logs: rest.logs, stop: rest.stop, say: rest.say, records: writeEntry(tx, uid, r, game.withItemIds(rest.entry)) };
        });
    }
    async function act(uid, id, name, args = {}, base = null) {
        if (typeof name !== 'string') return refuse('invalid-argument', 'Not an action');
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== r.character.rev) return refuse('stale', 'This character was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            let out;
            try { out = game.act(entryOf(r), name, clean(args) ?? {}, random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            const { entry: next, ...told } = out;
            return { ok: true, ...clean(told), records: writeEntry(tx, uid, r, game.withItemIds(next)) };
        });
    }
    async function remove(uid, id) {
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            const player = await tx.get(paths.player(uid));
            for (const s of Object.keys(r.instances)) tx.delete(paths.instance(r.owner, s));
            if (r.fight) tx.delete(paths.fight(r.owner));
            tx.delete(paths.character(id));
            tx.set(paths.player(uid), { characters: (player?.characters ?? []).filter(x => x !== id), updatedAt: now() });
            return { ok: true };
        });
    }
    // One entry point for the callable function.
    async function command(uid, data = {}) {
        if (!uid) return refuse('unauthenticated', 'Sign in first');
        if (game.ready) await game.ready;
        switch (data.op) {
            case 'mine': return mine(uid);
            case 'upload': return upload(uid, data.entry);
            case 'push': return push(uid, String(data.id ?? ''), data.records ?? {});
            case 'trade': return trade(uid, String(data.id ?? ''), data.action, data.args, data.base ?? null);
            case 'act': return act(uid, String(data.id ?? ''), data.name, data.args, data.base ?? null);
            case 'travel': return travel(uid, String(data.id ?? ''), data.route, data.opts, data.base ?? null);
            case 'camp': return campHere(uid, String(data.id ?? ''), data.opts, data.base ?? null);
            case 'begin': return begin(uid, String(data.id ?? ''), data.base ?? null);
            case 'fight': return fight(uid, String(data.id ?? ''), data.command, data.base ?? null);
            case 'remove': return remove(uid, String(data.id ?? ''));
            default: return refuse('invalid-argument', 'Unknown command');
        }
    }
    return { command, mine, upload, push, trade, act, travel, camp: campHere, begin, fight, remove };
}

// A memory store with the transaction surface the service uses (tests, and the emulator-free dev path).
export function memoryStore(initial = {}) {
    const docs = new Map(Object.entries(clean(initial)));
    let running = Promise.resolve();
    return {
        docs,
        run(fn) {
            const go = async () => {
                // As Firestore: every read comes before the first write.
                const writes = new Map(), read = path => { if (writes.size) throw Error('Firestore transactions require all reads before all writes'); return clean(docs.get(path) ?? null); };
                const tx = {
                    get: async path => read(path),
                    set: (path, data) => writes.set(path, clean(data)),
                    delete: path => writes.set(path, null),
                    query: async (collection, field, value) => [...docs.keys()].filter(p => p.startsWith(`${collection}/`)).map(read).filter(d => d && d[field] === value),
                };
                const out = await fn(tx);
                if (out?.ok !== false) for (const [p, d] of writes) d === null ? docs.delete(p) : docs.set(p, d);
                return out;
            };
            return (running = running.then(go, go));
        },
    };
}
