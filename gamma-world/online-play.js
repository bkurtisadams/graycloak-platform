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
            signIn: () => authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider()),
            signOut: () => authSdk.signOut(auth),
        };
        return session;
    })().catch(e => { connecting = null; throw Error(`Online play is unavailable: ${e.message}`); });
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
                onState(r.ok ? 'saved' : r.code === 'stale' ? 'reloaded' : 'error', r);
            }
        }, 800);
    });
}
