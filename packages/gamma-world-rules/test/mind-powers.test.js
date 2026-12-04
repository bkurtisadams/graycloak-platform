import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const mutant = (ids, ms = 16) => { const base = gw.generateCharacter({ species: 'psh', name: 'Mind', rng: () => .5 }); const c = gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'hide', weaponId: 'long-sword' }); return { ...c, mutations: [...c.mutations, ...ids], attributes: { ...c.attributes, MS: ms } }; };
const fight = (c, opts = {}) => { const s = gw.beginInteractive(gw.createEncounter(c, { creature: 'badder', count: 2, meeting: false, surprisePossible: false, ...opts }), { rng: () => .5 }); const p = s.actors[0]; s.actors.filter(a => a.side === 'right').forEach((b, i) => Object.assign(b, { x: p.x + 1 + i, y: p.y })); return s; };
const cmd = (s, c, r = () => .5) => gw.interactiveCommand(s, { ...c, expectedRevision: s.revision }, { rng: r });
const end = s => gw.interactiveCommand(s, { type: 'end', expectedRevision: s.revision }, { rng: () => .5 });
const foes = s => s.actors.filter(a => a.side === 'right' || a.trueSide === 'right');

test('Death Field: everyone within 20 m, friend and foe, drained to 1; the user lies drained d20 rounds; twice a day', () => {
    let s = fight(mutant(['mental-5']), { allies: [{ ...mutant([]), companionId: 'pal' }] });
    const pal = s.actors.find(a => a.ally); Object.assign(pal, { x: s.actors[0].x, y: s.actors[0].y + 1 });
    s = cmd(s, { type: 'attack', action: 'mental-5' }, () => .5);
    for (const b of foes(s)) assert.equal(b.hp, 1);
    assert.equal(s.actors.find(a => a.ally).hp, 1, 'friend and foe alike');
    assert.equal(gw.helplessOf(s.actors[0]).why, 'drained');
    assert.equal(gw.helplessOf(s.actors[0]).until - s.seconds, 11 * 10, 'd20 11 rounds');
    const p = structuredClone(s.actors[0]); p.powerUses['mental-5'].push(s.clock ?? 0);
    assert.match(gw.powerBlock({ ...s, actors: [p] }, p, 'mental-5'), /twice a day/);
});

test('Life Leech: 6 from each intelligent being in range, healing the user first, then leeched life that soaks damage', () => {
    let s = fight(mutant(['mental-20'], 16));
    assert.equal(gw.lifeLeechRange(s.actors[0]), 22, '10 m + 3 m per 4 MS');
    s.actors[0].hp -= 4;
    const before = s.actors[0].hp;
    s = cmd(s, { type: 'attack', action: 'mental-20' });
    const me = s.actors[0];
    assert.equal(me.hp, before + 4, 'heals the damage first');
    assert.equal(me.leech.points, 8, 'the other 8 held as leeched life');
    assert.match(s.log.join(' '), /drains 12 points: 4 heal Mind, 8 held as leeched life/);
    assert.deepEqual(foes(s).map(b => b.maxHp - b.hp), [6, 6]);
});

test('Pyrokinesis: a die more each round on the same target; another action breaks it; robots are untouched', () => {
    let s = fight(mutant(['mental-35']));
    const b = foes(s)[0]; Object.assign(b, { hp: 300, maxHp: 300 });
    s = cmd(s, { type: 'attack', action: 'mental-35', targetId: b.id }, () => .99);
    assert.equal(s.cards.at(-1).damage.dice, '1d6');
    s = end(s);
    delete s.actors[0].hurtAt; // (the Badders' blows would break it; here they missed)
    s = cmd(s, { type: 'attack', action: 'mental-35', targetId: b.id }, () => .99);
    assert.match(s.cards.at(-1).damage.dice, /^2d6/);
    const hurtNow = structuredClone(s); hurtNow.actors[0].hurtAt = hurtNow.seconds + 1;
    const broke = cmd(end(hurtNow), { type: 'attack', action: 'mental-35', targetId: b.id }, () => .99);
    assert.equal(broke.cards.at(-1).damage.dice, '1d6', 'being hurt breaks the concentration');
    assert.match(broke.log.join(' '), /hurt since last round: back to 1d6/, 'the log says why');
    const f = structuredClone(s); f.actors[0].focus.dice = 10;
    const t = end(f); const g = cmd(t, { type: 'attack', action: 'mental-35', targetId: b.id }, () => .99);
    if (g.actors[0].focus.dice === 10) assert.match(g.cards.at(-1).damage.dice, /^10d6/, '10d6 from the 10th round on');
    assert.match(gw.powerBlock(s, s.actors[0], 'mental-35', { ...b, species: 'robot' }), /no effect on robots/);
});

test('Molecular Disruption: 5% per MS on the living, nothing remains; the user is spent either way', () => {
    let s = fight(mutant(['mental-29'], 15));
    const b = foes(s)[0];
    const hit = cmd(s, { type: 'attack', action: 'mental-29', targetId: b.id }, () => .7);
    const t = hit.actors.find(a => a.id === b.id);
    assert.equal(t.hp, 0); assert.equal(t.disintegrated, true);
    assert.match(hit.cards.at(-1).basis, /5 x MS 15 = 75%/);
    assert.equal(hit.actors[0].hp, 1); assert.ok(hit.actors[0].weakUntil > 0); assert.ok(hit.actors[0].disruptReadyAt > 0);
    const miss = cmd(s, { type: 'attack', action: 'mental-29', targetId: b.id }, () => .8);
    assert.ok(miss.actors.find(a => a.id === b.id).hp > 0);
    assert.equal(miss.actors[0].hp, 1, 'spent whether it works or not');
    assert.match(gw.powerBlock(s, s.actors[0], 'mental-29', { ...b, large: true }), /too massive/);
});

test('Mental Control: the host fights on your side while your body lies still; its knock-out is yours; the fight ending frees it', () => {
    const c = mutant(['mental-25'], 18);
    let s = gw.beginSequenced(gw.createEncounter(c, { creature: 'badder', count: 2, meeting: false, surprisePossible: false }), { rng: () => .5 });
    const p = s.actors[0]; s.actors.filter(a => a.side === 'right').forEach((b, i) => Object.assign(b, { x: p.x + 1 + i, y: p.y }));
    s.sequence.activeId = 'player';
    const b = foes(s)[0];
    assert.match(gw.powerBlock({ ...s, sequence: null }, p, 'mental-25'), /turn-by-turn/);
    s = cmd(s, { type: 'attack', action: 'mental-25', targetId: b.id }, () => .99);
    const host = () => s.actors.find(a => a.id === b.id), me = () => s.actors[0];
    assert.equal(host().side, 'left'); assert.equal(host().controlledBy, 'player');
    assert.equal(gw.helplessOf(me()).why, 'in another body');
    assert.match(gw.powerBlock(s, me(), 'mental-25'), /once a day/);
    assert.ok(gw.availableActions(host()).some(a => a.id === 'release'));
    // Letting go on the host's turn.
    const g = structuredClone(s); g.sequence.activeId = b.id; g.turn = { ...g.turn, action: null }; g.actors.find(a => a.id === b.id).acted = false;
    const freed = cmd(g, { type: 'attack', action: 'release' });
    assert.equal(freed.actors.find(a => a.id === b.id).side, 'right');
    assert.equal(gw.helplessOf(freed.actors[0]), null);
    // The host killed: the controller dies with it.
    const k = structuredClone(s), other = k.actors.find(a => a.side === 'right'); k.sequence.activeId = other.id; k.turn = { ...k.turn, action: null }; other.acted = false;
    k.actors.find(a => a.id === b.id).hp = 1;
    const dead = cmd(k, { type: 'attack', action: 'weapon', mode: 'melee', targetId: b.id }, () => .99);
    assert.equal(dead.actors.find(a => a.id === b.id).hp, 0);
    assert.equal(dead.actors[0].hp, 0);
    assert.match(dead.log.join(' '), /Mind dies with the body Mind held/);
});
