# Gamma World v0.6.72 — Second playthrough fixes

From the second new-player playthrough (3 Dec 2026): companions, the Ape Village, the annex security door, a death.

## Fixed
- **The kept chat feed now comes back on a reload.** v0.6.71 read it before the character had loaded, so it never
  restored. Old greetings are dropped from a restored feed so "Welcome back" does not pile up.
- **A reload mid-fight no longer prints the fight's lines a second time** (the count of printed lines is kept with the
  target).
- **A companion found today is still there after a reload or a walk.** Look for companions picks the talk up again
  ("Fern the rabbit is still waiting to hear from you") instead of "You have already found someone today" with no way on.
- **Hiring says when you cannot pay** the first week, instead of a bare refusal after the click.
- **The party frame gives a hireling's pay as "50 domars a week"** (it said "50 a day").
- **The auto-attack pill shows only on the turn of the fighter who set it** (it showed on a companion's turn too,
  where it does nothing).
- **The Ape Village talks in the chat pane:** Tavi at the lookout and Orra at the fire, with the Restorationists
  question as a chat choice, instead of pop-ups (NPC talk in chat, ruling 27 Nov 2026).
- **The annex security door says why it refused:** no valid clearance card, clearance too low, or "the scanner accepts
  only unmutated humans".
- **A fallen survivor is told so:** "Quill has fallen. Choose another survivor, or make a new one, at Character
  Select.", and their token is greyed out on the map.

## Files
`gamma-world/play.js`, `combat-scene.js`, `local-interactions.js`, `hud.css`.

## Deploy
`gamma-world\functions\deploy.bat` (the security door message is server code).
