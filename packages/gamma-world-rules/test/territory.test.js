import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { regionFrom } from '../../../gamma-world/world.js';
import { territoryMap, allianceNear, allianceDailyCheck, MAP_ALLIANCE_IDS, ALLIANCES, specialEncounter } from '../content/index.js';

const load = (working = null) => {
    const root = { console: { log() {}, warn() {} }, localStorage: { getItem: k => k === 'gw-territory' && working ? JSON.stringify(working) : null, setItem() {} }, dispatchEvent() {}, CustomEvent: class {} };
    root.window = root;
    vm.createContext(root);
    for (const name of ['gw-authored.js', 'gw-terrain-data.js', 'gcc-rng.js', 'gw-subhex-data.js', 'gw-encounter-data.js', 'gw-creatures.js']) vm.runInContext(readFileSync(new URL(`../../../gcc/${name}`, import.meta.url), 'utf8'), root);
    return root;
};
const flat = (a, b) => Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));

test('the map\'s alliance keys name the book\'s thirteen alliances', () => {
    assert.equal(Object.keys(MAP_ALLIANCE_IDS).length, 13);
    for (const id of Object.values(MAP_ALLIANCE_IDS)) assert.ok(ALLIANCES.some(a => a.id === id), id);
});

test('territory: committed hexes with working edits laid over them; an empty edit clears a hex', () => {
    const t = territoryMap({ '1,1': 'iron', '2,2': 'archivists', '3,3': 'nonsense' }, { '2,2': '', '4,4': 'healers' });
    assert.deepEqual(t, { '1,1': 'iron-society', '4,4': 'healers' });
});

test('the nearest alliance within one parent hex; inside counts as distance 0', () => {
    const t = { '10,10': 'iron-society', '12,10': 'archivists' };
    assert.deepEqual(allianceNear(t, { col: 10, row: 10 }, flat), { id: 'iron-society', inside: true, hexes: 0 });
    assert.deepEqual(allianceNear(t, { col: 11, row: 11 }, flat), { id: 'iron-society', inside: false, hexes: 1 });
    assert.equal(allianceNear(t, { col: 14, row: 10 }, flat), null);
    assert.equal(allianceNear(t, { col: 14, row: 10 }, flat, 2).id, 'archivists');
});

test('the daily chance is 75%', () => {
    assert.deepEqual(allianceDailyCheck(() => 0.74), { roll: 75, met: true });
    assert.deepEqual(allianceDailyCheck(() => 0.75), { roll: 76, met: false });
});

test('a Cryptic Alliance result near a territory is that alliance; elsewhere any of the thirteen', () => {
    for (let s = 0; s < 20; s++) assert.equal(specialEncounter('Cryptic Alliance', null, 'humanoid', () => (s + .5) / 20, 'archivists').alliance, 'archivists');
    const seen = new Set(Array.from({ length: 200 }, (_, s) => specialEncounter('Cryptic Alliance', null, 'humanoid', (n => () => (n = (n * 16807) % 2147483647) / 2147483647)((s + 1) * 104729)).alliance));
    assert.ok(seen.size >= 10);
});

test('the region reads the campaign map\'s territory: none reaches Eden Valley today; Iron Society land does where the map has it', () => {
    const root = load(), home = regionFrom(root);
    assert.equal(home.alliances.length, home.cols * home.rows);
    assert.ok(home.alliances.every(a => a === null), 'the nearest territory is 5 parent hexes from the valley');
    // Centre a region on an Iron Society parent hex of the committed map.
    const D = root.GWSubhexData, iron = Object.entries(root.GW_AUTHORED.stores['gw-territory']).find(([, v]) => v === 'iron')[0].split(',').map(Number);
    const there = regionFrom(root, { centre: D.parentSvgCenter(iron[0], iron[1]) }), mid = Math.floor(there.rows / 2) * there.cols + Math.floor(there.cols / 2);
    assert.deepEqual([there.alliances[mid].id, there.alliances[mid].inside], ['iron-society', true]);
    // A working edit on the map, made in the same browser, is picked up.
    const home2 = regionFrom(load({ '15,7': 'healers' }));
    assert.ok(home2.alliances.some(a => a?.id === 'healers' && a.inside));
});
