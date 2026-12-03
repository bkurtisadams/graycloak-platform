# Gamma World v0.6.73 — Companions, Wait, starting money, the annex robotoid

Kurt's four decisions after the second playthrough (3 Dec 2026).

## Added
- **Companions fight on their own.** In a campaign fight a follower or hireling takes its own turn (the same AI the
  foes use). Select a companion, or wait for its turn, and press **Take over <name>** to choose its moves yourself;
  **Let <name> fight alone** hands it back. The choice is kept for each survivor in this browser
  (`graycloak.gw.takeover.<id>`). Party fights with other players are unchanged.
- **Wait.** A Wait button beside Sleep passes time where you stand: 1 hour, 4 hours, until morning or 1 day.
  Right-click it to choose; a click repeats the last choice, which is remembered (`graycloak.gw.wait`). Waiting is
  awake time: radiation, wages, fatigue and wandering checks run as for walking. Blocked during an encounter.
- **Rolled starting money (GW 2e).** A new survivor starts with 4d4 × 10 gold pieces at 5 domars to the gold piece,
  200 to 800 domars. The roll is shown on the creator's Name step and kept on the record (`startingDomars`).
  Survivors made before this release keep their purse (100 domars to start).
- **A security robotoid guards the annex security door.** It stands its post beside the door in programmed mode:
  it does not speak (Talk describes it), it waits rather than attacks, and fights only if you attack it. The door's
  refusal now starts "Security robotoid turns its sensors on you." while it stands. It does not count toward clearing
  the annex. The annex is rev 5: saved Badders and the scavenger are kept, and the robotoid is added.
- **The security robotoid is in the practice lab's creature list** (wild mode: it attacks).

## Fixed
- An old "has fallen" notice is no longer repeated in a restored chat feed.

## Open questions for Kurt
- The book's robotoid subdues *anyone* acting violently. It now acts only when attacked itself; should it also join a
  fight against the Badders in the hall (on the side of whoever is losing, or against both)?
- Should the door stay locked once the robotoid is destroyed (as now), or open to anyone?

## Files
`gamma-world/`: `app.js`, `create.html`, `settlement.js`, `combat-scene.js`, `play.html`, `play.js`, `hud.css`,
`practice.js`, `scenes.js`, `living-encounters.js`, `local-interactions.js`, `travel-rules.js`, `version.js`,
`README.md`, `RELEASE-0.6.73.md`; `gamma-world/functions/`: `game.mjs`, `gw-service.mjs`, `package.json`;
`packages/gamma-world-rules/`: `package.json`, `test/clock.test.js`, `test/facility.test.js`,
`test/living-encounters.test.js`, `test/local-world.test.js`.

## Deploy
`gamma-world\functions\deploy.bat` (Wait, starting money, the robotoid and its door are server code).
