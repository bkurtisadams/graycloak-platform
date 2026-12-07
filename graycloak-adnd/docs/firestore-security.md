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

## Parties (rules v26)

A party is one or more PCs travelling together, plus each PC's own henchmen and hirelings (which stay on their PC, not on the party). It lives at `campaigns/{campaignId}/parties/{partyId}`:

- `documentType: 'party'`, `campaignId`
- `leader` — the leading PC's actor id
- `roster` — member actor ids in join order; `roster[0]` is the heir
- `members` — actor id → owning player uid
- `createdAt`, `updatedAt` — `request.time` when present

Browser writes, each checked by the rules:

- **Form** — your own PC (in this campaign, placed in the world, not travelling or resting) as the only member and leader.
- **Invite** — the leader's player creates `parties/{partyId}/invites/{actorId}` for a PC of this campaign. The leader or the invited PC's owner deletes it.
- **Join** — your own invited PC, in the leader's subhex, is appended to the roster. The party must not be travelling.
- **Leave** — your own PC is taken out. If it led, `leader` must become the new `roster[0]` (the earliest joiner). The party must not be travelling. The last PC out deletes the party instead.
- **Pass the crown** — only the leader's player sets `leader` to another member.

Each form, join and leave carries `campaigns/{campaignId}/partyMembers/{actorId}` (`partyId`, `uid`) in the same batch, created on the way in and deleted on the way out, so a PC is never in two parties.

Every other party field (`activityId`, position, travel state) is written only by the trusted runtime. The campaign owner and GMs may delete any party or seat. The campaign owner, GMs and players on the campaign roster read parties.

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
