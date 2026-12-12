# OSRIC MMO — token and combat interaction spec

Status: written 12 Dec 2026 from v1.833.00. Kurt has final say on every rule here. Where code and this page disagree, one of them is a bug.
Scenario tests for each rule live in `gcc/tests/scenarios.py`; a rule without a test is marked ○.

## Principles

1. **Two steps to hurt anyone.** Pick the target, then commit. Nothing on the map attacks from a single click or a drop.
2. **A named target is THE target** — for a melee blow, a missile or a spell. No other foe is struck instead.
3. **The preview matches the move.** Anything shown before a move (route, stop square, outcome) comes from the same planning the move uses.
4. **Rules apply at the table as on the map.** Players may move tokens by hand like a battlemat; the rules decide what the move allows.
5. **The acting character keeps control** until the turn ends. Looking at someone else never hands control over.

## Controls

| Input | Out of combat | In combat |
|---|---|---|
| Left-click ground | Walk there | Move the acting token (preview first when dragged) |
| Left-click foe | Look | **Mark** it as target; never attacks ✓ |
| Left-click friend | Look | Look only; control stays ✓ |
| Hover + **T** | Set or clear the target | Mark the foe under the pointer ✓ |
| Right-click foe | — | Mark ○ |
| Left-drag own token | Walk the route | Preview route, stop square and outcome; release to move; drag back to cancel ✓ |
| Drop token on a foe | — | Moves only if the plan allows; never attacks ✓ |
| **1–7** | Action slots | Buttons in the action bar, in order (1 is usually Attack) ✓ |
| **Space** | — | Done with declarations / End turn ✓ |
| **Esc** | Cancel pick | Clear the mark (unless the declaration named the target), then cancel aim ✓ |
| Wheel | Zoom | Zoom |
| C I B P K M J | Character, Inventory, Spells, Party, Company, Map, Journal | same |
| G | GM window (GM only) | same |
| Enter | Chat | Chat |

**Shown on the map:** the acting character's target has bright corner brackets; other characters' targets have faint ones. Foes of one kind are numbered ("Orc #1"), on the token, in the tracker and in the log. The tracker row shows each character's own target and declared action.

## Combat turn

1. **Declare** (start of round): each character names an action — attack, charge, close, missile, spell, flee, other — and, for an attack, the target. A declared spell is locked. A named target binds the whole round.
2. **Act** in initiative order. The acting character's action bar holds: the **Attack button** (names its action and the roll: "Strike Orc #2 · needs 11", "Charge Orc #1 · +2 to hit, needs 9"), **Close in** beside it when a charge is open ("no attack this round"), and **End turn**. A henchman's turn ends with End turn too.
3. **Act now** on a tracker row hands the turn to a henchman who can act; clicking a token never does.

## Rules the interface enforces

| Rule | OSRIC | Test |
|---|---|---|
| Melee needs the foe within **10 ft** and a clear strike. A longer weapon strikes past allies, never past an enemy. | 1.6.10.5 | ✓ |
| A figure may **shift and still attack** if its total move is ≤ **10 ft** (3 squares). More ends the turn with no attack. | ruling | ✓ |
| From farther than 10 ft a melee attack needs a **charge**; the charge roll and bonus show on the Attack button. | 1.6.2 | ✓ |
| **Charge:** moves at twice the normal rate, ends within 10 ft, +2 to hit, once per 10 rounds; not at maximum encumbrance. | 1.6.2.1 | ✓ except the encumbrance and 10-round limits ○ |
| **Longer weapon** meeting a charge strikes first (unless surprised or already acted); the charger loses its Dexterity bonus to AC against it (no bonus: −1 AC). No extra damage. That strike is the defender's attack for the round. | 1.6.2.1 | ✓ |
| **Set against a charge:** a spear, javelin, lance (dismounted), pole arm or trident may be declared set. It cannot attack unless an opponent charges; it then strikes before the charger and **doubles damage** on a hit. A charge is any attack that moves and attacks, leaping included. | 1.6.2.10 | ✓ |
| A move may not end on an occupied square. | ruling | ○ |
| Weapon specialisation attack rates follow Table 1.3.13a; double specialisation is on; multi-class fighters specialise by fighter level. | 1.3.13 | ✓ |

## Decisions Kurt has made that this spec rests on

- Attacking stays strictly two steps. A double-click mark-and-commit shortcut is *not* built; add only if asked.
- Foes are numbered, not lettered.
- Henchmen and companions follow the same reach and movement rules as the PC and move themselves unless the player takes their turn.

## Open

- Dual-classing (1.3.12): what counts as "that adventure" for forfeiting XP. Not built.
- Henchman-side targeting, Act now and throwing have not been played in a browser; no scenario yet.
- Right-click marking and the faint brackets for others' targets have no scenario yet.
- Set against a charge: the rule sets the weapon immediately, in segment 1; check the code does that, and whether a monster's leaping attack counts as a charge.
- Mounted lance charge (double damage rolled, no other modifier doubled): not built; waits on mounts.
- Conditions (stunned, held, invisible): no shared module yet. Each effect is checked where it is used; build the shared module before spells.
