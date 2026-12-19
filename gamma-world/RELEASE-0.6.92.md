# Gamma World v0.6.92 — Uploads checked by the server; experience when companions win

Built on v0.6.91. The zip holds every file changed since the repository's v1.922.00, so it installs correctly whether
or not the v0.6.91 zip was extracted.

## Uploads are checked (audit bug 3)
A character played offline comes from the browser's own storage. The server used to keep it exactly as sent. It now
refuses an upload unless:

- the record builds a legal character under the rules: attributes 3 to 18, hit points within Constitution d6, the
  mutation slots it rolled, known weapon and armour;
- purse, experience, wounds, clock and position are whole, non-negative values within generous limits (a purse up to
  1,000,000 domars, experience up to 100,000,000);
- the pack holds at most 400 entries, each with an id and a stack of at most 9,999;
- companions (at most 12) are followers or hirelings with attributes 3 to 18 and hit points in range;
- the whole character is under 500 KB, and the account has fewer than 12 characters on the server.

A refused upload keeps nothing and says why (`functions/gw-service.mjs`, `uploadProblem`, `UPLOAD_LIMITS`).

**Superseded by v0.6.93**, which resets an uploaded character to a fresh start. **What these checks alone do not stop:** a save edited to plausible values, such as a larger purse, extra experience or an Ancient
device that was never found. The server cannot tell those from honest offline play. Closing that needs a ruling:
either an uploaded character starts fresh (name, type, attributes, mutations and rolled starting money kept; purse,
gear, experience and quests reset), or offline progress is accepted as it is now.

## Experience when companions win (audit bug 11)
When the survivor is down and the companions finish the fight, prisoners are now taken as in any won fight, and a
survivor who is down but alive gains the experience. A survivor who died gains none. Companions still take no share
(ruling, 28 Nov 2026).

## Tests
379 rules tests and 41 server tests pass.

## Files changed in this release
`gamma-world/functions/gw-service.mjs`, `gamma-world/functions/test/gw-service.test.mjs`,
`packages/gamma-world-rules/encounter.js`, `packages/gamma-world-rules/test/helpless-foes.test.js`, version files,
`gamma-world/README.md`, `gamma-world/RELEASE-0.6.92.md`.
