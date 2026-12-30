# PT6 — Party combat declarations

Extract at repository root over f883fc1 (PT5). Publish gcc/adnd-game.html
and gcc/adnd-combat-prompt.js together. Refresh the game tab. No Firestore
changes or saved character conversion are needed.

## Before initiative

For a new attack suggestion the declaration window checks each controlled
character separately. In melee it suggests Melee attack. Outside melee it
suggests Close for a melee weapon and a visible enemy, or Missile attack
for a ready ranged weapon. It suggests Move when no enemy is visible
outside melee, or when the ranged weapon needs ammunition or reloading.
Review weapon and target choices before committing.

Close advances without attacking. Choose Charge explicitly for a moving
attack. A prior Charge never becomes the next round's default. Repeat and
Repeat all can request a charge again when available. The menu shows the
first eligible round during cooldown. A route warning is advisory because
positions can change before the character acts.

A zero-bonus parry remains available as a deliberate choice. The game
does not suggest it as a fallback or carry it into the next round.

## After initiative

No automatic conversion of Close to Charge or an extra strike. A named
melee target stays binding while the declared action is possible against
it. If movement makes it unreachable for that action, select another legal
target. Use the existing contingency controls before initiative to plan
for changing circumstances. Combat timing, movement rates, charge cost
and attack bonuses are unchanged.

## Test

Run python3 tests/pt6.py from gcc with Playwright installed and CHROMIUM
set to the browser executable. The test assembles four characters, starts
the barn encounter and moves a rat and the party to an open approach for
controlled checks. It intercepts movement at the animation boundary to
verify both ordinary approaches without advancing initiative.
