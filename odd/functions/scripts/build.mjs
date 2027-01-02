// build.mjs — slice 5, step 2: make the deployable OD&D function folder.
//
// The Firebase CLI deploys only folders beside graycloak-adnd\firebase.json,
// so this builds graycloak-adnd\odd-functions (the "odd" codebase): index.js,
// fight-service.mjs, campaign-service.mjs, character-service.mjs, world-service.mjs, meeting.mjs, dungeon-service.mjs, delve-service.mjs, package.json and the rules package in app\rules. The
// folder is output only and ignores itself in git; edit odd\functions.
// node_modules there is kept between builds and brought up to date with
// npm install, because the CLI loads the functions locally before deploying.

import { ENFORCE_APP_CHECK } from '../protection.mjs';
import { ODD_APP_CHECK_SITE_KEY } from '../../firebase-config.js';
import { cp, rm, mkdir, writeFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const functionsDir = path.resolve(here, '..');
const platform = path.resolve(functionsDir, '..', '..');
const rulesSource = path.join(platform, 'packages', 'odd-chainmail-rules');
const out = path.join(platform, 'graycloak-adnd', 'odd-functions');

if (ENFORCE_APP_CHECK && !ODD_APP_CHECK_SITE_KEY.trim())
  throw Error("Configure the OD&D App Check site key before enforcement.");
await mkdir(out, { recursive: true });
for (const entry of await readdir(out)) if (entry !== 'node_modules') await rm(path.join(out, entry), { recursive: true, force: true });
for (const file of ['index.js', 'protection.mjs', 'history-query.mjs', 'aftermath.mjs', 'meeting.mjs', 'fight-service.mjs', 'campaign-service.mjs', 'character-service.mjs', 'world-service.mjs', 'read-scope.mjs', 'sites.mjs', 'contracts.mjs', 'recruitment.mjs', 'company.mjs', 'ossuary.mjs', 'warrens.mjs', 'barracks.mjs', 'dungeon-service.mjs', 'delve-service.mjs', 'package.json']) await cp(path.join(functionsDir, file), path.join(out, file));
await cp(path.join(platform,'odd','firebase-config.js'),path.join(out,'firebase-config.js'));
for (const entry of ['index.js', 'package.json', 'src']) await cp(path.join(rulesSource, entry), path.join(out, 'app', 'rules', entry), { recursive: true });
await writeFile(path.join(out, '.gitignore'), '# Built by odd\\functions\\scripts\\build.mjs; not source.\n*\n');
await writeFile(path.join(out, 'README.txt'), 'Built by odd\\functions\\scripts\\build.mjs (deploy.bat). Do not edit: every build replaces this folder.\n');

const npm = spawnSync('npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: out, stdio: 'inherit', shell: process.platform === 'win32' });
if (npm.status !== 0) process.exit(npm.status ?? 1);

const rules = await import(pathToFileURL(path.join(out, 'app', 'rules', 'index.js')).href);
// Load the actual Firebase entry point from the staged tree. A source-only
// test cannot detect a helper left behind when copying the service modules.
const handlers = await import(pathToFileURL(path.join(out, 'index.js')).href);
for (const name of ['oddCreateFight', 'oddDeleteFight', 'oddAction', 'oddChat', 'oddCampaign', 'oddCharacter', 'oddWorld']) {
  if (typeof handlers[name] !== 'function') throw new Error('Missing packaged Firebase handler ' + name);
}
if (typeof rules.session?.applyAs !== 'function') throw new Error('Missing packaged OD&D session API');
console.log(`built ${out} (rules ${rules.fightStore.RULES_VERSION})`);
