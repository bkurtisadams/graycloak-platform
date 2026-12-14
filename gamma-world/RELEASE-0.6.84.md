# Gamma World v0.6.84 — The combat bar

The fight's action bar, rebuilt from the approved mockup (13 Dec 2026).

## Your turn
- **Weapon** on the left: what is in hand and its damage, with an **Auto-attack** switch under it. While it is on, Attack wears a gold ring and an AUTO tag.
- **Actions 1–6** keep their places. A slot that cannot be used now is outlined, not hidden; hover it for the reason ("No bleeding wound to bind").
- **Special 7–0** hold mutations and the other special actions (knock-out blow, rouse, tie up). A power used for the day shows **Used**.
- **Pace** is four buttons (Normal, Trot, Charge, Max) with the metres each allows this round, in place of the drop-down.
- **End turn** shows its key, Space. Rest / wait, Pause AI and the like stand in a small column beside it.
- The strip above the bar shows the round, who acts, a bar for how far you have moved, and **Leave fight** (moved up from the bar).

## A meeting
Before any blow the bar is Attack, Talk, Gift (10 domars) and Back away, each saying what it does. The strip shows how many there are and the reaction so far.

## Someone else's turn
The bar plans your next turn. Press a key or click a slot: a weapon attack becomes auto-attack on your target; anything else is used as soon as your turn starts. **Your next turn** shows the plan; **Clear** (or Esc) drops it, and you can change it until your turn begins.

## More slots, your own keys
- **Right-click any special slot** (or click an empty one) to choose what goes there, keep it empty, or let it fill itself again. An action put in a new slot leaves its old one.
- More special actions than four slots: a **+N more** button above the special slots lists the rest. Use one from there, or **Put on bar** to keep it on a **second row** (keys Shift+1 to Shift+0). The second row shows only what you put there.
- **Controls** (Menu) now has **Combat keys**: click a box and press a key, Shift allowed; Backspace leaves a slot without a key. Keys used for moving, targeting or the windows are refused.
- The layout is kept per character in this browser; deleting the character removes it. Keys are kept for the browser.

## Files
`gamma-world/`: `combat-scene.js`, `combat-keys.js` (new), `combat-bar.css` (new), `keyboard-settings.js`, `play.html`, `practice.html`, `play.js`, `campaign.js`, `version.js`, `README.md`, `RELEASE-0.6.84.md`, `functions/package.json`;
`packages/gamma-world-rules/`: `actions.js` (`combatLayout`, `SPECIAL_SLOTS`), `package.json`, `test/combat-scene.test.js`, `test/combat-bar.test.js` (new).
