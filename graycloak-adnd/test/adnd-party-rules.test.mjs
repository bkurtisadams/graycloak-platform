// adnd-party-rules.test.mjs — AD&D/OSRIC travelling parties, rules v26 (Dec 2026)
//
// campaigns/{id}/parties/{partyId} against the Firestore emulator. What matters:
// a player forms, joins and leaves only with his own PC; a join needs the
// leader's invitation, the same subhex and nobody travelling; only the leader
// passes the crown; a leader who leaves hands it to the earliest joiner; a PC
// is never in two parties; travel, position and activity stay the runtime's.
//
// Requires the emulator (test-rules.bat starts it). Skipped when it is not
// running, so `npm test` still passes.

import test from 'node:test';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

const RULES = fs.readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8');
const PROJECT_ID = 'graycloaks-campaign-corner';
const HOST = '127.0.0.1';
const PORT = 8080;

const GM = 'uid-gm', KURT = 'uid-kurt', BOB = 'uid-bob', CAROL = 'uid-carol', OUTSIDER = 'uid-outsider';
const CAMP = 'camp-gw', OTHER_CAMP = 'camp-other';
const P = 'party-1';
const party = `campaigns/${CAMP}/parties/${P}`;
const seat = a => `campaigns/${CAMP}/partyMembers/${a}`;
const invite = (a, pid = P) => `campaigns/${CAMP}/parties/${pid}/invites/${a}`;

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

const pc = (ownerUid, at, extra = {}) => Object.assign({
  documentType: 'actor', type: 'character', ownerUid, campaignId: CAMP,
  currentLocation: { subHexCoord: at },
  runtime: { lastResolvedTick: 100, availableAtTick: 100, activityId: null },
}, extra);

// The browser's batches: the party change and the PC's seat travel together.
function form(db, pid, actorId, uid, extra = {}) {
  const b = db.batch();
  b.set(db.doc(`campaigns/${CAMP}/parties/${pid}`), Object.assign({
    documentType: 'party', campaignId: CAMP, leader: actorId, roster: [actorId], members: { [actorId]: uid },
  }, extra));
  b.set(db.doc(seat(actorId)), { partyId: pid, uid });
  return b.commit();
}

function join(db, before, actorId, uid, { withSeat = true } = {}) {
  const b = db.batch();
  b.update(db.doc(party), {
    roster: before.roster.concat([actorId]),
    members: Object.assign({}, before.members, { [actorId]: uid }),
  });
  if (withSeat) b.set(db.doc(seat(actorId)), { partyId: P, uid });
  return b.commit();
}

function leave(db, before, actorId, leader, { freeSeat = true } = {}) {
  const roster = before.roster.filter(a => a !== actorId);
  const members = Object.assign({}, before.members);
  delete members[actorId];
  const b = db.batch();
  b.update(db.doc(party), { roster, members, leader });
  if (freeSeat) b.delete(db.doc(seat(actorId)));
  return b.commit();
}

test('AD&D party rules', { skip: available ? false : `Firestore emulator not answering on ${HOST}:${PORT}` }, async (t) => {
  const env = await initializeTestEnvironment({ projectId: PROJECT_ID, firestore: { rules: RULES, host: HOST, port: PORT } });
  await env.clearFirestore();

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc(`campaigns/${CAMP}`).set({ ownerUid: GM, system: 'adnd' });
    for (const uid of [KURT, BOB, CAROL]) await db.doc(`campaigns/${CAMP}/players/${uid}`).set({ joinedAt: 1 });
    await db.doc('characters/aldric').set(pc(KURT, [10, 20]));
    await db.doc('characters/bram').set(pc(BOB, [10, 20]));
    await db.doc('characters/cora').set(pc(CAROL, [10, 20]));
    await db.doc('characters/dorn').set(pc(BOB, [40, 40]));                     // somewhere else
    await db.doc('characters/ellis').set(pc(KURT, [10, 20], {                    // on the road
      runtime: { lastResolvedTick: 100, availableAtTick: 400, activityId: 'act-ellis' },
    }));
    await db.doc('characters/tobin').set(pc(KURT, [10, 20], { campaignId: OTHER_CAMP }));
    await db.doc('characters/unplaced').set(pc(KURT, null, { currentLocation: {} }));
  });

  const as = uid => env.authenticatedContext(uid).firestore();
  const kurt = as(KURT), bob = as(BOB), carol = as(CAROL), gm = as(GM), outsider = as(OUTSIDER);
  const nobody = env.unauthenticatedContext().firestore();
  const now = async () => {
    let data;
    await env.withSecurityRulesDisabled(async (ctx) => { data = (await ctx.firestore().doc(party).get()).data(); });
    return data;
  };
  const serverSet = async (path, data) => env.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(path).set(data, { merge: true }); });

  await t.test('forming a party: only with your own idle, placed PC in this campaign, seat and all', async () => {
    await assertFails(form(kurt, 'p-x', 'bram', KURT));                       // Bob's PC
    await assertFails(form(kurt, 'p-x', 'tobin', KURT));                      // another campaign
    await assertFails(form(kurt, 'p-x', 'ellis', KURT));                      // travelling
    await assertFails(form(kurt, 'p-x', 'unplaced', KURT));                   // not in the world
    await assertFails(form(kurt, 'p-x', 'aldric', KURT, { activityId: 'fake' }));         // runtime field
    await assertFails(form(kurt, 'p-x', 'aldric', KURT, { location: { subHexCoord: [1, 1] } }));
    await assertFails(kurt.doc(`campaigns/${CAMP}/parties/p-x`).set({            // no seat in the batch
      documentType: 'party', campaignId: CAMP, leader: 'aldric', roster: ['aldric'], members: { aldric: KURT },
    }));
    await assertFails(kurt.doc(seat('aldric')).set({ partyId: P, uid: KURT })); // a seat with no party
    await assertSucceeds(form(kurt, P, 'aldric', KURT));
    await assertFails(form(kurt, 'p-2', 'aldric', KURT));                     // already in a party
  });

  await t.test('the campaign can read parties; strangers cannot', async () => {
    await assertSucceeds(bob.doc(party).get());
    await assertSucceeds(gm.doc(party).get());
    await assertSucceeds(bob.doc(seat('aldric')).get());
    await assertFails(outsider.doc(party).get());
    await assertFails(nobody.doc(party).get());
  });

  await t.test('only the leader invites', async () => {
    await assertFails(bob.doc(invite('bram')).set({ by: BOB }));
    await assertFails(kurt.doc(invite('tobin')).set({ by: KURT }));           // another campaign's PC
    await assertFails(kurt.doc(invite('aldric')).set({ by: KURT }));          // already a member
    await assertSucceeds(kurt.doc(invite('bram')).set({ by: KURT }));
    await assertSucceeds(kurt.doc(invite('dorn')).set({ by: KURT }));
  });

  await t.test('joining: your own invited PC, in the same subhex, seat and all', async () => {
    await assertFails(join(carol, await now(), 'cora', CAROL));                // not invited
    await assertFails(join(carol, await now(), 'bram', CAROL));                // Bob's PC
    await assertFails(join(bob, await now(), 'dorn', BOB));                    // invited, but elsewhere
    await assertFails(join(bob, await now(), 'bram', BOB, { withSeat: false }));
    const before = await now();
    await assertFails(bob.doc(party).update({                                  // pushed in at the front
      roster: ['bram'].concat(before.roster), members: Object.assign({}, before.members, { bram: BOB }),
    }));
    await assertSucceeds(join(bob, await now(), 'bram', BOB));
    await assertSucceeds(kurt.doc(invite('cora')).set({ by: KURT }));
    await assertSucceeds(join(carol, await now(), 'cora', CAROL));
  });

  await t.test('invitations: the invitee may decline, a stranger may not', async () => {
    await assertFails(carol.doc(invite('dorn')).delete());
    await assertSucceeds(bob.doc(invite('dorn')).delete());
  });

  await t.test('no browser moves the party or reorders it', async () => {
    await assertFails(kurt.doc(party).update({ location: { subHexCoord: [11, 20] } }));
    await assertFails(kurt.doc(party).update({ activityId: 'act-1' }));
    await assertFails(bob.doc(party).update({ roster: ['bram', 'aldric', 'cora'] }));
  });

  await t.test('only the leader passes the crown, and only to a member', async () => {
    await assertFails(bob.doc(party).update({ leader: 'bram' }));
    await assertFails(kurt.doc(party).update({ leader: 'dorn' }));
    await assertSucceeds(kurt.doc(party).update({ leader: 'bram' }));
    await assertFails(kurt.doc(party).update({ leader: 'aldric' }));          // no longer leads
  });

  await t.test('nobody joins or leaves while the party travels', async () => {
    await serverSet(party, { activityId: 'act-1' });
    await assertFails(leave(carol, await now(), 'cora', 'bram'));
    await assertSucceeds(bob.doc(party).update({ leader: 'aldric' }));        // the crown can still pass
    await assertSucceeds(kurt.doc(party).update({ leader: 'bram' }));
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      const data = (await db.doc(party).get()).data();
      delete data.activityId;
      await db.doc(party).set(data);
    });
  });

  await t.test('leaving: only your own PC, seat freed in the same batch', async () => {
    await assertFails(bob.doc(party).update({ roster: ['bram', 'cora'], members: { bram: BOB, cora: CAROL } })); // Kurt's PC
    await assertFails(leave(carol, await now(), 'cora', 'bram', { freeSeat: false }));
    await assertFails(leave(carol, await now(), 'cora', 'cora'));             // grabs the crown on the way out
    await assertSucceeds(leave(carol, await now(), 'cora', 'bram'));
  });

  await t.test('a leader who leaves hands the crown to the earliest joiner', async () => {
    // Roster is aldric, bram; bram leads. Cora rejoins (her invitation still
    // stands) so there is a wrong heir to try.
    await assertSucceeds(join(carol, await now(), 'cora', CAROL));
    await assertFails(leave(bob, await now(), 'bram', 'cora'));               // not the earliest joiner
    await assertSucceeds(leave(bob, await now(), 'bram', 'aldric'));
    await assertSucceeds(leave(carol, await now(), 'cora', 'aldric'));
  });

  await t.test('the last PC out disbands the party; the GM can clear any', async () => {
    await assertFails(bob.doc(party).delete());
    await assertFails(kurt.doc(party).delete());                               // seat still held
    const b = kurt.batch();
    b.delete(kurt.doc(party));
    b.delete(kurt.doc(seat('aldric')));
    await assertSucceeds(b.commit());
    await assertSucceeds(form(carol, 'p-3', 'cora', CAROL));
    await assertSucceeds(gm.doc(`campaigns/${CAMP}/parties/p-3`).delete());
    await assertSucceeds(gm.doc(seat('cora')).delete());
  });

  await env.cleanup();
});
