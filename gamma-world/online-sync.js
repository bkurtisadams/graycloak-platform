// Online play: keeps a character's records in step with the server (gamma-world/functions/gw-service.mjs). No Firebase
// in here: `call` sends one command and returns the answer (the gwCommand callable in the browser, the service itself
// in tests). The browser keeps its own copy and works as before; signed out, a character plays offline.
//
// A character is linked once it is uploaded. For each linked character this remembers, per record, the server's
// revision and the data as last agreed (graycloak.gw.v2.online). What differs locally since then is pending, and is
// pushed with the revision it was based on; a refusal as stale brings the server's records back and they win.
// Trading, resting and fight commands go to the server, which runs the rules on its own copy and sends back the result.
import { readCampaign, localRecords, applyRecords } from './campaign.js';

export const LINK_KEY = 'graycloak.gw.v2.online';
const hash = v => JSON.stringify(v ?? null);

export function createSync({ call, storage = localStorage }) {
    const links = () => { try { return JSON.parse(storage.getItem(LINK_KEY) || '{}'); } catch { return {}; } };
    const saveLinks = l => storage.setItem(LINK_KEY, JSON.stringify(l));
    const synced = r => ({ character: { rev: r.character.rev, hash: hash(r.character.data) }, fight: r.fight ? { rev: r.fight.rev, hash: hash(r.fight.data) } : null,
        instances: Object.fromEntries(Object.entries(r.instances ?? {}).map(([s, d]) => [s, { rev: d.rev, hash: hash(d.data) }])), world: { rev: r.world?.rev ?? 0, hash: hash(r.world?.data ?? { scenes: {} }) } });
    function agree(id, uid, records) { applyRecords(id, records, storage); const l = links(); l[id] = { uid, synced: synced(records) }; saveLinks(l); }

    const isLinked = (id, uid = null) => { const l = links()[id]; return !!l && (uid == null || l.uid === uid); };
    const linkedFor = uid => Object.entries(links()).filter(([, l]) => l.uid === uid).map(([id]) => id);
    // What changed locally since the last agreement, in the push shape, or null.
    function pending(id) {
        const link = links()[id], local = localRecords(id, storage);
        if (!link || !local) return null;
        const s = link.synced, out = {};
        if (hash(local.character) !== s.character.hash) out.character = { base: s.character.rev, data: local.character };
        if (hash(local.fight) !== (s.fight?.hash ?? hash(null))) out.fight = { base: s.fight?.rev ?? 0, data: local.fight };
        for (const sc of new Set([...Object.keys(local.instances), ...Object.keys(s.instances)]))
            if (hash(local.instances[sc]) !== (s.instances[sc]?.hash ?? hash(null))) (out.instances ??= {})[sc] = { base: s.instances[sc]?.rev ?? 0, data: local.instances[sc] ?? null };
        if (hash(local.world) !== s.world.hash) out.world = { base: s.world.rev, data: local.world };
        return Object.keys(out).length ? out : null;
    }

    async function upload(id, uid) {
        const entry = readCampaign(storage).characters[id];
        if (!entry) return { ok: false, code: 'not-found', error: 'No such character' };
        const res = await call({ op: 'upload', entry });
        if (res.ok) agree(id, uid, res.records);
        return res;
    }
    let chain = Promise.resolve();
    const serial = fn => (chain = chain.then(fn, fn));
    // Sends what is pending. { ok, sent } or the refusal; a stale refusal has already reloaded the server's records.
    const push = id => serial(async () => {
        const sent = pending(id), link = links()[id];
        if (!sent) return { ok: true, sent: false };
        const res = await call({ op: 'push', id, records: sent });
        if (res.ok) {
            const l = links(), s = l[id].synced, local = localRecords(id, storage);
            if (sent.character) s.character = { rev: res.revs.character, hash: hash(local.character) };
            if (sent.fight) s.fight = res.revs.fight ? { rev: res.revs.fight, hash: hash(local.fight) } : null;
            for (const sc of Object.keys(sent.instances ?? {})) { if (res.revs.instances[sc]) s.instances[sc] = { rev: res.revs.instances[sc], hash: hash(local.instances[sc]) }; else delete s.instances[sc]; }
            if (sent.world) s.world = { rev: res.revs.world, hash: hash(local.world) };
            saveLinks(l);
            return { ok: true, sent: true };
        }
        if (res.code === 'stale' && res.records) agree(id, link.uid, res.records);
        // A character kept on the server is played only there (v0.6.61): what this browser changed is put back.
        if (res.code === 'locked' && res.records) { agree(id, link.uid, res.records); return { ok: true, sent: false, discarded: true }; }
        return res;
    });
    // The server's copy replaces the local one (on sign-in, after anything pending was sent).
    const pull = (id, uid) => serial(async () => {
        const res = await call({ op: 'mine' });
        if (!res.ok) return res;
        const mine = res.characters.find(c => c.id === id);
        if (!mine) return { ok: false, code: 'not-found', error: 'That character is not on the server' };
        agree(id, uid, mine.records);
        return { ok: true };
    });
    // Trading and resting: anything pending goes first, then the server runs the trade on its copy.
    async function trade(id, action, args = {}) {
        const sent = await push(id);
        if (!sent.ok) return sent;
        return serial(async () => {
            const link = links()[id], res = await call({ op: 'trade', id, action, args, base: link.synced.character.rev });
            if (res.ok) agree(id, link.uid, res.records);
            else if (res.code === 'stale' && res.records) agree(id, link.uid, res.records);
            return res;
        });
    }
    // A fight command: anything pending goes first (a fight just begun here), then the server plays the command with its
    // own dice and sends back the records. A stale refusal brings the server's fight back.
    async function fight(id, command) {
        const sent = await push(id);
        if (!sent.ok) return sent;
        return serial(async () => {
            const link = links()[id], res = await call({ op: 'fight', id, command, base: link.synced.fight?.rev ?? 0 });
            if ((res.ok || res.code === 'stale' || res.code === 'failed-precondition') && res.records) agree(id, link.uid, res.records);
            return res;
        });
    }
    // Travel and camping: anything pending goes first, then the server walks the route (or rests) on its copy.
    const onServer = (id, data) => (async () => {
        const sent = await push(id);
        if (!sent.ok) return sent;
        return serial(async () => {
            const link = links()[id], res = await call({ ...data, id, base: link.synced.character.rev });
            if ((res.ok || res.code === 'stale' || res.code === 'failed-precondition') && res.records) agree(id, link.uid, res.records);
            return res;
        });
    })();
    const travel = (id, route, opts) => onServer(id, { op: 'travel', route, opts });
    const act = (id, name, args = {}) => onServer(id, { op: 'act', name, args });
    const camp = (id, opts) => onServer(id, { op: 'camp', opts });
    // Parties (v0.6.63): what the server says about the party, nearby players and invitations; invite, accept, decline,
    // leave. Joining or leaving changes this character's records on the server, so its copy is then taken again.
    const party = (id, args) => serial(() => call({ op: 'party', id, args }));
    // Has the server's copy moved on from this browser's (another member moved the party, or began a fight)?
    const behind = (id, info) => { const s = links()[id]?.synced; return !!s && (info.rev !== s.character.rev || (info.fightRev ?? 0) !== (s.fight?.rev ?? 0)); };
    // A fight begins on the server from the encounter waiting for the character (anything pending goes first).
    async function fightBegin(id) {
        const sent = await push(id);
        if (!sent.ok) return sent;
        return serial(async () => {
            const link = links()[id], res = await call({ op: 'begin', id, base: link.synced.fight?.rev ?? 0 });
            if ((res.ok || res.code === 'stale') && res.records) agree(id, link.uid, res.records);
            return res;
        });
    }
    // On signing in: every linked character of this account sends what is pending, then takes the server's copy.
    async function signedIn(uid) {
        const out = {};
        for (const id of linkedFor(uid)) { const p = await push(id); out[id] = p.ok ? await pull(id, uid) : p; }
        return out;
    }
    const unlink = id => { const l = links(); delete l[id]; saveLinks(l); };
    // The account's characters on the server (some may not be in this browser yet).
    const list = () => serial(() => call({ op: 'mine' }));
    // A character leaves the server; this browser's copy is the caller's to delete.
    const remove = id => serial(async () => { const res = await call({ op: 'remove', id }); if (res.ok) unlink(id); return res; });
    return { isLinked, linkedFor, pending, upload, push, pull, trade, travel, camp, act, party, behind, fight, fightBegin, signedIn, unlink, list, remove };
}
