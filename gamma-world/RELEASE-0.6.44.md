# Gamma World v0.6.44 — Tribesmen, Androids and Cryptic Alliances met on the road

Baseline: v0.6.43. Random encounters that rolled Tribesmen, Android or Cryptic Alliance used to be skipped ("This encounter cannot be played yet"). They are now met or fought. Robotic Unit is still skipped; robots come next.

## New: `packages/gamma-world-rules/content/specials.js`
- **Tribesmen.** "A wandering band of 1-100 (2d10) Pure Strain Humans or humanoids." The band is one type (d2) and carries one kit, rolled d6 from village weapons (the book: the crossbow is the "ultimate weapon"): spear and furs (AC 8), club, furs and shield (7), hand axe and cured hide (6), short sword, hide and shield (5), bow and furs (8), crossbow and hide (6). They are met with the reaction roll: talk, gift, attack or back away.
- **Androids.** Thinker, worker or warrior (d3), with the printed hit points (50, 40, 75), armour classes (6, 5, 4), movement and 18s. They attack on sight and never check morale ("will always fight to the death"). Their Ancient weapons aren't played yet; they carry a crossbow, mace or long sword.
- **Cryptic Alliances.** Which alliance is met is a d13 roll over the book's 13, because the map names only a region for each. The members are one of the types the alliance admits. Group size is as printed where the book gives one (the Brotherhood in threes; Archivists never fewer than 10), otherwise 2d4. Kit follows the alliance's use of technology (users long sword and AC 4, hoarders crossbow, those who shun it clubs); Knights ride with lances. The Created are androids.
- **Attitudes.** Each alliance meets a party by its leader's type, read from its aims:

| Alliance | Pure Strain Human | Humanoid | Mutated animal |
|---|---|---|---|
| Iron Society | attacks | +1 | 0 |
| Knights of Genetic Purity | +2 | attacks | 0 |
| Friends of Entropy | attacks | attacks | attacks |
| Created | attacks | attacks | 0 |
| Zoopremisists | -2 | -2 | +2 |
| Healers | +3 | +3 | +3 |
| Brotherhood of Thought | +2 | +2 | +2 |
| Seekers | 0 | 0 | -1 |
| Ranks of the Fit | -1 | -1 | +1 |
| Restorationists, Followers of the Voice, Archivists, Radioactivists | 0 | 0 | 0 |

The number is added to the reaction roll, and the journal says why (for example "Reaction +3: care for all, without regard for origin").

## Engine additions (encounter.js)
A creature definition may now give fixed hit points (`hp`), attribute overrides (`attributes`), `fearless` (never checks morale), a plural name, and a reaction modifier for the meeting (`reaction`). Existing creatures are unchanged.

## Rulings to review
- Rank-and-file humans and mutants have 10 hit dice (Constitution 10; hit points are Constitution d6).
- A group is one type with one kit; the engine fields one kind of foe at a time. The Brotherhood's human, humanoid and animal are played as one kind.
- At most 8 take the field; the rest stand off, as for creatures.
- The alliance met is a d13 roll until the map places territories. The book's 75%-a-day chance near an alliance's territory waits for that too.
- Alliance attitudes and kits as in the tables above.
- Androids attack anyone, not only humans.

## Not yet
Robotic Units; Ancient weapons in foes' hands; mutations of humanoid tribesmen and alliance members; hiring from a friendly band; mixed groups.

## Validation
- 5 new tests (`test/specials.test.js`): every special result for each leader type builds an encounter the engine starts; tribal kit and meeting; android hit points, attributes, hostility and no morale checks; alliance attitudes, kits, group sizes and member types; the reaction modifier reaching the roll. Full suite 268 passing.
- Every alliance, each android and eight tribal bands fought through the engine with no errors; all deal damage, including thinkers' crossbows at range.
- Checked in headless Chrome: a pending Tribesmen band opens with a meeting (Talk, Gift, Back away, Leave); an Iron Society group attacks a Pure Strain Human at once. No console errors.
