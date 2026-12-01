import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

const seeded = (n = 1) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const hero = (mutations = [], weaponId = 'long-sword') => { const base = gw.generateCharacter({ species: 'psh', name: 'Gen', rng: () => .5 }); const g = gw.mutationDraft(base, 'selected'); return gw.deriveCharacter(base, g, [], { armorId: 'hide', weaponId, acquired: mutations }); };
const fight = (ch, foe = { x: 5, y: 5 }, cover = []) => {
    let s = gw.createEncounter(ch, { creature: 'badder', count: 1, surprisePossible: false, field: { width: 15, height: 11, ground: 'open', blocked: [], cover, labels: [] }, rng: seeded(3) });
    s = gw.beginInteractive({ ...s, order: { ...s.order, first: 'left' }, actors: s.actors.map(a => a.id === 'player' ? { ...a, x: 4, y: 5 } : { ...a, ...foe }) }, { rng: seeded(3) });
    return s;
};
const swing = (s, rng = seeded(5), mode = 'melee') => gw.interactiveCommand(s, { type: 'attack', action: 'weapon', targetId: s.actors[1].id, mode, expectedRevision: s.revision }, { rng });

test('a weapon attack leaves a card: weapon, roll, modifiers, matrix, damage and hit points after', () => {
    const s = swing(fight(hero()), () => .9), c = s.cards.at(-1);
    assert.deepEqual([c.attacker, c.target, c.via, c.kind, c.round], ['Gen', 'Badder 1', 'Long sword', 'attack', 1]);
    assert.equal(c.roll, 19);
    assert.equal(c.hit, true);
    assert.match(c.basis, /^WC 3 vs AC 4$/);
    assert.equal(c.damage.dice, 'd8');
    assert.equal(c.damage.total, s.actors[1].maxHp - s.actors[1].hp);
    assert.deepEqual([c.hp.now, c.hp.max], [s.actors[1].hp, s.actors[1].maxHp]);
    assert.ok(c.end > c.at && s.log.slice(c.at, c.end).some(l => /d20 19 vs/.test(l)), 'the card covers its own log lines');
});

test('modifiers are listed one by one: Dexterity, solid cover, long range', () => {
    const quick = { ...hero([], 'hand-axe'), attributes: { ...hero().attributes, DX: 17 } };
    const s = swing(fight(quick, { x: 14, y: 5 }, [{ x: 14, y: 5, kind: 'heavy' }]), seeded(5), 'missile'), c = s.cards.at(-1);
    assert.deepEqual(c.mods.map(m => [m.label, m.value]), [['DX', 2], ['cover', -3], ['long range', -5]]);
    assert.match(c.basis, /WC \d+ vs AC 4, 30 m/);
});

test('Increased Speed: the second blow is its own card and says why', () => {
    const s = swing(fight(hero(['physical-23'])), () => .2), mine = s.cards.filter(c => c.attacker === 'Gen');
    assert.equal(mine.length, 2);
    assert.equal(mine[1].note, 'Second blow (Increased Speed)');
});

test('a miss carries no damage; tests and saves still have the text lines', () => {
    const s = swing(fight(hero()), () => .01), c = s.cards.at(-1);
    assert.equal(c.hit, false);
    assert.equal(c.damage, undefined);
    assert.match(s.log.join(' '), /Gen → Badder 1: d20 1 vs \d+ MISS\./);
});
