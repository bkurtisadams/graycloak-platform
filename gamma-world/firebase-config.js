// The same Firebase project as GCC, graycloak-adnd, Traveller and OD&D, so one sign-in works across every Graycloak game.
// These values are public by design; security is enforced by Firestore rules (only the server writes Gamma World's
// records), not by hiding them. Copied from traveller/client/firebase-config.js.
export const GW_FIREBASE_CONFIG = Object.freeze({
    apiKey: 'AIzaSyCzSsI-NrUpts5sGQf23TqB9Y-skg2WpoY',
    authDomain: 'graycloaks-campaign-corner.firebaseapp.com',
    projectId: 'graycloaks-campaign-corner',
    storageBucket: 'graycloaks-campaign-corner.firebasestorage.app',
    messagingSenderId: '367365603870',
    appId: '1:367365603870:web:5a854f86d68ddbddd9e40f',
});
