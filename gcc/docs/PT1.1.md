# PT1.1 — Barghest whelps

Extract at repository root over 72e1de9. Deploy the changed files together,
including gcc/adnd-barghest.js. Refresh open game and world map tabs.
No Firestore rules update or bulk migration is needed.

## Scope

The bestiary indexes supplements after OSRIC entries, with explicit source
labels. The Barghest is from AD&D Monster Manual II (1983). The Dragon,
vol. III no. 12, Dragon's Bestiary, clarifies the attack formula as 2d4
plus HD. The selected campaign scope uses the weakest stage exclusively.

- 6d8+6 HP, AC 2, two attacks of 2d4+6, 1,275 XP plus 10 per HP.
- A +1 or better magic weapon is needed. Base magic resistance is 30%
  against level 11 casting, adjusted by 5 percentage points per level.
- No personal Prime Material treasure. Existing room treasure stays separate.
- Generated rooms, wandering encounters, wilderness lookup and bestiary
  placement all use the named profile. Historical GM review records remain
  history. They do not create a second encounter.

## GM controls

On the current floor open GM tools → World. Select Change form and Use power
to switch between the goblin-like whelp and a large dog. Canine form doubles
movement to 300 ft and gives surprise on 1–3. Switching to canine outside
combat checks the 75% chance of going unnoticed while still. Movement
exposes the token. Fire cannot damage either form. A failed spell save
against magical fire that gets through resistance banishes a canine
Barghest to Gehenna. Banishment uses the existing departed foe state.

The GM can record a host from existing goblin tribes on the floor. This
records the relationship without granting treaties or automatic reinforcements.
The GM selects powers. The game tracks daily uses and limits powers to one
per combat round. The GM adjudicates effects other than changing form,
including illusions and teleportation. There is no automated feeding,
growth, dog recognition, tracking or extraplanar return system.

## Verification

Run node gcc/tests/pt11.cjs, node gcc/tests/pt1.cjs and node gcc/tests/rd4.cjs.
The Chromium and Firestore emulator test in gcc/tests/full-rd2.py uses
RD1-0, mega, 50 rooms, 10 levels. On level 7, room 9 it checks GM access,
form change, daily powers, return to the saved site, weapon protection,
resistance and both magical fire save outcomes.
