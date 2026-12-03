# Gamma World v0.6.68 — Mutation descriptions

Every mutation, physical, mental and plant (140), now has a short description of what the book says it does,
written in our own words from the GW 1e MUTATIONS chapter (supplied 3 Dec 2026). Browser text only: no rules change
and no deploy needed.

- **Creator:** each mutation shows the description, then what the game does with it ("In the game: …"), or that the
  game does not use it yet and the referee rules it.
- **Mutations window:** the description heads the detail panel; In this game gives the play level, the game's
  effect and any ruling. A mutation not in play no longer shows "No mechanical effect yet".
- No Sensory Nerve Endings' game line now says its +2 on artifact rolls is a penalty (lower rolls are better).

## Files
- `packages/gamma-world-rules/mutation-text.js` (new): `MUTATION_TEXT`, `mutationText(id)`; exported from `index.js`.
- `gamma-world/app.js`, `gamma-world/style.css`: creator rows. `gamma-world/sheet.js`: Mutations window.
- `packages/gamma-world-rules/mutation-rules.js`: the physical-30 line.
- Test: `test/mutation-text.test.js` (every catalog mutation has a description).
