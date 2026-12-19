// Gamma World two-player test (v0.6.89). Two browsers, two accounts, one server: the real play screen on each side and
// the real server code (functions/gw-service.mjs) between them.
//
//   node gamma-world\tools\two-players.mjs              run it (from C:\graycloak-platform)
//   node gamma-world\tools\two-players.mjs --seed 7     another seed: other rolls, other fights
//   node gamma-world\tools\two-players.mjs --headed     watch both windows
//   node gamma-world\tools\two-players.mjs --calls      print every command the server is sent
//
// Nothing here touches Firebase or the live project, and no emulator needs to run. This script is the server: it runs
// gw-service.mjs over its in-memory store (the one the server tests use), with its own clock and seeded dice. In the
// two browsers the three Firebase SDK files are replaced by small stand-ins: sign-in keeps accounts in this script, and
// the gwCommand callable posts to it. Everything else is the game as shipped. What this does not cover: Firebase
// sign-in itself, the deployed function wrapper (functions/index.js) and Firestore.
//
// Results go to gamma-world\tools\two-players-out\: report.md and screenshots of both screens.

import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { here, root, arg, flag, loadChromium, launch, serve, seedPage, seeded, report } from './harness.mjs';

const out = path.join(here, 'two-players-out');
const seed = Number(arg('seed') ?? 1981) >>> 0;
const load = rel => import(pathToFileURL(path.join(root, rel)).href);

// ── The server ──
const { createGammaService, memoryStore, paths } = await load('gamma-world/functions/gw-service.mjs');
const { game } = await load('gamma-world/functions/game.mjs');
await game.ready;
let clockAhead = 0;
const store = memoryStore(), accounts = new Map(), calls = [];
const service = createGammaService({ store, game, now: () => Date.now() + clockAhead, random: seeded(seed ^ 0x5eed) });
const body = req => new Promise((ok, no) => { let s = ''; req.on('data', d => s += d); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { no(e); } }); });
const json = (res, data) => { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(data)); return true; };
async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__gw/call') {
        const { uid, data } = await body(req);
        if (!uid || ![...accounts.values()].some(a => a.uid === uid)) return json(res, { error: { status: 'UNAUTHENTICATED', message: 'Sign in first' } });
        const answer = await service.command(uid, data ?? {});
        calls.push({ uid, op: data?.op, type: data?.command?.type ?? data?.args?.do ?? data?.name ?? '', ok: answer?.ok, code: answer?.code, error: answer?.error, rev: answer?.state?.revision, round: answer?.state?.round, active: answer?.state?.sequence?.activeId });
        if (flag('calls') && data?.command?.type !== 'watch' && data?.args?.do !== 'info') console.log('   call', JSON.stringify(calls.at(-1)), Object.keys(answer ?? {}).join(','), answer?.stop ?? '', answer?.kind ?? '', JSON.stringify(answer?.records?.character?.data?.pendingEncounter ?? null).slice(0, 200));
        return json(res, { result: answer });
    }
    if (url.pathname === '/__gw/auth') {
        const { op, email, password, name } = await body(req), had = accounts.get(email);
        if (op === 'create') { if (had) return json(res, { code: 'auth/email-already-in-use' }); const a = { uid: `u-${accounts.size + 1}`, email, password, displayName: name || null }; accounts.set(email, a); return json(res, { user: { uid: a.uid, email, displayName: a.displayName } }); }
        if (op === 'name') { if (had) had.displayName = name; return json(res, { user: had && { uid: had.uid, email, displayName: had.displayName } }); }
        if (!had || had.password !== password) return json(res, { code: 'auth/invalid-credential' });
        return json(res, { user: { uid: had.uid, email, displayName: had.displayName } });
    }
    return false;
}

// ── The Firebase SDK stand-ins the two browsers load in place of the CDN files ──
const SDK = {
    'firebase-app.js': `const apps = []; export const getApps = () => apps; export function initializeApp(config, name = '[DEFAULT]') { const a = { name, options: config }; apps.push(a); return a; }`,
    'firebase-auth.js': `
        const KEY = '__gwtest.user', watchers = new Set();
        const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
        const auth = { get currentUser() { return read(); } };
        const set = u => { if (u) localStorage.setItem(KEY, JSON.stringify(u)); else localStorage.removeItem(KEY); for (const w of watchers) w(u); return { user: u }; };
        const ask = async data => { const r = await (await fetch('/__gw/auth', { method: 'POST', body: JSON.stringify(data) })).json(); if (r.code) throw Object.assign(Error(r.code), { code: r.code }); return r.user; };
        export const getAuth = () => auth;
        export const connectAuthEmulator = () => {};
        export function onAuthStateChanged(a, fn) { watchers.add(fn); queueMicrotask(() => fn(read())); return () => watchers.delete(fn); }
        export class GoogleAuthProvider {}
        export const signInWithPopup = async () => { throw Object.assign(Error('popup'), { code: 'auth/operation-not-allowed' }); };
        export const signInWithEmailAndPassword = async (a, email, password) => set(await ask({ op: 'signin', email, password }));
        export const createUserWithEmailAndPassword = async (a, email, password) => set(await ask({ op: 'create', email, password }));
        export const updateProfile = async (user, { displayName }) => { set(await ask({ op: 'name', email: user.email, name: displayName })); };
        export const sendPasswordResetEmail = async () => {};
        export const signOut = async () => { set(null); };`,
    'firebase-functions.js': `
        export const getFunctions = () => ({});
        export const connectFunctionsEmulator = () => {};
        export const httpsCallable = () => async data => {
            let uid = null; try { uid = JSON.parse(localStorage.getItem('__gwtest.user'))?.uid ?? null; } catch {}
            const r = await (await fetch('/__gw/call', { method: 'POST', body: JSON.stringify({ uid, data }) })).json();
            if (r.error) throw Object.assign(Error(r.error.message), { code: 'functions/' + r.error.status.toLowerCase() });
            return { data: r.result };
        };`,
};

// ── Two players ──
const chromium = await loadChromium();
const rep = await report(`Gamma World two-player test · seed ${seed}`, out);
const { check, note } = rep;
const server = await serve(handle);
const base = `http://127.0.0.1:${server.address().port}/gamma-world/`;
const browser = await launch(chromium, flag('headed'));
const pause = ms => new Promise(ok => setTimeout(ok, ms));

async function player(name, n) {
    const context = await browser.newContext({ viewport: { width: 1500, height: 950 } });
    await context.route(/gstatic\.com\/firebasejs\/[^/]+\/(firebase-[a-z]+\.js)/, r => { const f = r.request().url().split('/').pop(); return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: SDK[f] ?? '' }); });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    rep.watch(page, base, name);
    await seedPage(page, seed + n);
    const $ = (sel, o) => page.locator(sel, o);
    const p = {
        name, page, $, email: `${name.toLowerCase()}@example.test`, id: null, who: null,
        snap: label => rep.snap(page, `${name.toLowerCase()}-${label}`),
        text: sel => $(sel).innerText().then(t => t.replace(/\s+/g, ' ').trim()).catch(() => ''),
        visible: async sel => (await $(sel).count()) > 0 && await $(sel).first().isVisible(),
        inCombat: () => page.evaluate(() => document.body.classList.contains('in-combat')),
        feedHas: async re => re.test(await $('#messages').innerText().catch(() => '')),
        // The character as this browser holds it.
        local: () => page.evaluate(async id => { const { readCampaign } = await import('./campaign.js'); const d = readCampaign(), e = d.characters[id ?? d.active ?? Object.keys(d.characters)[0]]; return e ? { id: e.id, name: e.record?.base?.name, scene: e.scene, position: e.position, days: e.days ?? 0, minutes: e.minutes ?? 0, partyId: e.partyId ?? null, pending: !!e.pendingEncounter, encounter: e.encounter ? { status: e.encounter.status, round: e.encounter.round, acting: e.encounter.sequence?.activeId ?? null, revision: e.encounter.revision } : null, domars: e.domars } : null; }, p.id),
        async wait(what, fn, ms = 15000) { for (const until = Date.now() + ms; Date.now() < until; await pause(250)) { const v = await fn().catch(() => null); if (v) return v; } return null; },
    };
    return p;
}
// Walk to a site on the current map: select it, then Go. Returns 'arrived', 'combat' or 'stopped'.
async function walkToSite(p, name, limitMs = 90000) {
    const cell = p.$(`#board .cell[title="${name}"]`).first();
    // After a way between maps the new map is drawn a moment after the server answers.
    if (!await p.wait('map', async () => await cell.count() > 0 && !await p.inCombat(), 10000)) throw Error(`No site called ${name} on this map`);
    await cell.dispatchEvent('click'); await pause(250);
    await p.$('#targetGo').click();
    await pause(500);
    for (const until = Date.now() + limitMs; Date.now() < until; await pause(300)) {
        if (await p.inCombat()) return 'combat';
        if (await p.visible('#stop')) continue;
        const l = await p.local();
        if (l.pending || l.encounter) return 'combat';
        if ((await p.text('#guidance')).includes(`Arrived at ${name}`) || (await p.text('#site')).includes(name)) return 'arrived';
        if (!/Walking|On the way|…/.test(await p.text('#guidance'))) return `stopped: ${(await p.text('#guidance')).slice(0, 120)}`;
    }
    return 'stopped: out of time';
}
// Step with the movement keys toward a square of a square-grid map. Returns 'arrived', 'combat' or 'blocked'.
const KEY = { '1,0': 'd', '-1,0': 'a', '0,-1': 'w', '0,1': 's', '1,-1': 'e', '-1,-1': 'q', '1,1': 'c', '-1,1': 'z' };
async function walkKeys(p, to, limit = 80) {
    await p.page.keyboard.press('Escape');
    const settle = async () => { for (let i = 0; i < 40; i++) { await pause(150); if (!await p.page.evaluate(() => document.body.classList.contains('busy')).catch(() => false)) break; } return p.local(); };
    for (let i = 0; i < limit; i++) {
        const g = await p.local();
        if (g.pending || g.encounter || await p.inCombat()) return 'combat';
        const { x, y } = g.position, dx = Math.sign(to.x - x), dy = Math.sign(to.y - y);
        if (!dx && !dy) return 'arrived';
        let moved = false;
        for (const [a, b] of [[dx, dy], [dx, 0], [0, dy], [dx, dy || 1], [dx, dy || -1], [dx || 1, dy], [dx || -1, dy]]) {
            if (!a && !b || !KEY[`${a},${b}`]) continue;
            await p.page.keyboard.press(KEY[`${a},${b}`]); await pause(500);
            const n = await p.local();
            if (n.pending || n.encounter) return 'combat';
            if (n.position.x !== x || n.position.y !== y) { moved = true; break; }
        }
        if (!moved) return `blocked at ${x},${y}`;
    }
    return 'blocked: too many steps';
}
// The party's fight as the server holds it.
const fightDoc = () => { for (const [k, v] of store.docs) if (k.startsWith('gwFights/') && v?.data?.encounter) return v.data.encounter; return null; };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Whose turn it is in the party's fight: a player, or 'foes' (anything the server plays).
const owner = f => { const a = f?.actors.find(x => x.id === f.sequence?.activeId); return !a || a.side !== 'left' ? 'foes' : both.find(p => p.id === (a.memberId ?? (a.id === 'player' ? f.party.begin : null))) ?? 'foes'; };
const other = p => p === ash ? bo : ash;
const rev = () => fightDoc()?.revision ?? -1;
const moved = async (from, ms = 8000) => { for (const until = Date.now() + ms; Date.now() < until; await pause(200)) if (rev() !== from) return true; return false; };
// A player's screen learns of the turn from the server every 2 seconds: wait until it shows their turn before pressing keys
// (keys pressed earlier only plan the next turn).
const myTurn = (p, from = rev()) => p.wait('own turn', async () => rev() !== from ? 'gone' : (await p.text('#turnChip')).includes(`${p.who} · Acting`) || /Back away/.test(await p.text('#combatBar')), 8000).then(v => v === 'gone' ? null : v);
// One turn played the way a player would: target the nearest standing foe, attack (auto), step next to it, Space.
async function act(p) {
    const board = await p.page.evaluate(() => {
        const cells = [...document.querySelectorAll('#board .cell[data-actor]')], at = c => ({ x: +c.dataset.x, y: +c.dataset.y }), me = cells.find(c => c.dataset.actor === 'player');
        return me ? { me: at(me), foes: cells.filter(c => c.dataset.target && !c.querySelector('.token.dead')).map(c => ({ id: c.dataset.target, ...at(c) })) } : null;
    });
    if (!board?.foes.length) { await p.page.keyboard.press('Space'); return; }
    const d = f => Math.max(Math.abs(f.x - board.me.x), Math.abs(f.y - board.me.y)), foe = board.foes.sort((a, b) => d(a) - d(b))[0];
    await p.$(`#board .cell[data-actor="${foe.id}"]`).dispatchEvent('click'); await pause(150);
    await p.page.keyboard.press('1'); await pause(300);
    for (let step = 0; step < 6; step++) {
        const me = await p.page.evaluate(() => { const c = document.querySelector('#board .cell[data-actor="player"]'); return c && { x: +c.dataset.x, y: +c.dataset.y }; });
        if (!me || Math.max(Math.abs(foe.x - me.x), Math.abs(foe.y - me.y)) <= 1) break;
        const was = rev();
        await p.page.keyboard.press(KEY[`${Math.sign(foe.x - me.x)},${Math.sign(foe.y - me.y)}`]);
        if (!await moved(was, 2500)) break;
        await pause(200);
    }
    await p.page.keyboard.press('Space');
}
// Both play their turns until the fight is over; then both see the result and leave it.
async function finish(label) {
    let stall = 0;
    for (let turn = 0; turn < 120; turn++) {
        const f = fightDoc();
        if (!f || f.status !== 'active') break;
        const p = owner(f), was = rev();
        if (p === 'foes') { if (++stall > 40) { check(`${label}: nobody waits on a fighter the server should play`, false, `still ${f.actors.find(a => a.id === f.sequence?.activeId)?.name}'s turn (round ${f.round})`); await each(x => x.snap('stalled')); return false; } await pause(250); continue; }
        stall = 0;
        if (!await myTurn(p)) {
            // An action planned during someone else's turn is carried out by itself: then the turn has already gone by.
            if (rev() !== was) continue;
            check(`${label}: ${p.name}'s screen shows it is ${p.who}'s turn`, false, (await p.text('#turnChip')).slice(0, 160)); await p.snap('no-turn'); return false;
        }
        if (/Back away/.test(await p.text('#combatBar'))) { await p.page.keyboard.press('1'); await moved(was); continue; }
        await act(p);
        if (!await moved(was, 10000)) { check(`${label}: ${p.name}'s turn goes through`, false, (await p.text('#guidance')).slice(0, 200)); await p.snap('turn-stuck'); return false; }
    }
    const end = fightDoc();
    check(`${label} ends on the server`, !end || end.status !== 'active', end ? `round ${end.round}` : '');
    const seen = [];
    for (const p of both) {
        const banner = !!await p.wait('result', async () => await p.$('.result-banner h2').count() > 0, 12000);
        seen.push(banner ? await p.text('.result-banner h2') : null);
        check(`${label}: ${p.name}'s screen shows the result`, banner, banner ? await p.text('.result-banner') : (await p.text('#guidance')).slice(0, 160));
        await p.snap('result');
        if (banner) { await p.$('.result-banner button').click(); await p.wait('left', async () => !await p.inCombat()); }
    }
    const a = kept(ash.id), b = kept(bo.id);
    check(`${label}: afterwards both are free of it, in the same place, on the same clock`, !a.encounter && !b.encounter && !a.pendingEncounter && !b.pendingEncounter && a.scene === b.scene && a.days === b.days && a.minutes === b.minutes, `${a.scene} day ${a.days ?? 0} minute ${a.minutes} / ${b.scene} day ${b.days ?? 0} minute ${b.minutes}`);
    note(`${label}: result`, both.map((p, i) => { const e = kept(p.id), c = game.characterFor(e); return `${p.who}: ${seen[i] ?? 'no banner'}, ${c.hp}/${c.maxHp} HP, ${c.experience ?? 0} XP`; }).join(' · '));
    return true;
}
// Walk the party to a site; a fight met on the way is played out by both. True when there.
async function arrive(p, name) {
    for (let leg = 0; leg < 5; leg++) {
        const r = await walkToSite(p, name);
        if (r === 'arrived') return true;
        if (/^stopped/.test(r) && !fightDoc() && leg < 4) { note(`Walking to ${name} was interrupted`, r); await pause(500); continue; }
        if (r !== 'combat') { note(`Walking to ${name}`, r); return false; }
        await each(x => x.wait('fight', () => x.inCombat(), 25000));
        note(`An encounter on the way to ${name}`, (fightDoc()?.actors ?? []).filter(a => a.side === 'right').map(a => a.name).join(', '));
        if (!await finish(`The fight on the way to ${name}`)) return false;
        if (game.characterFor(kept(p.id)).hp <= 0) return false;
    }
    return false;
}
// The character as the server holds it.
const kept = id => store.docs.get(paths.character(id))?.data ?? null;

const ash = await player('Ash', 1), bo = await player('Bo', 2), both = [ash, bo];
const each = fn => Promise.all(both.map(fn));

const steps = [
    ['Two accounts, two characters, both kept on the server', async () => {
        await each(async p => {
            await p.page.goto(`${base}create.html`);
            for (let i = 0; i < 8 && p.page.url().includes('create'); i++) {
                const t = await p.$('#wizardTitle').innerText();
                if (/Roll/.test(t)) await p.$('#wizardRoll').click();
                if (/Name/.test(t)) await p.$('#randomName').click();
                await p.$('#wizardNext').click(); await pause(400);
            }
            await p.page.waitForURL(/play\.html/, { timeout: 8000 });
            await pause(1200);
            p.who = (await p.text('#name')) || p.name;
            p.id = (await p.local()).id;
            // Character Select: make an account in the sign-in window, then put the character on the server.
            await p.page.goto(`${base}index.html`);
            await p.$('#signIn').click();
            await p.$('#signInSwitch').click();
            await p.$('#signInName').fill(p.name);
            await p.$('#signInEmail').fill(p.email);
            await p.$('#signInPassword').fill('secret-pass');
            await p.$('#signInSubmit').click();
            await p.wait('signed in', async () => (await p.text('#playerName')) === p.name);
            p.page.once('dialog', d => d.accept());   // v0.6.93: joining the server starts the character fresh, after a confirmation
            await p.$('#goOnline').click();
            await p.wait('uploaded', async () => /kept on the server/.test(await p.text('#onlineLine')));
        });
        for (const p of both) {
            check(`${p.name} signs up in the sign-in window`, (await p.text('#playerName')) === p.name, await p.text('#realmLine'));
            check(`${p.name}'s ${p.who} is kept on the server`, !!kept(p.id), await p.text('#onlineLine'));
        }
        check('the two characters have different names', ash.who !== bo.who, `${ash.who} / ${bo.who}`);
        await ash.snap('character-select');
    }],
    ['Into the world and into a party', async () => {
        await each(async p => {
            await p.$('#enterWorld').click();
            await p.page.waitForURL(/play\.html/);
            await p.wait('ready', async () => /\S/.test(await p.text('#name')) && await p.$('#interact').isVisible());
            await pause(1000);
        });
        check('both stand at the trading post', kept(ash.id).scene === kept(bo.id).scene && JSON.stringify(kept(ash.id).position) === JSON.stringify(kept(bo.id).position), `${kept(ash.id).scene} ${JSON.stringify(kept(ash.id).position)}`);
        await ash.$('#partyTab').click();
        const row = ash.$('#partyPane .party-member', { hasText: bo.who });
        check(`${ash.name}'s Party tab lists ${bo.who} under Here with you`, !!await ash.wait('nearby', async () => await row.count() > 0), (await ash.text('#partyPane')).slice(0, 200));
        await row.locator('button', { hasText: 'Invite' }).click();
        await bo.$('#partyTab').click();
        const invite = bo.$('#partyPane .party-member', { hasText: ash.who });
        check(`${bo.name} sees the invitation`, !!await bo.wait('invite', async () => await invite.locator('button', { hasText: 'Accept' }).count() > 0), (await bo.text('#partyPane')).slice(0, 200));
        await invite.locator('button', { hasText: 'Accept' }).click();
        await bo.wait('joined', async () => !!kept(bo.id).partyId);
        check('the server has them in one party', !!kept(ash.id).partyId && kept(ash.id).partyId === kept(bo.id).partyId, String(kept(ash.id).partyId));
        check('the party is on one clock', kept(ash.id).days === kept(bo.id).days && kept(ash.id).minutes === kept(bo.id).minutes, `day ${kept(ash.id).days ?? 0}, minute ${kept(ash.id).minutes ?? 0}`);
        await ash.$('#chatTab').click(); await ash.$('#partyTab').click();
        check(`${ash.name}'s Party tab shows the party`, !!await ash.wait('members', async () => /Your party travels together/.test(await ash.text('#partyPane'))), (await ash.text('#partyPane')).slice(0, 160));
        check(`${bo.name}'s Party tab shows the party`, !!await bo.wait('members', async () => /Your party travels together/.test(await bo.text('#partyPane'))), (await bo.text('#partyPane')).slice(0, 160));
        await each(p => p.snap('party'));
    }],
    ['One player walks, both arrive', async () => {
        await ash.$('#chatTab').click();
        const before = kept(bo.id).position;
        check(`${ash.name} walks the party to the Valley gate`, await arrive(ash, 'Valley gate'));
        const a = kept(ash.id), b = kept(bo.id);
        check('on the server both are there', a.scene === b.scene && same(a.position, b.position) && !same(b.position, before), `${JSON.stringify(a.position)} / ${JSON.stringify(b.position)}`);
        check('at the same time', a.days === b.days && a.minutes === b.minutes, `day ${a.days ?? 0}, minute ${a.minutes}`);
        check(`${bo.name}'s screen follows without ${bo.name} touching anything`, !!await bo.wait('followed', async () => same((await bo.local()).position, a.position), 25000), JSON.stringify((await bo.local()).position));
        await each(p => p.snap('at-the-gate'));
        // The other one leads now: any member moves the party.
        await bo.page.keyboard.press('Escape'); await bo.$('#interact').click();
        await bo.wait('outside', async () => kept(bo.id).scene === 'eden-region');
        check(`${bo.name} takes the way out and the server moves both to the region`, kept(ash.id).scene === 'eden-region' && kept(bo.id).scene === 'eden-region', `${kept(ash.id).scene} / ${kept(bo.id).scene}`);
        check(`${ash.name}'s screen follows`, !!await ash.wait('follows', async () => (await ash.local()).scene === 'eden-region', 25000), (await ash.local()).scene);
        check(`${bo.name} walks the party to the Forest clearing`, await arrive(bo, 'Forest clearing'));
        check(`${ash.name}'s screen follows there too`, !!await ash.wait('followed', async () => same((await ash.local()).position, kept(bo.id).position), 25000));
    }],
    ['A shared fight: turns, the 30-second timer, away and back', async () => {
        await ash.page.keyboard.press('Escape'); await ash.$('#interact').click();
        check(`${ash.name} investigates the clearing and the fight opens on ${ash.name}'s screen`, !!await ash.wait('fight', () => ash.inCombat(), 15000), (await ash.text('#guidance')).slice(0, 160));
        check(`and on ${bo.name}'s, without ${bo.name} touching anything`, !!await bo.wait('fight', () => bo.inCombat(), 25000));
        const f0 = fightDoc();
        check('the server holds one fight with both characters in it', !!f0 && f0.party?.members.length === 2 && f0.actors.filter(a => a.side === 'left').length >= 2, f0 ? f0.actors.map(a => `${a.name} (${a.side})`).join(', ') : 'no fight');
        if (!f0) return;
        const frames = await ash.text('#partyFrames');
        check(`${ash.name}'s PARTY cards show ${bo.who}`, frames.includes(bo.who), frames.slice(0, 120));
        await each(p => p.snap('meeting'));
        // The meeting is decided by the player whose turn it is.
        if (/Back away/.test(await ash.text('#combatBar')) || /Back away/.test(await bo.text('#combatBar'))) {
            const chooser = owner(fightDoc()), watcher = other(chooser), was = rev();
            await watcher.page.keyboard.press('1'); await pause(1500);
            check(`at the meeting only ${chooser.name} (who met them) decides: ${watcher.name}'s key does nothing`, rev() === was);
            check(`${watcher.name}'s screen says who is deciding instead of offering the choices`, !/Back away/.test(await watcher.text('#combatBar')), (await watcher.text('#combatBar')).slice(0, 120));
            await chooser.page.keyboard.press('1');
            check(`${chooser.name} chooses to attack and the fight starts`, await moved(was));
            await pause(800);
        }
        // Ash only passes until the timer has been through its paces, so the fight lasts; Bo has stepped away.
        const seen = { wrongTurn: false, skipWait: false, skips: 0, away: false, auto: false, back: false, own: false, stall: 0 };
        let again = 0;
        for (let turn = 0; turn < 60 && !seen.own; turn++) {
            const f = fightDoc();
            if (!f || f.status !== 'active') break;
            const p = owner(f), was = rev();
            if (p === 'foes') { if (++seen.stall > 40) { check('the server plays the foes without waiting for anyone', false, `still ${f.sequence?.activeId}'s turn`); break; } await pause(250); continue; }
            seen.stall = 0;
            const q = other(p);
            if (!seen.wrongTurn) {
                await q.page.keyboard.press('Space'); await pause(1200);
                check(`on ${p.name}'s turn ${q.name} cannot act (the key does nothing on the server)`, rev() === was);
                seen.wrongTurn = true;
            }
            if (p === bo && !seen.away) {
                const skip = ash.$('#combatBar [data-action="skip"]');
                if (!seen.skipWait) {
                    const shown = !!await ash.wait('skip button', async () => await skip.count() > 0, 6000);
                    check(`while ${bo.name}'s 30 seconds run, ${ash.name} sees a Skip countdown that cannot be pressed`, shown && /Skip in \d+ s/.test(await skip.innerText()) && await skip.isDisabled(), shown ? await skip.innerText() : (await ash.text('#combatBar')).slice(0, 160));
                    await ash.snap('waiting-for-bo');
                    seen.skipWait = true;
                }
                clockAhead += 31000;
                const ready = !!await ash.wait('skip ready', async () => await skip.count() > 0 && await skip.isEnabled(), 8000);
                if (seen.skips === 0) check(`after 30 seconds the button becomes Skip ${bo.who}'s turn`, ready, ready ? await skip.innerText() : (await ash.text('#combatBar')).slice(0, 160));
                if (!ready) break;
                await skip.click();
                if (!await moved(was)) { check('the skip is taken by the server', false); break; }
                seen.skips++;
                const now = fightDoc();
                if (!now) break;
                if (seen.skips === 1) {
                    check(`the skipped turn is counted as missed`, (now.party.missed[bo.id] ?? 0) === 1, JSON.stringify(now.party.missed));
                    check(`${bo.name}'s screen moves on by itself (it no longer says it is ${bo.who}'s turn)`, !!await bo.wait('moved on', async () => !(await bo.text('#turnChip')).includes(`Round ${f.round} · ${bo.who} · Acting`), 8000), (await bo.text('#turnChip')).slice(0, 120));
                }
                if (seen.skips === 3) { seen.away = !!now.party.away[bo.id]; check(`three missed turns in a row mark ${bo.name} away`, seen.away, JSON.stringify(now.party.missed)); await each(x => x.snap('bo-away')); }
                continue;
            }
            if (p === bo && fightDoc()?.party.away[bo.id]) { check(`an away player's turns are played by the server at once`, false, `the fight is waiting on ${bo.who}`); break; }
            if (p === ash && seen.away && !seen.auto) {
                // One more round with Bo away: the server plays Bo's turn itself, so nobody waits.
                await myTurn(ash); await ash.page.keyboard.press('Space');
                const round = f.round;
                const came = !!await ash.wait('next turn', async () => { const n = fightDoc(); return !n || n.status !== 'active' || n.round > round && owner(n) === ash; }, 12000);
                check(`with ${bo.name} away the round goes by without anyone waiting on ${bo.who}`, came, `round ${fightDoc()?.round}`);
                seen.auto = true;
                continue;
            }
            if (p === ash && seen.auto && !seen.back) {
                const back = bo.$('#combatBar [data-action="back"]');
                const offered = !!await bo.wait('back button', async () => await back.count() > 0, 6000);
                check(`${bo.name}, back at the keyboard, is told the character is being played for him and can take it back`, offered, (await bo.text('#combatBar')).slice(0, 200));
                await bo.snap('away-notice');
                if (offered) { await back.click(); await bo.wait('back', async () => !fightDoc()?.party?.away?.[bo.id], 6000); }
                check(`${bo.name} is no longer away`, !fightDoc()?.party?.away?.[bo.id], JSON.stringify(fightDoc()?.party?.away));
                seen.back = true;
                continue;
            }
            if (p === ash) {
                await myTurn(ash); await ash.page.keyboard.press('Space');
                // Right after the other player's "I'm back" the first key can be answered "changed elsewhere, reloaded": press again.
                if (!await moved(was, 4000)) { again++; await ash.page.keyboard.press('Space'); }
                if (rev() === was && !await moved(was, 8000)) { check(`${ash.name}'s pass goes through`, false, (await ash.text('#guidance')).slice(0, 200)); break; } continue; }
            // Bo's own turn, played by Bo.
            check(`${bo.name}'s screen shows it is ${bo.who}'s turn again`, !!await myTurn(bo), (await bo.text('#turnChip')).slice(0, 120));
            await act(bo);
            if (!await moved(was, 10000)) { check(`${bo.name}'s own turn goes through`, false, (await bo.text('#guidance')).slice(0, 200)); await bo.snap('turn-stuck'); break; }
            seen.own = true;
            check(`${bo.name} plays his own turn again and the missed count is cleared`, (fightDoc()?.party?.missed?.[bo.id] ?? 0) === 0);
        }
        const end = fightDoc();
        note('How far the fight got', `skips ${seen.skips}, away ${seen.away}, played for ${seen.auto}, back ${seen.back}, Bo's own turn ${seen.own}; ${end ? `${end.status}, round ${end.round}` : 'over'}`);
        check('the fight lasted long enough to try everything', seen.own, 'try another --seed if not');
        if (again) note('A key had to be pressed twice', `${again} time(s): the first press was answered “This fight was changed elsewhere; it has been reloaded from the server”`);
        await finish('The clearing fight');
    }],
    ['Into the annex: a guard steps in and nobody waits on it', async () => {
        const down = both.filter(p => game.characterFor(kept(p.id)).hp <= 0);
        if (down.length) { note('Not run', `${down.map(p => p.who).join(' and ')} fell in the clearing (the dice of this seed). Try another --seed for the annex.`); return; }
        await ash.wait('idle', async () => !await ash.inCombat());
        check(`${ash.name} walks the party back to the Eden Valley gate`, await arrive(ash, 'Eden Valley'));
        await ash.page.keyboard.press('Escape'); await ash.$('#interact').click();
        await ash.wait('valley', async () => kept(ash.id).scene === 'eden-valley');
        check('back in the valley, both', kept(ash.id).scene === 'eden-valley' && kept(bo.id).scene === 'eden-valley', `${kept(ash.id).scene} / ${kept(bo.id).scene}`);
        check(`${ash.name} walks the party to Complex entrance`, await arrive(ash, 'Complex entrance'));
        await ash.page.keyboard.press('Escape'); await ash.$('#interact').click();
        await ash.wait('inside', async () => kept(ash.id).scene === 'ancient-annex');
        check('one player takes the way in and the server moves both', kept(ash.id).scene === 'ancient-annex' && kept(bo.id).scene === 'ancient-annex', `${kept(ash.id).scene} / ${kept(bo.id).scene}`);
        check(`${bo.name}'s screen follows into the annex`, !!await bo.wait('follows', async () => (await bo.local()).scene === 'ancient-annex', 25000), (await bo.local()).scene);
        check('the annex is the party\'s own copy', [...store.docs.keys()].some(k => k.startsWith(`gwInstances/${kept(ash.id).partyId}__ancient-annex`)), [...store.docs.keys()].filter(k => k.startsWith('gwInstances/')).join(', '));
        const r = await walkKeys(ash, { x: 12, y: 7 });
        check('the stragglers stop the party on the way to the central hall', r === 'combat', r);
        if (r !== 'combat') return;
        check('the fight opens on both screens', !!await ash.wait('fight', () => ash.inCombat()) && !!await bo.wait('fight', () => bo.inCombat(), 25000));
        await finish('The annex fight');
    }],
];

let stopped = false;
for (const [name, run] of steps) {
    rep.step(name);
    if (stopped) { note('not run (an earlier step failed)'); continue; }
    try { await run(); }
    catch (e) { const f = await each(p => p.snap('failed')); check(`${name} could not finish`, false, `${String(e.message).split('\n')[0]} (screenshots ${f.join(', ')})`); stopped = true; }
}
const refused = calls.filter(c => c.ok === false);
if (refused.length) note('Commands the server refused', refused.map(c => `${c.uid} ${c.op}${c.type ? ` ${c.type}` : ''}: ${c.code}${c.error ? ` (${c.error})` : ''}`).join(' · ').slice(0, 1500));
await browser.close();
server.close();
process.exit(await rep.finish());
