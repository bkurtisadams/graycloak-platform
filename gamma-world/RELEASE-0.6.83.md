# Gamma World v0.6.83 — Full browser storage

A move in the Dogs' camp failed with "exceeded the quota". The browser gives the site about 5 MB, and saved chat feeds filled most of it without showing an error: each character kept 150 lines of drawn markup, and a deleted character's feed was never removed.

- A save that hits the limit now drops the saved chat feeds, the local chat and the old schema-1 backup save, then tries once more. If it still fails, the message says storage is full.
- A character's saved feed is capped at about 200,000 characters, and a feed that cannot be saved is removed rather than left half-written.
- Deleting a character removes its saved feed and its remembered combat target.

Files: `gamma-world/save-store.js`, `gamma-world/campaign.js`, `gamma-world/game-log.js`, `gamma-world/version.js`, `gamma-world/README.md`, `gamma-world/RELEASE-0.6.83.md`, `gamma-world/functions/package.json`, `packages/gamma-world-rules/package.json`, `packages/gamma-world-rules/test/storage-full.test.js`.
