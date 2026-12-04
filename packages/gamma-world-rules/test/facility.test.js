import test from 'node:test';
import assert from 'node:assert/strict';
import { facility, enterFacility, leaveFacility, markCleared, isCleared } from '../../../gamma-world/facility.js';
import { getScene, startOf, registerScene, isBlocked } from '../../../gamma-world/scenes.js';
import { initializeLiving, sceneActors } from '../../../gamma-world/living-encounters.js';
import { interactObject } from '../../../gamma-world/local-interactions.js';
import { seededRandom } from '../../../gamma-world/tactical-setup.js';
import { robotDefinition } from '../content/index.js';

// A small vault: an exit, a door, a restocking crate and a one-off cache, two hostile guards and a robot.
const VAULT = {
    id: 'test-vault', name: 'Test vault', parent: 'eden-valley',
    map: [
        '#########',
        'E..d..g.#',
        '#.,#..;.#',
        '#h.#.c.R#',
        '####L####',
    ],
    legend: {
        E: { site: { id: 'door-out', name: 'Way out', kind: 'exit', to: 'eden-valley', arrive: 'complex', label: 'Leave' } },
        d: { object: { id: 'inner-door', kind: 'door', name: 'Inner door', open: false } },
        c: { object: { id: 'crate', kind: 'container', name: 'Supply crate', restock: true, items: [{ id: 'supplies', name: 'Travel supplies' }] } },
        L: { object: { id: 'cache', kind: 'container', name: 'Sealed cache', items: [{ id: 'hydrogen-cell', name: 'Charged hydrogen cell' }] } },
        g: { spawn: { id: 'guard-a', route: [[0, 0], [0, 1]] } },
        h: { spawn: { id: 'guard-b' } },
        R: { spawn: { id: 'warden', group: 'robots' } },
    },
    groups: [
        { id: 'default', creature: 'badder', disposition: 'hostile', detectionMeters: 9 },
        { id: 'robots', creature: 'security-robotoid', definition: robotDefinition('security-robotoid'), disposition: 'neutral', detectionMeters: 9 },
    ],
    respawn: { creatures: 7, containers: 30 },
    clearedFlag: 'vaultCleared',
};
const vault = registerScene(facility(VAULT));
const kill = (e, scene, ids) => ({ ...e, livingScenes: { ...e.livingScenes, [scene.id]: { ...e.livingScenes[scene.id], actors: e.livingScenes[scene.id].actors.map(a => ids.includes(a.id) ? { ...a, hp: 0 } : a) } } });
const inside = (day = 0) => initializeLiving({ ...startOf(vault.id), days: day, inventory: [] }, vault, seededRandom('vault'));

test('a facility is drawn as an ASCII map with a legend', () => {
    assert.deepEqual([vault.cols, vault.rows, vault.start, vault.interior], [9, 5, 'door-out', true]);
    assert.ok(isBlocked(vault, 0, 0) && !isBlocked(vault, 0, 1), 'the exit is walkable in the outer wall');
    assert.deepEqual(vault.cover.map(c => [c.x, c.y, c.kind]), [[2, 2, 'light'], [6, 2, 'heavy']]);
    assert.deepEqual(vault.objects.map(o => [o.id, o.x, o.y]), [['inner-door', 3, 1], ['crate', 5, 3], ['cache', 4, 4]]);
    assert.deepEqual(vault.living.groups[0].spawns[0], { id: 'guard-a', x: 6, y: 1, patrol: [{ x: 6, y: 1 }, { x: 6, y: 2 }] });
    const e = inside(), robot = sceneActors(e, vault).find(a => a.id === 'warden');
    assert.deepEqual([robot.species, robot.hp, robot.armorClass], ['robot', 72, 2], 'a group can carry its own creature definition');
});

test('authoring mistakes are reported with the square', () => {
    const bad = patch => () => facility({ ...VAULT, ...patch });
    assert.throws(bad({ map: ['#####', 'E..#'] }), /row 1 is 4 wide/);
    assert.throws(bad({ map: VAULT.map.map(r => r.replace('g', 'Q')) }), /'Q' at 6,1 is not in the legend/);
    assert.throws(bad({ map: VAULT.map.map(r => r.replace('.c', 'cc')) }), /'c' is placed twice/);
    assert.throws(bad({ legend: { ...VAULT.legend, z: { object: { id: 'lost' } } } }), /legend 'z' is not on the map/);
    assert.throws(bad({ groups: [...VAULT.groups, { id: 'ghosts', creature: 'ark' }] }), /group 'ghosts' has no one/);
});

test('the Ancient annex is built from the template and plays as before', () => {
    const annex = getScene('ancient-annex');
    assert.equal(annex.rev, 6, 'v0.6.82: Iron Society stragglers in place of the Badders (new spawn ids, so saved Badders are not kept)');
    assert.deepEqual(annex.sites.map(s => [s.id, s.x, s.y]), [['entrance', 0, 7], ['hall', 12, 7], ['cache', 21, 6]]);
    assert.deepEqual(annex.objects.map(o => [o.id, o.x, o.y]), [['hidden-panel', 6, 2], ['service-door', 8, 3], ['west-locker', 5, 3], ['credential-desk', 6, 4], ['security-door', 18, 5], ['security-locker', 21, 2], ['east-crate', 21, 10]]);
    assert.deepEqual(annex.exploration.hazards.find(h => h.id === 'residual-radiation').cells, [{ x: 19, y: 11 }, { x: 20, y: 11 }, { x: 19, y: 12 }, { x: 20, y: 12 }]);
    assert.equal(annex.blocked.size, 107);
    assert.deepEqual(annex.living.groups.map(g => g.spawns.map(s => s.id)), [['annex-straggler-1', 'annex-straggler-2'], ['annex-scavenger'], ['annex-robotoid']]);
    assert.deepEqual(annex.facility, { respawn: { creatures: 7, containers: null }, clearedFlag: 'annexCleared' });
});

test('inhabitants come back after 7 days away, fresh, with their remains gone; not sooner', () => {
    let e = kill(inside(), vault, ['guard-a']);
    e = { ...e, localObjects: { [vault.id]: { 'corpse:guard-a': { searched: true }, 'inner-door': { open: true } } } };
    e = leaveFacility(e, vault, 2);
    assert.equal(enterFacility(e, vault, 8).news.length, 0, 'six days: still dead');
    const back = enterFacility(e, vault, 9);
    assert.match(back.news[0], /have come back/);
    const again = initializeLiving(back.entry, vault, seededRandom('vault2'));
    assert.ok(sceneActors(again, vault).every(a => a.hp > 0));
    assert.deepEqual(again.localObjects[vault.id], { 'inner-door': { open: true } }, 'doors stay as they were left');
    assert.equal(again.facilities[vault.id].visits, 1);
});

test('killing every hostile inhabitant clears the facility for good', () => {
    let e = kill(inside(), vault, ['guard-a']);
    assert.ok(!isCleared(e, vault));
    e = kill(e, vault, ['guard-b']);
    assert.ok(isCleared(e, vault), 'the neutral robot does not count');
    const r = markCleared(e, vault);
    assert.equal(r.entry.quests.vaultCleared, true);
    assert.match(r.news[0], /cleared/);
    assert.equal(markCleared(r.entry, vault).news.length, 0, 'said once');
    const later = enterFacility(leaveFacility(r.entry, vault, 0), vault, 100);
    assert.equal(later.news.length, 0);
    assert.ok(later.entry.livingScenes[vault.id], 'the dead stay dead');
});

test('a restocking container fills again after its time; authored loot never does', () => {
    let e = inside();
    e = { ...e, position: { x: 5, y: 2 } };
    e = interactObject(e, vault, 'crate');
    e = { ...e, position: { x: 4, y: 3 } };
    e = interactObject(e, vault, 'cache');
    e = leaveFacility(e, vault, 0);
    assert.equal(enterFacility(e, vault, 29).entry.localObjects[vault.id].crate.searched, true);
    const r = enterFacility(e, vault, 30);
    assert.match(r.news.join(' '), /filled again/);
    assert.equal(r.entry.localObjects[vault.id].crate, undefined);
    assert.equal(r.entry.localObjects[vault.id].cache.searched, true);
});
