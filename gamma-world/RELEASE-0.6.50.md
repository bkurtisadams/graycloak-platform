# Gamma World v0.6.50 — Online play, first slice: sign-in and records on the server

Baseline: v0.6.49. Gamma World now has a server on the shared Firebase project (`graycloaks-campaign-corner`), built the way OD&D's is. Signed out, nothing changes: the game plays offline, saved in the browser. Signed in, a character can be kept on the server and played from any device.

## Decisions (referee, 1 Dec 2026)
- Follow the OD&D pattern: callable functions over pure services; every command is one Firestore transaction with a revision check, and only the server writes.
- Keep offline play. Signed out, the game is as before; online play is opt-in per character.
- One shared world for everyone.
- First slice: sign-in and records on the server. Travel and fights move next.

## How it works
- **Sign in** on Character Select, with the same Google sign-in as GCC, Traveller and OD&D. **Play this character online** uploads a character once.
- **Records:** the server keeps the v0.6.49 records in `gwCharacters`, `gwFights`, `gwInstances` and `gwWorld/eden`, each with its revision, plus `gwPlayers/{uid}` listing an account's characters.
- **Play is sent after each save.** The browser keeps its own copy; after each save it sends what changed, with the revision it was based on. If another device changed the character first, the send is refused, the server's copy is reloaded, and the page says so.
- **Trading and resting run on the server.** The browser asks; the server runs the trading-post rules on its own copy and sends back the result. A purse can't be edited from the browser.
- **Offline play of an online character** is kept and sent at the next sign-in.
- **Other devices:** signing in on another device lists your characters that are on the server but not in that browser, with **Bring here**.
- **Deleting** an online character deletes it on the server too. You must be signed in to do it.

## Not authoritative yet
Travel, encounters and fights still resolve in the browser and are sent as play. The server trusts them for now. Moving them onto the server is the next slice; trading and resting already work that way.

## Server (`gamma-world/functions`)
- `gw-service.mjs`: the commands `mine`, `upload`, `push`, `trade` (buy, sell, sellItem, equip, rest, repair) and `remove`. No Firebase in it, so it is tested on a memory store that, like Firestore, refuses reads after writes in a transaction.
- `game.mjs`: the browser's own game files, which the server runs unchanged.
- `index.js`: the `gwCommand` callable. The emulator-only `gwLobby` stays.
- `scripts/build.mjs` builds `graycloak-adnd\gamma-world-functions`, keeping the repository's layout, and runs `npm install` there, as OD&D's build does. It checks that the built service answers.
- `deploy.bat` builds and deploys the `gamma-world` codebase. Run `deploy.bat --rules` the first time, to deploy the security rules as well.
- `emulators.bat` builds and starts the auth, functions and Firestore emulators. Open the game with `?emu=1`.

## Shared project files
- `graycloak-adnd/firebase.json`: the `gamma-world` codebase (source `gamma-world-functions`), and that folder excluded from the default codebase.
- `gcc/firestore.rules` v23: the `gw*` collections. Only the server writes; a player reads his own characters, fights and facility copies; any signed-in player reads the shared world.
- `graycloak-adnd/firestore.rules` is now an exact copy of the master again. **It had fallen behind** (v20 against the master's v22: battle-board views and presence, and stricter reads of battle commands), so adnd's rules test failed and `test-rules.bat` stopped with MISMATCH. Deploying the rules now sends v23, which includes those v22 changes.
- New `graycloak-adnd/test/gamma-world-rules.test.mjs`, an emulator rules test, added to `test-rules.bat` and to adnd's `test:rules` script.

## Browser files
- New `online-sync.js` (sync, no Firebase in it), `online-play.js` (Firebase loaded from the CDN only when online play is used) and `firebase-config.js`.
- `campaign.js`: `onSaved`, `localRecords`, `applyRecords`.
- `survivors.js` and `index.html`: sign-in and the Online panel.
- `play.js`: play sent after saves; trading and resting through the server for an online character.

## Tests
- `packages/gamma-world-rules`: 305 passing, including the new `online-sync.test.js`, which runs browser and server together on a memory store with two devices.
- `gamma-world/functions`: 10 passing.
- The built entry point loads under the real Firebase packages and refuses a signed-out call.
- **Not run here:** the emulators and the rules test (my workspace cannot reach the Firebase CDN or run the emulators). Run `emulators.bat` and `test-rules.bat` on your machine.

## Superseded
`gamma-world/firebase.json` (a separate demo project with its own emulator ports) is no longer used by the game. It can be deleted.
