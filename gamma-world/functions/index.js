// gamma-world/functions: the Gamma World server on graycloaks-campaign-corner (codebase "gamma-world", built by
// scripts/build.mjs into graycloak-adnd\gamma-world-functions). The ODD pattern: callable functions over pure services.
//   gwCommand  every command of gw-service.mjs: mine, upload, push, trade, remove
//   gwLobby    the v0.6.0 chat lobby, emulator-only
import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';
import { validateLobbyRequest } from './lobby.mjs';
import { createGammaService } from './gw-service.mjs';
import { game } from './game.mjs';

// Same region as the Firestore database (nam5) and the ODD and Traveller functions.
setGlobalOptions({ region: 'us-central1', maxInstances: 2 });
initializeApp();
const db = getFirestore();

// The service's transaction surface on Firestore: all reads, then all writes, in one transaction.
const store = {
    run: fn => db.runTransaction(t => fn({
        get: async path => { const snap = await t.get(db.doc(path)); return snap.exists ? snap.data() : null; },
        set: (path, data) => { t.set(db.doc(path), data); },
        delete: path => { t.delete(db.doc(path)); },
        query: async (collection, field, value) => (await t.get(db.collection(collection).where(field, '==', value))).docs.map(d => d.data()),
    })),
};
const service = createGammaService({ store, game });

// { ok, ... } or { ok: false, code, error }; only a call with no signed-in user is thrown back as an error.
export const gwCommand = onCall({ timeoutSeconds: 30, memory: '256MiB' }, async request => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Sign in first');
    return service.command(request.auth.uid, request.data ?? {});
});

export const gwLobby = onCall({}, async (request) => {
    // Deliberately emulator-only; no production write path.
    if (!process.env.FIRESTORE_EMULATOR_HOST || process.env.FUNCTIONS_EMULATOR !== 'true')
        throw new HttpsError('failed-precondition', 'Gamma World lobby is emulator-only');
    let cmd;
    try {
        cmd = validateLobbyRequest(request.auth, request.data);
    }
    catch (e) {
        throw new HttpsError(e.code || 'invalid-argument', e.message);
    }
    const messages = db.collection('gwDevLobbyMessages');
    if (cmd.op === 'list') {
        const snap = await messages.orderBy('createdAt', 'desc').limit(50).get();
        return { messages: snap.docs.reverse().map(d => ({ id: d.id, name: d.data().name, message: d.data().message })) };
    }
    const uid = request.auth.uid, id = createHash('sha256').update(`${uid}:${cmd.commandId}`).digest('hex'), ref = messages.doc(id), rate = db.collection('gwDevLobbyRate').doc(uid);
    await db.runTransaction(async (tx) => { const [old, last] = await Promise.all([tx.get(ref), tx.get(rate)]); if (old.exists)
        return; const now = Date.now(); if (last.exists && now - (last.data().at ?? 0) < 1000)
        throw new HttpsError('resource-exhausted', 'Wait a second before sending another message'); tx.set(ref, { name: cmd.name, message: cmd.message, createdAt: FieldValue.serverTimestamp() }); tx.set(rate, { at: now }); });
    return { ok: true };
});
