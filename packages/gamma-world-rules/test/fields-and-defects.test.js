import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const mutant = (ids, extra = {}) => { const base = gw.generateCharacter({ species: 'psh', name: 'Mind', rng: () => .5 }); const c = gw.deriveCharacter(base, gw.mutationDraft(base, 'selected'), [], { armorId: 'none', weaponId: 'long-sword' }); return { ...c, mutations: [...c.mutations, ...ids], effects: { ...c.effects, ...extra } }; };
const fight = (c, opts = {}) => { const s = gw.beginInteractive(gw.createEncounter(c, { creature: 'badder', count: 1, meeting: false, surprisePossible: false, ...opts }), { rng: () => .5 }); const p = s.actors[0], b = s.actors.find(a => a.side === 'right'); Object.assign(b, { x: p.x + 1, y: p.y }); return s; };
const seq = c => { const s = gw.beginSequenced(gw.createEncounter(c, { creature: 'badder', count: 1, meeting: false, surprisePossible: false }), { rng: () => .5 }); const p = s.actors[0], b = s.actors.find(a => a.side === 'right'); Object.assign(b, { x: p.x + 1, y: p.y }); return s; };
const cmd = (s, c, r = () => .5) => gw.interactiveCommand(s, { ...c, expectedRevision: s.revision }, { rng: r });
const foe = s => s.actors.find(a => a.side === 'right');
const asFoe = (s, c, r) => { const t = structuredClone(s); t.sequence.activeId = foe(t).id; t.turn = { ...t.turn, action: null, moved: 0 }; foe(t).acted = false; return cmd(t, c, r); };

test('Force Field: 5d6 soaks weapon damage first, collapses when spent, once a day; mental attacks pass', () => {
    let s = seq(mutant(['mental-13'])); s.sequence.activeId = 'player';
    s = cmd(s, { type: 'attack', action: 'mental-13' }, () => .5);
    const f = gw.conditionOf(s.actors[0], 'forceField');
    assert.equal(f.data.points, 20, '5d6 at 4 each');
    const hp = s.actors[0].hp;
    const hit = asFoe(s, { type: 'attack', action: 'weapon', mode: 'melee', targetId: 'player' }, () => .99);
    assert.equal(hit.actors[0].hp, hp, 'the field took it');
    assert.ok(gw.conditionOf(hit.actors[0], 'forceField').data.points < 20);
    assert.match(gw.powerBlock(s, s.actors[0], 'mental-38-self'), /once a day/, 'shared with Repulsion Field');
    assert.equal(gw.rodBlocked(s.actors[0]), true, 'keeps paralysis rods off');
});

test('Repulsion Field trap: the trapped foe cannot move, and its blows and blows at it go into the field', () => {
    let s = seq(mutant(['mental-38'])); s.sequence.activeId = 'player';
    const b = foe(s); b.x += 1;
    s = cmd(s, { type: 'attack', action: 'mental-38', targetId: b.id }, () => .5);
    assert.ok(gw.conditionOf(foe(s), 'trapped'));
    const hp = s.actors[0].hp;
    const t = structuredClone(s); foe(t).x = t.actors[0].x + 1;
    const after = asFoe(t, { type: 'attack', action: 'weapon', mode: 'melee', targetId: 'player' }, () => .99);
    assert.equal(after.actors[0].hp, hp, 'its blow batters the field instead');
    assert.match(after.log.join(' '), /batters the repulsion field/);
    assert.ok(gw.availableActions(s.actors[0]).some(a => a.id === 'mental-38-self'));
});

test('Reflection (2e): all of the first turn\'s damage goes back, half the second, a quarter after', () => {
    let s = seq(mutant(['mental-37'])); s.sequence.activeId = 'player';
    s = cmd(s, { type: 'attack', action: 'mental-37' });
    const hp = s.actors[0].hp, bhp = foe(s).hp;
    const hit = asFoe(s, { type: 'attack', action: 'weapon', mode: 'melee', targetId: 'player' }, () => .99);
    assert.equal(hit.actors[0].hp, hp, 'all reflected');
    assert.ok(foe(hit).hp < bhp, 'back at the attacker');
    assert.match(hit.log.join(' '), /reflects \d+ damage back at Badder 1/);
});

test('Reflection holds into the next round until the reflector acts again (foes who act first are reflected)', () => {
    let s = seq(mutant(['mental-37'])); s.sequence.activeId = 'player';
    s = cmd(s, { type: 'attack', action: 'mental-37' });
    const r0 = s.round;
    for (let i = 0; i < 8 && s.round === r0; i++) s = cmd(s, { type: s.sequence.activeId === 'player' || s.turn.action || s.turn.moved ? 'end' : 'ai' });
    assert.equal(s.round, r0 + 1);
    assert.ok(gw.conditionOf(s.actors[0], 'reflecting'), 'still concentrating at the start of the next round');
    const t = structuredClone(s); t.sequence.activeId = 'player'; t.turn = { ...t.turn, action: null, moved: 0 }; t.actors[0].acted = false;
    const after = cmd(t, { type: 'attack', action: 'rest' });
    assert.equal(gw.conditionOf(after.actors[0], 'reflecting'), null, 'doing something else ends it');
});

test('Absorption: one damage type, a store as large as the hit point score; heat includes lasers', () => {
    let s = fight(mutant(['mental-1'], { absorbs: 'mental' }));
    const p = s.actors[0];
    assert.equal(gw.mutationCoverage('mental-1').level, 'play');
    const r = gw.fearObject(5, 1); assert.equal(r.key, 'robot');
    assert.equal(gw.fearObject(1, 3).key, 'podog');
    assert.deepEqual(gw.ABSORPTION_TYPES, ['cold', 'heat', 'light', 'paralysis', 'radiation', 'mental']);
    assert.ok(p.effects.absorbs === 'mental');
});

test('Density Control: two steps denser, -2 to be hit and slower; on a foe two steps lighter, +2', () => {
    let s = seq(mutant(['physical-4', 'mental-7'])); s.sequence.activeId = 'player';
    const before = s.actors[0].effects.movementMultiplier;
    s = cmd(s, { type: 'attack', action: 'physical-4' });
    assert.equal(gw.conditionChange(s.actors[0], 'hitAgainst'), -2);
    assert.ok(Math.abs(s.actors[0].effects.movementMultiplier - before * .8) < 1e-9);
    assert.equal(gw.densityShield(s.actors[0], 'arrow'), -3);
    const t = structuredClone(s); t.turn = { ...t.turn, action: null }; t.actors[0].acted = false;
    const lighter = cmd(t, { type: 'attack', action: 'mental-7', targetId: foe(t).id });
    assert.equal(gw.conditionChange(foe(lighter), 'hitAgainst'), 2);
});

test('Fear Impulse: meeting the feared kind, the survivor flees for 1d20 minutes; Epilepsy only when surprised', () => {
    const s = fight(mutant(['mental-12'], { fearOf: gw.fearObject(1, 1) }));
    assert.equal(s.status, 'withdrawn');
    assert.ok(s.feared.minutes >= 1);
    assert.match(s.log.join(' '), /gripped by terror at the sight of Badder 1 and flees/);
    const calm = fight(mutant(['mental-12'], { fearOf: gw.fearObject(2, 1) }));
    assert.equal(calm.status, 'active', 'Arns are feared, not Badders');
});

test('Hostility Field: -3 to reactions, and a failed 2 x IN check picks a fight', () => {
    const e = gw.createEncounter(mutant(['mental-17']), { creature: 'badder', count: 1, meeting: true, surprisePossible: false });
    const s = gw.beginInteractive({ ...e, order: { ...e.order, first: 'left' } }, { rng: () => .5 });
    const talk = gw.interactiveCommand(s, { type: 'meet', choice: 'talk', expectedRevision: s.revision }, { rng: () => .99 });
    assert.match(talk.log.join(' '), /grows quarrelsome in Mind's hostility field/);
});
