// The Eden Valley region on the server (v0.6.59). The browser builds it from the GCC map scripts (gcc/gw-*.js, loaded as
// <script> tags by world.js); here the same scripts run in a sandbox whose `window` is the sandbox itself, and world.js
// builds the same scene from them. Only the committed map is used: a browser's working edits on the campaign map
// (localStorage) are its own, so the server and every player share one map.
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { regionFrom } from '../world.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// The scripts world.js loads, in its order; the ancient roads are optional there and here.
export const REGION_SCRIPTS = ['gw-authored.js', 'gw-terrain-data.js', 'gcc-rng.js', 'gw-subhex-data.js', 'gw-encounter-data.js', 'gw-creatures.js'];
export const OPTIONAL_SCRIPTS = ['gw-ancient-roads.js'];

export async function loadRegionNode(gccDir = path.join(here, '..', '..', 'gcc')) {
    // The map scripts announce themselves with console.log; only their warnings and errors reach the server's log.
    const box = { console: { log() {}, info() {}, debug() {}, warn: console.warn, error: console.error }, Math, JSON, Date };
    box.window = box; box.globalThis = box; box.self = box;
    vm.createContext(box);
    for (const name of REGION_SCRIPTS) vm.runInContext(await readFile(path.join(gccDir, name), 'utf8'), box, { filename: name });
    for (const name of OPTIONAL_SCRIPTS) { try { vm.runInContext(await readFile(path.join(gccDir, name), 'utf8'), box, { filename: name }); } catch { /* the map works without it */ } }
    return regionFrom(box);
}
