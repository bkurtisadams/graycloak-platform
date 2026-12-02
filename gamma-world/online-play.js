// The browser's connection for online play: Firebase sign-in and the gwCommand callable, loaded from the CDN only when
// online play is used (as OD&D and Traveller do), so the game still opens offline or from file://. ?emu=1 on a page's
// address points it at the local emulators started from graycloak-adnd (auth 9099, functions 5001).
import { GW_FIREBASE_CONFIG } from './firebase-config.js';
import { createSync, LINK_KEY } from './online-sync.js';
import { onSaved } from './campaign.js';

const SDK = 'https://www.gstatic.com/firebasejs/10.12.2';
let session = null, connecting = null;
export const emulatorsWanted = () => new URLSearchParams(globalThis.location?.search ?? '').has('emu');
// Has this browser any character kept on the server? Only then does a page connect on its own.
// Is this character kept on the server (by whichever account)? Then it is played only there.
export function linkedHere(id, storage = localStorage) { try { return !!JSON.parse(storage.getItem(LINK_KEY) || '{}')[id]; } catch { return false; } }
export function anyLinked(storage = localStorage) { try { return Object.keys(JSON.parse(storage.getItem(LINK_KEY) || '{}')).length > 0; } catch { return false; } }

export function connectOnline() {
    if (session) return Promise.resolve(session);
    return connecting ??= (async () => {
        const [appSdk, authSdk, fnSdk] = await Promise.all([import(`${SDK}/firebase-app.js`), import(`${SDK}/firebase-auth.js`), import(`${SDK}/firebase-functions.js`)]);
        const app = appSdk.getApps().find(a => a.name === 'gamma-world') ?? appSdk.initializeApp(GW_FIREBASE_CONFIG, 'gamma-world');
        const auth = authSdk.getAuth(app), fns = fnSdk.getFunctions(app, 'us-central1');
        if (emulatorsWanted()) { authSdk.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); fnSdk.connectFunctionsEmulator(fns, '127.0.0.1', 5001); }
        const callable = fnSdk.httpsCallable(fns, 'gwCommand');
        // A function that is not deployed answers with no CORS headers, which the browser reports as a network error.
        const call = async data => { try { return (await callable(data)).data; } catch (e) {
            if (e.code === 'functions/internal' || e.code === 'functions/unavailable' || e.code === 'functions/not-found')
                return { ok: false, code: 'unreachable', error: emulatorsWanted() ? 'The Gamma World server is not answering. Is emulators.bat running?' : 'The Gamma World server is not answering. Has it been deployed (gamma-world\\functions\\deploy.bat)? To test locally, use gw.bat emu.' };
            return { ok: false, code: e.code ?? 'error', error: e.message };
        } };
        const sync = createSync({ call });
        let user = null;
        const watchers = new Set();
        await new Promise(ready => authSdk.onAuthStateChanged(auth, u => { user = u; ready(); for (const w of watchers) w(u); }));
        session = {
            sync, emulators: emulatorsWanted(),
            get user() { return user; },
            onUser(fn) { watchers.add(fn); return () => watchers.delete(fn); },
            // Email and password first (as GCC does: the same accounts work here), Google second. signInGoogle must be
            // called straight from a click, with nothing awaited before it, or the browser may block the popup.
            signIn: () => authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider()),
            signInGoogle: () => authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider()),
            signInEmail: (email, password) => authSdk.signInWithEmailAndPassword(auth, email, password),
            createAccount: async (name, email, password) => {
                const cred = await authSdk.createUserWithEmailAndPassword(auth, email, password);
                if (name) { await authSdk.updateProfile(cred.user, { displayName: name }); user = auth.currentUser; for (const w of watchers) w(user); }
                return cred;
            },
            resetPassword: email => authSdk.sendPasswordResetEmail(auth, email),
            signOut: () => authSdk.signOut(auth),
        };
        return session;
    })().catch(e => { connecting = null; throw Error(`Online play is unavailable: ${e.message}`); });
}
// Firebase's sign-in errors in plain words (GCC's wording). null: nothing to report (the player closed the popup).
const AUTH_WORDS = {
    'auth/email-already-in-use': 'That email is already registered. Try signing in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/missing-email': 'Enter your email address first.',
    'auth/missing-password': 'Enter your password.',
    'auth/user-disabled': 'This account has been disabled.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/invalid-credential': 'Invalid email or password.',
    'auth/invalid-login-credentials': 'Invalid email or password.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/popup-blocked': 'The browser blocked the Google window. Allow popups for this site, or sign in with email.',
    'auth/operation-not-allowed': 'This way of signing in is not turned on for the project.',
};
export function authMessage(e) {
    if (e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request') return null;
    return AUTH_WORDS[e?.code] ?? e?.message ?? String(e);
}

// After each save, a linked character's play is sent to the server (a short pause gathers a burst of saves).
// onState('saving' | 'saved' | 'reloaded' | 'error', result).
export function autoPush(s, onState = () => {}) {
    let timer = null;
    const waiting = new Set();
    return onSaved(id => {
        if (!s.user || !s.sync.isLinked(id, s.user.uid)) return;
        waiting.add(id);
        clearTimeout(timer);
        timer = setTimeout(async () => {
            for (const id of [...waiting]) {
                waiting.delete(id);
                onState('saving');
                const r = await s.sync.push(id).catch(e => ({ ok: false, error: e.message }));
                onState(r.discarded ? 'discarded' : r.ok ? 'saved' : r.code === 'stale' ? 'reloaded' : 'error', r);
            }
        }, 800);
    });
}
