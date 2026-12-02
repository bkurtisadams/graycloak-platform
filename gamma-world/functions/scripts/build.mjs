// build.mjs: make the deployable function folder graycloak-adnd\gamma-world-functions ("gamma-world" codebase).
//
// The Firebase CLI deploys only folders inside the project directory (graycloak-adnd\, which holds firebase.json), as
// for Traveller and ODD. The copy keeps the repository's layout (gamma-world\ and packages\gamma-world-rules\), so
// the server imports the browser's own game files by the same relative paths. The folder is output only: it ignores
// itself in git and every build replaces it. Edit gamma-world\functions, never the copy. Its node_modules is kept between
// builds and brought up to date with npm install (as OD&D's), because the CLI loads the functions locally before deploying.
import { cp, rm, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const functionsDir = path.resolve(here, '..'), gameDir = path.resolve(functionsDir, '..'), platform = path.resolve(gameDir, '..');
const out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(platform, 'graycloak-adnd', 'gamma-world-functions');

await mkdir(out, { recursive: true });
for (const entry of await readdir(out)) if (entry !== 'node_modules') await rm(path.join(out, entry), { recursive: true, force: true });
await mkdir(path.join(out, 'gamma-world', 'functions'), { recursive: true });
// The game: every module at the top of gamma-world\ (no pages, styles or tests).
for (const f of await readdir(gameDir)) if (f.endsWith('.js')) await cp(path.join(gameDir, f), path.join(out, 'gamma-world', f));
for (const f of ['index.js', 'lobby.mjs', 'gw-service.mjs', 'game.mjs', 'region.mjs']) await cp(path.join(functionsDir, f), path.join(out, 'gamma-world', 'functions', f));
// The GCC map scripts the region is built from (region.mjs), at gcc\ beside gamma-world\ as in the repository.
const { REGION_SCRIPTS, OPTIONAL_SCRIPTS } = await import(pathToFileURL(path.join(functionsDir, 'region.mjs')).href);
await mkdir(path.join(out, 'gcc'), { recursive: true });
for (const f of [...REGION_SCRIPTS, ...OPTIONAL_SCRIPTS]) await cp(path.join(platform, 'gcc', f), path.join(out, 'gcc', f)).catch(err => { if (REGION_SCRIPTS.includes(f)) throw err; });
// The rules package, without its tests.
await cp(path.join(platform, 'packages', 'gamma-world-rules'), path.join(out, 'packages', 'gamma-world-rules'), { recursive: true, filter: src => !/[\\/](test|node_modules)([\\/]|$)/.test(src.slice(platform.length)) });
// package.json at the root, pointing at the nested entry point.
const pkg = JSON.parse(await readFile(path.join(functionsDir, 'package.json'), 'utf8'));
delete pkg.scripts;
await writeFile(path.join(out, 'package.json'), JSON.stringify({ ...pkg, main: 'gamma-world/functions/index.js' }, null, 2) + '\n');
await writeFile(path.join(out, '.gitignore'), '# Built by gamma-world\\functions\\scripts\\build.mjs; not source.\n*\n');
await writeFile(path.join(out, 'README.txt'), 'Built by gamma-world\\functions\\scripts\\build.mjs. Do not edit: every build replaces this folder.\n');

if (!process.env.GW_BUILD_SKIP_INSTALL) {
    const npm = spawnSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: out, stdio: 'inherit', shell: process.platform === 'win32' });
    if (npm.status !== 0) process.exit(npm.status ?? 1);
}
// The copied service loads under Node and answers (no Firebase needed for this part).
const { createGammaService, memoryStore } = await import(pathToFileURL(path.join(out, 'gamma-world', 'functions', 'gw-service.mjs')).href);
const { game } = await import(pathToFileURL(path.join(out, 'gamma-world', 'functions', 'game.mjs')).href);
const service = createGammaService({ store: memoryStore(), game });
if ((await service.command('build-check', { op: 'mine' })).ok !== true) { console.error('the built service does not answer'); process.exit(1); }
if (!(await game.ready)) { console.error('the built service cannot build the Eden Valley region from gcc\\'); process.exit(1); }
console.log(`built ${out}`);
