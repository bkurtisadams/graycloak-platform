# Westmark · O8 encounter review · v1.1038.07

## Player procedure

The leader can hail, flee or stand. Followers can see the decision. Hailing is optional and can start a fight. A creature that cannot negotiate has no Hail button in newly generated meetings. Underground surprise within 20 feet also closes off retreat and negotiation when only the party is surprised.

| Initial 2d6 | Automated interpretation | Choices after hailing |
| --- | --- | --- |
| 2–5 | Hostile | Combat opens if statistics and a free fight slot are available. |
| 6 | Wary | Flee or stand. The maximum bribe modifier cannot reach 9. |
| 7 | Wary | Pay 20 gp per creature, flee or stand. |
| 8 | Wary | Pay 10 gp per creature, flee or stand. |
| 9–12 | Friendly | Continue without paying or fighting. |

**Pricing is a proposed Westmark house rule.** Book III gives no gold schedule. The server uses 10 gp per creature per reaction point with the existing +2 ceiling. Two goblins at a 7 cost 40 gp total. The original roll stays on record. Only the leader's purse funds the displayed amount, and a failed payment leaves the encounter open. A changed count invalidates the previous price. Old wary encounters without a quote retain their original choices. Payment grants passage without recruitment, combat XP or a claim on guarded treasure. Room peace uses the same persistent room flag as a friendly reaction.

## Findings and decisions

- **Book III, p. 12.** The existing encounter bands match the table. A hostile result starting combat and a friendly result granting passage are automated interpretations. The wilderness code names the side gaining surprise, while the dungeon code names the surprised side. The reaction adapter now translates both conventions. The existing game still rolls on a hail. It does not independently check every sighting for peaceful intent.
- **Book I, pp. 12–13.** Hiring and language rules remain distinct. The charisma-adjusted service table would change the meaning of a general encounter roll. Pre-combat hailing assumes basic communication. Detailed language choices, service offers and alignment modifiers remain in the existing tactical conversation system. No new automatic alignment penalty applies.
- **Book II, pp. 7–8 and monster entries.** The encounter uses recorded monster intelligence, movement and numbers. Special behavior such as orc lair morale still belongs to creature-specific adjudication. Book II gives no universal price for safe passage.
- **Book III, p. 20.** The four party-size bands and three relative-number columns match the book. The player display now counts the travelling party, avoiding unrelated characters on the same hex. Surprise in woods starts at 10% instead of stacking the ordinary woods bonus to reach 35%. The existing double-speed adjustment still applies, including surprise situations.
- **Wilderness pursuit.** Any faster pursuer can catch the party. The destination hex determines the catch chance, 50% normally or 25% in woods or swamp. The encounter records the actual catch hex. Each traversed hex costs half a day of rest. The previous three-hex cutoff is gone. The game retains its 1–3 on d6 continuation ruling and stops at an unmapped edge or a 64-step safety limit. An edge costs no extra rest.
- **Dungeon pursuit, Book III, pp. 9–12.** Relative movement changes the gap over each 10-foot square. A gap strictly greater than 90 feet breaks pursuit. Ordinary doors and corners use 1–2 on d6 to continue, secret doors use 1. A catch before a corner removes the later escape roll. The party finishes its declared retreat if it shakes pursuit. The next rest doubles.
- **Chainmail, p. 15 and morale rules.** Post-melee surrender is separate from the initial encounter. This slice leaves tactical morale and O7 combat automation intact.

## Limits and further review

Dungeon flight still follows the recorded trail for up to one flight turn. Running out of that route while still pursued counts as caught. Choosing a fresh route, crossing dungeon levels during flight, dropping food, burning oil, discarding loads and using magic to evade remain outside this implementation. The referee can settle a meeting manually. No party-wide gold pooling or automatic spending occurs.

## Deployment and checks

Extract at repository root. Deploy the shared rules, OD&D client and Functions together. No data migration is required. The ZIP includes the prior O7 combat files because the public GitHub revision available during review was O6.

Run the Node test suite and the browser expedition with Chromium. The browser fixture uses two players and a simulated Firebase transport. Check a wary result on both screens, confirm the follower cannot pay, then verify the leader's balance and both party members' return to travel.
