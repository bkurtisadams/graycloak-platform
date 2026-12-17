# Gamma World v0.6.88 — No Pause fight; stun bar; hostile nameplates

From Kurt's notes of 16 Dec 2026.

- **Pause fight is gone.** Rounds only advance when the player acts, so a fight already waits; the button only led
  to a map on which nothing could be done. Withdraw (6) is the way out of a fight. A fight is still saved as it goes:
  reload or come back later and it opens where it stopped (Resume (2) if it does not).
- **Stunning damage shows on the cards.** A violet bar under Fatigue, "Stun 9 / 22", on the survivor's card, the
  selected unit's card, the character sheet and (thin, with the figures in the line below) each companion's card. It
  fills toward half the fighter's hit points, where they fall unconscious; the hover text says so. Shown only while
  there is stunning damage.
- **Hostile creatures have a red token and a red nameplate that stays up** on the map (a guard turned against the
  survivor, such as the annex's security robotoid, and wary or hostile inhabitants). Neutral nameplates are teal and
  friendly ones green, on hover as before. In a fight, foes' nameplates are red and a guard standing by is teal; the
  TARGET card's name takes the same colour.
- The scripted playthrough reloads the page mid-fight in place of pausing, and checks the red nameplates.

## Files
`gamma-world/`: `combat-scene.js`, `play.js`, `unit-frames.js`, `sheet.js`, `hud.css`, `tools/playthrough.mjs`,
`version.js`, `README.md`, `RELEASE-0.6.88.md`, `functions/package.json`; `packages/gamma-world-rules/`: `package.json`, `test/combat-scene.test.js`.
