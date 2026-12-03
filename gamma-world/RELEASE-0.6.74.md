# Gamma World v0.6.74 — Random survivor names

## Added
- **Random name** button beside the Name box in the creator. Each click suggests a new name in the style of the
  villagers' names in the Gamma World 2nd edition adventure: short, one or two syllables, hard consonants
  (Rurvek, Spinok, Dairo, Charn). Names are built from syllable parts (`packages/gamma-world-rules/names.js`,
  `randomName(rng)`), not copied from the book's list, and a short word filter rerolls anything unfortunate.

## Rulings recorded (Kurt, 3 Dec 2026)
- Once the annex security door is unlocked it stays unlocked, whether or not the robotoid is destroyed (as built).
- The security robotoid should step into a fight with the Badders when it is next to it. Not built yet: it needs a
  third side in the fight engine (see the release reply).

## Files
`packages/gamma-world-rules/`: `names.js` (new), `index.js`, `package.json`, `test/names.test.js` (new);
`gamma-world/`: `create.html`, `app.js`, `creator.css`, `version.js`, `README.md`, `RELEASE-0.6.74.md`.

## Deploy
No server redeploy needed (the creator runs in the browser).
