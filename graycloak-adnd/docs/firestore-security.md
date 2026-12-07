# Graycloak AD&D Firestore Authority Rules (v10)

Graycloak AD&D and GCC share the Firebase project `graycloaks-campaign-corner`, so the canonical Firestore rules remain in:

`../gcc/firestore.rules`

`graycloak-adnd/firebase.json` points at that shared file. This avoids maintaining two competing rulesets for the same database.

## Authority boundary

The browser remains useful for authentication, map/world reads, chargen, GM-authored map editing through GCC, and non-authoritative UI. The trusted Firebase Functions/Admin runtime is responsible for MMO state transitions.

Firebase Admin/server SDKs bypass Firestore Security Rules. The deployed service must therefore be protected with IAM and the authenticated command boundary; Security Rules primarily prevent browser/client SDK bypasses.

## Campaign clock

Authenticated campaign owners may continue editing ordinary campaign metadata, but client updates cannot alter:

- `worldTick`
- `worldRevision`

Those are reserved for authoritative runtime writes.

## Character Actors

Existing `characters/{id}` documents remain readable to authenticated clients.

A browser-created character is accepted only when it:

- belongs to the authenticated owner;
- is an `actor` / `character` document;
- starts with `lastResolvedTick`, `availableAtTick`, and `activityId` all `null`;
- does not inject movement-authority fields.

After creation, no browser client (including GM clients) may change these authority fields:

- `id`
- `documentType`
- `type`
- `ownerUid`
- `campaignId`
- `currentLocation`
- `runtime`
- `movementRate`
- `movement`
- `movementProfile`
- `travelMovementProfile`

Trusted Admin writes may update them because server SDKs bypass Security Rules.

Player-side character deletion is also disabled. Campaign owners and GMs retain delete authority for now.

## Parties (rules v27)

The GCC AD&D game keeps each PC in its player's own store, not as a world-bound `characters/` Actor, so a party names its PCs by GCC character id and binds each to the player who joined with it. The leader's browser drives travel (`gcc/adnd-party.js`); members' pages follow the party document.

`campaigns/{campaignId}/parties/{partyId}`:

- `documentType: 'party'`, `campaignId`
- `leader` — the leading PC's character id
- `roster` — member character ids in join order; `roster[0]` is the heir
- `members` — character id → player uid
- `at` — where the party is (map), written by the leader
- `clock.abs` — the party's date in absolute minutes; only moves forward
- `journey` — the journey under way (map), or absent/null when idle

Browser writes, each checked by the rules:

- **Form** — a player of the campaign, with his PC as the only member and leader, and a date.
- **Invite** — the leader's player creates `invites/{charId}` naming the player (`uid`) who may bring that PC. That player, the leader or the GM deletes it.
- **Join** — the invited player appends that PC. If its date is later, the party's date moves up to it (the later date wins). Nothing else changes.
- **Leave** — a player takes his own PC out. If it led, `leader` must become the new `roster[0]` (the earliest joiner). The last PC out deletes the party.
- **Pass the crown** — only the leader's player sets `leader` to another member.
- **Move** — only the leader's player writes `at`, `clock` and `journey`.

A party with a `journey` takes no joins or leaves; the crown can still pass.

`parties/{partyId}/cards/{charId}` carries what the party frames and the slowest-member pace need (`uid`, `name`, `race`, `cls`, `level`, `hp`, `hpMax`, `ac`, `move`, `followers`, `status`). The PC's player writes it; the leader may update it (he runs away players' PCs); its `uid` never changes.

Each form, join and leave carries `campaigns/{campaignId}/partyMembers/{charId}` (`partyId`, `uid`) in the same batch, so a PC is never in two parties.

The campaign owner and GMs may delete any party, card or seat. The campaign owner, GMs and players on the campaign roster read parties, cards and invites.

Trust: character ids cannot be checked against the private stores they come from, so the invitation (which names the player) is what binds a PC to its player. Cards are self-reported, as the rest of the GCC game is.

## Activities and events

Top-level `activities/{id}` and `events/{id}` are denied to client SDKs for both reads and writes. They are currently internal authoritative-runtime collections. Player-safe views can be added later as purpose-built projections rather than exposing the raw event ledger.

## Current limitation

Character creation itself is still performed in the browser. These rules prevent a new client-created Actor from arriving already active/reserved or injecting movement authority, but Firestore Rules cannot prove that ability scores, hit points, class choices, gold, and similar OSRIC results were honestly rolled by the client.

The eventual authoritative `CreateCharacter` command should remove that remaining trust gap.

## Validation before deployment

Run the repository tests first:

`npm test`

Then compile the rules with the Firestore emulator before production deployment. From `graycloak-adnd`:

`firebase emulators:start --only firestore`

Confirm that the emulator reports the rules loaded successfully, then stop it with Ctrl+C.

Do not deploy rules until the expected GCC and Graycloak browser workflows have been checked against the emulator or a non-production project.
