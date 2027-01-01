# EF1 and EF2 — Campaign effects

Apply the changed files for v1.1039.51 over 92f6c5f at the repository root.
Deploy the game and map together and refresh existing tabs. No Firestore rule
changes or conversion of existing saves are required.

## Scope

Both pages load GHEffects. Existing spells, combat effects, lights, inventory,
conditions and march recovery retain their current rules and storage. There is
no second fuel drain or second spell timer. EF3 will connect illumination.
This release adds no player controls, automatic stacking decisions or new
gameplay rules.

## Creating an instance

Register each type once per page. Records contain their own data so expiration
does not depend on a definition being loaded on the destination page.

```js
const E = GHEffects;
E.define('example', {name:'Clock test', category:'test'});
const fx = E.create('b', {
  type:'example', sourceId:'item-123', targetId:'item-123',
  duration: E.tick(16), data:{label:'test only'}
});
const end = E.time(fx.expiresAt);
const date = GHTime.parts(end.minute);
```

The first argument to create is the PC whose saved campaign clock drives this
record. Target and source IDs can identify other entities. Use stable IDs.
Every create generates a UUID, even for repeated applications of one type.
Definitions supply name, category, optional duration, visibility, data,
modifiers and triggers. Use plain JSON only. Visibility describes intended
display and does not authorize access. Never put hidden GM data on a player
client. Modifiers and triggers are metadata for future rules adapters.

Absolute timestamps are integer ticks, ten per campaign minute. E.tick takes
a minute and optional zero-based segment offset (0–9). E.time returns both.
Duration is a positive integer tick count or null for no scheduled end.
An effect ends at its deadline even if the committed clock skips over it.
E.advance(ids, minute, offset) accepts finer boundaries for future combat
integration. Combat still uses its existing initiative timing.

E.list(owner) returns live records, including suppressed ones. Filter by
status before applying modifiers. Optional filters include targetId, type
and history:true to include terminal records. E.update(owner,id,details)
can replace data, modifiers, triggers or targetId without resetting time.
E.suppress and E.resume change status only. E.remove(owner,id,reason)
ends a specific instance. Suppression leaves the scheduled deadline intact.
Effects that need conditional endings can use null duration and explicit
removal by their rules adapter.

## Timing and persistence

GHTime.sync and GHTime.saved reconcile committed clocks, including the
leader's travelling companions. A staged purchase does not advance the
timeline. Apply new effects after a transaction succeeds. A read reconciles
missing deadlines following interrupted saves. A terminal record stores
endedAt and endReason with the same write as the new status. Retried clock
commits do not emit a second expiration. Subscribe with E.subscribe(fn),
which returns an unsubscribe function. Synchronous events include kind,
owner, at and effect. Expirations in each batch are delivered in time order.
Listeners are notifications, not a durable queue. Future inventory or damage
adapters should reconcile from saved records and use idempotent writes.

Each campaign and owner has a private gh-effects key managed by GHSave,
including its browser overflow fallback and account isolation. The travel
checkpoint also stores the selected solo traveller's records, with validation
before restore. Older backups without the slot leave local effects in place.
Party-wide cloud replication, cross-device conflict handling and shared
world effects are outside these slices. Ended history remains in each book.
Monitor size before migrating high-volume effects to the same store.

## Tests

From gcc run node tests/ef12.cjs and the existing pt981, pt982, pt983,
pt992 and pt993 Node suites. The checkpoint unit test uses an in-memory
Firestore stand-in. With the existing Chromium and Firestore emulator setup,
run tests/pt983.py and tests/pt992.py in separate fresh campaigns. The
first uses four inert probes during the Copper Vault trip. It checks saved
records directly for road, dungeon and camp expiration plus an open-ended
instance surviving reload. The second checks legacy lighting and settlement.
