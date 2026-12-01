// gamma-world-rules.test.mjs — Gamma World v0.6.50 (Dec 2026)
//
// Gamma World's records against the Firestore emulator. What matters: only the gwCommand function writes; a player
// reads his own characters, fights and facility copies and nobody else's; any signed-in player reads the shared world;
// a signed-out browser reads nothing.
//
// Requires the emulator (test-rules.bat starts it). Skipped when it is not running, so `npm test` still passes.

import test from 'node:test';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';

const RULES = fs.readFileSync(fileURLToPath(new URL('../firestore.rules', import.meta.url)), 'utf8');
const PROJECT_ID = 'graycloaks-campaign-corner';
const HOST = '127.0.0.1';
const PORT = 8080;
const KURT = 'uid-kurt', BOB = 'uid-bob';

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

test('Gamma World record rules', { skip: available ? false : `Firestore emulator not answering on ${HOST}:${PORT}` }, async (t) => {
  const env = await initializeTestEnvironment({ projectId: PROJECT_ID, firestore: { rules: RULES, host: HOST, port: PORT } });
  await env.clearFirestore();
  // What gwCommand writes (admin SDK, so rules disabled here).
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await db.doc(`gwPlayers/${KURT}`).set({ characters: ['ash'] });
    await db.doc('gwCharacters/ash').set({ ownerUid: KURT, rev: 1, data: { domars: 100 } });
    await db.doc('gwFights/ash').set({ ownerUid: KURT, rev: 1, data: { encounter: null } });
    await db.doc('gwInstances/ash__ancient-annex').set({ ownerUid: KURT, owner: 'ash', scene: 'ancient-annex', rev: 1, data: {} });
    await db.doc('gwWorld/eden').set({ rev: 1, data: { scenes: {} } });
  });
  const kurt = env.authenticatedContext(KURT).firestore(), bob = env.authenticatedContext(BOB).firestore(), nobody = env.unauthenticatedContext().firestore();

  await t.test('a player reads his own records', async () => {
    for (const path of [`gwPlayers/${KURT}`, 'gwCharacters/ash', 'gwFights/ash', 'gwInstances/ash__ancient-annex']) await assertSucceeds(kurt.doc(path).get());
    await assertSucceeds(kurt.collection('gwInstances').where('ownerUid', '==', KURT).get());
  });
  await t.test("and nobody else's", async () => {
    for (const path of [`gwPlayers/${KURT}`, 'gwCharacters/ash', 'gwFights/ash', 'gwInstances/ash__ancient-annex']) await assertFails(bob.doc(path).get());
  });
  await t.test('any signed-in player reads the shared world; signed out, nothing', async () => {
    await assertSucceeds(bob.doc('gwWorld/eden').get());
    await assertFails(nobody.doc('gwWorld/eden').get());
    await assertFails(nobody.doc('gwCharacters/ash').get());
  });
  await t.test('no browser writes anything, not even its own purse', async () => {
    await assertFails(kurt.doc('gwCharacters/ash').update({ 'data.domars': 9999 }));
    await assertFails(kurt.doc('gwCharacters/new').set({ ownerUid: KURT, rev: 1, data: {} }));
    await assertFails(kurt.doc('gwWorld/eden').update({ rev: 2 }));
    await assertFails(kurt.doc(`gwPlayers/${KURT}`).set({ characters: [] }));
  });
  await env.cleanup();
});
