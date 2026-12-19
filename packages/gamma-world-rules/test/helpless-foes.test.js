// v0.6.91: helpless foes between fights, the killing blow, paralytic poison, on-sight hostility and the reaction column.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { addCondition, helplessCondition } from '../conditions.js';

const mid = () => .5, high = () => .99;
const seeded = n => { let a = n >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const fighter = (species = 'psh', name = 'Tester') => { const base = gw.generateCharacter({ species, name, rng: mid }); return gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' }); };
const cmd = (s, c, rng = mid) => gw.interactiveCommand(s, { ...c, expectedRevision: s.revision }, { rng });
const sceneFight = (ch, foe, clock, more = {}) => gw.beginInteractive(gw.createEncounter(ch, { creature: 'straggler', count: 1, meeting: false, surprisePossible: false, clock,
    field: { width: 12, height: 12, blocked: [], cover: [], labels: [], player: { x: 5, y: 5 }, sceneActors: [foe] }, ...more }), { rng: mid });
const humanoid = () => ({ ...fighter('psh'), species: 'humanoid' });

test('a foe stunned in one fight wakes on the campaign clock, not on the next fight\'s own seconds', () => {
    const ch = humanoid(), foe = gw.createSceneEnemy('straggler', 'scene-1', 6, 5, { rng: mid });
    let s = sceneFight(ch, foe, 1000); s.actors[0].rope = false;
    addCondition(s.actors[1], helplessCondition('stunned', s.seconds + 600));
    s = cmd(s, { type: 'end' });                                   // the command stamps the campaign time the stun ends
    const kept = s.actors.find(a => a.id === 'scene-1');
    assert.equal(gw.conditionOf(kept, 'helpless').data.untilClock, 1600);
    const soon = gw.createEncounter(ch, { creature: 'straggler', count: 1, clock: 1300, field: { width: 12, height: 12, blocked: [], player: { x: 5, y: 5 }, sceneActors: [structuredClone(kept)] } });
    assert.equal(gw.helplessOf(soon.actors[1]).until, 300, 'five minutes later it has five minutes left');
    const later = gw.createEncounter(ch, { creature: 'straggler', count: 1, clock: 1700, field: { width: 12, height: 12, blocked: [], player: { x: 5, y: 5 }, sceneActors: [structuredClone(kept)] } });
    assert.equal(gw.helplessOf(later.actors[1]), null, 'past its time it is on its feet again');
    // A stun saved before v0.6.91 carries no campaign time: it ends rather than lasting for ever.
    const old = structuredClone(kept); delete old.conditions[0].data.untilClock;
    const freed = gw.createEncounter(ch, { creature: 'straggler', count: 1, clock: 1001, field: { width: 12, height: 12, blocked: [], player: { x: 5, y: 5 }, sceneActors: [old] } });
    assert.equal(gw.helplessOf(freed.actors[1]), null);
});

test('a stunned or paralysed foe can be tied up, and a helpless or bound foe can be given a killing blow', () => {
    const ch = humanoid(), make = (why, rope) => { const foe = gw.createSceneEnemy('straggler', 'scene-1', 6, 5, { rng: mid }); const s = sceneFight(ch, foe, 0); s.actors[0].rope = rope; addCondition(s.actors[1], helplessCondition(why, s.seconds + 600)); return s; };
    for (const why of ['stunned', 'paralysed', 'unconscious and paralysed']) {
        const tie = gw.combatActions(make(why, true), null).find(a => a.id === 'tieUp');
        assert.equal(tie?.enabled, true, why);
    }
    const s = make('stunned', false), blow = gw.combatActions(s, null).find(a => a.id === 'finish');
    assert.equal(blow.enabled, true); assert.match(blow.label, /Killing blow/);
    const done = cmd(cmd(s, blow.command), { type: 'end' });
    assert.equal(done.actors[1].hp, 0);
    assert.equal(done.status, 'victory');
    assert.equal(done.xpAwarded, done.actors[1].maxHp, 'a foe killed this way is worth its experience');
    // Not on a foe who stands.
    const up = sceneFight(ch, gw.createSceneEnemy('straggler', 'scene-1', 6, 5, { rng: mid }), 0);
    assert.equal(gw.combatActions(up, null).some(a => a.id === 'finish'), false);
    assert.throws(() => gw.interactivePlan(up, 'finish', 'scene-1'), /helpless or bound/);
});

test('with rope a stunned foe is a prisoner when the fight is won; without rope the fight stays open', () => {
    const ch = humanoid(), make = rope => { const foe = gw.createSceneEnemy('straggler', 'scene-1', 9, 5, { rng: mid }); const s = sceneFight(ch, foe, 0); s.actors[0].rope = rope; addCondition(s.actors[1], helplessCondition('stunned', s.seconds + 600)); return s; };
    const tied = cmd(make(true), { type: 'end' });
    assert.equal(tied.status, 'victory'); assert.equal(tied.actors[1].captive, true); assert.equal(tied.xpAwarded, tied.actors[1].maxHp);
    let s = cmd(make(false), { type: 'end' });
    assert.equal(s.status, 'active'); assert.equal(s.round, 2);
    s = cmd(s, { type: 'end' });
    assert.equal(s.status, 'active', 'it stays open round after round');
    assert.equal(s.log.filter(l => /no rope to bind/.test(l)).length, 1, 'and says why once');
});

test('paralytic poison paralyses for 20 minutes less Constitution; a companion standing keeps the fight going', () => {
    const dice = seeded(7), ch = fighter('psh', 'Leader'), ally = { ...gw.generateCompanion({ species: 'animal', stock: 'dog', name: 'Burr', rng: dice }), companionId: 'c1' };
    const definition = { name: 'Soul Besh', ac: 8, hd: 10, move: 9, ms: null, dx: 10, intelligent: false, large: false, natural: [1, 6], poison: { intensity: 18, paralytic: true }, drain: 12 };
    let s = gw.beginInteractive(gw.createEncounter(ch, { creature: 'soul-besh', definition, allies: [ally], count: 1, surprisePossible: false, rng: dice }), { rng: dice });
    for (let i = 0; i < 60 && s.status === 'active' && !gw.helplessOf(s.actors[0]) && !gw.helplessOf(s.actors[1]); i++) s = cmd(s, { type: 'end' }, dice);
    const struck = s.actors.find(a => gw.helplessOf(a));
    assert.ok(struck, 'someone was bitten');
    assert.equal(gw.helplessOf(struck).why, 'paralysed');
    assert.ok(struck.hp > 0, 'paralysed, not killed');
    assert.equal(Math.round((gw.helplessOf(struck).until - s.seconds) / 60) <= 20 - struck.attributes.CN + 1, true);
    assert.match(s.log.join(' '), new RegExp(`${struck.name} is paralysed for ${Math.max(1, 20 - struck.attributes.CN)} minute`));
    assert.doesNotMatch(s.log.join(' '), /no companion to intervene/);
});

test('Iron Society stragglers attack a Pure Strain Human on sight and meet a humanoid on the reaction roll', () => {
    const open = ch => gw.createEncounter(ch, { creature: 'straggler', count: 2, meeting: true, rng: seeded(3) });
    const psh = open(fighter('psh'));
    assert.equal(psh.meeting, null);
    assert.match(psh.log.join(' '), /attack on sight: the Iron Society is bent on destroying Pure Strain Humans/);
    const mutant = open(humanoid());
    assert.equal(mutant.meeting.open, true); assert.equal(mutant.meeting.people, 'humanoid');
});

test('the reaction roll reads the character-type column of whoever is met', () => {
    const roll = (ch, people) => { const definition = { name: 'Tribesman', plural: 'Tribesmen', meeting: 'roll', speaks: true, intelligent: true, ac: 8, hd: 10, move: 12, ms: null, dx: 10, weapon: 'spear', large: false, people };
        const dice = seeded(11); let s = gw.beginInteractive(gw.createEncounter(ch, { creature: 'tribesmen', definition, count: 1, meeting: true, surprisePossible: false, rng: dice }), { rng: dice });
        if (!s.meeting.result) s = cmd(s, { type: 'meet', choice: 'talk' }, dice);
        return s.meeting.result.modifier - gw.charisma(ch.attributes.CH).reaction; };
    const psh = fighter('psh'), hum = humanoid(), animal = { ...fighter('psh'), species: 'animal' };
    assert.deepEqual([roll(psh, 'psh'), roll(psh, 'humanoid'), roll(psh, 'animal')], [0, -1, -1]);
    assert.deepEqual([roll(hum, 'psh'), roll(hum, 'humanoid'), roll(hum, 'animal')], [-1, 0, -1]);
    assert.deepEqual([roll(animal, 'psh'), roll(animal, 'humanoid'), roll(animal, 'animal')], [-2, -1, 0]);
});

// v0.6.92 (audit bug 11).
test('when companions win while the survivor lies helpless, the survivor still gains the experience; a dead one does not', () => {
    const make = () => { const dice = seeded(7), ch = fighter('psh', 'Leader'), ally = { ...gw.generateCompanion({ species: 'animal', stock: 'dog', name: 'Burr', rng: dice }), companionId: 'c1' };
        return gw.beginInteractive(gw.createEncounter(ch, { creature: 'badder', allies: [ally], count: 1, meeting: false, surprisePossible: false, rng: dice }), { rng: dice }); };
    const down = make(), foe = down.actors.find(a => a.side === 'right');
    addCondition(down.actors[0], helplessCondition('unconscious', down.seconds + 600)); foe.hp = 0;
    const won = cmd(down, { type: 'end' });
    assert.equal(won.status, 'victory');
    assert.equal(won.xpAwarded, foe.maxHp);
    assert.equal(won.actors[0].experience, foe.maxHp);
    const dead = make(), foe2 = dead.actors.find(a => a.side === 'right');
    dead.actors[0].hp = 0; foe2.hp = 0;
    const lost = cmd(dead, { type: 'end' });
    assert.equal(lost.status, 'victory'); assert.equal(lost.xpAwarded, 0);
});
