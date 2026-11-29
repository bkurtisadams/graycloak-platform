import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const base = gw.generateCharacter({ species: 'psh', name: 'Field', rng: () => .5 }), hero = gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' });
function mutant(ids, name, weaponId = 'club') {
    const b = { ...gw.generateCharacter({ species: 'humanoid', name, rng: seeded(9) }), mutationCounts: { physical: 1, mental: 1 } }, picks = [ids.find(i => i.startsWith('physical')) ?? 'physical-15', ids.find(i => i.startsWith('mental')) ?? 'mental-16'];
    return gw.deriveCharacter(b, { method: 'selected', slots: picks.map(id => ({ kind: id.split('-')[0], type: 'choice', goodOnly: true })), defects: { physical: 0, mental: 0, refereeChoice: 0 } }, picks, { armorId: 'hide', weaponId });
}
// A fight on an open field with everyone placed by hand; the survivor is made very hard to kill and only passes.
function fight({ weapon = 'club', creature = 'badder', count = 1, walls = [], allies = [], place }) {
    const def = { ...gw.CREATURES[creature], ...(gw.CREATURES[creature].weapon ? { weapon } : {}) };
    let s = gw.createEncounter(hero, { creature, definition: def, count, allies, surprisePossible: false, field: { width: 15, height: 11, ground: 'open', blocked: walls, cover: [], labels: [] }, rng: seeded(3) });
    s = { ...s, order: { ...s.order, first: 'left' }, actors: s.actors.map(a => ({ ...a, ...place(a), ...(a.id === 'player' ? { hp: 900, maxHp: 900 } : {}) })) };
    return gw.beginInteractive(s, { rng: seeded(3) });
}
const pass = (s, seed = 5) => gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: seeded(seed) });
const at = (s, id) => { const a = s.actors.find(a => a.id === id); return `${a.x},${a.y}`; };

test('a creature with a missile weapon shoots from where it stands instead of closing in', () => {
    let s = fight({ weapon: 'arrow', place: a => a.id === 'player' ? { x: 2, y: 5 } : { x: 11, y: 5 } });
    const before = s.log.length;
    s = pass(s);
    assert.equal(at(s, 'npc-1'), '11,5', 'it did not move');
    assert.ok(s.log.slice(before).some(l => l.startsWith('Badder 1 → Field: d20')), 'it shot');
    assert.ok(s.actors[1].seen.includes('weapon'));
    let club = fight({ weapon: 'club', place: a => a.id === 'player' ? { x: 2, y: 5 } : { x: 11, y: 5 } });
    club = pass(club);
    assert.notEqual(at(club, 'npc-1'), '11,5', 'the same creature with a club closes in');
});

test('with no clear shot it walks to the nearest square that gives one and shoots from there; it never shoots through a wall', () => {
    const walls = Array.from({ length: 7 }, (_, i) => ({ x: 8, y: 2 + i }));
    let s = fight({ weapon: 'arrow', walls, place: a => a.id === 'player' ? { x: 4, y: 5 } : { x: 10, y: 5 } });
    assert.equal(gw.lineOfSight(s, s.actors[0], s.actors[1]), false);
    const before = s.log.length;
    s = pass(s);
    const foe = s.actors[1], log = s.log.slice(before);
    assert.notEqual(at(s, 'npc-1'), '10,5');
    assert.ok(gw.lineOfSight(s, foe, s.actors[0]), 'it moved to where it can see the survivor');
    assert.ok(log.some(l => l.startsWith('Badder 1 → Field: d20')), 'and shot the same round');
    assert.ok(!log.some(l => /line of sight blocked/.test(l)));
    const sealed = fight({ weapon: 'arrow', walls: Array.from({ length: 11 }, (_, y) => ({ x: 8, y })), place: a => a.id === 'player' ? { x: 4, y: 5 } : { x: 10, y: 5 } });
    const after = pass(sealed);
    assert.ok(!after.log.slice(sealed.log.length).some(l => l.startsWith('Badder 1 → Field')), 'no shot through a solid wall');
});

test('a bowman beside the survivor still shoots; a creature with natural weapons still bites', () => {
    let s = fight({ weapon: 'arrow', place: a => a.id === 'player' ? { x: 5, y: 5 } : { x: 6, y: 5 } });
    s = pass(s);
    assert.ok(s.log.some(l => l.startsWith('Badder 1 → Field: d20')));
    assert.equal(at(s, 'npc-1'), '6,5');
    let dog = fight({ creature: 'podog', place: a => a.id === 'player' ? { x: 5, y: 5 } : { x: 6, y: 5 } });
    dog = pass(dog);
    assert.ok(dog.log.some(l => l.startsWith('Podog 1 → Field: d20')));
});

test('companions use their attack powers at range: Heat Generation and Mental Blast when ready, weapon in between', () => {
    const heat = mutant(['physical-10'], 'Ember'), mind = mutant(['mental-24'], 'Sage');
    let s = fight({ allies: [heat, mind], place: a => a.id === 'player' ? { x: 1, y: 1 } : a.side === 'right' ? { x: 9, y: 5, hp: 400, maxHp: 400 } : a.name === 'Ember' ? { x: 5, y: 4 } : { x: 5, y: 6 } });
    const start = s.log.length;
    s = pass(s);
    const first = s.log.slice(start);
    assert.ok(first.some(l => l.startsWith('Ember: power attack d20')), 'Heat Generation from 12 m');
    assert.ok(first.some(l => l.startsWith('Sage → Badder 1:')), 'Mental Blast from 12 m');
    assert.equal(at(s, s.actors.find(a => a.name === 'Ember').id), '5,4', 'no need to move');
    const mark = s.log.length;
    s = pass(s, 6);
    assert.ok(!s.log.slice(mark).some(l => l.startsWith('Ember: power attack')), 'recovering: no second beam the next round');
});

test('Sonic Attack is used only when no friend stands inside it', () => {
    const sonic = mutant(['physical-42'], 'Echo');
    const run = heroAt => { let s = fight({ allies: [sonic], place: a => a.id === 'player' ? heroAt : a.side === 'right' ? { x: 8, y: 5, hp: 400, maxHp: 400 } : { x: 6, y: 5 } }); const n = s.log.length; s = pass(s); return s.log.slice(n).join(' | '); };
    assert.doesNotMatch(run({ x: 5, y: 5 }), /sonic|Field takes/i, 'the survivor is 3 m away: held back');
    const alone = run({ x: 0, y: 0 });
    assert.match(alone, /Badder 1 takes \d+ damage/);
    assert.doesNotMatch(alone, /Field takes/);
});
