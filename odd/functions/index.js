// ---------------------------------------------------------------------------
// odd/functions — slice 5, step 2 (Oct 2026): the OD&D server.
//
// Two callable functions over fight-service.mjs:
//   oddCreateFight  the referee opens a fight; the server seeds the dice
//   oddAction       one action from a player or the referee
//   oddDeleteFight  the referee deletes a fight (old test fights)
//   oddChat         a chat line or a /roll, to everyone or privately (no fid: the lobby)
//   oddWorld        the map (pass 7): the players' hex sheet, a day's walk, camp, an inn's rest and rumours, the market
//                   and (pass 16) the dungeon levels: dungeon, dungeonMake, dungeonPaint, dungeonRoom, dungeonRestock, dungeonUndo, dungeonOpen
//                   and (pass 18) exploring them: delve, delveEnter, delveMove, delveDoor, delveSearch, delveRest, delveEnd, delveLeave,
//                   delveParty, delveLead, delveEvade, delveParley, delveStand, delveAdjust, delveResolve (delve-service.mjs)
//   oddCampaign     the game: open, join, profile, here, invite, live, reset, role, remove
//   oddCharacter    the roster (pass 4): roll, basics, buy, sell, finish, ready, remember, rename, notes, delete
// Both return { ok, rev, ... } or { ok: false, code, error }; only a call
// with no signed-in user is thrown back as an error.
//
// The rules package is copied into app/rules by scripts/build.mjs, which
// builds the deployable folder graycloak-adnd\odd-functions ("odd" codebase).
// ---------------------------------------------------------------------------

import { ENFORCE_APP_CHECK, protect } from "./protection.mjs";
import { ODD_FIREBASE_CONFIG } from "./firebase-config.js";
import { runWithHistory } from "./history-query.mjs";
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { setGlobalOptions } from 'firebase-functions/v2';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldPath } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { randomInt } from 'node:crypto';
import * as rules from './app/rules/index.js';
import { createFightService } from './fight-service.mjs';
import { createCampaignService } from './campaign-service.mjs';
import { createCharacterService } from './character-service.mjs';
import { createWorldService } from './world-service.mjs';

// Same region as the Firestore database (nam5) and the Traveller function.
setGlobalOptions({ region: 'us-central1', maxInstances: 2 });

initializeApp();
const db = getFirestore();

const store = {
  run: (fn) => runWithHistory(db,FieldPath.documentId(),(t,fightPage) => fn({
    get: async (path) => { const snap = await t.get(db.doc(path)); return snap.exists ? snap.data() : null; },
    set: (path, data) => { t.set(db.doc(path), data); },
    fightPage,
    findDocs: async (path, conditions) => {
      let q=db.collection(path);
      for(const [field,op,value] of conditions)q=q.where(field,op,value);
      return (await t.get(q)).docs.map(d=>d.data());
    },
    hexFields: async (path,keys) => {
      const [snap]=await t.getAll(db.doc(path),{fieldMask:keys.map(k=>new FieldPath("hexes",k))});
      return snap.exists ? snap.data()?.hexes??{} : null;
    },
    mergeHexes: (path,hexes) => t.set(db.doc(path),{hexes},{
      mergeFields:Object.keys(hexes).map(k=>new FieldPath("hexes",k))
    }),
    list: async (path) => (await t.get(db.collection(path))).docs.map((d) => d.data())
  })),
  // A fight and everything under it (state, views, feeds, actions).
  deleteTree: (path) => db.recursiveDelete(db.doc(path)),
  // The games this account may enter: GCC campaigns of system 'odd' he owns or is a player in (campaigns/{cid},
  // campaigns/{cid}/players/{uid}): one query plus a read per campaign, no collection-group index.
  // Also the games he's already a member of (joined by the link or an invite): oddCampaigns where members has him.
  myGccCampaigns: async (uid) => {
    const out = new Map();
    for (const d of (await db.collection('campaigns').where('system', '==', 'odd').get()).docs) {
      const c = d.data(), owner = c.ownerUid === uid;
      if (!owner && !(await d.ref.collection('players').doc(uid).get()).exists) continue;
      out.set(d.id, { cid: d.id, name: c.name ?? d.id, referee: owner });
    }
    for (const d of (await db.collection('oddCampaigns').where('members', 'array-contains', uid).get()).docs) {
      const g = d.data();
      if (!out.has(d.id)) out.set(d.id, { cid: d.id, name: g.name ?? d.id, referee: g.refereeUid === uid || (g.referees ?? []).includes(uid) });
    }
    return [...out.values()];
  }
};
// A player is named by the email he signs in with; the server finds his account.
const resolveUser = async (email) => {
  try { const u = await getAuth().getUserByEmail(email); return { uid: u.uid, name: u.displayName || u.email }; }
  catch (error) { if (error?.code === 'auth/user-not-found') return null; throw error; }
};
const service = createFightService({ rules, store, newSeed: () => randomInt(2 ** 31), resolveUser, rollDie: (n) => randomInt(1, n + 1) });

function callable(endpoint,options,handler) {
  return onCall({...options,enforceAppCheck:ENFORCE_APP_CHECK},
    protect({db,HttpsError,appId:ODD_FIREBASE_CONFIG.appId},endpoint,handler));
}

export const oddCreateFight = callable("oddCreateFight", { timeoutSeconds: 60, memory: '512MiB' }, (request) => service.create({ uid: request.auth.uid, name: request.auth.token.name || request.auth.token.email, data: request.data }));
export const oddDeleteFight = callable("oddDeleteFight", { timeoutSeconds: 120, memory: '512MiB' }, (request) => service.remove({ uid: request.auth.uid, data: request.data }));
export const oddAction = callable("oddAction", { timeoutSeconds: 60, memory: '512MiB' }, (request) => service.act({ uid: request.auth.uid, data: request.data }));
export const oddChat = callable("oddChat", { timeoutSeconds: 30, memory: '256MiB' }, (request) => service.chat({ uid: request.auth.uid, data: request.data }));
const games = createCampaignService({ palette: rules.fightView.PLAYER_COLOURS, refereeColour: rules.fightView.REFEREE_COLOUR, store, newCode: () => Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('') });
export const oddCampaign = callable("oddCampaign", { timeoutSeconds: 30, memory: '256MiB' }, (request) => games.handle({ uid: request.auth.uid, email: request.auth.token.email, name: request.auth.token.name || request.auth.token.email, data: request.data }));
const roster = createCharacterService({ rules, store, rollDie: (n) => randomInt(1, n + 1), newId: () => `ch${Date.now().toString(36)}${randomInt(36 ** 4).toString(36)}` });
export const oddCharacter = callable("oddCharacter", { timeoutSeconds: 30, memory: '256MiB' }, (request) => roster.handle({ uid: request.auth.uid, data: request.data }));
const world = createWorldService({ rules, store, rollDie: (n) => randomInt(1, n + 1), fights: service });
export const oddWorld = callable("oddWorld", { timeoutSeconds: 30, memory: '256MiB' }, (request) => world.handle({ uid: request.auth.uid, data: request.data }));
