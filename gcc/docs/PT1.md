# PT1 — Preserve monster identities and use Sumatran giant rats

Extract at the repository root over main commit 7b8ec32. Deploy the files under
gcc together and reload open game and map tabs. No Firestore rules change or
bulk migration is needed.

## What changes

A missing attack array used to replace an entire bestiary record with a generic
creature. Combat now retains known statistics. A special-only attack has an
empty routine and a GM resolution notice. Check the combat log, inspect the
foe, or open the GM World panel on the floor. The notice does not pause combat.
Adjudicate the effect manually before continuing. Unmatched room entries
such as Barghest remain on the floor record without a fabricated token.
Unindexed wanderers are recorded in the floor's GM review history.
Placement of new replacement groups still requires a usable AC and HP profile.
Older replacement waves retain the previous eligibility filter when replayed.
Existing wounds, maximum HP, casualties and placed creature snapshots remain
as saved. A previously saved generic rat can therefore still have more than
four HP. Use a new dungeon name to reproduce the fresh-generation test.

## Giant rats

The default uses the supplied AD&D 1e Monster Manual Sumatran entry with the
OSRIC 3.0 GM Guide p. 218 Bigger rat's XP and morale. AC 7, 1d4 HP, one 1d3
bite, small, land 120 ft, swim 60 ft. The general 5d10 encounter count
does not override dungeon table rolls or authored group sizes. Explicit
OSRIC Big and Bigger entries remain available.

Each wounding bite checks 5% for disease, followed by a save vs poison.
Failure is reported to the GM. Track disease and its course manually.
Older shared actors without a poison save require a manual save.
The GM adjudicates fire, commanded rats, party strength, underwater combat
and 1e lair treasure type C. There is no automatic threshold for a strong party.
The existing weapon convention for by-weapon entries is unchanged. PT1
does not implement every monster's secondary powers or defenses.

## Regression checks

- Run node gcc/tests/pt1.cjs and node gcc/tests/rd4.cjs.
- Run node gcc/tests/shared_dungeon.cjs for the shared encounter reducer.
- Run gcc/tests/full-rd2.py with the existing local Firestore emulator and
  Chromium setup. Stonevault uses grey-912, crypt, 15 rooms, two levels.
  The first floor's room 14 has 14 rats. Leave and return after one death
  and one wound to check that HP and casualties stay saved.
- Run gcc/tests/personal-party-barn.py with Chromium for the three-PC
  barn, disease boundary, GM-only attack, reload, retreat and payout checks.
