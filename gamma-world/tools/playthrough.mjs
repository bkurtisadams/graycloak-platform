// Gamma World scripted playthrough (v0.6.88). Plays the game's basic loop in a real browser, the way a player would:
// create a survivor, trade and look for companions at the trading post, walk to the Dogs' camp and take Prince's
// "Stragglers in the Annex", walk to the Ancient annex and fight (reload mid-fight, resume, withdraw, fight again), clear it,
// and hand the quest in. Your own characters are never touched: it runs in a fresh browser profile.
//
//   node gamma-world\tools\playthrough.mjs              run it (from C:\graycloak-platform)
//   node gamma-world\tools\playthrough.mjs --seed 7     another seed: other rolls, other fights
//   node gamma-world\tools\playthrough.mjs --headed     watch it play
//
// It serves the repository itself on a free port. It needs playwright-core (traveller's devDependency: run
// pnpm install once in C:\graycloak-platform) and Chrome or Edge. Results go to gamma-world\tools\playthrough-out\:
// report.md, a screenshot per step and one for each failure.

import http from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const out = path.join(here, 'playthrough-out');
const arg = name => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1] ?? ''; };
const seed = Number(arg('seed') ?? 1981) >>> 0;
const headed = process.argv.includes('--headed');
const MAX_ROUNDS = 60;

async function loadChromium() {
    try { return (await import('playwright-core')).chromium; } catch {}
    for (const from of ['traveller/package.json', 'package.json']) {
        try { const req = createRequire(path.join(root, from)); return (await import(pathToFileURL(req.resolve('playwright-core')).href)).chromium; } catch {}
    }
    try { return (await import('playwright')).chromium; } catch {}
    return null;
}
async function launch(chromium) {
    const fails = [];
    for (const o of [{ channel: 'chrome' }, { channel: 'msedge' }, {}]) {
        try { return await chromium.launch({ headless: !headed, ...o }); } catch (e) { fails.push(`${o.channel ?? 'playwright chromium'}: ${String(e.message).split('\n')[0]}`); }
    }
    throw Error(`No browser could be started:\n  ${fails.join('\n  ')}`);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.geojson': 'application/json' };
function serve() {
    const server = http.createServer(async (req, res) => {
        const p = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
        if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
        try { const body = await readFile(p.endsWith(path.sep) ? path.join(p, 'index.html') : p); res.writeHead(200, { 'content-type': TYPES[path.extname(p).toLowerCase()] ?? 'application/octet-stream' }).end(body); }
        catch { res.writeHead(404).end(); }
    });
    return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

// ── The report ──
const results = [], problems = [];
let shot = 0, current = '';
const check = (what, ok, detail = '') => { results.push({ step: current, what, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); return !!ok; };
const note = (what, detail = '') => { results.push({ step: current, what, ok: null, detail }); console.log(`NOTE  ${what}${detail ? ` — ${detail}` : ''}`); };

const chromium = await loadChromium();
if (!chromium) { console.error('playwright-core is not installed. In C:\\graycloak-platform run: pnpm install'); process.exit(2); }
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}/gamma-world/`;
const browser = await launch(chromium);
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const page = await context.newPage();
page.setDefaultTimeout(10000);
page.on('pageerror', e => problems.push(`page error: ${e.message}`));
page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::|Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`); });
page.on('response', r => { if (r.status() === 404 && !/favicon/.test(r.url())) problems.push(`404: ${r.url().replace(base, '')}`); });
// The game's dice come from Math.random: seed it so a run can be repeated.
await page.addInitScript(s => { let a = s; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, seed);

// ── Reading and driving the play screen ──
const $ = (sel, o) => page.locator(sel, o);
const pause = ms => page.waitForTimeout(ms);
const visible = async sel => (await $(sel).count()) > 0 && await $(sel).first().isVisible();
const enabled = async sel => await visible(sel) && await $(sel).first().isEnabled();
const feed = async (n = 8) => (await $('#messages').innerText()).split('\n').filter(Boolean).slice(-n);
const feedHas = async re => re.test((await $('#messages').innerText()) + '\n' + (await $('#events').innerText().catch(() => '')));
const choiceList = () => page.$$eval('#messages .choices button', bs => bs.map(b => b.textContent.trim()));
async function choose(re) {
    for (const b of await page.$$('#messages .choices button')) if (re.test((await b.textContent()).trim())) { await b.click(); await pause(350); return true; }
    throw Error(`No choice like ${re} (offered: ${(await choiceList()).join(' | ') || 'none'})`);
}
const game = () => page.evaluate(async () => {
    const { readCampaign } = await import('./campaign.js'), q = await import('./quests.js');
    const d = readCampaign(), id = d.active ?? Object.keys(d.characters)[0], e = d.characters[id];
    return e ? { id, scene: e.scene, position: e.position, domars: e.domars, encounter: e.encounter ? { status: e.encounter.status, round: e.encounter.round, acting: e.encounter.sequence?.activeId ?? null, logs: e.encounter.log?.length ?? 0 } : null,
        pending: !!e.pendingEncounter, active: Object.keys(e.questLog?.active ?? {}), done: Object.keys(e.questLog?.done ?? {}), ready: q.readyToHandIn(e, 'stragglers'),
        party: (e.party ?? []).map(p => p.name), weapon: e.record?.equipment?.weaponId, armor: e.record?.equipment?.armorId } : null;
});
const waitFeed = async (re, ms = 5000) => { for (const until = Date.now() + ms; Date.now() < until; await pause(150)) if (await feedHas(re)) return true; return false; };
const inCombat = () => page.evaluate(() => document.body.classList.contains('in-combat'));
const hpText = async () => (await $('#pcHpText').innerText()).trim();
async function snap(name) { const f = `${String(++shot).padStart(2, '0')}-${name}.png`; await page.screenshot({ path: path.join(out, f) }); return f; }

// Walk to a site on the current map: select it, then Go. Returns 'arrived', 'combat' or 'stopped'.
async function walkToSite(name, limitMs = 120000) {
    const cell = $(`#board .cell[title="${name}"]`).first();
    if (!await cell.count()) throw Error(`No site called ${name} on this map`);
    await cell.dispatchEvent('click'); await pause(250);
    const go = await enabled('#targetGo');
    if (go) await $('#targetGo').click(); else await cell.dispatchEvent('click');
    const until = Date.now() + limitMs;
    await pause(400);
    while (Date.now() < until) {
        if (await inCombat()) return 'combat';
        const moving = await visible('#stop');
        if (!moving) { const g = await game(); return g.pending || g.encounter ? 'combat' : (await $('#guidance').innerText()).includes(`Arrived at ${name}`) || (await $('#site').innerText()).includes(name) ? 'arrived' : 'stopped'; }
        await pause(300);
    }
    return 'stopped';
}
// Step with the movement keys toward a square of a square-grid map (the annex is fogged: unseen places cannot be
// clicked). Returns 'arrived', 'combat' or 'blocked'.
const KEY = { '1,0': 'd', '-1,0': 'a', '0,-1': 'w', '0,1': 's', '1,-1': 'e', '-1,-1': 'q', '1,1': 'c', '-1,1': 'z' };
async function walkKeys(to, limit = 80) {
    await page.keyboard.press('Escape');
    for (let i = 0; i < limit; i++) {
        const g = await game();
        if (g.pending || g.encounter || await inCombat()) return 'combat';
        const { x, y } = g.position, dx = Math.sign(to.x - x), dy = Math.sign(to.y - y);
        if (!dx && !dy) return 'arrived';
        let moved = false;
        for (const [a, b] of [[dx, dy], [dx, 0], [0, dy], [dx, dy || 1], [dx, dy || -1], [dx || 1, dy], [dx || -1, dy]]) {
            if (!a && !b || !KEY[`${a},${b}`]) continue;
            await page.keyboard.press(KEY[`${a},${b}`]); await pause(120);
            const n = await game();
            if (n.pending || n.encounter) return 'combat';
            if (n.position.x !== x || n.position.y !== y) { moved = true; break; }
        }
        if (!moved) return 'blocked';
    }
    return 'blocked';
}
const ANNEX = { exit: { x: 0, y: 7 }, hall: { x: 12, y: 7 }, cache: { x: 21, y: 6 } };
async function waitForCombatScreen() {
    for (let i = 0; i < 40 && !await inCombat(); i++) { if (i === 10 && await enabled('#resume')) await $('#resume').click(); await pause(200); }
    return inCombat();
}

// One fight, played the way a player would: at a meeting, attack (1). On the survivor's own turn, click the nearest
// standing foe to target it, press 1 (auto-attack), step next to it with the movement keys and press Space. On anyone
// else's turn, keep hands off the keys: the computer's side acts on a timer that a key press restarts.
// Returns the result banner's heading, 'stuck' or 'timeout'.
async function fight(label) {
    await waitForCombatScreen();
    let same = 0, was = '';
    for (const until = Date.now() + MAX_ROUNDS * 4000; Date.now() < until;) {
        const banner = $('.result-banner h2');
        if (await banner.count()) return (await banner.innerText()).trim();
        const said = (await $('#guidance').innerText()).trim();
        if (/^AI paused/.test(said)) { check(`${label}: the computer's side keeps acting`, false, said.slice(0, 300)); await snap('ai-paused'); return 'stuck'; }
        const strip = (await $('#turnChip').innerText().catch(() => '')).replace(/\s+/g, ' ');
        same = strip === was ? same + 1 : 0; was = strip;
        if (same >= 40) { check(`${label}: the fight keeps going`, false, `no change for 16 s: “${strip.slice(0, 140)}” · ${said.slice(0, 140)}`); await snap('stuck'); return 'stuck'; }
        if (/Back away/.test(await $('#combatBar').innerText().catch(() => ''))) { await page.keyboard.press('1'); await pause(500); continue; }
        if (!/· Acting/.test(strip)) { await pause(400); continue; }
        // The survivor's turn.
        const board = await page.evaluate(() => {
            const cells = [...document.querySelectorAll('#board .cell[data-actor]')], at = c => ({ x: +c.dataset.x, y: +c.dataset.y });
            const me = cells.find(c => c.dataset.actor === 'player');
            const foes = cells.filter(c => c.dataset.target && !c.querySelector('.token.dead')).map(c => ({ id: c.dataset.target, ...at(c) }));
            return me ? { me: at(me), foes } : null;
        });
        if (!board?.foes.length) { await page.keyboard.press('Space'); await pause(600); continue; }
        const d = f => Math.max(Math.abs(f.x - board.me.x), Math.abs(f.y - board.me.y));
        const foe = board.foes.sort((a, b) => d(a) - d(b))[0];
        await $(`#board .cell[data-actor="${foe.id}"]`).dispatchEvent('click'); await pause(150);
        await page.keyboard.press('1'); await pause(150);
        for (let step = 0; step < 6; step++) {
            const me = await page.evaluate(() => { const c = document.querySelector('#board .cell[data-actor="player"]'); return c && { x: +c.dataset.x, y: +c.dataset.y }; });
            if (!me || Math.max(Math.abs(foe.x - me.x), Math.abs(foe.y - me.y)) <= 1) break;
            const k = KEY[`${Math.sign(foe.x - me.x)},${Math.sign(foe.y - me.y)}`];
            await page.keyboard.press(k); await pause(250);
            const now = await page.evaluate(() => { const c = document.querySelector('#board .cell[data-actor="player"]'); return c && { x: +c.dataset.x, y: +c.dataset.y }; });
            if (!now || now.x === me.x && now.y === me.y) break;
        }
        await page.keyboard.press('Space'); await pause(700);
    }
    note(`${label}: no result after ${MAX_ROUNDS * 4} s`);
    return 'timeout';
}
async function leaveResult() {
    const b = $('.result-banner button');
    if (await b.count()) await b.click(); else await page.keyboard.press('Enter');
    for (let i = 0; i < 20 && await inCombat(); i++) await pause(200);
    return !await inCombat();
}

// Fights on the road are played out; a survivor who falls ends the run.
async function arrive(name) {
    for (let leg = 0; leg < 6; leg++) {
        const r = await walkToSite(name);
        if (r === 'arrived') return true;
        if (r === 'combat') {
            await waitForCombatScreen();
            const lines = (await feed(4)).join(' ');
            const res = await fight(`Encounter on the way to ${name}`);
            note(`Encounter on the way to ${name}`, `${res}. ${lines.slice(0, 200)}`);
            await snap(`road-encounter-${leg}`);
            if (/Defeat|Fallen|Subdued/.test(res)) return false;
            await leaveResult();
            continue;
        }
        note(`Walking to ${name} stopped`, (await $('#guidance').innerText()).slice(0, 200));
        return false;
    }
    return false;
}
async function enterHere() { await page.keyboard.press('Escape'); await $('#interact').click(); await pause(800); return (await game()).scene; }

// ── The playthrough ──
const steps = [
    ['Create a survivor', async () => {
        await page.goto(`${base}create.html`);
        for (let i = 0; i < 8 && page.url().includes('create'); i++) {
            const t = await $('#wizardTitle').innerText();
            if (/Roll/.test(t)) await $('#wizardRoll').click();
            if (/Name/.test(t)) await $('#randomName').click();
            await $('#wizardNext').click(); await pause(400);
        }
        await page.waitForURL(/play\.html/, { timeout: 8000 });
        await pause(1500);
        check('the creator ends on the play screen', page.url().includes('play.html'));
        check('the new survivor is loaded', /\S/.test(await $('#name').innerText()), await $('#name').innerText());
        check('the welcome names Whisker', await feedHas(/Whisker/));
        await snap('created');
    }],
    ['Trade at the trading post', async () => {
        const before = (await game()).domars;
        await $('#interact').click(); await pause(400);
        const offered = (await choiceList()).find(c => /Ask about work/.test(c));
        await choose(/^Trade$/);
        check('the trade window opens', await visible('#utilityPanel'));
        for (const item of ['Long sword', 'Cured hide']) { await $('#utilityPanel .item-row', { hasText: item }).first().locator('button', { hasText: 'Buy' }).click(); await pause(300); }
        const after = (await game()).domars;
        check('buying takes domars from the purse', after === before - 150, `${before} → ${after}`);
        await $('#utilityPanel button', { hasText: 'Close' }).first().click();
        await page.keyboard.press('i'); await pause(300);
        await page.getByRole('button', { name: 'Edit Long sword' }).click(); await page.getByRole('button', { name: /Equip the long sword/i }).click(); await pause(200);
        await page.getByRole('button', { name: 'Edit Cured hide or plant fiber' }).click(); await page.getByRole('button', { name: /Wear the cured hide/i }).click(); await pause(200);
        const g = await game();
        check('the long sword is in hand and the hide worn', g.weapon === 'long-sword' && g.armor !== 'none', `${g.weapon} / ${g.armor} · ${await $('#unitAc').innerText()}`);
        await snap('gear');
        await page.keyboard.press('i'); await pause(200);
        await $('#interact').click(); await pause(300);
        const again = (await choiceList()).find(c => /Ask about work/.test(c));
        check('Whisker offers the same task when asked again', offered === again, `${offered} / ${again}`);
        await choose(/Ask about the forest/);
    }],
    ['Look for companions', async () => {
        await $('#interact').click(); await pause(300);
        await choose(/Look for companions/);
        const asked = await waitFeed(/You ask around where the valley folk gather \(d6 \d/);
        const said = (await $('#messages .msg, #messages > *').allInnerTexts()).reverse().find(t => /You ask around/.test(t)) ?? '';
        check('asking around rolls a d6 and says so', asked, said.replace(/\s+/g, ' ').slice(0, 200));
        let tries = 0;
        while ((await choiceList()).some(c => /Make (your case|an offer)/.test(c)) && tries++ < 3) {
            await choose((await choiceList()).some(c => /Make your case/.test(c)) ? /Make your case/ : /Make an offer/);
            await waitFeed(/Reaction: 2d6/);
            const list = await choiceList();
            if (list.some(c => /Welcome them/.test(c))) await choose(/Welcome them/);
            else if (list.some(c => /^Hire \(/.test(c))) await choose(/^Hire \(/);
        }
        const g = await game();
        note('Companions', g.party.length ? `joined: ${g.party.join(', ')}` : `no one joined (${(await feed(2)).join(' ').slice(0, 160)})`);
        await snap('companions');
    }],
    ['Take the stragglers quest from Prince', async () => {
        check('the walk to the Dogs ends there', await arrive('Dogs'));
        const scene = await enterHere();
        check('Interact at the Dogs leads into their camp', scene === 'dogs-home', scene);
        await snap('dogs-camp');
        check('the walk to the parade ground ends there', await arrive('Parade ground'));
        await $('#interact').click(); await pause(400);
        check('Prince greets the survivor', await feedHas(/Prince leans on his spear/));
        await choose(/Ask about work: Stragglers in the Annex/);
        await choose(/Accept “Stragglers in the Annex”/);
        const g = await game();
        check('the quest is taken', g.active.includes('stragglers'), g.active.join(', '));
        await page.keyboard.press('j'); await pause(300);
        check('the Journal lists it', /Stragglers in the Annex/.test(await $('#utilityPanel').innerText()));
        await snap('journal');
        await page.keyboard.press('j');
    }],
    ['Into the Ancient annex', async () => {
        check('the walk back to the camp’s Way out ends there', await arrive('Way out'));
        check('leaving the camp returns to Eden Valley', await enterHere() === 'eden-valley');
        check('the walk to Complex entrance ends there', await arrive('Complex entrance'));
        check('Interact at Complex entrance leads into the annex', await enterHere() === 'ancient-annex');
        await snap('annex');
    }],
    ['Fight, reload, resume and withdraw', async () => {
        const r = await walkKeys(ANNEX.hall);
        check('the stragglers stop the survivor on the way to the central hall', r === 'combat', r);
        if (r !== 'combat') return;
        check('the fight opens on the play screen', await waitForCombatScreen());
        for (let i = 0; i < 4 && /Back away/.test(await $('#combatBar').innerText()); i++) { await page.keyboard.press('1'); await pause(400); }
        await page.keyboard.press('t'); await page.keyboard.press('1'); await page.keyboard.press('Space'); await pause(600);
        await snap('fight');
        const before = await game();
        check('the round strip has no Pause or Leave fight button', await $('.cb-leave').count() === 0);
        // A fight is saved as it goes: reload the page in the middle of it, as a player who closed the tab would.
        await page.reload(); await pause(2500);
        const g1 = await game();
        check('the fight is kept across a reload', g1.encounter?.status === 'active' && g1.encounter.round >= before.encounter?.round, `round ${before.encounter?.round} → ${g1.encounter?.round}`);
        if (!await inCombat()) {
            check('the notice says a fight is waiting', /fight is waiting/i.test(await $('#guidance').innerText()), (await $('#guidance').innerText()).slice(0, 120));
            for (const k of ['d', 'a', 'w', 's']) await page.keyboard.press(k);
            await pause(300);
            check('the survivor cannot walk away from it', JSON.stringify((await game()).position) === JSON.stringify(g1.position));
            check('Resume is offered', await enabled('#resume'));
            await snap('waiting');
            await $('#resume').click();
        } else note('After the reload the fight opened by itself');
        check('the fight is on screen again', await waitForCombatScreen());
        let res = null;
        // Withdraw on the survivor's own turn; the foes (and any companions) act in between.
        for (const until = Date.now() + 60000; !res && Date.now() < until;) {
            if (await $('.result-banner h2').count()) { res = (await $('.result-banner h2').innerText()).trim(); break; }
            if (!/· Acting/.test(await $('#turnChip').innerText().catch(() => ''))) { await pause(400); continue; }
            await page.keyboard.press('6'); await pause(300); await page.keyboard.press('Space'); await pause(800);
        }
        check('Withdraw (6) ends the fight', res === 'You withdrew', res ?? 'no result');
        await snap('withdrew');
        if (res !== 'You withdrew') { if (res) await leaveResult(); return; }
        check('the withdrawal is logged as leaving the fight', await feedHas(/withdraws from the fight/));
        check('Return to exploration leaves the combat screen', await leaveResult());
        const g3 = await game();
        check('the encounter is over', !g3.encounter && !g3.pending);
        const plates = await page.$$eval('#board .cell.local-hostile .token-caption', ns => ns.map(n => ({ text: n.textContent, shown: getComputedStyle(n).display !== 'none', bg: getComputedStyle(n).backgroundColor })));
        check('hostile creatures in sight carry a red nameplate', plates.length > 0 && plates.every(p => p.shown && p.bg === 'rgb(109, 42, 34)'), JSON.stringify(plates).slice(0, 200));
        await snap('hostile-nameplates');
        for (const k of ['a', 'a']) { await page.keyboard.press(k); await pause(300); }
        const g4 = await game();
        check('the survivor can move again', JSON.stringify(g4.position) !== JSON.stringify(g3.position) || !!g4.encounter || g4.pending, `${JSON.stringify(g3.position)} → ${JSON.stringify(g4.position)}`);
    }],
    ['Clear the annex', async () => {
        // The stragglers let a survivor who withdrew go until they lose sight of them: step out to the exit and come back.
        for (let leg = 0; leg < 6 && !(await game()).ready; leg++) {
            const hp = await inCombat() ? '?' : await hpText(), busy = async () => { const g = await game(); return !!(g.pending || g.encounter) || await inCombat(); };
            if (!await busy()) {
                let on = await walkKeys(ANNEX.hall);
                if (on === 'blocked') on = `blocked at ${JSON.stringify((await game()).position)}`;
                // Stragglers who parted in peace stay put: a player who wants them gone targets one and engages.
                if (!await busy()) {
                    const foe = $('#board .cell[data-target^="annex-straggler"]').first();
                    if (await foe.count()) { await foe.dispatchEvent('click'); await pause(200); if (await enabled('#engageLocal')) { await $('#engageLocal').click(); on += ', then Engage target'; } }
                    else on += ', no straggler in sight';
                }
                note(`Looking for the stragglers (${leg + 1})`, on);
                if (!await busy()) { await walkKeys(ANNEX.exit); continue; }
            }
            if (!await waitForCombatScreen()) {
                const why = (await $('#guidance').innerText()).trim();
                const pending = await page.evaluate(async () => { const { readCampaign } = await import('./campaign.js'); const d = readCampaign(), e = d.characters[d.active ?? Object.keys(d.characters)[0]]; return JSON.stringify(e.pendingEncounter ?? e.encounter ?? null); });
                check('the next fight in the annex opens', false, `${why} · ${pending.slice(0, 600)}`);
                return;
            }
            const res = await fight('The annex fight');
            await snap(`annex-fight-${leg + 1}`);
            if (res === 'stuck') return;
            if (/Defeat|Fallen|Subdued/.test(res)) { check('the survivor survives the annex', false, res); return; }
            await leaveResult();
            note(`Annex fight ${leg + 1}`, `${res} · HP ${hp} → ${await hpText()}`);
        }
        const g = await game();
        check('the quest step is done: the annex is clear', g.ready, `active: ${g.active.join(', ')}`);
    }],
    ['Hand in the quest', async () => {
        check('the walk to the Valley exit ends there', await walkKeys(ANNEX.exit) === 'arrived');
        check('leaving the annex returns to Eden Valley', await enterHere() === 'eden-valley');
        check('the walk to the Dogs ends there', await arrive('Dogs'));
        check('Interact leads into the Dogs’ camp', await enterHere() === 'dogs-home');
        check('the walk to the parade ground ends there', await arrive('Parade ground'));
        const before = await game();
        await $('#interact').click(); await pause(400);
        await choose(/Report: Stragglers in the Annex/);
        await waitFeed(/Good hunting/);
        const g = await game();
        check('Prince takes the report', g.done.includes('stragglers'), `done: ${g.done.join(', ')}`);
        check('the reward is paid', g.domars === before.domars + 120, `${before.domars} → ${g.domars}`);
        await snap('handed-in');
    }],
];

let stopped = false;
for (const [name, run] of steps) {
    current = name;
    console.log(`\n== ${name}`);
    if (stopped) { results.push({ step: name, what: 'not run (an earlier step failed)', ok: null, detail: '' }); continue; }
    try { await run(); }
    catch (e) { const f = await snap('failed').catch(() => ''); check(`${name} could not finish`, false, `${String(e.message).split('\n')[0]}${f ? ` (screenshot ${f})` : ''}`); stopped = true; }
}

await browser.close();
server.close();
const failed = results.filter(r => r.ok === false).length, passed = results.filter(r => r.ok).length;
const md = [`# Gamma World playthrough · seed ${seed}`, '', `${new Date().toISOString()} · ${passed} passed, ${failed} failed`, ''];
let last = '';
for (const r of results) { if (r.step !== last) { md.push('', `## ${r.step}`); last = r.step; } md.push(`- ${r.ok === null ? 'NOTE' : r.ok ? 'PASS' : '**FAIL**'} ${r.what}${r.detail ? ` — ${r.detail}` : ''}`); }
md.push('', '## Browser errors', ...(problems.length ? [...new Set(problems)].map(p => `- ${p}`) : ['- none']));
await writeFile(path.join(out, 'report.md'), md.join('\n') + '\n');
console.log(`\n${passed} passed, ${failed} failed, ${new Set(problems).size} browser error(s). Report: ${path.join(out, 'report.md')}`);
process.exit(failed || problems.length ? 1 : 0);
