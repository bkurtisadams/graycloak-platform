// traveller-rules.test.mjs
//
// Exercises the deployed ruleset against the Firestore emulator. These are the
// assertions that matter for multiplayer Traveller: a player writes their own
// declaration and nothing else, and never reads the encounter document, which
// carries enemy characteristics and wounds.
//
// v12 adds the per-player documents beneath the seat — the character sheet
// and the filtered log — which only the seated account and the referee read.
// v13 adds the player's own travellerCharacters records and the invite → join
// request path to a seat.
// v14 adds the campaign's home (state/current, referee-only) and the referee's
// list of their own campaigns.
// v15 lets an owner start a campaign of their own with their own character.
// v16 adds table chat.
// v20 lets a join link seat its holder and the owner move their character in.
// v19 lets a player delete their own seat and read their own sheet unseated.
// v18 lets a character's owner stand it up from its campaign (to unassigned).
// v17 adds the wounded player's own wound distribution, which Book 1 p.30
//   leaves to the wounded player rather than the referee.
//
// Requires the emulator:  firebase emulators:start --only firestore
// Skipped automatically when it is not running, so `npm test` still passes
// without it.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from '@firebase/rules-unit-testing';

const RULES = fs.readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8');
const PROJECT_ID = 'graycloaks-campaign-corner';
const HOST = '127.0.0.1';
const PORT = 8080;

const REFEREE = 'uid-referee';
const PLAYER = 'uid-player';
const SECOND = 'uid-second';
const OUTSIDER = 'uid-outsider';
const CAMPAIGN = 'sea-of-suns';
const ENCOUNTER = 'encounter-1';
const PC = 'char-hawkeye';
const FOE = 'foe-raider';

// Check that the Firestore emulator specifically is listening, not merely that
// something answers on the port. A static file server on 8080 will happily
// return 200 here and then fail the suite with an HTML error page.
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

test('Traveller multiplayer rules', { skip: available ? false : `Firestore emulator not answering on ${HOST}:${PORT} (is something else using that port?)` }, async (t) => {
  // The emulator runs in single-project mode, so a test-only project id logs a
  // warning on every request and, in some emulator versions, is routed to the
  // configured project anyway. Matching it keeps the log clean and the
  // namespace unambiguous; the suite clears its own data at the end regardless.
  const env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: RULES, host: HOST, port: PORT }
  });
  await env.clearFirestore();

  // Seed the campaign and encounter with rules disabled, as the referee's
  // client would have created them.
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await db.doc(`travellerCampaigns/${CAMPAIGN}`).set({
      name: 'Sea of Suns',
      ownership: { ownerUid: REFEREE, actors: { [PC]: PLAYER } }
    });
    await db.doc(`travellerCampaigns/${CAMPAIGN}/players/${PLAYER}`).set({ seatedAt: 1 });
    await db.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}`).set({
      round: 1,
      combatants: [{ id: FOE, current: { STR: 7, DEX: 7, END: 7 } }]
    });
    await db.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/view/current`).set({
      round: 1,
      combatants: [{ id: FOE, name: 'Raider', side: 'opposition', condition: 'active' }]
    });
  });

  const referee = env.authenticatedContext(REFEREE).firestore();
  const player = env.authenticatedContext(PLAYER).firestore();
  const second = env.authenticatedContext(SECOND).firestore();
  const outsider = env.authenticatedContext(OUTSIDER).firestore();
  const anonymous = env.unauthenticatedContext().firestore();

  await t.test('the campaign is readable at the table and nowhere else', async () => {
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}`).get());
    await assertSucceeds(player.doc(`travellerCampaigns/${CAMPAIGN}`).get());
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}`).get());
    await assertFails(anonymous.doc(`travellerCampaigns/${CAMPAIGN}`).get());
  });

  await t.test('only the referee writes the campaign', async () => {
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}`).update({ name: 'Sea of Suns II' }));
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}`).update({ name: 'Mine now' }));
    // Including the ownership map: a player cannot grant themselves an actor.
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}`).update({
      ownership: { ownerUid: REFEREE, actors: { [PC]: PLAYER, [FOE]: PLAYER } }
    }));
  });

  await t.test('the encounter document is referee-only: enemy detail never reaches a player', async () => {
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}`).get());
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}`).get());
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}`).update({ round: 99 }));
  });

  await t.test('the published view is readable at the table, writable by the referee', async () => {
    await assertSucceeds(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/view/current`).get());
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/view/current`).get());
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/view/current`).set({ round: 2 }));
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/view/current`).set({ round: 3 }));
  });

  await t.test('a player declares for their own combatant', async () => {
    await assertSucceeds(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}`).set({
      uid: PLAYER, actorId: PC, action: 'attack', targetId: FOE, round: 1
    }));
  });

  await t.test('a player cannot declare for a combatant they do not own', async () => {
    // Absent from the ownership map entirely.
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${FOE}`).set({
      uid: PLAYER, actorId: FOE, action: 'wait', targetId: null, round: 1
    }));
  });

  await t.test('a player cannot declare for a combatant owned by someone else', async () => {
    // Present in the map, owned by another account: the denial must come from
    // the comparison, not from indexing a missing key.
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`travellerCampaigns/${CAMPAIGN}`).update({
        'ownership.actors.other-pc': OUTSIDER
      });
    });
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/other-pc`).set({
      uid: PLAYER, actorId: 'other-pc', action: 'attack', targetId: FOE, round: 1
    }));
  });

  await t.test('the actorId on a declaration must match the document it is written to', async () => {
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}`).set({
      uid: PLAYER, actorId: FOE, action: 'attack', targetId: FOE, round: 1
    }));
  });

  await t.test('a player cannot forge the uid on a declaration', async () => {
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}-forged`).set({
      uid: REFEREE, actorId: PC, action: 'attack', targetId: FOE, round: 1
    }));
  });

  await t.test('a declaration cannot be edited after it is made', async () => {
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}`).update({ action: 'evade' }));
  });

  await t.test('the referee clears declarations; players cannot', async () => {
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}`).delete());
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}`).delete());
  });

  await t.test('a player submits immutable movement only for their owned token', async () => {
    const path = `travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/moves/move-1`;
    await assertSucceeds(player.doc(path).set({
      uid: PLAYER, encounterId: ENCOUNTER, actorId: PC, column: 42, row: 87, pace: 'walk', round: 1, movedAt: 1000
    }));
    await assertFails(player.doc(path).update({ column: 43 }));
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/moves/move-foe`).set({
      uid: PLAYER, encounterId: ENCOUNTER, actorId: FOE, column: 1, row: 1, pace: 'walk', round: 1, movedAt: 1001
    }));
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/moves/move-bad`).set({
      uid: PLAYER, encounterId: ENCOUNTER, actorId: PC, column: 1001, row: 1, pace: 'walk', round: 1, movedAt: 1002
    }));
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/moves/move-teleport`).set({
      uid: PLAYER, encounterId: ENCOUNTER, actorId: PC, column: 1, row: 1, pace: 'teleport', round: 1, movedAt: 1003
    }));
    await assertFails(player.doc(path).delete());
    await assertSucceeds(referee.doc(path).delete());
  });

  await t.test('canvas presence is readable at the table and writable only as oneself', async () => {
    const path = `travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/presence/${PLAYER}`;
    await assertSucceeds(player.doc(path).set({ uid: PLAYER, selectedIds: [PC], targetIds: [FOE], updatedAt: 1000 }));
    await assertSucceeds(referee.doc(path).get());
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/presence/${OUTSIDER}`).set({
      uid: OUTSIDER, selectedIds: [], targetIds: [], updatedAt: 1001
    }));
    await assertFails(outsider.doc(path).get());
  });

  // --- v12: the player's own documents beneath the seat --------------------
  // The referee publishes each character in full to the account that plays
  // it, and each seated account a log filtered to table knowledge. Firestore
  // cannot filter fields, so the split between players is by path.

  const SHEET = `travellerCampaigns/${CAMPAIGN}/players/${PLAYER}/characters/${PC}`;
  const LOG = `travellerCampaigns/${CAMPAIGN}/players/${PLAYER}/log/current`;

  await t.test('the referee publishes a player their sheet and log', async () => {
    await assertSucceeds(referee.doc(SHEET).set({
      campaignId: CAMPAIGN, characterId: PC, ownerUid: PLAYER,
      identity: { name: 'Hawkeye' }, characteristics: { STR: 10, DEX: 11, END: 5 }, current: { STR: 10, DEX: 11, END: 3 }
    }));
    await assertSucceeds(referee.doc(LOG).set({
      campaignId: CAMPAIGN, uid: PLAYER, entries: [{ category: 'JUMP', message: 'Marisol jumps for Cinder.' }]
    }));
    await assertSucceeds(referee.doc(SHEET).get());
    await assertSucceeds(referee.doc(LOG).get());
  });

  await t.test('a player reads their own sheet and log', async () => {
    await assertSucceeds(player.doc(SHEET).get());
    await assertSucceeds(player.doc(LOG).get());
    // And can list their own characters, which is how the page finds them.
    await assertSucceeds(player.collection(`travellerCampaigns/${CAMPAIGN}/players/${PLAYER}/characters`).get());
  });

  await t.test('another seated player cannot read them', async () => {
    // Seated, so at the table for everything the table shares — and still
    // shut out of a document that sits beneath someone else's seat.
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`travellerCampaigns/${CAMPAIGN}/players/${SECOND}`).set({ seatedAt: 2 });
    });
    await assertSucceeds(second.doc(`travellerCampaigns/${CAMPAIGN}`).get());
    await assertFails(second.doc(SHEET).get());
    await assertFails(second.doc(LOG).get());
    await assertFails(second.collection(`travellerCampaigns/${CAMPAIGN}/players/${PLAYER}/characters`).get());
    await assertFails(outsider.doc(SHEET).get());
    await assertFails(anonymous.doc(LOG).get());
  });

  await t.test('a player cannot write beneath their own seat', async () => {
    await assertFails(player.doc(SHEET).update({ 'current.END': 5 }));
    await assertFails(player.doc(SHEET).set({ campaignId: CAMPAIGN, characterId: PC, ownerUid: PLAYER, skills: { Gunnery: 9 } }));
    await assertFails(player.doc(LOG).update({ entries: [] }));
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/players/${PLAYER}/characters/${FOE}`).set({ ownerUid: PLAYER }));
    await assertFails(player.doc(SHEET).delete());
  });

  // v19 (Kurt's ruling, Sep 2026): a character leaving a campaign takes home
  // what happened to it, so the player keeps reading their own sheet after
  // the seat goes; the log, which is table news, still goes with the seat.
  await t.test('losing the seat keeps the player\u2019s own sheet readable to them, and only to them; the log goes', async () => {
    const secondSheet = `travellerCampaigns/${CAMPAIGN}/players/${SECOND}/characters/other-pc`;
    const secondLog = `travellerCampaigns/${CAMPAIGN}/players/${SECOND}/log/current`;
    await assertSucceeds(referee.doc(secondSheet).set({ campaignId: CAMPAIGN, characterId: 'other-pc', ownerUid: SECOND }));
    await assertSucceeds(referee.doc(secondLog).set({ uid: SECOND, entries: [] }));
    await assertSucceeds(second.doc(secondSheet).get());
    // v19: the player stands up from their own seat.
    await assertFails(player.doc(`travellerCampaigns/${CAMPAIGN}/players/${SECOND}`).delete(), 'not someone else\u2019s seat');
    await assertSucceeds(second.doc(`travellerCampaigns/${CAMPAIGN}/players/${SECOND}`).delete());
    await assertSucceeds(second.doc(secondSheet).get(), 'their sheet comes home with them');
    await assertFails(player.doc(secondSheet).get(), 'and nobody else\u2019s');
    await assertFails(second.doc(secondLog).get(), 'the log is gone with the seat');
    await assertSucceeds(referee.doc(secondSheet).delete());
    await assertSucceeds(referee.doc(secondLog).delete());
    // Seated again for anything below that expects it.
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}/players/${SECOND}`).set({ seatedAt: 2 }));
  });

  // --- v13: the player's own characters, invites and join requests ---------

  const RECORD = `travellerCharacters/${PC}-own`;
  const unassigned = { kind: 'unassigned', campaignId: null, campaignName: null, since: null };
  const ownRecord = (uid, characterId, extra = {}) => ({
    schemaVersion: 1, characterId, ownerUid: uid, name: 'Rolled', world: unassigned, pendingJoin: null,
    createdAt: 1, updatedAt: 1, character: { identity: { id: characterId, name: 'Rolled' }, upp: '777777' }, ...extra
  });

  await t.test('a player creates, reads, lists, edits and deletes their own character record', async () => {
    await assertSucceeds(player.doc(RECORD).set(ownRecord(PLAYER, `${PC}-own`)));
    await assertSucceeds(player.doc(RECORD).get());
    await assertSucceeds(player.collection('travellerCharacters').where('ownerUid', '==', PLAYER).get());
    await assertSucceeds(player.doc(RECORD).update({ name: 'Renamed', updatedAt: 2 }));
    // Not as someone else, not with a mismatched id, not already in a world.
    await assertFails(player.doc('travellerCharacters/forged').set(ownRecord(OUTSIDER, 'forged')));
    await assertFails(player.doc('travellerCharacters/mismatch').set(ownRecord(PLAYER, 'other-id')));
    await assertFails(player.doc('travellerCharacters/preseated').set(ownRecord(PLAYER, 'preseated', { world: { kind: 'campaign', campaignId: CAMPAIGN } })));
    await assertSucceeds(player.doc('travellerCharacters/temp').set(ownRecord(PLAYER, 'temp')));
    await assertSucceeds(player.doc('travellerCharacters/temp').delete());
  });

  // v20: an owner may move their character into a campaign where they hold a
  // seat (joining by link). The player here is seated at CAMPAIGN, so these
  // refusals are for a campaign they are not seated at.
  await t.test('nobody else reads a character record, and the owner cannot move it between worlds', async () => {
    await assertFails(second.doc(RECORD).get());
    await assertFails(outsider.doc(RECORD).get());
    await assertFails(referee.doc(RECORD).get());
    await assertFails(second.collection('travellerCharacters').where('ownerUid', '==', PLAYER).get());
    await assertFails(player.doc(RECORD).update({ world: { kind: 'campaign', campaignId: 'not-seated-here', campaignName: null, since: 5 } }));
    await assertFails(player.doc(RECORD).update({ world: { kind: 'solo', campaignId: null, campaignName: null, since: 5 } }));
    await assertFails(player.doc(RECORD).update({ ownerUid: OUTSIDER }));
  });

  await t.test('a Traveller invite is a platform invite naming the campaign', async () => {
    await assertSucceeds(referee.doc('invites/ABC234').set({ code: 'ABC234', game: 'traveller', ownerUid: REFEREE, campaignId: CAMPAIGN, campaignName: 'Sea of Suns', createdAt: 1 }));
    await assertSucceeds(player.doc('invites/ABC234').get());
    await assertFails(player.doc('invites/ABC234').delete());
    await assertSucceeds(referee.collection('invites').where('campaignId', '==', CAMPAIGN).where('game', '==', 'traveller').get());
  });

  await t.test('a valid code lets a player ask to sit down, once, for themselves', async () => {
    const path = `travellerCampaigns/${CAMPAIGN}/joins/${OUTSIDER}`;
    const join = (extra = {}) => ({ uid: OUTSIDER, name: 'New', code: 'ABC234', campaignId: CAMPAIGN, characterId: 'new-pc', characterName: 'Rolled', character: { identity: { id: 'new-pc' } }, requestedAt: 1, ...extra });
    // An account that is not yet seated anywhere: that is the whole point.
    await assertSucceeds(outsider.doc(path).set(join()));
    await assertFails(outsider.doc(path).update({ name: 'Revised' }));
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/joins/${PLAYER}`).set(join({ uid: PLAYER })));
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/joins/${OUTSIDER}-2`).set(join()));
    await assertFails(outsider.doc(`travellerCampaigns/other-campaign/joins/${OUTSIDER}`).set(join({ campaignId: 'other-campaign' })));
    await assertFails(second.doc(`travellerCampaigns/${CAMPAIGN}/joins/${SECOND}`).set(join({ uid: SECOND, code: 'NOSUCH' })));
    await assertFails(second.doc(`travellerCampaigns/${CAMPAIGN}/joins/${SECOND}`).set(join({ uid: SECOND, code: '' })));
    // Referee and requester read it; a seated player does not.
    await assertSucceeds(referee.doc(path).get());
    await assertSucceeds(outsider.doc(path).get());
    await assertFails(player.doc(path).get());
    await assertSucceeds(referee.collection(`travellerCampaigns/${CAMPAIGN}/joins`).get());
  });

  await t.test('the requester may withdraw and the referee may clear', async () => {
    const path = `travellerCampaigns/${CAMPAIGN}/joins/${OUTSIDER}`;
    await assertSucceeds(outsider.doc(path).delete());
    await assertSucceeds(outsider.doc(path).set({ uid: OUTSIDER, name: 'New', code: 'ABC234', campaignId: CAMPAIGN, characterId: 'new-pc', characterName: 'Rolled', character: {}, requestedAt: 2 }));
    await assertFails(player.doc(path).delete());
    await assertSucceeds(referee.doc(path).delete());
  });

  await t.test('the referee moves a record into and out of their campaign, and nothing more', async () => {
    const seated = { kind: 'campaign', campaignId: CAMPAIGN, campaignName: 'Sea of Suns', since: 9 };
    // Without the owner's own request to sit down, even this table's referee
    // cannot pull the character in.
    await assertFails(referee.doc(RECORD).update({ world: seated, pendingJoin: null, updatedAt: 8 }));
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`travellerCampaigns/${CAMPAIGN}/joins/${PLAYER}`).set({ uid: PLAYER, code: 'ABC234', campaignId: CAMPAIGN, characterId: `${PC}-own`, character: {}, requestedAt: 8 });
    });
    await assertSucceeds(referee.doc(RECORD).update({ world: seated, pendingJoin: null, updatedAt: 9 }));
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}/joins/${PLAYER}`).delete());
    // Only the world, pendingJoin and updatedAt — never the character itself.
    await assertFails(referee.doc(RECORD).update({ world: seated, 'character.upp': 'AAAAAA' }));
    await assertFails(referee.doc(RECORD).update({ name: 'Mine' }));
    // The owner still edits the rest.
    await assertSucceeds(player.doc(RECORD).update({ name: 'Renamed again', updatedAt: 10 }));
    // v18: and may stand the character up from its campaign — to unassigned
    // only, touching nothing else. (Until v18 the owner could not, so a
    // character whose campaign was deleted stayed seated there for good; the
    // owner could always delete the record outright, so refusing a leave
    // protected nothing.)
    await assertFails(player.doc(RECORD).update({ world: unassigned, name: 'Sneaky', updatedAt: 10 }));
    await assertFails(player.doc(RECORD).update({ world: { kind: 'solo', campaignId: null, campaignName: null, since: 10 }, updatedAt: 10 }));
    await assertSucceeds(player.doc(RECORD).update({ world: unassigned, pendingJoin: null, updatedAt: 10 }));
    // Seated again for the checks below, by its referee on a fresh request.
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`travellerCampaigns/${CAMPAIGN}/joins/${PLAYER}`).set({ uid: PLAYER, code: 'ABC234', campaignId: CAMPAIGN, characterId: `${PC}-own`, character: {}, requestedAt: 10 });
    });
    await assertSucceeds(referee.doc(RECORD).update({ world: seated, pendingJoin: null, updatedAt: 10 }));
    await assertSucceeds(referee.doc(`travellerCampaigns/${CAMPAIGN}/joins/${PLAYER}`).delete());
    // Another campaign's referee cannot take it.
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('travellerCampaigns/elsewhere').set({ name: 'Elsewhere', ownership: { ownerUid: SECOND, actors: {} } });
    });
    await assertFails(second.doc(RECORD).update({ world: { kind: 'campaign', campaignId: 'elsewhere', campaignName: null, since: 11 }, updatedAt: 11 }));
    // Not even with a request naming a different character.
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc(`travellerCampaigns/elsewhere/joins/${PLAYER}`).set({ uid: PLAYER, code: 'X', campaignId: 'elsewhere', characterId: 'some-other-character', character: {}, requestedAt: 11 });
    });
    await assertFails(second.doc(RECORD).update({ world: { kind: 'campaign', campaignId: 'elsewhere', campaignName: null, since: 11 }, updatedAt: 11 }));
    // Its own referee sends it back to unassigned when unseating.
    await assertSucceeds(referee.doc(RECORD).update({ world: unassigned, pendingJoin: null, updatedAt: 12 }));
    await assertFails(referee.doc(RECORD).update({ world: unassigned, updatedAt: 13 }), 'no longer the referee of its world');
  });

  await t.test('an owner starts a campaign of their own with their own character (v15)', async () => {
    // The player referees a campaign of their own: no join request needed.
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('travellerCampaigns/mine').set({ name: 'Mine', ownership: { ownerUid: PLAYER, actors: {} } });
    });
    await assertSucceeds(player.doc(RECORD).update({ world: { kind: 'campaign', campaignId: 'mine', campaignName: 'Mine', since: 20 }, pendingJoin: null, updatedAt: 20 }));
    // But still not into a campaign they neither referee nor sit at (v20: a
    // seat is the other way in), and still not the sheet.
    await assertSucceeds(player.doc(RECORD).update({ world: unassigned, pendingJoin: null, updatedAt: 21 }));
    await assertFails(player.doc(RECORD).update({ world: { kind: 'campaign', campaignId: 'not-seated-here', campaignName: null, since: 22 }, updatedAt: 22 }));
    await assertFails(player.doc(RECORD).update({ world: { kind: 'campaign', campaignId: 'mine', campaignName: 'Mine', since: 23 }, name: 'Sneaky', updatedAt: 23 }));
  });

  // --- v14: the campaign's home ------------------------------------------

  await t.test('the campaign home is referee-only, in every direction', async () => {
    const path = `travellerCampaigns/${CAMPAIGN}/state/current`;
    await assertSucceeds(referee.doc(path).set({ schemaVersion: 1, campaignId: CAMPAIGN, ownerUid: REFEREE, revision: 1, savedAt: 1, bundle: { secrets: 'everything' } }));
    await assertSucceeds(referee.doc(path).get());
    await assertSucceeds(referee.doc(path).update({ revision: 2 }));
    await assertFails(player.doc(path).get());
    await assertFails(player.doc(path).set({ revision: 99 }));
    await assertFails(second.doc(path).get());
    await assertFails(outsider.doc(path).get());
    await assertFails(player.collection(`travellerCampaigns/${CAMPAIGN}/state`).get());
  });

  await t.test('a referee lists the campaigns they own and nobody else\'s', async () => {
    await assertSucceeds(referee.collection('travellerCampaigns').where('ownership.ownerUid', '==', REFEREE).get());
    await assertFails(referee.collection('travellerCampaigns').where('ownership.ownerUid', '==', SECOND).get());
    await assertFails(referee.collection('travellerCampaigns').get());
    // A seated player still reads the one campaign they sit at, and cannot list.
    await assertSucceeds(player.doc(`travellerCampaigns/${CAMPAIGN}`).get());
    await assertFails(player.collection('travellerCampaigns').where('ownership.ownerUid', '==', REFEREE).get());
  });

  await t.test('table chat: anyone seated writes as themselves, everyone at the table reads, the referee tidies (v16)', async () => {
    const path = `travellerCampaigns/${CAMPAIGN}/chat`;
    await assertSucceeds(player.collection(path).add({ uid: PLAYER, name: 'Hawkeye', kind: 'say', text: 'We take the job.', roll: null, createdAt: 1 }));
    await assertSucceeds(referee.collection(path).add({ uid: REFEREE, name: 'Referee', kind: 'roll', text: '', roll: { formula: '2d6', dice: [3, 4], modifier: 0, total: 7 }, createdAt: 2 }));
    await assertFails(player.collection(path).add({ uid: REFEREE, name: 'Forged', kind: 'say', text: 'x', roll: null, createdAt: 3 }));
    await assertFails(player.collection(path).add({ uid: PLAYER, name: 'Hawkeye', kind: 'whisper', text: 'x', roll: null, createdAt: 3 }));
    await assertFails(outsider.collection(path).add({ uid: OUTSIDER, name: 'Nobody', kind: 'say', text: 'x', roll: null, createdAt: 3 }));
    await assertSucceeds(player.collection(path).get());
    await assertSucceeds(referee.collection(path).get());
    await assertFails(outsider.collection(path).get());
    const mine = await player.collection(path).add({ uid: PLAYER, name: 'Hawkeye', kind: 'say', text: 'Wait.', roll: null, createdAt: 4 });
    await assertFails(player.doc(`${path}/${mine.id}`).update({ text: 'edited' }));
    await assertFails(player.doc(`${path}/${mine.id}`).delete());
    await assertSucceeds(referee.doc(`${path}/${mine.id}`).delete());
  });

  // --- v17: the wounded player's own distribution of a wound ------------
  //
  // Book 1 p.30 gives the placing of each wound group to the wounded PLAYER,
  // so the referee's round pauses and waits for one of these. It is an intent
  // like a declaration — create-only, owned, immutable — and unlike a
  // declaration it is not table news: a wound distribution is one player's
  // business with the referee.
  //
  // The arithmetic is deliberately NOT the rule's job. Whether the shares add
  // up to the weapon's constant, and whether there is one group per die, are
  // questions about dice only the referee has; the client's
  // authorizePlayerWoundAllocation refuses those. These cases assert what the
  // rule can actually know: whose it is, where it goes, and that it cannot
  // change.

  const WOUND = `travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/woundAllocations`;
  const woundDoc = (key) => `${WOUND}/${key}`;
  // The shape createPlayerWoundAllocation writes.
  const allocation = (over = {}) => ({
    uid: PLAYER, encounterId: ENCOUNTER, actorId: PC, key: '1-0',
    targets: ['STR', 'DEX', 'END'], allocation: null, round: 1, sentAt: 1000, ...over
  });

  await t.test('a player places a wound on their own character (v17)', async () => {
    await assertSucceeds(player.doc(woundDoc('1-0')).set(allocation()));
    // A weapon with a damage constant sends one share per group.
    await assertSucceeds(player.doc(woundDoc('1-1')).set(allocation({
      key: '1-1', targets: ['STR', 'DEX'], allocation: [3, 1]
    })));
  });

  await t.test('a player cannot place a wound on a character they do not own', async () => {
    // Absent from the ownership map, and present but owned by another account:
    // both must deny, and the second by comparison rather than by indexing a
    // missing key.
    await assertFails(player.doc(woundDoc('foe-1')).set(allocation({ key: 'foe-1', actorId: FOE })));
    await assertFails(player.doc(woundDoc('other-1')).set(allocation({ key: 'other-1', actorId: 'other-pc' })));
  });

  await t.test('a player cannot forge the uid on a wound allocation', async () => {
    await assertFails(player.doc(woundDoc('forged')).set(allocation({ key: 'forged', uid: REFEREE })));
    await assertFails(outsider.doc(woundDoc('outsider')).set(allocation({ key: 'outsider', uid: OUTSIDER })));
    await assertFails(anonymous.doc(woundDoc('anon')).set(allocation({ key: 'anon' })));
  });

  await t.test('the key and the encounter must match the path it is written to', async () => {
    // Keyed by the wound: an answer filed under the wrong key could be taken
    // for an answer to the next wound in the same round.
    await assertFails(player.doc(woundDoc('1-2')).set(allocation({ key: 'somewhere-else' })));
    await assertFails(player.doc(woundDoc('1-3')).set(allocation({ key: '1-3', encounterId: 'encounter-2' })));
  });

  await t.test('a wound allocation must name a physical characteristic per group', async () => {
    await assertFails(player.doc(woundDoc('bad-target')).set(allocation({ key: 'bad-target', targets: ['STR', 'LUCK'] })));
    await assertFails(player.doc(woundDoc('no-target')).set(allocation({ key: 'no-target', targets: [] })));
    await assertFails(player.doc(woundDoc('not-a-list')).set(allocation({ key: 'not-a-list', targets: 'STR' })));
  });

  await t.test('a share list that does not match the groups is refused', async () => {
    await assertFails(player.doc(woundDoc('short-shares')).set(allocation({
      key: 'short-shares', targets: ['STR', 'DEX'], allocation: [4]
    })));
    await assertFails(player.doc(woundDoc('bad-round')).set(allocation({ key: 'bad-round', round: 0 })));
    // Nothing beyond the eight fields the client writes.
    await assertFails(player.doc(woundDoc('extra')).set(allocation({ key: 'extra', wounded: true })));
  });

  await t.test('a wound allocation cannot be revised once sent', async () => {
    // The whole point of create-only: it cannot be changed after seeing what
    // it did to the character.
    await assertFails(player.doc(woundDoc('1-0')).update({ targets: ['END', 'END', 'END'] }));
    await assertFails(player.doc(woundDoc('1-0')).set(allocation({ targets: ['END', 'END', 'END'] })));
  });

  await t.test('a wound allocation is read by its writer and the referee, and nobody else', async () => {
    await assertSucceeds(referee.doc(woundDoc('1-0')).get());
    await assertSucceeds(player.doc(woundDoc('1-0')).get());
    await assertSucceeds(referee.collection(WOUND).get());
    // Seated, and still not entitled to somebody else's wound.
    await assertFails(second.doc(woundDoc('1-0')).get());
    await assertFails(second.collection(WOUND).get());
    await assertFails(outsider.doc(woundDoc('1-0')).get());
    await assertFails(anonymous.doc(woundDoc('1-0')).get());
  });

  await t.test('the referee clears wound allocations; players cannot', async () => {
    await assertFails(player.doc(woundDoc('1-0')).delete());
    await assertSucceeds(referee.doc(woundDoc('1-0')).delete());
    await assertSucceeds(referee.doc(woundDoc('1-1')).delete());
  });

  await t.test('an outsider is shut out entirely', async () => {
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/declarations/${PC}`).set({
      uid: OUTSIDER, actorId: PC, action: 'attack', targetId: FOE, round: 1
    }));
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/encounters/${ENCOUNTER}/view/current`).get());
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/players/${OUTSIDER}`).set({ seatedAt: 1 }));
    await assertFails(outsider.doc(`travellerCampaigns/${CAMPAIGN}/players/${OUTSIDER}/characters/${PC}`).set({ ownerUid: OUTSIDER }));
  });

  // v20: join by link in one step. The link is the key: a player seats
  // themselves with a code that opens this campaign and does not ask for
  // approval, then moves their own character in where they hold a seat.
  await t.test('v20: a join link seats its holder, unless it asks for approval', async () => {
    const JOINER = 'uid-joiner';
    const joiner = env.authenticatedContext(JOINER).firestore();
    const seat = `travellerCampaigns/${CAMPAIGN}/players/${JOINER}`;
    await assertSucceeds(referee.doc('invites/SEATS2').set({ code: 'SEATS2', game: 'traveller', ownerUid: REFEREE, campaignId: CAMPAIGN, campaignName: 'Sea of Suns', createdAt: 1, approval: false }));
    await assertSucceeds(referee.doc('invites/ASKME2').set({ code: 'ASKME2', game: 'traveller', ownerUid: REFEREE, campaignId: CAMPAIGN, campaignName: 'Sea of Suns', createdAt: 1, approval: true }));
    await assertFails(joiner.doc(seat).set({ uid: JOINER, name: 'Ann', seatedAt: 1 }), 'no code, no seat');
    await assertFails(joiner.doc(seat).set({ uid: JOINER, name: 'Ann', seatedAt: 1, code: 'ASKME2' }), 'a link that asks approval does not seat');
    await assertFails(joiner.doc(seat).set({ uid: JOINER, name: 'Ann', seatedAt: 1, code: 'NOPE22' }), 'nor one that does not exist');
    await assertFails(joiner.doc(`travellerCampaigns/${CAMPAIGN}/players/${SECOND}`).set({ uid: SECOND, seatedAt: 1, code: 'SEATS2' }), 'nor anyone else\u2019s seat');
    await assertFails(joiner.doc(seat).set({ uid: JOINER, seatedAt: 1, code: 'SEATS2', admin: true }), 'and it says nothing more');
    // Their character, not yet anywhere, cannot move in before they are seated.
    const record = `travellerCharacters/char-joiner`;
    const unassigned = { kind: 'unassigned', campaignId: null, campaignName: null, since: null };
    const inCampaign = { kind: 'campaign', campaignId: CAMPAIGN, campaignName: 'Sea of Suns', since: 5 };
    await assertSucceeds(joiner.doc(record).set({ schemaVersion: 1, characterId: 'char-joiner', ownerUid: JOINER, name: 'Leona', world: unassigned, pendingJoin: null, updatedAt: 1 }));
    await assertFails(joiner.doc(record).update({ world: inCampaign, updatedAt: 5 }), 'not without a seat');
    await assertSucceeds(joiner.doc(seat).set({ uid: JOINER, name: 'Ann', seatedAt: 1, code: 'SEATS2' }));
    await assertSucceeds(joiner.doc(`travellerCampaigns/${CAMPAIGN}`).get(), 'seated: they read the campaign');
    await assertFails(joiner.doc(record).update({ world: inCampaign, name: 'Sneaky', updatedAt: 5 }), 'moving it in touches nothing else');
    await assertSucceeds(joiner.doc(record).update({ world: inCampaign, pendingJoin: null, updatedAt: 5 }));
    await assertFails(joiner.doc(record).update({ world: { ...inCampaign, campaignId: 'someone-elses' }, updatedAt: 6 }), 'only where they hold a seat');
    await assertSucceeds(referee.doc(seat).delete());
  });

  await t.test('the existing AD&D rules still hold', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('campaigns/adnd-1').set({ ownerUid: REFEREE, worldTick: 10, worldRevision: 1 });
      await context.firestore().doc('characters/adnd-pc').set({
        ownerUid: PLAYER, campaignId: 'adnd-1', documentType: 'actor', type: 'character',
        runtime: { lastResolvedTick: 5, availableAtTick: null, activityId: null }
      });
    });
    // World authority fields stay server-side.
    await assertFails(referee.doc('campaigns/adnd-1').update({ worldTick: 11 }));
    await assertSucceeds(referee.doc('campaigns/adnd-1').update({ name: 'renamed' }));
    // Actor authority fields are immutable to every browser, owner included.
    await assertFails(player.doc('characters/adnd-pc').update({ runtime: { lastResolvedTick: 9, availableAtTick: null, activityId: null } }));
    await assertFails(player.doc('characters/adnd-pc').update({ currentLocation: 'hex-0101' }));
    await assertSucceeds(player.doc('characters/adnd-pc').update({ notes: 'still fine' }));
    // The trusted-runtime collections remain closed.
    await assertFails(referee.doc('activities/a1').get());
    await assertFails(referee.doc('events/e1').get());
  });

  await t.test('GCC invites (v32): a campaign is joined only with an active invite made by its owner', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('campaigns/gcc-1').set({ ownerUid: REFEREE, name: 'Greyhawk', system: 'add1e' });
      await context.firestore().doc('campaigns/gcc-2').set({ ownerUid: SECOND, name: 'Elsewhere', system: 'add1e' });
    });
    const seat = uid => `campaigns/gcc-1/players/${uid}`;
    // An invite names its maker, and keeps naming him.
    await assertSucceeds(referee.doc('invites/GCC234').set({ campaignId: 'gcc-1', ownerUid: REFEREE, campaignName: 'Greyhawk', system: 'add1e', created: 'now', active: true }));
    await assertFails(outsider.doc('invites/FORGED').set({ campaignId: 'gcc-1', ownerUid: REFEREE, active: true }), 'made in the owner\'s name by someone else');
    await assertSucceeds(outsider.doc('invites/OTHERS').set({ campaignId: 'gcc-1', ownerUid: OUTSIDER, active: true }));
    await assertFails(outsider.doc('invites/OTHERS').update({ ownerUid: REFEREE }), 'handed to the owner afterwards');
    // A code is read by whoever holds it; codes are listed only by their maker.
    await assertSucceeds(player.doc('invites/GCC234').get());
    await assertFails(outsider.collection('invites').get());
    await assertFails(outsider.collection('invites').where('campaignId', '==', 'gcc-1').get());
    await assertSucceeds(referee.collection('invites').where('campaignId', '==', 'gcc-1').where('ownerUid', '==', REFEREE).get());
    // Joining without an invite the owner made for this campaign is refused.
    await assertFails(outsider.doc(seat(OUTSIDER)).set({ displayName: 'Outsider', role: 'player' }), 'no invite');
    await assertFails(outsider.doc(seat(OUTSIDER)).set({ displayName: 'Outsider', role: 'player', viaInvite: 'NOSUCH' }), 'no such invite');
    await assertFails(outsider.doc(seat(OUTSIDER)).set({ displayName: 'Outsider', role: 'player', viaInvite: 'OTHERS' }), 'an invite the owner did not make');
    await assertFails(player.doc(`campaigns/gcc-2/players/${PLAYER}`).set({ displayName: 'Player', role: 'player', viaInvite: 'GCC234' }), 'an invite to another campaign');
    await assertFails(outsider.doc(seat(PLAYER)).set({ displayName: 'Player', role: 'player', viaInvite: 'GCC234' }), 'someone else\'s record');
    await assertSucceeds(player.doc(seat(PLAYER)).set({ displayName: 'Player', email: 'p@example.com', role: 'player', viaInvite: 'GCC234', joined: 'now' }, { merge: true }));
    // Once in, a player changes their own record; the owner adds and removes anyone.
    await assertSucceeds(player.doc(seat(PLAYER)).set({ charId: 'pc-1', listKey: 'gcc-add1e-chars' }, { merge: true }));
    await assertSucceeds(referee.doc(seat(REFEREE)).set({ displayName: 'GM', role: 'gm' }, { merge: true }));
    await assertSucceeds(referee.doc(seat(SECOND)).set({ charId: 'pc-2', gmAssigned: true }, { merge: true }));
    await assertSucceeds(referee.doc(seat(PLAYER)).delete());
    // A revoked invite opens nothing: the removed player cannot put themselves back.
    await assertSucceeds(referee.doc('invites/GCC234').update({ active: false }));
    await assertFails(player.doc(seat(PLAYER)).set({ displayName: 'Player', role: 'player', viaInvite: 'GCC234' }, { merge: true }), 'a revoked invite');
  });

  await t.test('world-map layers: published copy readable when signed in, written by a GM; drafts are GM-only', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('gms/uid-gm').set({ name: 'GM' });
      await context.firestore().doc('mapLayers/greyhawk').set({ keys: {}, version: 1 });
    });
    const gm = env.authenticatedContext('uid-gm').firestore();
    await assertSucceeds(player.doc('mapLayers/greyhawk').get());
    await assertFails(anonymous.doc('mapLayers/greyhawk').get());
    await assertFails(player.doc('mapLayers/greyhawk').set({ keys: {}, version: 2 }));
    await assertSucceeds(gm.doc('mapLayers/greyhawk').set({ keys: { 'gcc-terrain-overrides-v1': '{}' }, version: 2 }));
    await assertSucceeds(gm.doc('mapDrafts/greyhawk').set({ keys: {}, updatedAt: 2 }));
    await assertSucceeds(gm.doc('mapDrafts/greyhawk').get());
    await assertFails(player.doc('mapDrafts/greyhawk').get());
    await assertFails(player.doc('mapDrafts/greyhawk').set({ keys: {}, updatedAt: 3 }));
  });

  await t.test("subhex copy for players: readable when signed in, written by a GM", async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await context.firestore().doc('gms/uid-gm').set({ name: 'GM' });
      await context.firestore().doc('mapSubhex/meta').set({ version: 1, parts: 1 });
      await context.firestore().doc('mapSubhex/v1-0').set({ s: '{}', i: 0, version: 1 });
    });
    const gm = env.authenticatedContext('uid-gm').firestore();
    await assertSucceeds(player.doc('mapSubhex/meta').get());
    await assertSucceeds(player.doc('mapSubhex/v1-0').get());
    await assertFails(anonymous.doc('mapSubhex/meta').get());
    await assertFails(player.doc('mapSubhex/meta').set({ version: 2, parts: 1 }));
    await assertFails(player.doc('mapSubhex/v1-0').delete());
    await assertSucceeds(gm.doc('mapSubhex/v2-0').set({ s: '{}', i: 0, version: 2 }));
    await assertSucceeds(gm.doc('mapSubhex/meta').set({ version: 2, parts: 1 }));
    await assertSucceeds(gm.doc('mapSubhex/v1-0').delete());
  });

  await env.clearFirestore();
  await env.cleanup();
});
