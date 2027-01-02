// ---------------------------------------------------------------------------
// odd/online.mjs — slice 5, step 4 (Oct 2026): a page's line to the server.
//
// Loads the Firebase SDK from the CDN only when online play is chosen, so
// local play needs no network. One fight is open at a time:
//   createFight(data)   oddCreateFight (the referee opens a fight)
//   openFight(...)      listens to the header, this viewer's view, feed and chat
//   listFights(cid)     a player's fights in a campaign; listAllFights(cid) the referee's
//   deleteFight(...)    oddDeleteFight (the referee removes a fight)
//   chat(data)          oddChat: a line or a /roll, to everyone or privately
//   roster(cid)         the game's members (else the GCC campaign's players)
//   game(op, cid, data) oddCampaign: mine (no cid), open, join, profile, here, invite, uninvite, live, reset, role, remove
//   watchGame(cid, cb)  the game document, live (members, people, the live fight); watchPresence(cid, cb)
//   lobbyChat(cid, viewer, onChat) the lobby's chat; sayInLobby(cid, data)
//   character(op, cid, data) oddCharacter (pass 4); watchCharacters(cid, cb) the roster, live;
//   world(op, cid, data) oddWorld (pass 7): map, move, camp, rest, rumour, shop, enter, resolve, rumours
//                       watchFolders(cid, cb) the Actors directory's folders
//   send(action) uses only a server-confirmed, rendered revision.
// The page never changes the fight itself in online play; it draws whatever
// the view says, and shows each feed entry once, in rev order.
//
// ?emu=1 on the page's URL points everything at the local emulators
// (auth 9099, Firestore 8080, functions 5001).
// ---------------------------------------------------------------------------

import { fightChannel } from './fight-sync.mjs?v=1.1038.52';
import { ODD_FIREBASE_CONFIG, ODD_APP_CHECK_SITE_KEY } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';

export async function connectOnline({ emulators = false } = {}) {
  const [appSdk, authSdk, fsSdk, fnSdk] = await Promise.all([
    import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`), import(`${SDK}/firebase-functions.js`)
  ]);
  const siteKey=ODD_APP_CHECK_SITE_KEY.trim();
  const checkSdk=siteKey&&!emulators?await import(`${SDK}/firebase-app-check.js`):null;
  return onlineClient({appSdk,authSdk,fsSdk,fnSdk,checkSdk,siteKey},emulators);
}

// Keep the transport injectable for offline listener and reconnect tests.
const checkedApps=new WeakSet();
export function onlineClient({appSdk,authSdk,fsSdk,fnSdk,checkSdk,siteKey},emulators=false) {
  // GCC uses Firebase's default app. The app name is part of the persisted
  // Auth session key, so production must use the same name to share sign-in.
  const appName = emulators ? 'odd-emulator' : '[DEFAULT]';
  const app = appSdk.getApps().find(candidate => candidate.name === appName)
    ?? appSdk.initializeApp(ODD_FIREBASE_CONFIG, appName);
  if(!emulators && siteKey && !checkedApps.has(app)){
    checkSdk.initializeAppCheck(app,{
      provider:new checkSdk.ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled:true
    });
    checkedApps.add(app);
  }
  const auth = authSdk.getAuth(app);
  const db = fsSdk.getFirestore(app);
  const fns = fnSdk.getFunctions(app, 'us-central1');
  if (emulators) {
    authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    fsSdk.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    fnSdk.connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  }
  const createCall = fnSdk.httpsCallable(fns, 'oddCreateFight');
  const actionCall = fnSdk.httpsCallable(fns, 'oddAction');
  const deleteCall = fnSdk.httpsCallable(fns, 'oddDeleteFight');
  const chatCall = fnSdk.httpsCallable(fns, 'oddChat');
  const gameCall = fnSdk.httpsCallable(fns, 'oddCampaign');
  const characterCall = fnSdk.httpsCallable(fns, 'oddCharacter');
  const worldCall = fnSdk.httpsCallable(fns, 'oddWorld');

  let open = null;
  let paused=false;
  const call = async (fn, data) => {
    if (paused && !(fn===gameCall && ["here","open"].includes(data.op)))
      return {ok:false,code:"syncing",error:"Reconnecting. Wait for the current campaign before acting."};
    try { return (await fn(data)).data; }
    catch (error) {
      const seconds=error?.details?.retryAfterSeconds;
      if(error?.code==="functions/resource-exhausted"&&Number.isInteger(seconds))
        return {ok:false,code:error.code,retryAfterSeconds:seconds,error:error.message};
      if(error?.code==="functions/unauthenticated"&&auth.currentUser)
        return {ok:false,code:error.code,error:"Session or app verification failed. Reload the game and sign in again."};
      return { ok: false, code: error?.code ?? 'error', error: error?.message ?? String(error) };
    }
  };

  async function recentPage(cid,cursor=null) {
    const result=await call(gameCall,{cid,op:"history",cursor});
    if(!result.ok) throw new Error(result.error||"Could not load recent fights.");
    return result;
  }
  const recent=async cid=>(await recentPage(cid)).rows;
  function closeFight() {
    open?.channel.close();
    open = null;
  }

  return {
    get user() { return auth.currentUser; },
    get fight() { return open ? { cid: open.cid, fid: open.fid, viewer: open.viewer, rev: open.channel.rev, ready: open.channel.ready() } : null; },
    onUser(cb) { return authSdk.onAuthStateChanged(auth, cb); },
    // Sign-in as GCC does it (gcc/gcc-auth.js): email and password first, Google as the other way in.
    // Same Firebase project, so a GCC account works here unchanged.
    signInEmail: (email, password) => authSdk.signInWithEmailAndPassword(auth, email, password),
    async register(email, password, displayName) {
      const cred = await authSdk.createUserWithEmailAndPassword(auth, email, password);
      if (displayName) await authSdk.updateProfile(cred.user, { displayName });
      return cred.user;
    },
    resetPassword: (email) => authSdk.sendPasswordResetEmail(auth, email),
    // Google always shows its account chooser, so a second account can be picked in a browser
    // already signed in to Google; a blocked popup falls back to a redirect, as on GCC.
    async signInGoogle() {
      const provider = new authSdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try { return await authSdk.signInWithPopup(auth, provider); }
      catch (e) {
        if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) return authSdk.signInWithRedirect(auth, provider);
        throw e;
      }
    },
    signOut: () => { closeFight(); return authSdk.signOut(auth); },
    /** GCC's wording for Firebase sign-in errors. */
    friendlyError(e) {
      const map = {
        'auth/email-already-in-use': 'That email is already registered. Try signing in.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/user-disabled': 'This account has been disabled.',
        'auth/user-not-found': 'No account found with that email.',
        'auth/wrong-password': 'Incorrect password.',
        'auth/weak-password': 'Password must be at least 6 characters.',
        'auth/too-many-requests': 'Too many attempts. Please try again later.',
        'auth/popup-closed-by-user': 'Sign-in popup was closed.',
        'auth/network-request-failed': 'Network error. Check your connection.',
        'auth/invalid-credential': 'Invalid email or password.'
      };
      return map[e?.code] ?? e?.message ?? 'Something went wrong. Please try again.';
    },
    createFight: (data) => call(createCall, data),
    recentPage,
    listFights: recent,
    listAllFights: recent,
    listFightsOf: recent,
    deleteFight: (cid, fid) => call(deleteCall, { cid, fid }),
    closeFight,

    /** Listen to one fight as viewer ("referee" or a player's uid). */
    pauseCampaign(value) { paused=value; if (value) open?.channel.offline(); },
    reconnectFight() { open?.channel.start(); },
    pauseFight() { open?.channel.offline(); },
    openFight({ cid, fid, viewer, onHeader, onView, onEntry, onChat, onError, onStatus }) {
      closeFight();
      const base = 'oddCampaigns/' + cid + '/fights/' + fid;
      const seen = new Set(), said = new Set();
      const channel = fightChannel({
        submit: data => call(actionCall, { cid, fid, ...data }),
        paint(header, view) { onHeader?.(header); onView?.(view); },
        status: value => onStatus?.(value),
        listen(receive, fail, active) {
          const subs = [];
          const problem = name => error => {
            if (!active()) return;
            onError?.('Could not read ' + name + ': ' + error.message);
            fail(error);
          };
          const watch = (path, kind) => fsSdk.onSnapshot(fsSdk.doc(db,path),
            {includeMetadataChanges:true}, snap => {
              if (!active()) return;
              if (snap.metadata.fromCache) return receive(kind,null);
              if (!snap.exists()) return problem(kind)({code:'not-found',message:'No such fight or player view.'});
              receive(kind,snap.data());
            },problem(kind));
          subs.push(watch(base,'header'),watch(base+'/views/'+viewer,'view'));
          const stream = (name, order, ids, key, show) => fsSdk.onSnapshot(fsSdk.query(
            fsSdk.collection(db,base+'/'+name+'/'+viewer+'/entries'),fsSdk.orderBy(order),fsSdk.limitToLast(100)), snap => {
              if (!active()) return;
              for (const change of snap.docChanges()) {
                const row=change.doc.data();
                if (change.type!=='added' || ids.has(row[key])) continue;
                ids.add(row[key]); show?.(row);
              }
            },problem(name));
          subs.push(stream('feeds','rev',seen,'rev',onEntry),stream('chat','at',said,'id',onChat));
          return () => subs.forEach(stop=>stop());
        }
      });
      open={cid,fid,viewer,channel};
      channel.start();
    },

    /** The game (slice 5 pass 3): one request to oddCampaign. */
    game: (op, cid, data = {}) => call(gameCall, { ...data, op, cid }),
    /** Follow the game document: cb(game | null). Returns the unsubscribe. */
    watchBattleHeader(cid, fid, cb, onError) {
      let current=true;
      const stop=fsSdk.onSnapshot(fsSdk.doc(db,'oddCampaigns',cid,'fights',fid),
        {includeMetadataChanges:true},snap=>{
          if(current && !snap.metadata.fromCache) cb(snap.exists()?snap.data():null);
        },error=>{if(current)onError?.(error);});
      return ()=>{ current=false; stop(); };
    },
    watchGame(cid, cb, onError, onConnection) {
      return fsSdk.onSnapshot(fsSdk.doc(db, 'oddCampaigns', cid), {includeMetadataChanges:true}, snap => {
        if (snap.metadata.fromCache) { onConnection?.(false); return; }
        if (!snap.exists()) { cb(null); return; }
        cb(snap.data());
        onConnection?.(true);
      }, e => onError?.(e.message));
    },
    /** The roster (pass 4): one request to oddCharacter (roll, basics, buy, sell, finish, ready, remember, rename, notes, delete). */
    character: (op, cid, data = {}) => call(characterCall, { ...data, op, cid }),
    world: (op, cid, data = {}) => call(worldCall, { ...data, op, cid }),
    /**
     * Follow the characters this viewer may see: cb([character]), oldest first. The referee
     * (all) reads them all; a player reads those whose viewers name him or "*" (Foundry's
     * ownership; the rules allow exactly those two queries). Returns the unsubscribe.
     */
    watchCharacters(cid, cb, onError, { all = false } = {}) {
      const col = fsSdk.collection(db, `oddCampaigns/${cid}/characters`), fail = (e) => onError?.(e.message);
      const sorted = (list) => list.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
      // A cached empty roster or just the public half must not trigger a first roll.
      const parts = new Map();
      const queries = all ? [col] : [auth.currentUser.uid,'*'].map(v =>
        fsSdk.query(col,fsSdk.where('viewers','array-contains',v)));
      const subs = queries.map((query,i) => fsSdk.onSnapshot(query,{includeMetadataChanges:true},snap=>{
        if (snap.metadata.fromCache) { parts.delete(i); return; }
        parts.set(i,snap.docs.map(d=>[d.id,{id:d.id,...d.data()}]));
        if (parts.size===queries.length) cb(sorted([...new Map([...parts.values()].flat()).values()]));
      },fail));
      return () => subs.forEach((u) => u());
    },
    /** The Actors directory's folders: cb([folder]). */
    watchFolders(cid, cb, onError) {
      return fsSdk.onSnapshot(fsSdk.collection(db, `oddCampaigns/${cid}/folders`), (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => onError?.(e.message));
    },
    /** Who has said "here" lately: cb({ uid: seenMs }). */
    watchPresence(cid, cb) {
      return fsSdk.onSnapshot(fsSdk.collection(db, `oddCampaigns/${cid}/presence`), (snap) => cb(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().seen ?? 0]))), () => {});
    },
    /**
     * The lobby's chat for this viewer ("referee" or his uid): onChat(entry, live) once per line, oldest first, and
     * again when a line is rewritten (a day's walk is one line). live is false for the lines already there on opening.
     */
    lobbyChat(cid, viewer, onChat) {
      const said = new Set(); let live = false;
      return fsSdk.onSnapshot(fsSdk.query(fsSdk.collection(db, `oddCampaigns/${cid}/chat/${viewer}/entries`), fsSdk.orderBy('at'),fsSdk.limitToLast(100)), (snap) => {
        for (const c of snap.docChanges()) { const e = c.doc.data(); if (c.type === 'removed' || (c.type === 'added' && said.has(e.id))) continue; said.add(e.id); onChat(e, live); }
        live = true;
      }, () => {});
    },
    sayInLobby: (cid, data) => call(chatCall, { cid, ...data }),
    /** The game's members as a roster: [{ uid, name, email, role }]; else the GCC campaign's players (campaigns/{cid}/players), the owner first. */
    async roster(cid) {
      try {
        const g = await fsSdk.getDoc(fsSdk.doc(db, 'oddCampaigns', cid));
        if (g.exists() && Array.isArray(g.data().members)) {
          const gd = g.data();
          return { name: gd.name ?? null, owner: gd.refereeUid, game: true, players: gd.members.map((u) => ({ uid: u, name: gd.people?.[u]?.name ?? u, email: '', role: gd.people?.[u]?.role ?? 'player' })) };
        }
      } catch (e) { /* not a member, or no game yet: fall back to GCC */ }
      try {
        const [camp, snap] = await Promise.all([fsSdk.getDoc(fsSdk.doc(db, 'campaigns', cid)), fsSdk.getDocs(fsSdk.collection(db, `campaigns/${cid}/players`))]);
        const owner = camp.exists() ? camp.data().ownerUid : null;
        const list = snap.docs.map((d) => ({ uid: d.id, name: d.data().displayName || d.data().email || d.id, email: (d.data().email || '').toLowerCase(), role: d.data().role || 'player' }));
        return { name: camp.exists() ? camp.data().name : null, owner, players: list.sort((a, b) => (a.uid === owner ? -1 : b.uid === owner ? 1 : a.name.localeCompare(b.name))) };
      } catch (e) { return { name: null, owner: null, players: [], error: e.message }; }
    },

    /** A chat line { text, to, as } in the open fight. */
    chat(data) {
      const me = open;
      if (!me) return Promise.resolve({ ok: false, code: 'closed', error: 'no fight is open' });
      return call(chatCall, { cid: me.cid, fid: me.fid, ...data });
    },

    send(action, rules) {
      if (!open) return Promise.resolve({ok:false,code:'closed',error:'No fight is open.'});
      return open.channel.send(action,rules);
    }
  };
}
