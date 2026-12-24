# D6 · Multiplayer spell segments · v1.1031.00

Apply the gcc folder over D5 (10f1dec). Refresh all clients, especially the party leader. No Firestore rule changes are required. Existing battles finish in D5 order. Start a fresh encounter to see the new tracker.

## Playing a round

1. Players with prepared spells declare in party order. Select a target and spell, or choose **Act on initiative** for movement, attacks or guarding. Declaring commits one use, even if interrupted. The leader can pass an absent player's turn.
2. After declarations, both sides roll d6 initiative. The ten boxes show the party (P), enemy (E) and spell completion (✦) segments. The highlighted number is current. The spell card shows both round and segment, so R2 · S4 means round two, segment four.
3. When the turn belongs to you, take your action or click **Resolve segment**. The designated player advances the shared clock for everyone. Empty segments are skipped. A caster advancing the clock does not gain an extra attack.
4. An earlier damaging hit, Sleep or Hold Person interrupts an unfinished spell, including before the caster's initiative. Hits in the completion segment allow the spell to land. Moving out of range or blocking the line can spoil a targeted spell. Sleep affects the declared location. Check the expedition log for results.

## Timing

A one-segment spell lands on initiative. A five-segment spell starting on 3 lands on 7. Cure Critical Wounds starting on 6 finishes in the following round on 3. Bless finishes on the same segment next round. A continuing cast occupies the caster's next action. Reconnecting preserves the pending spell, target, turn and spent use.

| Spell | Casting time |
| --- | --- |
| Magic Missile, Shield, Sleep | 1 segment |
| Protection from Evil | Magic-user 1, cleric 4 |
| Hold Person | Magic-user 3, cleric 5 |
| Cure Light Wounds | Druid 4, cleric 5 |
| Cure Serious Wounds | Druid 6, cleric 7 |
| Cure Critical Wounds | 8 segments |
| Bless | 1 round |

This slice changes shared spell timing. Nonspell actions remain on side initiative. The existing shared surprise advantage adjusts the opening order. Separate surprise segments, weapon speed and all solo combat maneuvers are outside this slice.

## Verification

From gcc, run node tests/segments_d6.cjs for deterministic timing, interruption, ties, cross-round casts and restoration. The D3, D4 and D5 Node checks still cover targeting, effects and enemy choices.

Run python tests/spells_d4.py using the fresh demo-d2 emulator and local SDK setup from D2 and D4. This updated two-browser scenario prepares spells, enters the Moathouse directly, plays the moat and courtyard, reloads with casts pending, checks both views and reconciles spell uses with the sheets. It uses mock identities, local character storage, the repository Firestore rules and live dice. Results vary with initiative, damage and saves.
