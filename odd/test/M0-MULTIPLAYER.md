# M0 multiplayer baseline

Recorded against main at 5e97a100abd7959d0af43e249fa8d0fb9694824c (v1.1038.52).
Run from the repository root with Node 22 or later.

```sh
node --test odd/test/multiplayer-baseline.test.mjs
```

The existing OD&D regression workflow picks up this file through the
`odd/test/*.mjs` glob. No build number, runtime code or deployment settings change.

## Fixture

Each test starts a fresh in-memory campaign with one referee and eight simulated
player accounts. Four pairs form through the party service. A and B enter
Fosscraig, C encounters goblins on the road, and D stays in Langstead.
B takes the stairs to Level 2 except in the shared treasure test. The two
levels have separate copies of the small expedition map. The company test
adds a reserve PC to D1's account to isolate the fight restriction from the
rule against assembling a multiplayer party as a personal company.

The fixture runs the game services and online adapter with deterministic
dice and a simulated clock. Requests submitted together commit serially in
submission order. This measures gameplay behavior under those orderings.
It does not measure Firestore retries, throughput, latency, browser scene
switching, network isolation or production authorization.

## Observations

| First action | What M0 verifies |
| --- | --- |
| A starts combat | B and C receive a successful stand response with no fight ID. Both members of each waiting pair retain the reason in their encounter. No extra player views are created for A's battle. |
| A loses a Ready response | The committed action survives. A stale action is refused. Reconnection converges on one revision without duplicate feed entries. |
| A settles | Two settlement requests produce one award. A further retry preserves both PCs. The other six PCs are unchanged. B and C can each start a fight in separate copies of the settled save. |
| C starts first | Both dungeon encounters wait. C retains the campaign's active fight. |
| B starts first | A and C wait. A reload restores B's fight with distinct control for each player. |
| D shops, rests and travels during A's fight | A dagger costs 3 gp, the resting PC advances one day, and both reach Fosscraig. The other six PCs and battle state remain unchanged. |
| D1 saves a reserve company | The same request succeeds without a battle and fails while A fights. The failed request leaves the company unchanged. |
| A and B claim the same cache while C fights | One claim succeeds and one is stale. The selected carrier receives 40 gp, the combined haul is 40 gp and C's combat state is unchanged. |

## Moving to M1

Tests labelled **M0 limitation** intentionally reproduce current interference.
A green result confirms the baseline. When M1 changes that behavior, revise
those assertions in the same change. Keep the recovery, ownership, settlement,
town and treasure checks.

1. Require three distinct live fight IDs in one campaign, in each opening order.
2. Advance each fight and verify the others retain their revisions and participants.
3. Settle one while the others continue. Reload each participant into the right fight.
4. Allow D1 to assemble the reserve company while unrelated parties fight.
5. Test two parties reaching the same occupied room separately from distinct
   encounters. Preserve one physical population and one treasure stock.
6. Add browser checks for nonparticipants remaining in their own scenes and
   emulator checks for real transaction conflicts.
