import test from 'node:test';
import { helplessOf } from '../conditions.js';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { robotDefinition, robotEncounter, playableRobot, ROBOT_TABLE, specialEncounter } from '../content/index.js';

const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const seq = values => { let i = 0; return () => values[i++ % values.length]; };
const base = gw.generateCharacter({ species: 'psh', name: 'Field', rng: () => .5 }), hero = gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' });
const send = (s, command, seed = 5) => gw.interactiveCommand(s, { ...command, expectedRevision: s.revision }, { rng: seeded(seed) });
// The robotoid on an open field, the survivor holding first strike.
function field({ mode = 'programmed', meeting = true, allies = [], place = a => a.id === 'player' ? { x: 2, y: 5 } : a.side === 'right' ? { x: 12, y: 5 } : { x: 2, y: 6 }, seed = 3 } = {}) {
    const definition = robotDefinition('security-robotoid', mode);
    let s = gw.createEncounter(hero, { creature: 'security-robotoid', definition, meeting, allies, surprisePossible: false, field: { width: 15, height: 11, ground: 'open', blocked: [], cover: [], labels: [] }, rng: seeded(seed) });
    s = { ...s, order: { ...s.order, first: 'left' }, actors: s.actors.map(a => ({ ...a, ...place(a) })) };
    return gw.beginInteractive(s, { rng: seeded(seed) });
}
const fightOut = (s, limit = 60) => { for (let n = 0; n < limit && s.status === 'active'; n++) s = send(s, { type: 'end' }, n + 7); return s; };

test('the security robotoid is played as printed: 12 hit dice (72 hit points), AC 2, 96 kph, 2200 experience', () => {
    const d = robotDefinition('security-robotoid');
    assert.deepEqual([d.hp, d.hd, d.ac, d.robotKph, d.xp, d.species, d.fearless], [72, 12, 2, 96, 2200, 'robot', true]);
    assert.deepEqual(Object.keys(d.kit), ['paralysis', 'slug', 'gas']);
    assert.equal(d.kit.gas.count, 4);
    assert.equal(robotDefinition('medical-robotoid'), null, 'not played yet');
    assert.equal(playableRobot('think-tank'), false, 'cannot be attacked');
    const s = field(), r = s.actors.find(a => a.side === 'right');
    assert.equal(gw.movementLimit(r), 96 * 2.8, 'kph converted, moves and fires in the same round');
});

test('a Robotic Unit result is an even 1-18 over the printed list; d6 of 6 is a wild unit', () => {
    const roll = (n, mode) => robotEncounter(seq([(n - .5) / 18, (mode - .5) / 6]));
    assert.equal(roll(12, 1).id, 'security-robotoid');
    assert.equal(roll(12, 1).mode, 'programmed');
    assert.deepEqual([roll(12, 6).mode, roll(12, 6).hostile], ['wild', true]);
    assert.equal(roll(1, 1).id, ROBOT_TABLE[0]);
    assert.equal(roll(1, 1).definition, null, 'a light cargo lifter is only a sighting');
    const e = specialEncounter('Robotic Unit', null, 'psh', seq([11.5 / 18, .1]));
    assert.deepEqual([e.key, e.count, e.hostile], ['security-robotoid', 1, false]);
});

test('a programmed robotoid makes no reaction roll: it watches until someone turns to violence', () => {
    const s = field();
    assert.deepEqual(gw.meetingOptions(s), { talk: false, gift: false, attack: true, leave: true, result: { programmed: true } });
    assert.match(s.log.join(' '), /sensors on you and waits/);
    assert.ok(!/Reaction: 2d6/.test(s.log.join(' ')));
    assert.equal(send(s, { type: 'meet', choice: 'leave' }).status, 'withdrawn');
    assert.equal(field({ mode: 'wild', meeting: false }).meeting, null);
});

test('attacked, it subdues rather than kills: the survivor ends helpless with no wounds from it', () => {
    let s = send(field(), { type: 'meet', choice: 'attack' });
    s = fightOut(s);
    const p = s.actors.find(a => a.id === 'player');
    assert.equal(s.status, 'subdued');
    assert.equal(p.hp, p.maxHp);
    assert.ok(['paralysed', 'unconscious', 'stunned'].includes(helplessOf(p).why));
    assert.ok(s.subdued.minutes >= 1);
    assert.match(s.log.join(' '), /side is subdued and lies helpless/);
});

test('helpless foes are left alone; two foes close together draw a stun gas grenade', () => {
    const dog = gw.generateCompanion({ species: 'animal', stock: 'dog', name: 'Rex' });
    // Rex is rooted to the spot beside the survivor so the two stand inside one cloud.
    let s = field({ allies: [dog], place: a => a.id === 'player' ? { x: 2, y: 5 } : a.side === 'right' ? { x: 12, y: 5 } : { x: 2, y: 6, normalMove: 0 } });
    s = send(s, { type: 'meet', choice: 'attack' });
    s = fightOut(s);
    const log = s.log.join(' | ');
    assert.match(log, /fires a stun gas grenade/);
    assert.equal(s.status, 'subdued');
    assert.ok(s.actors.filter(a => a.side === 'left').every(a => a.hp > 0), 'no one killed');
});

test('stunning damage knocks out at half hit points and never touches hit points; the helpless wake on the fight clock', () => {
    let s = send(field({ place: a => a.id === 'player' ? { x: 2, y: 5 } : { x: 12, y: 5 } }), { type: 'meet', choice: 'attack' });
    const r = s.actors.find(a => a.side === 'right');
    r.kit = { slug: { name: 'slug projector', dice: 3, range: 60 } };
    s = fightOut(s, 200);
    const p = s.actors.find(a => a.id === 'player');
    assert.equal(s.status, 'subdued');
    assert.equal(helplessOf(p).why, 'unconscious');
    assert.ok(p.stun >= Math.ceil(p.maxHp / 2));
    assert.equal(p.hp, p.maxHp);
    assert.ok(s.subdued.minutes >= 1 && s.subdued.minutes <= 6);
});

test('the robotoid never breaks, gets no dying stroke, and is worth 2200 experience when destroyed', () => {
    let s = send(field({ place: a => a.id === 'player' ? { x: 2, y: 5 } : { x: 3, y: 5 } }), { type: 'meet', choice: 'attack' });
    const r = s.actors.find(a => a.side === 'right');
    r.hp = 1;
    s = gw.interactiveCommand(s, { type: 'attack', targetId: r.id, action: 'weapon', mode: 'melee', expectedRevision: s.revision }, { rng: () => .99 });
    if (s.status === 'active') s = send(s, { type: 'end' });
    assert.equal(s.status, 'victory');
    assert.equal(s.xpAwarded, 2200);
    assert.ok(!/morale/.test(s.log.join(' ')));
    assert.ok(!/dying stroke/.test(s.log.join(' ')));
});
