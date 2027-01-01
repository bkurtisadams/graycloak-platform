# PT9.9.7 — Treasure XP remainders

Apply v1.1039.50 over be9a918 at the repository root. Publish adnd-game.html and adnd-party-loot.js together and refresh open game tabs. No Firestore rule changes or migration are required. Settlements that already finished are unchanged.

OSRIC 3.0 Gamemaster Guide §2.1.4 gives a party award for recovered treasure. The GM-approved house rule for this campaign distributes the whole XP remainder immediately and rotates ties among returning PCs.

Hommlet keeps the existing whole-GP basis and existing NPC share calculations. Returning personal PCs divide the remaining base XP equally. Each extra point goes to a different returning PC, starting with those who received an extra point least recently. Party order breaks initial ties. A carried PC who returns participates. A PC left behind does not participate or lose their place. Who carried the loot and who received the last coin do not determine XP.

The settlement entry lists each returning PC's base award and marks extra points. Class bonuses, multiclass advancement, training limits, combat XP and quest awards continue to use their existing rules. The optional numeric field treasureXpTurn on each PC records the order of extra awards. It is written with the settlement, never on preview. Empty or exactly divisible awards leave the rotation alone.

## Example

| 31 XP return | Bran | Alda | Cal | Dena |
| --- | ---: | ---: | ---: | ---: |
| First | 8 | 8 | 8 | 7 |
| Second | 8 | 8 | 7 | 8 |
| Third | 8 | 7 | 8 | 8 |
| Fourth | 7 | 8 | 8 | 8 |
| Total | 31 | 31 | 31 | 31 |

## Regression checks

From gcc run node tests/pt983.cjs for rotation, eligibility, NPC shares and conservation. Run tests/pt983.py and tests/pt992.py using the project's Python Playwright, Chromium and Firestore emulator setup. The first exercises the four-PC Copper Vault haul, reload, failed save and retry. The second checks a return with lights and an overnight camp.
