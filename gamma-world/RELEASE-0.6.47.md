# Gamma World v0.6.47 — Selling from the pack

Baseline: v0.6.46. Mara's trading post now buys what the party carries, not only weapons and armour.

## What Mara pays (referee rulings, 1 Dec 2026)
Everything sells at half its price, as weapons and armour already did.

- **Ancient artifacts:** half the 2e cost, at 5 domars to the gold piece. A laser pistol (600 gp) fetches 1500 domars. A device known not to work fetches half that again (750).
- **Not for sale in 2e** (the Mark V blaster, black ray gun, powered scout, battle, attack and assault armours, energy cloak, anti-grav sled, most bombs and missiles, and others): Mara won't buy them. "Mara can't put a price on it."
- **Unidentified devices:** a flat 25 domars, and the party never learns what it was.
- **Goods she stocks** (antidotes, supplies, spare parts): half her price, so an antidote fetches 25.
- **Energy cells and Ancient drugs:** half the 2e cost. 2e sells cells in pairs, so the game prices one cell at half the pair. A hydrogen cell fetches 100.
- **Other trade goods** (rope, lantern, etc.): half the 1e list.
- **Oddments** such as maintenance notes and salvage: "Mara has no use for it."
- **No theft roll yet.** 1e warns that sold artifacts "attract so much attention that they may be stolen"; the trade screen notes it.

## Screen
The trade window lists the pack under **Sell from your pack**, one row per item or stack, with Mara's offer and the reason. Sell takes one at a time. Goods can now be bought again while some are still carried (antidotes, supplies); only weapons and armour are once-owned.

## Data
`content/trade.js` gains `ARTIFACT_GOLD_2E`: the 2e cost (gold pieces) or null (not for sale) for all 77 artifacts, plus the communicator and the Stage I-V I.D.s, taken from the 2e WEAPON, ARMOR and GENERAL EQUIPMENT TABLES. Slug thrower: 2e Slug Throwing Pistol B (the .38). Matter bomb: Matter Bomb Alpha. Vehicles: the 2e TRANSPORT TABLE.

## Files
- `packages/gamma-world-rules/content/trade.js`: `ARTIFACT_GOLD_2E`.
- `gamma-world/settlement.js`: `saleOffer`, `sellItem`, `JUNK_PRICE`.
- `gamma-world/play.js`: Sell from your pack; Buy again for goods.
- New `test/selling.test.js` (5 tests). Suite: 287 passing.

## Not yet
- Status Points or rank for turning an artifact in to a community or alliance (2e VALUE column).
- The 2e economic genius (three times the value when selling).
- Haggling, or prices that vary by settlement.
