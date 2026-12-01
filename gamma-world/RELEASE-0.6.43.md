# Gamma World v0.6.43 — 2e armour and transport prices

Baseline: v0.6.42. Referee rulings of 1 Dec 2026, from his screenshots of the 2e ARMOR TABLE and TRANSPORT TABLE.

## Armour at 2e prices
The game keeps 1e armour classes and its shield rule; only prices come from 2e, at 5 domars to the gold piece. Which 2e armour stands for each 1e type is a ruling:

| Game armour | 2e item | Gold | Domars (was) |
|---|---|---|---|
| Shield only | Shield | 10 | 50 (50) |
| Furs or skins | Furs or Heavy Skins | 3 | 15 (300) |
| Cured hide or plant fiber | Leather Armor (Fiber Armor is 15) | 20 | 100 (300) |
| Sheath or piece metal | Chainmail (Ring Mail 35, Steel Plate 60) | 40 | 200 (300) |

The trading post's hide armour is now 100 domars. Combined armour-and-shield rows are bought as their two parts.

## Transport at 2e prices
The 1e cart, wagon, raft and boat categories are replaced by the 2e TRANSPORT TABLE's craft, each with its armour class, hit points, price and speed: canoe 50 gold, cart 50, chariot 80, large boat 200, large raft 80, small boat 100, small raft 50, wagon 80. In domars these match 1e's own prices (a cart 250, a wagon 400, a small boat 500, a large boat 1000), plus the canoe and chariot. Riding beasts and tack keep their 1e prices; 2e's table has none.

## Ancient vehicles and armour: 2e reference data
- The 7 Ancient vehicles carry 2e's vehicle armour class, hit points, speed by mode and price (`vehicle2e`), which 1e doesn't give, for later vehicle play. For example: hover car AC 4, 150 hit points, 300 kph hovering, 5000 gold; bubble car AC 2, 300 hit points, 1050 kph flying and 100 diving, not for sale. Ancient vehicles stay unpurchasable, as 1e says.
- Ancient armour and vehicles record their 2e complexity codes (plastic armour EII, powered armours EIII, sheath armour AII, vehicles GIII).

## Eden Valley test fixed
`scenes.test.js` expected "Complex entrance" among the valley's places. The complex is now its own map, entered from play.html, so its entrance is an exit to the Ancient annex. The test now checks exactly that: the entrance is an exit to `ancient-annex`, and the annex's exit returns to it.

## Validation
Full suite: 263 passing, 0 failing, for the first time since v0.6.40.
