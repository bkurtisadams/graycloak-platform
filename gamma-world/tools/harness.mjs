// Shared by the scripted tests in this folder (playthrough.mjs, two-players.mjs): finding Playwright and a browser,
// serving the repository, seeded dice, and the report.
import http from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..', '..');
export const arg = name => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1] ?? ''; };
export const flag = name => process.argv.includes(`--${name}`);

export async function loadChromium() {
    const find = async () => {
        try { return (await import('playwright-core')).chromium; } catch {}
        for (const from of ['traveller/package.json', 'package.json']) {
            try { const req = createRequire(path.join(root, from)); return (await import(pathToFileURL(req.resolve('playwright-core')).href)).chromium; } catch {}
        }
        try { return (await import('playwright')).chromium; } catch {}
        return null;
    };
    const chromium = await find();
    if (!chromium) { console.error('playwright-core is not installed. In C:\\graycloak-platform run: pnpm install'); process.exit(2); }
    return chromium;
}
export async function launch(chromium, headed = false) {
    const fails = [];
    for (const o of [{ channel: 'chrome' }, { channel: 'msedge' }, {}]) {
        try { return await chromium.launch({ headless: !headed, ...o }); } catch (e) { fails.push(`${o.channel ?? 'playwright chromium'}: ${String(e.message).split('\n')[0]}`); }
    }
    throw Error(`No browser could be started:\n  ${fails.join('\n  ')}`);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.geojson': 'application/json' };
// Serves the repository on a free port. `handle(req, res)` may answer a request itself (return true).
export function serve(handle = null) {
    const server = http.createServer(async (req, res) => {
        try { if (handle && await handle(req, res)) return; } catch (e) { res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: false, code: 'internal', error: e.message })); return; }
        const p = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
        if (!p.startsWith(root)) { res.writeHead(403).end(); return; }
        try { const body = await readFile(p.endsWith(path.sep) ? path.join(p, 'index.html') : p); res.writeHead(200, { 'content-type': TYPES[path.extname(p).toLowerCase()] ?? 'application/octet-stream' }).end(body); }
        catch { res.writeHead(404).end(); }
    });
    return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

// A small seeded generator (mulberry32) for Node, and the same as a page script: the game's dice come from Math.random.
export function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const seedPage = (page, seed) => page.addInitScript(s => { let a = s; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, seed);

// The report: PASS / FAIL / NOTE lines per step, browser errors, screenshots; written as report.md in `out`.
export async function report(title, out) {
    await rm(out, { recursive: true, force: true });
    await mkdir(out, { recursive: true });
    const results = [], problems = [];
    let shot = 0, current = '';
    const r = {
        out, results, problems,
        step(name) { current = name; console.log(`\n== ${name}`); },
        check(what, ok, detail = '') { results.push({ step: current, what, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? ` — ${detail}` : ''}`); return !!ok; },
        note(what, detail = '') { results.push({ step: current, what, ok: null, detail }); console.log(`NOTE  ${what}${detail ? ` — ${detail}` : ''}`); },
        async snap(page, name) { const f = `${String(++shot).padStart(2, '0')}-${name}.png`; await page.screenshot({ path: path.join(out, f) }).catch(() => {}); return f; },
        async file(name, text) { await writeFile(path.join(out, name), text); return name; },
        // Collects a page's errors into the report. `who` labels them when there is more than one page.
        watch(page, base, who = '') {
            const tag = who ? `${who}: ` : '';
            page.on('pageerror', e => problems.push(`${tag}page error: ${e.message}`));
            page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|net::|Failed to load resource/.test(m.text())) problems.push(`${tag}console: ${m.text()}`); });
            page.on('response', res => { if (res.status() === 404 && !/favicon/.test(res.url())) problems.push(`${tag}404: ${res.url().replace(base, '')}`); });
        },
        async finish() {
            const failed = results.filter(x => x.ok === false).length, passed = results.filter(x => x.ok).length, errors = [...new Set(problems)];
            const md = [`# ${title}`, '', `${new Date().toISOString()} · ${passed} passed, ${failed} failed`, ''];
            let last = '';
            for (const x of results) { if (x.step !== last) { md.push('', `## ${x.step}`); last = x.step; } md.push(`- ${x.ok === null ? 'NOTE' : x.ok ? 'PASS' : '**FAIL**'} ${x.what}${x.detail ? ` — ${x.detail}` : ''}`); }
            md.push('', '## Browser errors', ...(errors.length ? errors.map(p => `- ${p}`) : ['- none']));
            await writeFile(path.join(out, 'report.md'), md.join('\n') + '\n');
            console.log(`\n${passed} passed, ${failed} failed, ${errors.length} browser error(s). Report: ${path.join(out, 'report.md')}`);
            return failed || errors.length ? 1 : 0;
        },
    };
    return r;
}
