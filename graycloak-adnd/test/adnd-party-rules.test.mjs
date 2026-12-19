// adnd-party-rules.test.mjs — AD&D/OSRIC travelling parties, rules v29 (Dec 2026)
//
// campaigns/{id}/parties against the Firestore emulator, driven through gcc/adnd-party.js where a browser would be.
// What matters: members are GCC character ids bound to the player who joined with them; a join needs the leader's
// invitation naming that player; the later date wins on joining; only the leader passes the crown or moves the party;
// the date never runs backwards; a party on a journey takes no joins or leaves; a leader who leaves hands the crown
// to the earliest joiner; a PC is never in two parties; each member's card is written by its player or the leader.
// v28: cards carry the player's name, ready / wait and last seen; the leader writes the plan; the party log (journal
// and chat) takes entries only from members, as themselves.
// v29: a card may carry a short sheet; the leader records days rested, never lower; the roster lists the campaign's
// characters with the player each invitation would go to.
// v31: the campaign's GM acts for any party — moves it, passes its crown, updates cards, writes its log.
// v30: campaign henchmen — the GM publishes a henchman's sheet; only the master's player writes it back, sheet only.
//
// Requires the emulator (test-rules.bat starts it). Skipped when it is not running, so `npm test` still passes.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

const P = createRequire(import.meta.url)('../../gcc/adnd-party.js');
const HM = createRequire(import.meta.url)('../../gcc/adnd-henchmen.js');
const RULES = fs.readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8');
const PROJECT_ID = 'graycloaks-campaign-corner';
const HOST = '127.0.0.1';
const PORT = 8080;

const GM = 'uid-gm', KURT = 'uid-kurt', BOB = 'uid-bob', CAROL = 'uid-carol', OUTSIDER = 'uid-outsider';
const CAMP = 'camp-gw';
const ALDRIC = 'gcc-aldric', BRAM = 'gcc-bram', CORA = 'gcc-cora', DORN = 'gcc-dorn';
const DAY = 1440;

async function emulatorRunning() {
  try {
    const response = await fetch(`http://${HOST}:${PORT}/emulator/v1/projects/${PROJECT_ID}:ruleCoverage.html`);
    if (!response.ok) return false;
    const body = await response.text();
    return !body.includes('Unsupported method') && response.headers.get('content-type') !== null;
  } catch {
    return false;
  }
}
const available = await emulatorRunning();

test('AD&D party rules', { skip: available ? false : `Firestore emulator not answering on ${HOST}:${PORT}` }, async (t) => {
  const env = await initializeTestEnvironment({ projectId: PROJECT_ID, firestore: { rules: RULES, host: HOST, port: PORT } });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc(`campaigns/${CAMP}`).set({ ownerUid: GM, system: 'adnd' });
    for (const uid of [KURT, BOB, CAROL]) await db.doc(`campaigns/${CAMP}/players/${uid}`).set({ joinedAt: 1 });
  });

  const dbs = {};
  const raw = uid => (dbs[uid] = dbs[uid] || env.authenticatedContext(uid).firestore());
  const as = uid => { P.useDb(raw(uid), uid); return P; };
  const nobody = env.unauthenticatedContext().firestore();
  const kurt = raw(KURT), bob = raw(BOB), carol = raw(CAROL), gm = raw(GM), outsider = raw(OUTSIDER);
  let pid = null;
  const party = () => `campaigns/${CAMP}/parties/${pid}`;
  const seat = id => `campaigns/${CAMP}/partyMembers/${id}`;
  const card = id => `${party()}/cards/${id}`;
  const invite = id => `${party()}/invites/${id}`;
  const now = async () => {
    let data = null;
    await env.withSecurityRulesDisabled(async (ctx) => { const s = await ctx.firestore().doc(party()).get(); data = s.exists ? s.data() : null; });
    return data;
  };
  const aldricCard = { name: 'Aldric', cls: 'fighter', level: 3, hp: 22, hpMax: 22, move: 9, followers: [{ name: 'Wat', kind: 'porter', move: 12, hp: 3 }] };

  await t.test('actor sharing: only the campaign owner publishes and only the specified member reads',async()=>{
    const path='campaigns/'+CAMP+'/actorReaders/'+KURT+'/cards';
    const meta='campaigns/'+CAMP+'/actorAccess/val';
    const card=path+'/val', limited={name:'Val',level:'limited',type:'pc'};
    await assertSucceeds(gm.doc(meta).set({revision:1,readers:[]}));
    await assertFails(kurt.doc(meta).get());
    await assertFails(bob.doc(meta).set({revision:2}));
    await assertFails(gm.doc(card).set({...limited,stats:{HP:23}}));
    await assertFails(gm.doc(card).set({...limited,gmNotes:'private'}));
    await assertFails(gm.doc(card.replace(KURT,OUTSIDER)).set(limited));
    await assertSucceeds(gm.doc(card).set(limited));
    await assertSucceeds(kurt.collection(path).get());
    await assertFails(bob.doc(card).get());
    await assertFails(outsider.collection(path).get());
    await assertFails(nobody.doc(card).get());
    await assertFails(kurt.doc(card).update({level:'observer'}));
    await assertSucceeds(gm.doc(card).set({...limited,level:'observer',stats:{HP:23}}));
    await assertSucceeds(kurt.doc(card).get());
    await assertSucceeds(gm.doc(card).delete());
    await assertSucceeds(gm.doc(meta).delete());
  });
  await t.test('forming a party: a campaign player, his PC as leader, a date, and the seat in the same batch', async () => {
    P.useDb(outsider, OUTSIDER);
    await assertFails(P.form(CAMP, 'gcc-stranger', { clockAbs: 100 * DAY }));
    const bad = (extra) => kurt.doc(`campaigns/${CAMP}/parties/p-x`).set(Object.assign({
      documentType: 'party', campaignId: CAMP, leader: ALDRIC, roster: [ALDRIC], members: { [ALDRIC]: KURT }, clock: { abs: 1 },
    }, extra));
    await assertFails(bad({}));                                                   // no seat in the batch
    const b1 = kurt.batch();
    b1.set(kurt.doc(`campaigns/${CAMP}/parties/p-x`), { documentType: 'party', campaignId: CAMP, leader: ALDRIC, roster: [ALDRIC], members: { [ALDRIC]: KURT } });
    b1.set(kurt.doc(seat(ALDRIC)), { partyId: 'p-x', uid: KURT });
    await assertFails(b1.commit());                                               // no date
    const b2 = kurt.batch();
    b2.set(kurt.doc(`campaigns/${CAMP}/parties/p-x`), { documentType: 'party', campaignId: CAMP, leader: ALDRIC, roster: [ALDRIC], members: { [ALDRIC]: KURT }, clock: { abs: 1 }, journey: { to: '1,1' } });
    b2.set(kurt.doc(seat(ALDRIC)), { partyId: 'p-x', uid: KURT });
    await assertFails(b2.commit());                                               // born travelling
    await assertFails(kurt.doc(seat(ALDRIC)).set({ partyId: 'p-x', uid: KURT })); // a seat with no party
    pid = await assertSucceeds(as(KURT).form(CAMP, ALDRIC, { at: { hex: '40,30' }, clockAbs: 100 * DAY, card: aldricCard }));
    assert.ok(pid);
    await assertFails(as(KURT).form(CAMP, ALDRIC, { clockAbs: 100 * DAY }));      // already in a party
    assert.equal(await as(KURT).seatOf(CAMP, ALDRIC), pid);
  });

  await t.test('the campaign reads parties and cards; strangers do not', async () => {
    await assertSucceeds(bob.doc(party()).get());
    await assertSucceeds(bob.doc(card(ALDRIC)).get());
    await assertSucceeds(gm.doc(party()).get());
    await assertFails(outsider.doc(party()).get());
    await assertFails(outsider.doc(card(ALDRIC)).get());
    await assertFails(nobody.doc(party()).get());
  });

  await t.test('only the leader invites, and only a player of this campaign', async () => {
    await assertFails(as(BOB).invite(CAMP, pid, BRAM, BOB, 'Bram'));
    await assertFails(as(KURT).invite(CAMP, pid, 'gcc-x', OUTSIDER, 'X'));
    await assertFails(as(KURT).invite(CAMP, pid, ALDRIC, KURT, 'Aldric'));        // already a member
    await assertSucceeds(as(KURT).invite(CAMP, pid, BRAM, BOB, 'Bram'));
    await assertSucceeds(as(KURT).invite(CAMP, pid, CORA, CAROL, 'Cora'));
    await assertSucceeds(as(KURT).invite(CAMP, pid, DORN, BOB, 'Dorn'));
    const mine = await as(BOB).invitesFor(CAMP, [BRAM, DORN]);
    assert.deepEqual(mine.map(x => x.charId).sort(), [BRAM, DORN]);
  });

  await t.test('joining: the invited player with that PC; the later date wins', async () => {
    await assertFails(as(CAROL).join(CAMP, pid, BRAM, { clockAbs: 100 * DAY }));  // the invitation names Bob
    await assertFails(as(CAROL).join(CAMP, pid, 'gcc-uninvited', { clockAbs: 100 * DAY }));
    const before = await now();
    const rawJoin = (extra, withSeat = true) => {
      const b = bob.batch();
      b.update(bob.doc(party()), Object.assign({ roster: before.roster.concat([BRAM]), members: Object.assign({}, before.members, { [BRAM]: BOB }) }, extra));
      if (withSeat) b.set(bob.doc(seat(BRAM)), { partyId: pid, uid: BOB });
      return b.commit();
    };
    await assertFails(rawJoin({}, false));                                        // no seat
    await assertFails(rawJoin({ at: { hex: '1,1' } }));                           // moves the party on the way in
    await assertFails(rawJoin({ clock: { abs: 50 * DAY } }));                     // drags the date back
    await assertFails(rawJoin({ leader: BRAM }));
    await assertSucceeds(as(BOB).join(CAMP, pid, BRAM, { clockAbs: 103 * DAY, card: { name: 'Bram', move: 6 } }));
    const after = await now();
    assert.deepEqual(after.roster, [ALDRIC, BRAM]);
    assert.equal(after.clock.abs, 103 * DAY);
    await assertSucceeds(as(BOB).decline(CAMP, pid, DORN));
  });

  await t.test('cards: each player his own; the leader any member\'s; nothing beyond the card', async () => {
    await assertSucceeds(as(BOB).setCard(CAMP, pid, BRAM, { name: 'Bram', hp: 5, hpMax: 9, move: 6 }));
    await assertFails(as(CAROL).setCard(CAMP, pid, BRAM, { name: 'Bram', hp: 0 }, BOB));
    await assertSucceeds(as(KURT).setCard(CAMP, pid, BRAM, { name: 'Bram', hp: 4, hpMax: 9, move: 6 }, BOB));
    await assertFails(as(KURT).setCard(CAMP, pid, BRAM, { name: 'Bram', hp: 4 }, KURT));  // changes whose card it is
    await assertFails(bob.doc(card(BRAM)).set({ uid: BOB, name: 'Bram', inventory: { everything: true } }));   // not a card field
    await assertFails(as(CAROL).setCard(CAMP, pid, CORA, { name: 'Cora' }));        // not a member yet
    const { cards } = await as(KURT).load(CAMP, pid);
    assert.deepEqual(P.pace(cards), { move: 6, who: ['Bram'] });
  });

  await t.test('only the leader moves the party, and the date only runs forward', async () => {
    await assertFails(as(BOB).move(CAMP, pid, { at: { hex: '41,30' } }));
    await assertFails(as(KURT).move(CAMP, pid, { clockAbs: 90 * DAY }));
    await assertSucceeds(as(KURT).move(CAMP, pid, { at: { hex: '41,30' }, clockAbs: 104 * DAY }));
    await assertFails(kurt.doc(party()).update({ roster: [BRAM, ALDRIC] }));     // no reordering
    await assertFails(kurt.doc(party()).update({ campaignId: 'elsewhere' }));
  });

  await t.test('ready, wait and last seen on a card; only the leader writes the plan', async () => {
    await assertSucceeds(as(BOB).setReady(CAMP, pid, BRAM, true, false));
    await assertSucceeds(as(BOB).touch(CAMP, pid, BRAM));
    await assertSucceeds(as(BOB).setCard(CAMP, pid, BRAM, { name: 'Bram', player: 'Bob', move: 6 }));
    assert.equal((await as(KURT).load(CAMP, pid)).cards[BRAM].ready, true);    // merge keeps the flag
    await assertFails(as(CAROL).setReady(CAMP, pid, BRAM, false, true));
    await assertFails(as(BOB).move(CAMP, pid, { plan: { to: '50,30', toName: 'Dyvers' } }));
    await assertSucceeds(as(KURT).move(CAMP, pid, { plan: { to: '50,30', toName: 'Dyvers', byRoad: true, pace: 'normal' } }));
    await assertFails(kurt.doc(party()).update({ plan: 'Dyvers' }));
    await assertSucceeds(as(KURT).move(CAMP, pid, { plan: null }));
  });

  await t.test('a short sheet on the card; only the leader rests the party, and rest never runs backwards', async () => {
    await assertSucceeds(as(BOB).setCard(CAMP, pid, BRAM, { name: 'Bram', sheet: { str: 15, weapon: 'Spear · 1d6', spells: [] } }));
    await assertFails(bob.doc(card(BRAM)).set({ uid: BOB, name: 'Bram', sheet: 'everything' }));
    await assertFails(as(BOB).move(CAMP, pid, { rested: 1, clockAbs: 105 * DAY }));
    await assertSucceeds(as(KURT).move(CAMP, pid, { rested: 1, clockAbs: 105 * DAY }));
    await assertSucceeds(as(KURT).move(CAMP, pid, { rested: 2, clockAbs: 106 * DAY }));
    await assertFails(as(KURT).move(CAMP, pid, { rested: 1 }));
    await assertFails(kurt.doc(party()).update({ rested: 'lots' }));
  });

  await t.test('the roster: the campaign\'s characters and whose they are', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`campaigns/${CAMP}`).set({ characters: [{ _id: ALDRIC, characterName: 'Aldric' }, { _id: BRAM, characterName: 'Bram' }, { _id: 'gcc-npc', characterName: 'Elmo' }] }, { merge: true });
      await db.doc(`campaigns/${CAMP}/players/${BOB}`).set({ charId: BRAM, displayName: 'Bob' }, { merge: true });
    });
    const ros = await as(KURT).roster(CAMP);
    const by = Object.fromEntries(ros.map(r => [r.charId, r]));
    assert.equal(by[BRAM].uid, BOB);
    assert.equal(by[BRAM].player, 'Bob');
    assert.equal(by['gcc-npc'].uid, GM);
    assert.equal((await as(KURT).invitations(CAMP, pid)).length >= 0, true);
  });

  await t.test('campaign henchmen: the GM publishes, the master\'s player writes back the sheet only', async () => {
    const hm = uid => { HM.useDb(raw(uid), uid); return HM; };
    const jorn = { _id: 'gcc-jorn', characterName: 'Jorn', characterClass: 'Fighter', level: 1, hpMax: 10, hpCurrent: 10, portrait: 'data:image/png;base64,AAAA' };
    await assertFails(hm(BOB).publish(CAMP, jorn, BRAM));                         // a player cannot publish
    await assertSucceeds(hm(GM).publish(CAMP, jorn, BRAM));
    const doc = await hm(BOB).get(CAMP, 'gcc-jorn');
    assert.equal(doc.of, BRAM); assert.equal(doc.uid, BOB); assert.equal(doc.rev, 1);
    assert.equal(doc.sheet.portrait, undefined);
    assert.equal((await hm(BOB).forMaster(CAMP, BRAM)).length, 1);
    await assertFails(outsider.doc(`campaigns/${CAMP}/henchmen/gcc-jorn`).get());
    await assertSucceeds(hm(BOB).writeBack(CAMP, 'gcc-jorn', Object.assign({}, jorn, { hpCurrent: 4 }), 2));
    await assertFails(hm(BOB).writeBack(CAMP, 'gcc-jorn', jorn, 2));             // revision must move on
    await assertFails(hm(KURT).writeBack(CAMP, 'gcc-jorn', jorn, 3));            // not his henchman
    await assertFails(hm(CAROL).writeBack(CAMP, 'gcc-jorn', jorn, 3));
    await assertFails(bob.doc(`campaigns/${CAMP}/henchmen/gcc-jorn`).update({ of: 'someone-else', rev: 3, by: BOB }));
    await assertFails(bob.doc(`campaigns/${CAMP}/henchmen/gcc-jorn`).delete());
    assert.equal((await hm(GM).get(CAMP, 'gcc-jorn')).sheet.hpCurrent, 4);
    await assertSucceeds(hm(GM).unpublish(CAMP, 'gcc-jorn'));
    HM.useDb(null, null);
  });

  await t.test('the party log: members write as themselves; the campaign reads it', async () => {
    await assertSucceeds(as(BOB).say(CAMP, pid, BRAM, 'Bram', 'Ready when you are.', 'chat', 104 * DAY));
    await assertSucceeds(as(KURT).say(CAMP, pid, ALDRIC, 'Aldric', 'The party sets out at dawn.', 'note', 104 * DAY));
    const log = env.authenticatedContext(BOB).firestore().collection(`${party()}/log`);
    await assertFails(as(CAROL).say(CAMP, pid, CORA, 'Cora', 'Let me in', 'chat'));           // not a member
    await assertFails(as(BOB).say(CAMP, pid, ALDRIC, 'Aldric', 'Speaking for Kurt', 'chat'));  // not his PC
    await assertFails(log.add({ kind: 'chat', uid: KURT, charId: BRAM, name: 'Bram', text: 'forged', ts: 1 }));
    await assertFails(log.add({ kind: 'shout', uid: BOB, charId: BRAM, name: 'Bram', text: 'hi', ts: 1 }));
    await assertFails(log.add({ kind: 'chat', uid: BOB, charId: BRAM, name: 'Bram', text: 'x'.repeat(501), ts: 1 }));
    await assertFails(log.add({ kind: 'chat', uid: BOB, charId: BRAM, name: 'Bram', text: 'hi', ts: 1, extra: true }));
    const read = await assertSucceeds(carol.collection(`${party()}/log`).get());
    assert.equal(read.size, 2);
    await assertFails(outsider.collection(`${party()}/log`).get());
    const first = read.docs[0].ref.path;
    await assertFails(bob.doc(first).update({ text: 'changed' }));
    await assertFails(bob.doc(first).delete());
    await assertSucceeds(gm.doc(first).delete());
  });

  await t.test('the campaign\'s GM acts for any party; other players still cannot', async () => {
    const gmP = as(GM);
    await assertSucceeds(gmP.move(CAMP, pid, { plan: { to: '60,30', toName: 'Dyvers' } }));
    await assertSucceeds(gmP.move(CAMP, pid, { plan: null, at: { hex: '41,30' } }));
    await assertSucceeds(gmP.passLead(CAMP, pid, BRAM));
    await assertSucceeds(gmP.passLead(CAMP, pid, ALDRIC));
    await assertSucceeds(gmP.setCard(CAMP, pid, BRAM, { name: 'Bram', hp: 6, hpMax: 9, move: 6 }));
    assert.equal((await gmP.load(CAMP, pid)).cards[BRAM].uid, BOB);           // still Bob's card
    await assertSucceeds(gmP.say(CAMP, pid, ALDRIC, 'Aldric', 'The GM speaks for Aldric.', 'note'));
    await assertFails(gmP.say(CAMP, pid, CORA, 'Cora', 'Not a member', 'note'));
    await assertFails(gm.doc(party()).update({ leader: 'nobody' }));          // the leader must be a member
    await assertFails(as(CAROL).move(CAMP, pid, { plan: { to: '1,1' } }));
    await env.withSecurityRulesDisabled(async (ctx) => {                      // tidy the log for the later count
      const db = ctx.firestore(), qs = await db.collection(`${party()}/log`).get();
      await Promise.all(qs.docs.map(x => x.ref.delete()));
    });
  });

  await t.test('on a journey nobody joins or leaves; the crown can still pass', async () => {
    await assertSucceeds(as(KURT).move(CAMP, pid, { journey: { to: '44,31', day: 1 } }));
    const before = await now();
    const b = carol.batch();
    b.update(carol.doc(party()), { roster: before.roster.concat([CORA]), members: Object.assign({}, before.members, { [CORA]: CAROL }) });
    b.set(carol.doc(seat(CORA)), { partyId: pid, uid: CAROL });
    await assertFails(b.commit());
    const l = bob.batch();
    l.update(bob.doc(party()), { roster: [ALDRIC], members: { [ALDRIC]: KURT } });
    l.delete(bob.doc(seat(BRAM)));
    await assertFails(l.commit());
    await assertSucceeds(as(KURT).passLead(CAMP, pid, BRAM));
    await assertSucceeds(as(BOB).move(CAMP, pid, { at: { hex: '44,31' }, journey: null, clockAbs: 106 * DAY }));
  });

  await t.test('only the leader passes the crown, and only to a member', async () => {
    await assertFails(as(KURT).passLead(CAMP, pid, ALDRIC));                    // Bram leads now
    await assertFails(as(BOB).passLead(CAMP, pid, DORN));
    await assertSucceeds(as(BOB).passLead(CAMP, pid, ALDRIC));
    await assertSucceeds(as(KURT).passLead(CAMP, pid, BRAM));
  });

  await t.test('leaving: only your own PC; a departing leader\'s crown goes to the earliest joiner', async () => {
    await assertFails(bob.doc(party()).update({ roster: [BRAM], members: { [BRAM]: BOB }, leader: BRAM }));   // Kurt's PC
    await assertSucceeds(as(CAROL).join(CAMP, pid, CORA, { clockAbs: 100 * DAY, card: { name: 'Cora', move: 12 } }));
    assert.equal((await now()).clock.abs, 106 * DAY);                            // her earlier date doesn't pull it back
    const before = await now();
    const wrongHeir = bob.batch();
    wrongHeir.update(bob.doc(party()), { roster: [ALDRIC, CORA], members: { [ALDRIC]: KURT, [CORA]: CAROL }, leader: CORA });
    wrongHeir.delete(bob.doc(seat(BRAM)));
    await assertFails(wrongHeir.commit());
    const keepSeat = bob.batch();
    keepSeat.update(bob.doc(party()), P.without(before, BRAM));
    await assertFails(keepSeat.commit());
    await assertSucceeds(as(BOB).leave(CAMP, pid, BRAM));
    const after = await now();
    assert.equal(after.leader, ALDRIC);
    assert.deepEqual(after.roster, [ALDRIC, CORA]);
    assert.equal(await as(BOB).seatOf(CAMP, BRAM), null);
  });

  await t.test('the last PC out disbands the party; the GM can clear any', async () => {
    await assertFails(kurt.doc(party()).delete());                               // Cora is still in it
    await assertSucceeds(as(CAROL).leave(CAMP, pid, CORA));
    await assertFails(kurt.doc(party()).delete());                               // his seat would stay behind
    await assertSucceeds(as(KURT).leave(CAMP, pid, ALDRIC));
    assert.equal(await now(), null);
    assert.equal(await as(KURT).seatOf(CAMP, ALDRIC), null);
    const p3 = await assertSucceeds(as(CAROL).form(CAMP, CORA, { clockAbs: 1 }));
    await assertSucceeds(gm.doc(`campaigns/${CAMP}/parties/${p3}`).delete());
    await assertSucceeds(gm.doc(seat(CORA)).delete());
  });

  P.useDb(null, null);
  await env.cleanup();
});
