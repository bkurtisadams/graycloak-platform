// adnd-party-client.test.mjs — gcc/adnd-party.js: the march's arithmetic (no database).

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const P = createRequire(import.meta.url)('../../gcc/adnd-party.js');
const HM = createRequire(import.meta.url)('../../gcc/adnd-henchmen.js');

test('the party moves at its slowest member, followers included', () => {
  const cards = {
    a: { name: 'Aldric', move: 12, followers: [{ name: 'Porter', kind: 'porter', move: 9, hp: 4 }] },
    b: { name: 'Bram', move: 6 },
  };
  assert.deepEqual(P.pace(cards), { move: 6, who: ['Bram'] });
  cards.b.move = 12;
  assert.deepEqual(P.pace(cards), { move: 9, who: ['Porter'] });
  cards.c = { name: 'Cora', move: 9 };
  assert.deepEqual(P.pace(cards), { move: 9, who: ['Porter', 'Cora'] });
});

test('the dead and the fallen do not slow the march', () => {
  const cards = [
    { name: 'Aldric', move: 12, followers: [{ name: 'Slain man-at-arms', move: 6, hp: 0 }] },
    { name: 'Dead dwarf', move: 6, status: 'dead' },
  ];
  assert.deepEqual(P.pace(cards), { move: 12, who: ['Aldric'] });
  assert.equal(P.pace([]), null);
  assert.equal(P.pace([{ name: 'No move' }]), null);
});

test('miles a day follow the travel ruling (MR x 0.20 / 0.15 / 0.10)', () => {
  assert.equal(P.milesPerDay(12, 'normal'), 24);
  assert.ok(Math.abs(P.milesPerDay(12, 'rugged') - 18) < 1e-9);
  assert.equal(P.milesPerDay(12, 'very-rugged'), 12);
  assert.equal(P.milesPerDay(6, 'unknown'), 12);
});

test('a leader who leaves hands the crown to the earliest joiner', () => {
  const party = { leader: 'b', roster: ['a', 'b', 'c'], members: { a: 'u1', b: 'u2', c: 'u3' } };
  assert.deepEqual(P.without(party, 'b'), { roster: ['a', 'c'], members: { a: 'u1', c: 'u3' }, leader: 'a' });
  assert.deepEqual(P.without(party, 'c'), { roster: ['a', 'b'], members: { a: 'u1', b: 'u2' }, leader: 'b' });
  assert.deepEqual(P.without({ leader: 'a', roster: ['a'], members: { a: 'u1' } }, 'a'), { roster: [], members: {}, leader: null });
});

test('the later date wins when a PC joins', () => {
  assert.equal(P.laterAbs(1000, 2000), 2000);
  assert.equal(P.laterAbs(3000, 2000), 3000);
  assert.equal(P.laterAbs(undefined, 2000), 2000);
  assert.equal(P.laterAbs(1000, NaN), 1000);
});

test('leader and travelling checks', () => {
  const party = { leader: 'a', members: { a: 'u1', b: 'u2' } };
  assert.equal(P.isLeader(party, 'u1'), true);
  assert.equal(P.isLeader(party, 'u2'), false);
  assert.equal(P.travelling(party), false);
  assert.equal(P.travelling(Object.assign({ journey: { to: '12,7' } }, party)), true);
});

test('Greyhawk dates from the game clock', () => {
  const abs = (569 * 364 + 347) * 1440 + 9 * 60;
  assert.equal(P.dateText(abs), 'Sunsebb 12, 569 CY');
  assert.equal(P.dayText(abs), 'Sunsebb 12');
  assert.equal(P.partOfDay(abs), 'morning');
  assert.equal(P.dayText(569 * 364 * 1440), 'Needfest 1');
  assert.deepEqual(P.fromAbs(abs), { year: 569, doy: 347, min: 540 });
});

test('a player is away when his page has not been seen for three minutes', () => {
  const now = 1_000_000;
  assert.equal(P.isAway({ seen: now - 60_000 }, now), false);
  assert.equal(P.isAway({ seen: now - 4 * 60_000 }, now), true);
  assert.equal(P.isAway({}, now), true);
});

test('party frames list henchmen one by one and group hirelings under their PC', () => {
  const cards = {
    t: { name: 'Testor of Hommlet', followers: [
      { name: 'Jorn', kind: 'henchman', role: 'Fighter 1', hp: 7, hpMax: 10 },
      { name: 'Aldo', kind: 'soldier', role: 'Man-at-arms', hp: 5, hpMax: 6, wage: '2 gp a month' },
      { name: 'Brin', kind: 'soldier', role: 'Man-at-arms', hp: 4, hpMax: 5, wage: '2 gp a month' },
      { name: 'Wat', kind: 'porter', role: 'Porter', hp: 3, hpMax: 3 },
    ] },
    m: { name: 'Mirela Ashwood' },
  };
  const rows = P.followerRows(cards, ['t', 'm']);
  assert.deepEqual(rows.map(r => [r.name, r.sub]), [
    ['Jorn', 'Henchman of Testor'],
    ['Man-at-arms \u00d72', 'Hired by Testor \u00b7 2 gp a month'],
    ['Wat', 'Hired by Testor'],
  ]);
  assert.equal(rows[1].hp, 9);
  assert.equal(rows[1].hpMax, 11);
});

test('campaign henchmen: class ids, roster links and what the published sheet leaves out', () => {
  assert.deepEqual(HM.classesOf({ characterClass: 'Fighter/Magic-User' }), ['fighter', 'magic-user']);
  assert.deepEqual(HM.classesOf({ characterClass: 'Cleric' }), ['cleric']);
  assert.deepEqual(HM.classesOf({}), ['fighter']);
  const camps = [{ characters: [{ _id: 'kris' }, { _id: 'jorn', henchman: true, henchmanOf: 'kris' }, { _id: 'old', henchman: true }] }];
  assert.deepEqual(HM.henchmenIn(camps), { jorn: 'kris' });
  const sheet = HM.sheetOf({ characterName: 'Jorn', portrait: 'data:x', items: [{ name: 'Spear' }] });
  assert.equal(sheet.portrait, undefined);
  assert.equal(sheet.items[0].name, 'Spear');
});
