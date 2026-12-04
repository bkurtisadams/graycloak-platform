# Gamma World v0.6.82 — Quests, the campaign cast, the tribes' homes, Fort Marsh

## The cast (Kurt, 4 Dec 2026: campaign names instead of new ones)
Whisker, the Rats' quartermaster, keeps the trading post (was Mara). Kondo speaks at the Ape Village fire (was Orra);
the lookout is an ape sentry. Bramble meets visitors by the Bears on the valley map. Digger, Lynara, Prince, Longear
and Varn are in their tribes' homes; the Rats' home has a clerk who sends you to Whisker.

## Quests
- Talk to a leader (key 1 at their spot). Work on offer, quests in hand ("About ...") and quests ready to report are
  choices in the chat pane. Rewards are XP, domars and items; some let you pick one of two items.
- The Journal (J) lists quests in hand with the current step, a count where there is one ("2 of 3"), a Plot route
  button where the place is known, and Abandon. Finished quests are listed below.
- Progress is read from the save: standing somewhere, everything in a group dead or taken on a map, kills and
  prisoners counted when a fight ends, an item carried. A finished step says so in the feed.

### Story quests (set after the campaign's Ironhold raid)
| Quest | From | What |
|---|---|---|
| The Seedling | Varn | A crep leaf has burrowed in at the mud patch below the north lake. Kill the seedling. It barely moves (move 1) but lashes for 2d6, so keep your distance with thrown or ranged weapons if you can. |
| Stragglers in the Annex | Prince | Iron Society mutants who were away when Ironhold fell are hiding in the Ancient annex. Kill or capture them. |
| The Holding Block | Varn, after The Seedling | Bring the release order from the Marshal's command terminal at Fort Marsh. Pike, the fort's security robotoid, stands by the holding block and leaves you alone unless you strike. |

### Generated tasks (one per leader every three days)
Prince: kill 2-4 creatures beyond the valley. Varn: take a prisoner. Lynara: look over a place on the regional map.
Longear: carry the council's word to Slagford or Sumpreach. Kondo: look over a lair. Digger: walk the gate and both
bridges. Bramble: find a wandering cub (Pip, Sable, Thistle, Skink or Burrow). Whisker: a trade run to Slagford or
Sumpreach.

## New maps (Kurt's)
- The Rats', Badgers', Reptiles', Cats', Rabbits' and Dogs' homes, entered from their places on the valley map. The
  Bears have no map yet.
- The mud patch (valley map, by the north lake).
- Fort Marsh, entered from its hex on the regional map (west along the old road).
- A cell is two of the map's 5 ft squares (10 ft, about 3 m), the scale fights use, so fights happen on the map.
  Square sizes were measured from the Dogs' camp grid and judged from beds and doors on the others.

## Changed
- The Ancient annex holds Iron Society stragglers (spears) instead of Badders. Badders still forage in the forest
  clearing. Saved annexes get the stragglers (new spawn ids); the security robotoid and the scavenger are unchanged.
- Quest lines in the feed are no longer tagged Combat.
- Talk choices stay up while you stand where someone can be talked to (they used to clear outside the trading post).

## Not built yet
Lambda (waiting for a clean map), Ironhold (outside the regional map's window), foes who take you prisoner, and
questioning prisoners.

## Files
`gamma-world/`: `quests.js` (new), `quest-data.js` (new), `scenes.js`, `world.js`, `actions.js`, `fight-rules.js`,
`travel-rules.js`, `play.js`, `settlement.js`, `game-log.js`, `styleguide.html`, `maps/` (8 new maps), `version.js`,
`README.md`, `RELEASE-0.6.82.md`, `functions/package.json`, `functions/test/gw-service.test.mjs`;
`packages/gamma-world-rules/`: `encounter.js` (the straggler), `actions.js`, `package.json`, `test/quests.test.js`
(new) and the tests that named the annex's Badders or Mara.
