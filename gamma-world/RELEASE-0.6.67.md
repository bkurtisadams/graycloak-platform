# Gamma World v0.6.67 — A clearer creator and trade window

More fixes from the new-player playtest (3 Dec 2026). Browser only: no deploy needed.

## Creator
- **Each mutation says how far it reaches play**, with the Mutations window's words: In play, Partly in play,
  Not in play yet. In play and Partly in play show what the game does with it; Not in play yet says it is kept on the
  sheet for the referee to rule. The d100 roll moved to the name's tooltip.
- **A choice left to the player lists mutations only, not defects**, and each option carries its play level. Picking
  one shows its line at once.
- **The equipment step says what you are choosing:** weapon class, damage (and against larger), thrown or missile
  range, weight; armour class (lower is better) and weight. Body mass says what uses it (Regeneration).

## Trade window
- **Mara sells** lists Buy only; owned gear says Owned. **Sell to Mara** is its own list: the weapons and armour she
  stocks (the one in hand or worn says to change it first) and the pack.
- **The seven antidote rows are one row** with an intensity list, and a line saying an antidote only works against
  its own intensity.
- **Every purchase and sale goes in the chat** with the purse after it ("Bought Dagger for 15 domars. Purse: 30
  domars.").
- Trading and handling lines (Bought, Sold, Searched, Opened, Discovered…) file under Travel, not Combat, even when
  they name an antidote or poison.

## Files
`app.js`, `wizard.js`, `create.html`, `style.css`, `creator.css` (creator); `play.js` (trade); `game-log.js`
(classification, tested in `tactical-foundation.test.js`).

## Open
- Not-in-play mutations still have no description of what the book says they do. The descriptions are not in the
  repository.
