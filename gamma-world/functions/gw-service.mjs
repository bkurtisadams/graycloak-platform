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
    party: pid => `gwParties/${pid}`,
    invites: id => `gwInvites/${id}`,
};
// A party of player characters (v0.6.63) shares where it is and the clock: these fields move every member together.
export const TOGETHER = ['scene', 'sceneRev', 'position', 'days', 'minutes', 'steps', 'wandering', 'allianceDay', 'awake', 'tiredTold'];
export const PARTY_MAX = 6, INVITE_HOURS = 24;
// UPLOAD CHECKS (v0.6.92). A character played offline comes from the browser's own storage, so it is read as untrusted:
// the record must build a legal character under the rules (attributes 3-18, hit points within Constitution d6, the
// mutation slots it rolled, known gear), and everything else must be the right kind of value within generous limits.
// This stops malformed and out-of-range saves. It cannot tell an honest purse from an edited one inside those limits.
export const UPLOAD_LIMITS = Object.freeze({ bytes: 500000, characters: 12, domars: 1000000, experience: 100000000, items: 400, stack: 9999, companions: 12, days: 100000 });
const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function uploadProblem(entry, game) {
    const L = UPLOAD_LIMITS, opt = (v, ok) => v == null || ok(v);
    let size = 0; try { size = JSON.stringify(entry).length; } catch { return 'The character could not be read'; }
    if (size > L.bytes) return 'The character is too large to keep on the server';
    try { const c = game.characterFor(entry); if (!c || !whole(c.hp, 0, c.maxHp)) return 'Hit points are outside the character\'s range'; }
    catch (e) { return `Not a legal character: ${e.message}`; }
    if (!opt(entry.domars, v => whole(v, 0, L.domars))) return 'The purse is not a legal amount';
    if (!opt(entry.progress?.experience, v => whole(v, 0, L.experience))) return 'Experience is not a legal amount';
    if (!opt(entry.progress?.damage, v => whole(v, 0, 100000))) return 'Wounds are not a legal amount';
    if (!opt(entry.days, v => whole(v, 0, L.days)) || !opt(entry.minutes, v => typeof v === 'number' && v >= 0 && v < 1440)) return 'The clock is not a legal time';
    if (!opt(entry.scene, v => typeof v === 'string' && ID.test(v))) return 'The place is not a map the game has';
    if (!opt(entry.position, v => v && whole(v.x, 0, 100000) && whole(v.y, 0, 100000))) return 'The position is not on a map';
    if (!opt(entry.inventory, v => Array.isArray(v) && v.length <= L.items && v.every(i => i && typeof i === 'object' && typeof i.id === 'string' && i.id.length <= 80 && opt(i.qty, q => whole(q, 1, L.stack)) && opt(i.weightKg, w => typeof w === 'number' && w >= 0 && w <= 100000)))) return 'The pack holds something that is not a legal item';
    if (!opt(entry.owned, v => typeof v === 'object' && ['weapon', 'armor'].every(k => opt(v[k], a => Array.isArray(a) && a.length <= 60 && a.every(x => typeof x === 'string' && x.length <= 80))))) return 'The gear list is not legal';
    if (!opt(entry.party, v => Array.isArray(v) && v.length <= L.companions && v.every(m => m && typeof m.name === 'string' && m.name.length <= 80 && ['follower', 'hireling'].includes(m.role) && opt(m.wage, w => whole(w, 0, 10000)) && opt(m.damage, d => whole(d, 0, 100000))
        && m.character && ['MS', 'IN', 'DX', 'CH', 'CN', 'PS'].every(a => whole(m.character.attributes?.[a], 3, 18)) && whole(m.character.maxHp, 1, 8 * m.character.attributes.CN)))) return 'A companion is not a legal character';
    return '';
}
const placeOf = d => d?.scene && d.position ? `${d.scene}:${d.position.x},${d.position.y}` : null;
const TRADE = ['buy', 'sell', 'sellItem', 'equip', 'rest', 'repair'];

// game: { splitEntry, joinEntry, ownerOf, withItemIds, isPrivate, settlement: { ... }, fight: { step } }
// trustUploads: tests place characters in a given state by uploading them; the live server never sets it.
export function createGammaService({ store, game, now = () => Date.now(), random = Math.random, lockedPush = true, trustUploads = false }) {
    const refuse = (code, error, extra = {}) => ({ ok: false, code, error, ...extra });
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // Everything stored for one character, as { character, fight, instances: { scene: rec }, world } with revisions.
    async function load(tx, id) {
        const character = await tx.get(paths.character(id));
        if (!character) return null;
        const owner = game.ownerOf({ ...character.data, id });
        const instances = {};
        for (const doc of await tx.query('gwInstances', 'owner', owner)) instances[doc.scene] = doc;
        return { id, character, fight: await tx.get(paths.fight(owner)), instances, world: await tx.get(paths.world()), owner };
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
        out.character = put(paths.character(entry.id), r?.character, parts.character, { place: placeOf(parts.character) });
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
        const problem = uploadProblem(entry, game);
        if (problem) return refuse('invalid-argument', problem);
        return store.run(async tx => {
            if (await tx.get(paths.character(entry.id))) return refuse('already-exists', 'That character is already on the server');
            const player = await tx.get(paths.player(uid)), world = await tx.get(paths.world());
            if ((player?.characters ?? []).length >= UPLOAD_LIMITS.characters) return refuse('resource-exhausted', `An account keeps at most ${UPLOAD_LIMITS.characters} characters on the server`);
            // What was gained offline is not carried in: the character joins as the creator made it (game.freshEntry).
            const joined = trustUploads || !game.freshEntry ? clean(entry) : clean(game.freshEntry(clean(entry)));
            const fresh = game.withItemIds(joined), written = writeEntry(tx, uid, { world }, fresh, { mergeWorld: true });
            tx.set(paths.player(uid), { characters: [...new Set([...(player?.characters ?? []), entry.id])], updatedAt: now() });
            return { ok: true, id: entry.id, records: written, reset: !(trustUploads || !game.freshEntry) };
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
            const p = await partyOf(tx, r);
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
            return { ok: true, news: paid.map(l => l.text), records: settle(tx, uid, r, p, next) };
        });
    }
    // command: an encounter command (encounter.js) with expectedRevision; base: the fight record's revision it was made on.
    async function fight(uid, id, command, base = null) {
        if (!command || typeof command !== 'object' || typeof command.type !== 'string') return refuse('invalid-argument', 'Not a fight command');
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (!r.fight?.data?.encounter) return refuse('failed-precondition', 'No fight in progress', { records: records(r) });
            if (command.type !== 'watch' && (base != null && base !== r.fight.rev || command.expectedRevision != null && command.expectedRevision !== (r.fight.data.encounter.revision ?? 0))) return refuse('stale', 'This fight was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            if (r.fight.data.encounter.party) return partyCommand(tx, uid, r, clean(command));
            if (command.type === 'watch') return { ok: true, state: r.fight.data.encounter, records: records(r) };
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
            const p = await partyOf(tx, r);
            let step;
            try {
                if (p.others.length) {
                    // The whole party fights (party-fight.js): every member still alive, with their companions.
                    const entries = { [id]: entryOf(r) };
                    for (const o of p.others) { const e = entryOf(o); if (game.characterFor(e).hp > 0) entries[o.id] = e; }
                    let { state } = game.partyFight.partyBegin(entries, id, random, now());
                    // Foes who win the first initiative act at once.
                    state = game.partyFight.playServerTurns(state, (s, c) => { const keep = s.party, n = game.command(s, { ...c, expectedRevision: s.revision }, { rng: random }); n.party = keep; return n; });
                    state.party.at = now();
                    if (state.status === 'active') step = { state, entry: { ...entries[id], encounter: state, pendingEncounter: null } };
                    else {
                        // Over as soon as it began: everyone's result now.
                        const out = game.partyFight.partyResults(entries, state, null, id, 0, random);
                        for (const o of p.others) if (out[o.id]) putCharacter(tx, o, out[o.id]);
                        step = { state, entry: out[id] };
                    }
                }
                else step = game.fight.begin(entryOf(r), random);
            }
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
            const p = await partyOf(tx, r);
            const e = entryOf(r), sc = game.sceneFor(e);
            if (!sc) return refuse('failed-precondition', 'That map is not on the server', { records: records(r) });
            if (sc.interior) return refuse('failed-precondition', 'Moving inside a facility is played in the browser', { records: records(r) });
            let walk;
            try { walk = game.travel.walk(e, sc, route.map(p => ({ x: p.x, y: p.y })), travelOpts(opts), random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            if (!walk.walked.length) return refuse('failed-precondition', walk.say ?? 'You cannot go that way.', { records: records(r) });
            return { ok: true, walked: walk.walked, logs: walk.logs, stop: walk.stop, say: walk.say, records: settle(tx, uid, r, p, walk.entry) };
        });
    }
    async function campHere(uid, id, opts, base = null) {
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== r.character.rev) return refuse('stale', 'This character was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            const p = await partyOf(tx, r);
            const e = entryOf(r), sc = game.sceneFor(e);
            if (!sc) return refuse('failed-precondition', 'That map is not on the server', { records: records(r) });
            let rest;
            // A wait (v0.6.73) rides on the camp op: opts.wait names the choice (minutes, or 'morning').
            try { rest = opts?.wait != null ? game.travel.wait(e, sc, opts.wait === 'morning' ? 'morning' : Number(opts.wait), travelOpts(opts), random) : game.travel.camp(e, sc, travelOpts(opts), random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            if (rest.stop === 'blocked') return refuse('failed-precondition', rest.say, { records: records(r) });
            return { ok: true, logs: rest.logs, stop: rest.stop, say: rest.say, records: settle(tx, uid, r, p, rest.entry) };
        });
    }
    async function act(uid, id, name, args = {}, base = null) {
        if (typeof name !== 'string') return refuse('invalid-argument', 'Not an action');
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            if (base != null && base !== r.character.rev) return refuse('stale', 'This character was changed elsewhere; it has been reloaded from the server', { records: records(r) });
            const p = await partyOf(tx, r);
            let out;
            try { out = game.act(entryOf(r), name, clean(args) ?? {}, random); }
            catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
            const { entry: next, ...told } = out;
            return { ok: true, ...clean(told), records: settle(tx, uid, r, p, next) };
        });
    }
    // ── Parties of player characters (v0.6.63) ──
    const pick = (d, keys) => Object.fromEntries(keys.filter(k => d && k in d).map(k => [k, d[k]]));
    const clockOf = d => (d?.days ?? 0) * 1440 + (d?.minutes ?? 360);
    // The other members of a character's party, loaded with their records (a transaction reads before it writes).
    async function partyOf(tx, r) {
        const pid = r.character.data.partyId;
        if (!pid) return { pid: null, party: null, others: [] };
        const party = await tx.get(paths.party(pid)), others = [];
        for (const m of party?.members ?? []) if (m !== r.id) { const o = await load(tx, m); if (o) others.push(o); }
        return { pid, party, others };
    }
    // Another member's character record only: where it is and its clock. The fight and facility copies are the party's
    // and are written with the member who acted.
    function putCharacter(tx, o, data, extra = {}) {
        const parts = game.splitEntry({ ...data, id: o.id }, game.isPrivate);
        if (same(o.character.data, parts.character) && !Object.keys(extra).length) return;
        tx.set(paths.character(o.id), clean({ ownerUid: o.character.ownerUid, rev: o.character.rev + 1, data: parts.character, place: placeOf(parts.character), updatedAt: now(), ...extra }));
    }
    // After a member acts: the others go where it went and to its time; days that passed pay their own hirelings.
    function moveOthers(tx, p, before, next) {
        if (!p.others.length || same(pick(before, TOGETHER), pick(next, TOGETHER))) return;
        const shared = pick(next, TOGETHER);
        for (const o of p.others) {
            const e = entryOf(o), day = Math.floor(clockOf(e) / 1440);
            let moved = { ...e, ...shared };
            if (game.payDays) moved = game.payDays(moved, day, []);
            putCharacter(tx, o, moved);
        }
    }
    // Writes what a member did, and moves the rest of the party with it.
    function settle(tx, uid, r, p, next) {
        const records = writeEntry(tx, uid, r, game.withItemIds(next));
        moveOthers(tx, p, r.character.data, next);
        return records;
    }
    const summary = (id, d) => {
        const c = game.characterFor ? game.characterFor({ ...d, id }) : null;
        return { id, name: d.record?.base?.name || 'Unnamed survivor', species: d.record?.base?.species ?? null, hp: c?.hp ?? null, maxHp: c?.maxHp ?? null, scene: d.scene ?? null, position: d.position ?? null, partyId: d.partyId ?? null };
    };
    // party: { do: 'info' | 'invite' | 'accept' | 'decline' | 'leave', target?, from? }
    async function party(uid, id, args = {}) {
        const what = args?.do;
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            const me = r.character.data, p = await partyOf(tx, r);
            const mine = await tx.get(paths.invites(id));
            const fresh = (mine?.invites ?? []).filter(i => now() - (i.at ?? 0) < INVITE_HOURS * 3600e3);
            const free = d => !d.encounter && !d.pendingEncounter;
            const fightOf = async o => (await tx.get(paths.fight(game.ownerOf({ ...o.data, id: o.id }))))?.data ?? {};
            if (what === 'info') {
                const here = placeOf(me), near = here ? await tx.query('gwCharacters', 'place', here) : [];
                const members = new Set(p.party?.members ?? [id]);
                return { ok: true, rev: r.character.rev, fightRev: r.fight?.rev ?? 0, partyId: p.pid,
                    members: p.pid ? [summary(id, me), ...p.others.map(o => summary(o.id, o.character.data))] : [],
                    nearby: near.filter(d => !members.has(d.data?.id) && d.data?.id && d.data.id !== id && !d.data.wizardDraft).map(d => summary(d.data.id, d.data)),
                    invites: fresh.map(i => ({ from: i.from, name: i.name })) };
            }
            const fight = r.fight?.data ?? {};
            if (fight.encounter || fight.pendingEncounter) return refuse('failed-precondition', 'Finish the encounter first.');
            if (what === 'invite') {
                const target = String(args.target ?? '');
                if (!ID.test(target) || target === id) return refuse('invalid-argument', 'Invite whom?');
                const t = await load(tx, target);
                if (!t) return refuse('not-found', 'No such character');
                const tinv = await tx.get(paths.invites(target));
                if (placeOf(t.character.data) !== placeOf(me)) return refuse('failed-precondition', `${summary(target, t.character.data).name} is not here.`);
                if (t.character.data.partyId && t.character.data.partyId === me.partyId) return refuse('failed-precondition', 'Already in your party.');
                if (t.character.data.partyId) return refuse('failed-precondition', `${summary(target, t.character.data).name} is already in a party.`);
                if ((p.party?.members?.length ?? 1) >= PARTY_MAX) return refuse('failed-precondition', `A party is at most ${PARTY_MAX}.`);
                const list = (tinv?.invites ?? []).filter(i => i.from !== id && now() - (i.at ?? 0) < INVITE_HOURS * 3600e3);
                tx.set(paths.invites(target), { invites: [...list, { from: id, name: summary(id, me).name, at: now() }], updatedAt: now() });
                return { ok: true, invited: summary(target, t.character.data).name };
            }
            if (what === 'decline') {
                tx.set(paths.invites(id), { invites: fresh.filter(i => i.from !== String(args.from ?? '')), updatedAt: now() });
                return { ok: true };
            }
            if (what === 'accept') {
                const from = String(args.from ?? '');
                if (!fresh.some(i => i.from === from)) return refuse('failed-precondition', 'That invitation is no longer open.');
                if (me.partyId) return refuse('failed-precondition', 'Leave your party first.');
                const host = await load(tx, from);
                if (!host) return refuse('not-found', 'That character is gone.');
                const hostParty = await partyOf(tx, host);
                if (placeOf(host.character.data) !== placeOf(me)) return refuse('failed-precondition', `${summary(from, host.character.data).name} is no longer here.`);
                if (!free(await fightOf({ data: host.character.data, id: from }))) return refuse('failed-precondition', `${summary(from, host.character.data).name} is in an encounter.`);
                const members = [...(hostParty.party?.members ?? [from]).filter(m => m !== id), id];
                if (members.length > PARTY_MAX) return refuse('failed-precondition', `A party is at most ${PARTY_MAX}.`);
                const pid = hostParty.pid ?? `party-${from}-${now().toString(36)}`;
                // One clock for the party: everyone goes to the latest time among them (asynchronous play: nobody goes back).
                const everyone = [r, host, ...hostParty.others];
                const latest = everyone.reduce((a, o) => clockOf(o.character.data) > clockOf(a.character.data) ? o : a).character.data;
                for (const o of everyone) {
                    const e = entryOf(o), day = Math.floor(clockOf(e) / 1440);
                    let next = { ...e, partyId: pid, days: latest.days, minutes: latest.minutes };
                    if (game.payDays && clockOf(e) < clockOf(latest)) next = game.payDays(next, day, []);
                    putCharacter(tx, o, next);
                }
                tx.set(paths.party(pid), { members, updatedAt: now() });
                tx.set(paths.invites(id), { invites: fresh.filter(i => i.from !== from), updatedAt: now() });
                return { ok: true, partyId: pid, members: members.length };
            }
            if (what === 'leave') {
                if (!p.pid) return refuse('failed-precondition', 'You are not in a party.');
                const left = (p.party?.members ?? []).filter(m => m !== id);
                putCharacter(tx, r, (({ partyId, ...rest }) => rest)(entryOf(r)));
                if (left.length <= 1) { for (const o of p.others) putCharacter(tx, o, (({ partyId, ...rest }) => rest)(entryOf(o))); tx.delete(paths.party(p.pid)); }
                else tx.set(paths.party(p.pid), { members: left, updatedAt: now() });
                return { ok: true, disbanded: left.length <= 1 };
            }
            return refuse('invalid-argument', 'Unknown party command');
        });
    }
    // One command in a party's fight (party-fight.js). A player acts only on their own fighters' turns; on another
    // member's turn anyone may skip it once its time is up (at once if that member is away), and the character then
    // attacks its player's last target or holds. The foes, and members who are away, are played here straight after.
    async function partyCommand(tx, uid, r, sent) {
        const pf = game.partyFight, p = await partyOf(tx, r), kept = r.fight.data.encounter;
        const others = Object.fromEntries(p.others.map(o => [o.id, o]));
        if (sent.type === 'watch') return { ok: true, state: kept, waited: now() - (kept.party.at ?? 0), records: records(r) };
        const { hint, ...view } = sent, cmd = pf.fromView(view, r.id, kept);
        let state = structuredClone(kept);
        const party = () => state.party;
        const stepWith = c => { const keep = party(); state = game.command(state, { ...c, expectedRevision: state.revision }, { rng: random }); state.party = keep; };
        const actor = pf.activeActor(state), owner = pf.memberOf(state, actor);
        const before = { id: state.sequence?.activeId, round: state.round };
        try {
            // A player marked away (three missed turns) says they are back: their character is theirs to play again.
            if (cmd.type === 'back') { party().missed[r.id] = 0; party().away[r.id] = false; }
            else if (cmd.type === 'skip') {
                if (!actor || actor.side !== 'left' || owner === r.id) return refuse('failed-precondition', 'There is no one to skip.');
                const left = pf.TURN_SECONDS * 1000 - (now() - (party().at ?? 0));
                if (!party().away[owner] && left > 0) return refuse('failed-precondition', `${actor.name} has ${Math.ceil(left / 1000)} seconds left.`);
                if (!state.turn?.action) stepWith(pf.autoCommand(state, actor));
                if (state.status === 'active' && state.sequence?.activeId === actor.id) stepWith({ type: 'end' });
                party().missed[owner] = (party().missed[owner] ?? 0) + 1;
                if (party().missed[owner] >= pf.AWAY_AFTER) party().away[owner] = true;
            } else {
                if (actor?.side === 'left' && owner !== r.id) return refuse('failed-precondition', `It is ${actor.name}'s turn.`);
                if (actor && actor.side !== 'left') return refuse('failed-precondition', `It is ${actor.name}'s turn.`);
                if (typeof hint === 'string') party().targets[r.id] = pf.fromView(hint, r.id, kept);
                party().missed[r.id] = 0; party().away[r.id] = false;
                stepWith(cmd);
            }
            // The server plays the foes, and anyone away, until it is a present player's turn.
            state = pf.playServerTurns(state, (s, c) => { state = s; stepWith(c); return state; });
        } catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
        if (state.sequence?.activeId !== before.id || state.round !== before.round) party().at = now();
        // Everyone's result: wounds, companions, and at the end their share.
        const entries = { [r.id]: entryOf(r) };
        for (const id of kept.party.members) if (others[id]) entries[id] = entryOf(others[id]);
        let out;
        try { out = game.partyFight.partyResults(entries, state, kept, r.id, cmd.type === 'skip' || cmd.type === 'back' ? 0 : game.fightCost?.(cmd) ?? 0, random); }
        catch (err) { return refuse('failed-precondition', err.message, { records: records(r) }); }
        for (const [id, e] of Object.entries(out)) if (id !== r.id) putCharacter(tx, others[id], e);
        return { ok: true, status: state.status, state: clean(state), records: writeEntry(tx, uid, r, game.withItemIds(out[r.id])) };
    }
    async function remove(uid, id) {
        return store.run(async tx => {
            const r = await mayUse(tx, uid, id);
            if (r.ok === false) return r;
            const player = await tx.get(paths.player(uid)), pid = r.character.data.partyId, party = pid ? await tx.get(paths.party(pid)) : null;
            const others = [];
            for (const m of (party?.members ?? []).filter(m => m !== id)) { const o = await load(tx, m); if (o) others.push(o); }
            // A party member leaves its party; the party's fight and facility copies stay with the others.
            if (pid) {
                const left = (party?.members ?? []).filter(m => m !== id);
                if (left.length <= 1) { for (const o of others) putCharacter(tx, o, (({ partyId, ...rest }) => rest)(entryOf(o))); tx.delete(paths.party(pid)); if (r.fight) tx.delete(paths.fight(r.owner)); for (const s of Object.keys(r.instances)) tx.delete(paths.instance(r.owner, s)); }
                else tx.set(paths.party(pid), { members: left, updatedAt: now() });
            }
            else { for (const s of Object.keys(r.instances)) tx.delete(paths.instance(r.owner, s)); if (r.fight) tx.delete(paths.fight(r.owner)); }
            tx.delete(paths.invites(id));
            tx.delete(paths.character(id));
            tx.set(paths.player(uid), { characters: (player?.characters ?? []).filter(x => x !== id), updatedAt: now() });
            return { ok: true };
        });
    }
    // One entry point for the callable function.
    // A party's fight is shown to each player with their own character as 'player' (party-fight.js viewFor).
    const viewRecords = (recs, id) => { const enc = recs?.fight?.data?.encounter; return enc?.party && game.partyFight ? { ...recs, fight: { ...recs.fight, data: { ...recs.fight.data, encounter: game.partyFight.viewFor(enc, id) } } } : recs; };
    async function command(uid, data = {}) {
        const res = await run(uid, data), id = String(data.id ?? '');
        if (res?.records) res.records = viewRecords(res.records, id);
        if (res?.state?.party && game.partyFight) res.state = game.partyFight.viewFor(res.state, id);
        if (res?.characters) res.characters = res.characters.map(c => ({ ...c, records: viewRecords(c.records, c.id) }));
        return res;
    }
    async function run(uid, data) {
        if (!uid) return refuse('unauthenticated', 'Sign in first');
        if (game.ready) await game.ready;
        switch (data.op) {
            case 'mine': return mine(uid);
            case 'upload': return upload(uid, data.entry);
            case 'push': return push(uid, String(data.id ?? ''), data.records ?? {});
            case 'trade': return trade(uid, String(data.id ?? ''), data.action, data.args, data.base ?? null);
            case 'party': return party(uid, String(data.id ?? ''), data.args ?? {});
            case 'act': return act(uid, String(data.id ?? ''), data.name, data.args, data.base ?? null);
            case 'travel': return travel(uid, String(data.id ?? ''), data.route, data.opts, data.base ?? null);
            case 'camp': return campHere(uid, String(data.id ?? ''), data.opts, data.base ?? null);
            case 'begin': return begin(uid, String(data.id ?? ''), data.base ?? null);
            case 'fight': return fight(uid, String(data.id ?? ''), data.command, data.base ?? null);
            case 'remove': return remove(uid, String(data.id ?? ''));
            default: return refuse('invalid-argument', 'Unknown command');
        }
    }
    return { command, mine, upload, push, trade, act, party, travel, camp: campHere, begin, fight, remove };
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
