# OSRIC 3.0 reference for the AD&D game

Working summary of the OSRIC 3.0 Player Guide, written for `gcc/adnd-game.html` and its modules. Section numbers
(1.x.x) are the Player Guide's. This is a summary in our own words: when a rule matters and this file is thin, check
the book. Campaign rulings live in `gcc/RULINGS.md`; where the two disagree, RULINGS.md wins.

Rules as code: `packages/osric3-rules/src/*.ts` (vendored to `gcc/vendor/osric3-rules/`), `gcc/adnd-chargen.js`,
`gcc/adnd-equipment.js`, `gcc/adnd-class-data.js`, `engine/src/spells.js`.

Not covered by the Player Guide (need another source when they come up): monsters, treasure and magic items,
hirelings' costs, GM-side tables (wandering monsters, NPC reaction details beyond 1.6.2.8).

## 0. Campaign differences (Graycloak's Greyhawk)

- The year is 570 CY. New characters start in 570.
- Hommlet: no church of St Cuthbert, no tower of Rufus and Burne, no Elmo. Other villagers differ from the module.
- The Inn of the Welcome Wench is run by Ostler's father (name to come). Prices follow the module: dormitory 1 sp,
  private room 1 gp, better rooms 2 gp and 2½ gp, suite 5 gp; meals and drink per the module list (`INN` in the game).
- Resting at the inn costs the dormitory's 1 sp a night.
- OSRIC 3.0 is the rules source. DMG or PHB only when OSRIC is silent, and say so when that happens.

## 1. Ability scores (1.1)

### 1.1.1 Generating scores
Four methods, chosen by the GM for the whole group:
- Hardest: 3d6 in order.
- Difficult: 3d6, arrange as wished.
- Normal: 4d6 drop lowest, in order.
- Flexible: 4d6 drop lowest, arrange as wished.

Scores are then adjusted for ancestry and age.

### 1.1.2 Strength
Prime requisite for fighters; one of the prime requisites for paladins and rangers. A fighter, paladin or ranger with
18 rolls d100 for exceptional strength (00 = Strength 19). Other classes stay at plain 18.

| Strength | To hit | Damage | Encumbrance (lb) | Minor test (d6) | Major test (d100) |
|---|---|---|---|---|---|
| 3 | -3 | -1 | 0 | 1 | 0 |
| 4–5 | -2 | -1 | 10 | 1 | 0 |
| 6–7 | -1 | 0 | 20 | 1 | 0 |
| 8–9 | 0 | 0 | 35 | 1–2 | 1 |
| 10–11 | 0 | 0 | 35 | 1–2 | 2 |
| 12–13 | 0 | 0 | 45 | 1–2 | 4 |
| 14–15 | 0 | 0 | 55 | 1–2 | 7 |
| 16 | 0 | +1 | 70 | 1–3 | 10 |
| 17 | +1 | +1 | 85 | 1–3 | 13 |
| 18 | +1 | +2 | 110 | 1–3 | 16 |
| 18.01–18.50 | +1 | +3 | 135 | 1–3 | 20 |
| 18.51–18.75 | +2 | +3 | 160 | 1–4 | 25 |
| 18.76–18.90 | +2 | +4 | 185 | 1–4 | 30 |
| 18.91–18.99 | +2 | +5 | 235 | 1–4 (1 in 6 extraordinary) | 35 |
| 19 | +3 | +6 | 300 | 1–5 (2 in 6 extraordinary) | 40 |

- To-hit and damage apply to melee and thrown weapons, not to other missiles.
- Minor test: stuck doors, hauling someone from a pit. Extraordinary success opens locked, barred or magically held
  doors. Major test: bend bars, lift a portcullis.
- Encumbrance allowance feeds movement and surprise (1.5.3.3).

### 1.1.3 Dexterity
Prime requisite for thieves and assassins; adjusts thief skills. No effect on melee initiative.

| Dex | Surprise mod | Missile to hit | Missile initiative segment | AC adj (descending) | Agility save |
|---|---|---|---|---|---|
| 3 | -3 | -3 | +3 | +4 | -4 |
| 4 | -2 | -2 | +2 | +3 | -3 |
| 5 | -1 | -1 | +1 | +2 | -2 |
| 6 | 0 | 0 | 0 | +1 | -1 |
| 7–14 | 0 | 0 | 0 | 0 | 0 |
| 15 | 0 | 0 | 0 | -1 | +1 |
| 16 | +1 | +1 | -1 | -2 | +2 |
| 17 | +2 | +2 | -2 | -3 | +3 |
| 18–19 | +3 | +3 | -3 | -4 | +4 |

- Agility save modifier: only against aimed magic items, area spells (fireball) and saves the GM agrees turn on
  dodging.

### 1.1.4 Constitution

| Con | HP per die | Resurrection (d100) | System shock (d100) |
|---|---|---|---|
| 3 | -2 | 40 | 35 |
| 4 | -1 | 45 | 40 |
| 5 | -1 | 50 | 45 |
| 6 | -1 | 55 | 50 |
| 7 | 0 | 60 | 55 |
| 8 | 0 | 65 | 60 |
| 9 | 0 | 70 | 65 |
| 10 | 0 | 75 | 70 |
| 11 | 0 | 80 | 75 |
| 12 | 0 | 85 | 80 |
| 13 | 0 | 90 | 85 |
| 14 | 0 | 92 | 88 |
| 15 | +1 | 94 | 91 |
| 16 | +2 | 96 | 95 |
| 17 | +2 (+3 fighter, paladin, ranger) | 98 | 97 |
| 18 | +2 (+4 fighter, paladin, ranger) | 100 | 99 |
| 19 | +2 (+5 fighter, paladin, ranger) | 100 | 99 |

- The modifier applies to each hit die rolled; a level always gives at least 1 hp. It does not apply to the fixed hp
  gained after dice stop.
- Con 19: any class treats a hit-die roll of 1 as 2 (not retroactive).
- Starting Constitution is the number of times the character can be brought back from the dead; each return also
  costs 1 Con. Failing the resurrection roll is final.

### 1.1.5 Intelligence
Prime requisite for magic-users and illusionists.

| Int | Extra languages |
|---|---|
| 3–7 | 0 |
| 8–9 | 1 |
| 10–11 | 2 |
| 12–13 | 3 |
| 14–15 | 4 |
| 16 | 5 |
| 17 | 6 |
| 18 | 7 |
| 19 | 8 |

- Int 19: immune to first-level illusion spells; Int 20: may ignore second-level ones too.
- Intelligence does not solve puzzles by die roll.
- Spell learning for magic-users is in 1.3.6 (see section 3 below).

### 1.1.6 Wisdom
Prime requisite for clerics and druids. Mental save modifier (charm, fear and similar, GM's call):

| Wis | 3 | 4 | 5–7 | 8–14 | 15 | 16 | 17 | 18 | 19 |
|---|---|---|---|---|---|---|---|---|---|
| Mod | -3 | -2 | -1 | 0 | +1 | +2 | +3 | +4 | +5 |

### 1.1.7 Charisma

| Cha | Henchman limit | Loyalty | Reaction |
|---|---|---|---|
| 3 | 1 | -30 | -25 |
| 4 | 1 | -25 | -20 |
| 5 | 2 | -20 | -15 |
| 6 | 2 | -15 | -10 |
| 7 | 3 | -10 | -5 |
| 8 | 3 | -5 | 0 |
| 9–11 | 4 | 0 | 0 |
| 12 | 5 | 0 | 0 |
| 13 | 5 | 0 | +5 |
| 14 | 6 | +5 | +10 |
| 15 | 7 | +15 | +15 |
| 16 | 8 | +20 | +25 |
| 17 | 10 | +30 | +30 |
| 18 | 15 | +40 | +35 |
| 19 | 20 | +50 | +40 |

- Loyalty modifies followers' morale (1.6.8). Reaction modifies the NPC reaction roll (1.6.2.8).

## 2. Ancestry (1.2)

A score may be lowered to qualify for an ancestry, never raised. Age adjustments cannot push a score outside the
ancestry's range, except Wisdom, which may rise past the maximum with age. Humans range 3–18 in everything.

Required scores after ancestral adjustment (Table 1.2.0a):

| | Str | Dex | Con | Int | Wis | Cha |
|---|---|---|---|---|---|---|
| Dwarf | 8–18 | 3–17 | 12–19 | 3–18 | 3–18 | 3–16 |
| Elf | 3–18 | 7–19 | 6–18 | 8–18 | 3–18 | 8–18 |
| Gnome | 6–18 | 3–18 | 8–18 | 7–18 | 3–18 | 3–18 |
| Half-elf | 3–18 | 6–18 | 6–18 | 4–18 | 3–18 | 3–18 |
| Half-orc | 6–18 | 3–17 | 13–19 | 3–17 | 3–14 | 3–12 |
| Halfling | 6–17 | 8–18 | 10–19 | 6–18 | 3–17 | 3–18 |

Summary:

| | Adjust | Size | Move | Classes | Multi-class |
|---|---|---|---|---|---|
| Dwarf | +1 Con, -1 Cha | Small | 90 ft | assassin, cleric, fighter, thief | fighter/thief |
| Elf | +1 Dex, -1 Con | Medium | 120 ft | assassin, cleric, fighter, magic-user, thief | F/MU, F/T, MU/T, F/MU/T |
| Gnome | none | Small | 90 ft | assassin, cleric, fighter, illusionist, thief | F/I, F/T, I/T |
| Half-elf | none | Medium | 120 ft | assassin, cleric, druid, fighter, magic-user, ranger, thief | C/F, C/R, C/MU, F/MU, F/T, C/F/MU, F/MU/T |
| Halfling | +1 Dex, -1 Str | Small | 90 ft | fighter, druid, thief | F/T |
| Half-orc | +1 Str, +1 Con, -2 Cha | Medium | 120 ft | assassin, cleric, fighter, thief | C/F, C/T, C/A, F/T, F/A |
| Human | none | Medium | 120 ft | all ten | none (dual-class only, 1.3.12) |

All demi-humans have 60 ft infravision.

Level limits:

| | Assassin | Cleric | Druid | Fighter | Illusionist | Magic-user | Ranger | Thief |
|---|---|---|---|---|---|---|---|---|
| Dwarf | 9 | 8 | – | 9 (Str 18+), 8 (Str 17), 7 | – | – | – | no limit |
| Elf | 10 | 7 | – | 7 (Str 18), 6 (Str 17), 5 | – | 11 (Int 18+), 10 (Int 17), 9 | – | no limit |
| Gnome | 8 | 7 | – | 6 (Str 18+), 5 | 7 (Int+Dex 35+), 6 (Int and Dex both 17+), 5 | – | – | no limit |
| Half-elf | 11 | 5 | 14 | 8 (Str 18+), 7 (Str 17), 6 | – | 8 (Int 18+), 7 (Int 17), 6 | 8 (Str 18+), 7 (Str 17), 6 | no limit |
| Halfling | – | – | 6 | 4 | – | – | – | no limit |
| Half-orc | 15 | 4 | – | 10 | – | – | – | 7 (Dex 17+), 6 |
| Human | 15 | no limit | 14 | no limit | no limit | no limit | no limit | no limit |

Human monks stop at 17. Assassin 15, druid 14 and monk 17 are the class ceilings for everyone.

Features:
- **Dwarf.** Giants (and GM-ruled giant-kin such as trolls, titans) are -4 to hit them. +1 to hit goblins, half-orcs,
  hobgoblins, orcs. Stalwart save bonus (below). Stone-kenning on close examination: slopes 75%, new construction
  75%, sliding or shifting walls or rooms 65%, stonework traps 50%, depth underground 50%. Languages: Common,
  Dwarfish, Gnomish, Goblin, Kobold, Orcish, alignment; at most two more.
- **Elf.** +1 to hit with pulled bows and short or long swords. Secret and concealed doors: 1 in 6 just passing;
  searching, secret 1–2 in 6, concealed 1–3 in 6. Lightfooted: surprises on 1–4 in 6 if unarmoured or in leather,
  studded or padded, and everyone without the feature is 90 ft or more away; 2 in 6 if a door must be opened.
  90% resistant to sleep and charm (save still allowed after). Cannot be raised or resurrected, only reincarnated.
  Languages: Common, Elven, Gnoll, Gnomish, Goblin, Halfling, Hobgoblin, Orcish, alignment; one more per point of
  Int over 15.
- **Gnome.** +1 to hit kobolds and goblins. Giants -4 to hit them. Stalwart. Stone-kenning: slopes 80%, unsafe
  ceiling, wall or floor 70%, depth 60%, north underground 50%. Languages: Common, Dwarfish, Gnomish, Goblin,
  Halfling, Kobold, burrowing animals, alignment; at most two more.
- **Half-elf.** No passive detection; searching finds secret 1–2 in 6, concealed 1–3 in 6. 30% resistant to sleep
  and charm. Languages as elf; one more per point of Int over 16.
- **Halfling.** +3 to hit with pulled bow or sling. Lightfooted as elf. Stalwart. Languages: Common, Dwarfish,
  Gnomish, Goblin, Halfling, Orcish, alignment; one more per point of Int over 16.
- **Half-orc.** Cannot be raised or resurrected, only reincarnated. Languages: Common, Orcish, alignment; at most
  two more.

Stalwart (dwarf, gnome, halfling): bonus on saves against aimed magic items, poison, and spells and magical effects,
by Constitution: 4–6 +1, 7–10 +2, 11–13 +3, 14–17 +4, 18–19 +5.

Multi-class equipment rules:
- Dwarf fighter/thief: thief weapons and armour only; fighter attack table; better of the two save tables.
- Elf, half-elf: least restrictive weapon and armour lists apply (a fighter/magic-user casts in plate). Thief
  abilities cannot be used with gear a single-class thief could not use.
- Gnome, halfling: no heavier than leather while using the non-fighter class's abilities (spells, thief skills);
  backstab only with a thief's weapon.
- Half-orc: least restrictive weapons; thief abilities other than read languages need thief armour (assassin armour
  if the skills come from assassin).

Starting age and age bands (apply every band already passed; -1 Wis +1 Con in youth; +1 Str +1 Wis adult;
-1 Str -1 Con +1 Int +1 Wis grizzled, exceptional Str drops to 18; -2 Str -2 Dex -1 Con +1 Wis elder;
-1 Str -1 Dex -1 Con +1 Int +1 Wis ancient):

| | Starting age | Adult | Grizzled | Elder | Ancient |
|---|---|---|---|---|---|
| Dwarf | cleric 250+2d20, fighter 40+5d4, thief/assassin 75+3d6 | 51 | 150 | 250 | 350 |
| Elf | cleric 500+10d10, fighter 130+5d6, magic-user 150+5d6, thief/assassin 100+5d6 | 175 | 550 | 875 | 1200 |
| Gnome | cleric 300+3d12, fighter 60+5d4, illusionist 100+2d12, thief/assassin 80+5d4 | 90 | 300 | 450 | 600 |
| Half-elf | cleric/druid 40+2d4, fighter/ranger 22+3d4, magic-user 30+2d8, thief/assassin 22+3d8 | 40 | 100 | 175 | 250 |
| Halfling | fighter 20+3d4, druid 40+3d4, thief 40+2d4 | 33 | 68 | 101 | 144 |
| Half-orc | cleric 20+1d4, fighter 13+1d4, thief/assassin 20+2d4 | 16 | 30 | 45 | 60 |
| Human | cleric/druid/monk 20+1d4, fighter/paladin/ranger 15+1d4, magic-user/illusionist 24+2d8, thief/assassin 20+1d4 | 20 | 40 | 60 | 90 |

Height and weight (no rules effect): dwarf 4 ft + 3d4 in, 150 + 5d10 lb; elf 4 ft 6 + 3d4 in, 70 + 5d10 lb; gnome
and halfling 2 ft 10 + 3d4 in, 45 + 4d10 lb; half-elf 5 ft + 4d4 in, 90 + 5d10 lb; half-orc 5 ft 6 + 3d4 in,
150 + 5d10 lb; human 5 ft 4 + 3d4 in, 140 + 6d10 lb. Then d6: on 1 subtract, on 6 add, 1d4 in and 1d20 lb.

## 3. Classes (1.3)

Optional rule: a character below a class's minimum scores may still take the class at an XP penalty (10% short in
one score, 15% in two, 20% in three) until the scores are raised.

To-hit tables list the d20 roll needed against descending AC 10 to -10 (ascending in brackets).

Class summary:

| Class | Minimum scores | Hit die | Alignment | XP bonus 10% | Armour, shield | Weapons | Profs (more at) | Non-prof | Gold |
|---|---|---|---|---|---|---|---|---|---|
| Assassin | Str 12, Dex 12, Con 6, Int 11, Wis 6 | d6 (15) | any evil | none | leather or studded; shield | any | 3 (4, 8, 12) | -3 | 2d6×10 |
| Cleric | Str 6, Con 6, Int 6, Wis 9, Cha 6 | d8 (9) | any | Wis 16+ | any | club, flail, hammer, mace, staff, torch | 2 (4, 7, 10, 13) | -3 | 3d6×10 |
| Druid | Str 6, Con 6, Int 6, Wis 12, Cha 15 | d8 (14) | neutral only | Wis and Cha 16+ | leather; wooden shield | club, dagger, dart, hammer, scimitar, sling, spear, staff, torch | 2 (4, 7, 10, 13) | -4 | 3d6×10 |
| Fighter | Str 9, Dex 6, Con 7, Int 3, Wis 6, Cha 6 | d10 (9) | any | Str 16+ | any | any | 4 (3, 5, 7 … 19) | -2 | 5d4×10 |
| Illusionist | Str 6, Dex 16, Int 15, Wis 6, Cha 6 | d4 (10) | any | none | none | dagger, dart, oil, staff | 1 (6, 11, 16) | -5 | 2d4×10 |
| Magic-user | Dex 6, Con 6, Int 9, Wis 6, Cha 6 | d4 (10) | any | Int 16+ | none | dagger, dart, oil, staff | 1 (6, 11, 16) | -5 | 2d4×10 |
| Monk | Str 10, Wis 10, Dex 15 (Str 15, Wis 15, Con 11 for full abilities) | d4 (18; 2 dice at level 1) | any lawful | none | none | club, crossbow, dagger, hand axe, javelin, pole arm, spear, staff; no oil or poison | 1 (3, 5, 7, 9, 11, 13) | -3 | 5d4 (not ×10) |
| Paladin | Str 12, Dex 6, Con 9, Int 9, Wis 13, Cha 17 | d10 (9) | lawful good only | Str and Wis 16+ | any | any | 3 (5, 8, 11, 14, 17) | -2 | 5d4×10 |
| Ranger | Str 13, Dex 6, Con 14, Int 13, Wis 14, Cha 6 | d8 (11 dice at 10th; 2 dice at level 1) | any good | Str, Int and Wis 16+ | any | any | 3 (5, 8, 11, 14, 17) | -2 | 5d4×10 |
| Thief | Str 6, Dex 9, Con 6, Int 6, Cha 6 | d6 (10) | must include "neutral" or "evil" (so not LG or CG) | Dex 16+ | leather, padded, studded; no shield | club, dagger, dart, oil, sling, swords except bastard and two-handed, torch | 2 (6, 10, 14, 18) | -3 | 2d6×10 |

"(n)" after the hit die is the last level a die is rolled; after that a fixed number of hp per level with no
Constitution adjustment. Some faiths let clerics and druids use flaming oil.

### 3.1 Assassin (1.3.1)
- **Assassination.** On surprise, d100: 50% + 5% per assassin level - 5% per two levels or hit dice of the target.
  Success kills; failure still deals normal weapon damage and is not a backstab. Needs a target with vitals (no
  oozes, slimes, elementals, golems, zombies) and not a god's avatar, archdevil or demon lord.
- **Backstab.** Directly behind an unaware creature, with a weapon a single-class thief may use: +4 to hit (not +2)
  and the damage die multiplied per the table (or extra dice, the group's choice). Multiply before adding bonuses;
  never stack two multipliers.
- **Disguise.** An observer has a base 4% chance to see through it, +2% if the disguise changes ancestry; repeat
  observers check once a day; GM adjusts.
- **Thief abilities** per table 1.3.1.4b, with the thief Dexterity and ancestry adjustments.
- No followers or henchmen before 4th (assassins only), 8th (thieves too), 12th (anyone).
- 9th: with Int 15+, may learn other alignment tongues, druids' cant, thieves' cant (one per Int point over 14);
  can brew poison. 12th: read scrolls (d4, fails on 1; if cast, 5% reversed or harmful).
- 14th needs the XP and killing the local guildmaster (guild of 6d4; 25% stay). 15th needs killing a Lord of
  Assassins. XP stops at 1,500,000.

**Table 1.3.1.4a: Assassin level advancement**

```
LEVEL  XP NEEDED  HIT DICE (D6)  NOTES
1  0  1
2  1,500  2
3  3,000  3
4  6,000  4  Can Hire Assassins (only)
5  12,000  5
6  25,000  6
7  50,000  7
8  100,000  8  Can Hire Thieves
9  200,000  9  Master Assassin
10  300,000  10
11  450,000  11
12  600,000  12  Can Hire Any Henchmen
13  750,000  13
14  1,000,000  14  Guildmaster
15*  1,500,000  15  Assassin Lord
```

**Table 1.3.1.4b: Assassin thief abilities**

```
LEVEL  BACKSTAB DAMAGE  CLIMB  HIDE  LISTEN  PICK LOCKS  PICK POCKETS  READ LANGUAGES  MOVE QUIETLY  TRAPS
1  x2, or +1 die  85%  10%  10%  25%  30%  1%  15%  20%
2  x2, or +1 die  85%  10%  10%  25%  30%  1%  15%  20%
3  x2, or +1 die  85%  10%  10%  25%  30%  1%  15%  20%
4  x2, or +1 die  86%  15%  10%  29%  35%  5%  20%  25%
5  x3, or +2 dice  87%  20%  15%  33%  40%  15%  27%  30%
6  x3, or +2 dice  88%  25%  15%  37%  45%  20%  33%  35%
7  x3, or +2 dice  90%  30%  20%  42%  50%  25%  40%  40%
8  x3, or +2 dice  92%  35%  20%  47%  55%  30%  47%  45%
9  x4, or +3 dice  94%  42%  25%  52%  60%  35%  55%  50%
10  x4, or +3 dice  96%  48%  25%  57%  65%  40%  62%  55%
11  x4, or +3 dice  98%  55%  30%  62%  70%  45%  70%  60%
12  x4, or +3 dice  99%  65%  30%  67%  80%  50%  78%  65%
13  x5, or +4 dice  99%  70%  35%  72%  90%  55%  86%  70%
14  x5, or +4 dice  99%  75%  35%  77%  100%  60%  94%  75%
15*  x5, or +4 dice  99%  85%  40%  82%  105%  65%  99%  80%
```

**Table 1.3.1.4c: Assassin saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–4  14  16  13  12  15
5–8  12  15  12  11  13
9–12  10  14  11  10  11
13–15  8  13  10  9  9
```

**Table 1.3.1.4d: Assassin to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS (D20)
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–4  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25  26
5–8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
9–12  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
13–15  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
```

### 3.2 Cleric (1.3.2)
- Needs a holy symbol in hand for most spells. No spellbook: may memorise any cleric spell for which a slot is
  free. Slots are per spell level; a cast spell empties its slot; a spell may be dropped unused.
- **Bonus slots for Wisdom** (cumulative, each only once the level can be cast): 13 one 1st; 14 another 1st;
  15 one 2nd; 16 another 2nd; 17 one 3rd; 18 one 4th.
- **Turn undead** (1.6.5): counts as a spell with casting time 0; no attack or spell that round; cannot be
  interrupted. Evil clerics command instead. Optional: evil clerics turn paladins as Type 6 + 1 per two levels.
- 7th: holy water, potions of healing (200 gp, 2 days) and extra-healing (400 gp, 4 days), scrolls (one day and
  50 gp per spell level, 20% failure); never for profit. 9th: temple, 3d6+2 zero-level followers. 16th: permanent
  items.
- After 9th: +2 hp per level.

**Table 1.3.2.4a: Cleric level advancement**

```
DIVINE SPELL SLOTS BY LEVEL
LEVEL  XP NEEDED  HIT DICE (D8)  WEAPON PROFICIENCIES  1  2  3  4  5  6  7
1  0  1  2  1  —  —  —  —  —  —
2  1,500  2  2  2  —  —  —  —  —  —
3  3,000  3  2  2  1  —  —  —  —  —
4  6,000  4  3  3  2  —  —  —  —  —
5  13,000  5  3  3  3  1  —  —  —  —
6  27,000  6  3  3  3  2  —  —  —  —
7  55,000  7  4  3  3  2  1  —  —  —
8  110,000  8  4  3  3  3  2  —  —  —
9  220,000  9  4  4  4  3  2  1  —  —
10  450,000  9+2*  5  4  4  3  3  2  —  —
11  675,000  9+4*  5  5  4  4  3  2  1  —
12  900,000  9+6*  5  6  5  5  3  2  2  —
13  1,125,000  9+8*  6  6  6  6  4  2  2  —
14  1,350,000  9+10*  6  6  6  6  5  3  2  —
15  1,575,000  9+12*  6  7  7  7  5  4  2  —
16  1,800,000  9+14*  6  7  7  7  6  5  3  1
17  2,050,000  9+16*  6  8  8  8  6  5  3  1
18  2,300,000  9+18*  6  8  8  8  7  6  4  1
19  2,550,000  9+20*  6  9  9  9  7  6  4  2
20  2,700,000  9+22*  6  9  9  9  8  7  5  2
```

**Table 1.3.2.4b: Cleric saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–3  14  16  10  13  15
4–6  13  15  9  12  14
7–9  11  13  7  10  12
10–12  10  12  6  9  11
13–15  9  11  5  8  10
16–18  8  10  4  7  9
19+  6  8  2  5  7
```

**Table 1.3.2.4c: Cleric to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS (D20)
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–3  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25
4–6  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23
7–9  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
10–12  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
13–15  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
16–18  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20
19+  0  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19
```

### 3.3 Druid (1.3.3)
- Casts with mistletoe, holly or oak leaves in place of a holy symbol. Plants not harvested personally (special
  sickle, full or new moon), and oak leaves always, diminish the spell: halve area, else halve damage dice, else
  the target saves at +4.
- No spellbook; bonus Wisdom slots exactly as the cleric. Knows Druids' Cant. +2 on saves against fire and
  lightning.
- 3rd: identifies plants, animals, tracks, pure water, safe food; moves through undergrowth at full speed and may
  leave no trace.
- 7th: immune to fey charm. Shapeshift three times a day (regained at sunrise) into a natural animal or bird,
  mouse-sized up to double own weight; keeps own hp, uses the creature's movement and attacks; no spells; heals on
  changing 3d10 (7th), 4d10 (8th–9th), 5d10 (10th–11th), 6d10 (12th–13th), 7d10 (14th); casting time 0.
  Potions and scrolls as the cleric, but only 10 brewing days a year (50% failure beyond).
- 13th: permanent items.
- Hierarchy: at most three 12th-level, two 13th-level, one 14th-level druid per region. No vacancy means a
  challenge; the loser drops a level to its minimum XP.

**Table 1.3.3.4a: Druid level advancement**

```
DRUIDIC SPELL SLOTS BY LEVEL
WEAPON
LEVEL  XP NEEDED  HIT DICE (D8)  NOTES  1  2  3  4  5  6  7
PROFICIENCIES
1  0  1  2  2  —  —  —  —  —  —
2  2,000  2  2  2  1  —  —  —  —  —
Druid’s Knowledge;
3  4,000  3  2  3  2  1  —  —  —  —
Wilderness Movement
4  8,000  4  3  4  2  2  —  —  —  —
5  12,000  5  3  4  3  2  —  —  —  —
6  20,000  6  3  4  3  2  1  —  —  —
Immunity to Fey Charm;
7  35,000  7  4  4  4  3  1  —  —  —
Shapeshift
8  60,000  8  4  4  4  3  2  —  —  —
9  90,000  9  4  5  4  3  2  1  —  —
10  125,000  10  5  5  4  3  3  2  —  —
11  200,000  11  5  5  5  3  3  2  1  —
12  300,000  12  5  High Druid  5  5  4  4  3  2  1
13  750,000  13  6  Archdruid  6  5  5  5  4  3  2
14  1,500,000  14  6  Supreme Druid  6  6  6  6  5  4  3
```

**Table 1.3.3.4b: Druid saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–3  14  16  10  13  15
4–6  13  15  9  12  14
7–9  11  13  7  10  12
10–12  10  12  6  9  11
13–14  9  11  5  8  10
```

**Table 1.3.3.4c: Druid to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS (D20)
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–3  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25
4–6  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23
7–9  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
10–12  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
13–14  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
```

### 3.4 Fighter (1.3.4)
- **Heroic assault (2nd).** Against enemies that could not have rolled 8 or more hp on their hit dice (1d6+1 counts;
  2d4 or 1d8 do not): act in segment 1 whatever the initiative, one attack per fighter level on such enemies in
  reach; no regular attack or attack combination that round.
- **Melee attack combination 3/2 (7th).** Round one: attacks in segments 1 and 10 regardless of initiative. Round
  two: one attack in normal initiative order. Then repeat. A second attack delayed past segment 10 is lost.
- **Mighty blow (8th).** If the number needed to hit is negative, add its absolute value to damage.
- **Stronghold (9th).** Attracts a captain (fighter of level 1d4+3) and 4d20 zero-level mercenaries.
- **Melee attack combination 2/1 (13th).** Attacks in segments 1 and 10 every round.
- Weapon specialisation is an optional rule (3.13). With a specialised melee weapon: 3/2 from 1st level, 2/1 at
  7th, 5/2 at 13th.
- After 9th: +3 hp per level.

| Level | XP | Hit dice (d10) | Notes |
|---|---|---|---|
| 1 | 0 | 1 | |
| 2 | 2,000 | 2 | Heroic assault |
| 3 | 4,000 | 3 | |
| 4 | 8,000 | 4 | |
| 5 | 17,000 | 5 | |
| 6 | 35,000 | 6 | |
| 7 | 70,000 | 7 | Attack combination 3/2 |
| 8 | 125,000 | 8 | Mighty blow |
| 9 | 250,000 | 9 | Stronghold and title |
| 10 | 500,000 | 9+3 | |
| 11 | 750,000 | 9+6 | |
| 12 | 1,000,000 | 9+9 | |
| 13 | 1,250,000 | 9+12 | Attack combination 2/1 |
| 14–20 | +250,000 a level (20th = 3,000,000) | +3 hp a level | |

**Table 1.3.4.4b: Fighter saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
0  18  20  16  17  19
1–2  16  17  14  15  17
3–4  15  16  13  14  16
5–6  13  13  11  12  14
7–8  12  12  10  11  13
9–10  10  9  8  9  11
11–12  9  8  7  8  10
13–14  7  5  5  6  8
15–16  6  4  4  5  7
17–18  5  4  3  4  6
19+  4  3  2  3  5
```

**Table 1.3.4.4c: Fighter to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
0  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25  26
1  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25
2  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
3  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23
4  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22
5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
6  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20
7  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
8  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20
9  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
10  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20
11  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20
12  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19
13  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18
14  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17
15  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16
16  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15
17  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14
18  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13
19  -8  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12
20+  -9  -8  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11
```

### 3.5 Illusionist (1.3.5)
- Casts only spells understood, written in the spellbook and memorised into a slot of that spell's level. The same
  spell may fill several slots. Any phantasmal scroll can be cast (destroying it) without understanding it.
- **Starting book:** three first-level spells of the twelve: roll d12 twice (reroll doubles), then choose one.
- **Each new level:** one free spell of any castable level, no roll, no cost.
- **Other spells** (scrolls, captured books): one roll per spell on the table below; success is permanent. Copying
  needs ink at 100 gp per spell level and one hour per spell level; the spell vanishes from the source, and a source
  emptied of its last spell crumbles. A spell that is not understood may be copied but not memorised.
- At the maximum for a spell level, a spell may be dropped to try another; the dropped one must be rolled for again.
- Illusionists read phantasmal notation without read magic; magic-users need read magic for it.
- 7th: potions (laboratory and alchemist), scrolls (one day and 50 gp per spell level, 20% failure; 40% beyond 30
  days a year), recharge rods, staves and wands. 10th: stronghold, no automatic followers. 14th: magic items, if
  alter reality is known.
- After 10th: +1 hp per level.

Spell acquisition (illusionist table 1.3.5.2a and magic-user table 1.3.6.2a are the same from Int 15 up):

| Int | Chance to understand (d100) | Maximum understood per spell level |
|---|---|---|
| 9–10 | 35 | 6 |
| 11–12 | 45 | 7 |
| 13–14 | 55 | 9 |
| 15–16 | 65 | 11 |
| 17 | 75 | 14 |
| 18 | 85 | 18 |
| 19 | 90 | 22 |

There is no minimum number of spells per level in OSRIC 3.

**Table 1.3.5.4a: Illusionist level advancement**

```
PHANTASMAL SPELL SLOTS BY LEVEL
LEVEL  XP NEEDED  HIT DICE (D4)  NOTES  1  2  3  4  5  6  7
1  0  1  1  —  —  —  —  —  —
2  2,500  2  2  —  —  —  —  —  —
3  4,750  3  2  1  —  —  —  —  —
4  9,000  4  3  2  —  —  —  —  —
5  18,000  5  4  3  1  —  —  —  —
6  35,000  6  4  3  2  —  —  —  —
7  60,000  7  May Hire Followers; Phantasmal Craft  4  3  2  1  —  —  —
8  95,000  8  4  3  2  2  —  —  —
9  145,000  9  5  3  3  2  —  —  —
10  220,000  10  Master of Phantasms  5  4  3  2  1  —  —
11  440,000  10+1*  5  4  3  3  2  —  —
12  660,000  10+2*  5  5  4  3  2  1  —
13  880,000  10+3*  5  5  4  3  2  2  —
14  1,100,000  10+4*  Phantasmal Power  5  5  4  3  2  2  1
15  1,320,000  10+5*  5  5  4  4  2  2  2
16  1,540,000  10+6*  5  5  5  4  3  2  2
17  1,760,000  10+7*  6  5  5  4  3  3  2
18  1,980,000  10+8*  6  6  5  4  4  3  2
19  2,200,000  10+9*  6  6  5  5  5  3  2
20  2,420,000  10+10*  6  6  6  5  5  4  2
```

**Table 1.3.5.4b: Illusionist saving throw table**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–5  11  15  14  13  12
6–10  9  13  13  11  10
11–15  7  11  11  9  8
16–20  5  9  10  7  6
```

**Table 1.3.5.4c: Illusionist to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–5  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25  26
6–10  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
11–15  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
16–20  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
```

### 3.6 Magic-user (1.3.6)
- Casting, memorising, copying, dropping and the free spell per level work exactly as for the illusionist (3.5),
  with arcane spells.
- **Starting book:** four first-level spells of the thirty: two rolled, two chosen; Read Magic must be one of the
  four (if not rolled it takes a choice). Rolling 1–30: d6 for tens (1–2 = 0, 3–4 = 1, 5–6 = 2) and d10 for units;
  0 and 0 = 30.
- Read magic must be cast on a scroll or another's book before copying from it.
- 7th: potions (laboratory, alchemist; half the potion's gp value and one day per 50 gp of cost; health hazard
  beyond 100 days a year), scrolls as the illusionist, recharging (cast the matching spell into the item; the item
  saves vs spells at the caster's number or is destroyed; an item at zero charges is dead). 11th: tower, no
  automatic followers. 12th: magic items, if enchant an item is known.
- After 10th: +1 hp per level.

**Table 1.3.6.4a: Magic-user level advancement**

```
ARCANE SPELL SLOTS BY LEVEL
LEVEL  XP NEEDED  HIT DICE (D4)  NOTES  1  2  3  4  5  6  7  8  9
1  0  1  1  —  —  —  —  —  —  —  —
2  2,400  2  2  —  —  —  —  —  —  —  —
3  4,800  3  2  1  —  —  —  —  —  —  —
4  10,250  4  3  2  —  —  —  —  —  —  —
5  22,000  5  4  2  1  —  —  —  —  —  —
6  40,000  6  4  3  2  —  —  —  —  —  —
7  60,000  7  Eldritch Craft  4  3  2  1  —  —  —  —  —
8  80,000  8  4  3  3  2  —  —  —  —  —
9  140,000  9  4  4  3  2  1  —  —  —  —
10  250,000  10  4  4  3  2  2  —  —  —  —
11  375,000  11  Wizard  4  4  4  3  3  —  —  —  —
12  750,000  11+1*  Eldritch Power  5  4  4  3  3  1  —  —  —
13  1,125,000  11+2*  5  5  4  3  3  2  —  —  —
14  1,500,000  11+3*  5  5  5  4  4  2  1  —  —
15  1,875,000  11+4*  5  5  5  4  4  3  2  —  —
16  2,250,000  11+5*  5  5  5  4  4  3  2  1  —
17  2,625,000  11+6*  5  5  5  5  5  4  3  2  —
18  3,000,000  11+7*  Archmage  5  5  5  5  5  4  3  2  1
19  3,375,000  11+8*  5  5  5  5  5  5  4  3  1
20  3,750,000  11+9*  5  5  5  5  5  5  4  3  2
```

**Table 1.3.6.4b: Magic-user saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–5  11  15  14  13  12
6–10  9  13  13  11  10
11–15  7  11  11  9  8
16–20  5  9  10  7  6
```

**Table 1.3.6.4c: Magic-user to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–5  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25  26
6–10  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
11–15  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
16–20  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
```

### 3.7 Monk (1.3.7)
OSRIC 3 turned the old high minimums into ability-use thresholds: Str 15+, Wis 15+, Con 11+ unlock the full version
of certain abilities. Measured on the character's normal scores; temporary losses do not count.

- No Strength bonus to hit or damage; no Dexterity bonus to AC. Keeps only enough treasure to live on; at most five
  magic items, two of them weapons; usable items are weapons of an allowed type, rings, and miscellaneous items a
  thief could use (no potions). No followers before 6th. From 8th on, each level is won by defeating the holder in
  weaponless combat; 17th means defeating the Grand Master.
- AC, weaponless attacks and damage, and movement by level per table 1.3.7.4a.
- **Deadly strike.** A weaponless attack whose natural roll is 5 or more over the number needed stuns for 1d6
  rounds, and then has a 5% chance to kill if the target's hit dice are no more than 1 above the monk's level.
- **Deflect missiles.** Save vs petrifaction to deflect a non-magical missile.
- **Saves (Con 11+).** A successful save against hp damage means no damage, even where a save would halve.
- Thief skills per table 1.3.7.4b, with Dexterity adjustments.

By level ("low" = below the threshold score):

| Level | Gains |
|---|---|
| 2 | Weapon damage bonus +1 (Str 15+), +0 low. It rises at even levels: 4th +2/+1, 6th +3/+2, 8th +4/+3, 10th +5/+4, 12th +6/+5, 14th +7/+6, 16th +8/+7 |
| 3 | Speak with animals (Wis 15+; at 5th if low) |
| 4 | Controlled fall: within 1 ft of a wall, ignore 20 ft of fall (10 ft if Dex below 15). Mind-shield against ESP and telepathy 70% (50% low Wis), +2% a level to 96% (76%) at 17th |
| 5 | Immune to disease (Con 11+; at 6th if low). Immune to slow and haste |
| 6 | Controlled fall within 5 ft of a wall, 30 ft (20 ft low Dex). Feign death once a day, 2 turns per level; poison held off meanwhile |
| 7 | Heal self 1d4+1 once a day, +1 a level to 1d4+11 at 17th |
| 8 | Speak with plants once a day (Wis 15+; at 9th if low) |
| 9 | Resist mind control (charm, hypnosis, geas, quest, suggestion; not illusions) 50% (40% low Wis), +5% a level to 90% (80%) at 17th; a save still follows a failed roll |
| 11 | Immune to poison (Con 11+; otherwise +2 on poison saves). May found a monastery |
| 12 | Immune to geas and quest |
| 13 | Controlled fall within 10 ft of a wall: no damage from any height. Harmonic touch once a week (Wis 15+ only): hit unarmed within 2 rounds, then may kill the creature at will within one day per level; not the unliving, creatures with more hit dice or twice the hp, or those hit only by magic weapons |

**Table 1.3.7.4a: Monk level advancement**

```
LEVEL  XP NEEDED  HIT DICE (D4)  ARMOUR CLASS  WEAPONLESS ATTACKS  WEAPONLESS DAMAGE  MOVEMENT RATE
1  0  2  10 [10]  1 per round  1d3  150
2  2,000  3  9 [11]  1 per round  1d4  160
3  5,000  4  8 [12]  1 per round  1d6  170
1 per round with second attack
4  10,000  5  7 [13]  1d6  180
permitted after an attack roll of 16+
1 per round with second attack
5  21250  6  7 [13]  1d6+1  190
permitted after an attack roll of 16+
1 per round with second attack
6  45,000  7  6 [14]  1d6+1  200
permitted after an attack roll of 11+
1 per round with second attack
7  100,000  8  5 [15]  1d6+2  210
permitted after an attack roll of 11+
1 per round with second attack
8  200,000  9  4 [16]  2d6  220
permitted after an attack roll of 11+
9  350,000  10  3 [17]  2 per round  2d6+1  230
10  500,000  11  3 [17]  2 per round  2d6+1  240
2 per round with third attack
11  700,000  12  2 [18]  2d6+2  250
permitted if either attack roll was 13+
2 per round with third attack
12  950,000  13  1 [19]  3d6  260
permitted if either attack roll was 13+
2 per round with third attack
13  1,250,000  14  0 [20]  3d6+1  270
permitted if either attack roll was 13+
14  1,750,000  15  –1 [21]  3 per round  3d6+1  280
15  2,250,000  16  –1 [21]  3 per round  4d6  290
16  2,750,000  17  –2 [22]  4 per round  5d6  300
17  3,250,000  18  –3 [23]  4 per round  6d6  310
```

**Table 1.3.7.4b: Thief skills for monks**

```
LEVEL  CLIMB  HIDE  LISTEN  PICK LOCKS  MOVE QUIETLY  TRAPS
1  85%  10%  10%  25%  15%  20%
2  86%  15%  10%  29%  20%  25%
3  87%  20%  15%  33%  27%  30%
4  88%  25%  15%  37%  33%  35%
5  90%  30%  20%  42%  40%  40%
6  92%  35%  20%  47%  47%  45%
7  94%  42%  25%  52%  55%  50%
```

**Table 1.3.7.4b: Thief skills for monks continued**

```
LEVEL  CLIMB  HIDE  LISTEN  PICK LOCKS  MOVE QUIETLY  TRAPS
8  96%  48%  25%  57%  62%  55%
9  98%  55%  30%  62%  70%  60%
10  99%  65%  30%  67%  78%  65%
11  99%  70%  35%  72%  86%  70%
12  99%  75%  35%  77%  94%  75%
13  99%  85%  40%  82%  99%  80%
14  99%  95%  40%  87%  99%  85%
15  99%  99%  50%  92%  99%  90%
16  99%  99%  50%  97%  99%  95%
17  99%  99%  55%  99%  99%  99%
```

**Table 1.3.7.4c: Monk saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–4  14  16  13  12  15
5–8  12  15  12  11  13
9–12  10  14  11  10  11
13–16  8  13  10  9  9
17  6  12  9  8  7
```

**Table 1.3.7.4d: Monk to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS (D20)
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–3  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25
4–6  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23
7–9  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
10–12  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
13–15  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
16–17  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20
```

### 3.8 Paladin (1.3.8)
- Vows: at most ten magic items (one armour, one shield); tithe a tenth of income to lawful good causes, in person;
  after upkeep, give away the rest; stay lawful good; keep company only with the good. Breaking vows by accident
  needs atonement; on purpose, the powers are gone for good and the character is a fighter of the same level.
- Uses its own, better saving throw table. Immune to disease.
- Cure disease by touch once a week (twice at 5th, three times at 10th). Detect evil at will. Permanent protection
  from evil, 10 ft radius. Lay on hands: 2 hp per paladin level, once a day (resets at dawn).
- 2nd: heroic assault (as fighter). 3rd: turns undead as a cleric two levels lower. 4th: holy steed (heavy
  warhorse, double hp, AC better by 2; once per ten years). 7th: attack combination 3/2. 8th: mighty blow.
  9th: cleric spells, casting as a 1st-level cleric and rising one a level to 8th at paladin 16; no Wisdom bonus
  slots; stronghold, no automatic followers. 13th: attack combination 2/1.
- Specialisation optional, as fighter. After 9th: +3 hp per level.

**Table 1.3.8.4a: Paladin level advancement**

```
LEVEL  XP NEEDED  HIT DICE (D10)  NOTES  SPELL CASTING LEVEL  CLERIC SPELLS 1  2  3  4
1  0  1  0  —  —  —  —
2  2,550  2  0  —  —  —  —
3  5,500  3  Turn Undead  0  —  —  —  —
4  12,500  4  Warhorse  0  —  —  —  —
5  25,000  5  0  —  —  —  —
6  45,000  6  0  —  —  —  —
7  95,000  7  Melee Attack Combination (3/2)  0  —  —  —  —
8  175,000  8  0  —  —  —  —
9  325,000  9  Spell Casting  1  1  —  —  —
10  600,000  9+3*  2  2  —  —  —
11  1,000,000  9+6*  3  2  1  —  —
12  1,350,000  9+9*  4  2  2  —  —
13  1,700,000  9+12*  Melee Attack Combination (2/1)  5  2  2  1  —
14  2,050,000  9+15*  6  3  2  1  —
15  2,400,000  9+18*  7  3  2  1  1
16  2,750,000  9+21*  8†  3  3  1  1
17  3,100,000  9+24*  8†  3  3  2  1
18  3,450,000  9+27*  8†  3  3  3  1
19  3,800,000  9+30*  8†  3  3  3  2
20  4,150,000  9+33*  8†  3  3  3  3
```

**Table 1.3.8.4b: Paladin saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–2  14  15  12  13  15
3–4  13  14  11  12  14
5–6  11  11  9  10  12
7–8  10  10  8  9  11
9–10  8  7  6  7  9
11–12  7  6  5  6  8
13–14  5  3  3  4  6
15–16  4  2  2  3  5
17–18  3  2  2  2  4
19+  2  2  2  2  3
```

**Table 1.3.8.4c: Paladin to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25
2  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
3  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23
4  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22
5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
6  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20
7  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
8  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20
9  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
10  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20
11  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20
12  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19
13  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18
14  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17
15  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16
16  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15
17  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14
18  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13
19  -8  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12
20+  -9  -8  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11
```

### 3.9 Ranger (1.3.9)
- Starts with 2d8 hp; the Constitution adjustment applies to both dice.
- Must stay good. Keeps only the treasure it (and its mount) can carry; the rest goes to the poor in person. No more
  than two other rangers in the party. No hirelings or henchmen before 8th.
- **Alert and stealthy.** -1 on own surprise roll when surprising; +1 on others' roll to surprise the ranger.
- **Tracking.** 90% outdoors, 65% in towns or dungeons, GM adjusts.
- **Fell handed.** +1 damage per ranger level with a melee weapon against evil humanoids and giants.
- 2nd: heroic assault. 8th: attack combination 3/2, mighty blow, druid spells (casting level 1, +1 per two levels
  to 6 at 18th). 9th: magic-user spells at the same casting level, with a first-level magic-user's starting book
  and the magic-user learning rules; followers (merry folk or magical creatures, GM's Guide); stronghold optional.
  15th: attack combination 2/1. No Wisdom bonus slots.
- Specialisation optional: 3/2 from 1st, 2/1 at 7th, 5/2 at 13th with the weapon.
- After 10th (11 dice): +2 hp and 325,000 XP per level.

**Table 1.3.9.4a: Ranger level advancement**

```
LEVEL  XP NEEDED  HIT DICE (D8)  NOTES  SPELL CASTING LEVEL  DRUID SPELLS 1  2  3  MAGIC-USER SPELLS 1  2
1  0  2  0  —  —  —  —  —
2  2,250  3  0  —  —  —  —  —
3  4,500  4  0  —  —  —  —  —
4  9,500  5  0  —  —  —  —  —
5  20,000  6  0  —  —  —  —  —
6  40,000  7  0  —  —  —  —  —
7  90,000  8  0  —  —  —  —  —
May employ followers
8  150,000  9  Melee Attack Combination  1  1  —  —  —  —
(3/2); Druidic Spell Casting
9  225,000  10  Arcane Spell Casting  1  1  —  —  1  —
10  325,000  11  2  2  —  —  1  —
11  650,000  11+2*  2  2  —  —  2  —
12  975,000  11+4*  3  2  1  —  2  —
13  1,300,000  11+6*  3  2  1  —  2  1
14  1,625,000  11+8*  4  2  2  —  2  1
Melee Attack Combination
15  1,950,000  11+10*  4  2  2  —  2  2
(2/1)
16  2,275,000  11+12*  5  2  2  1  2  2
17  2,600,000  11+14*  5  2  2  2  2  2
18  2,925,000  11+16*  6†  3  2  2  2  2
19  3,250,000  11+18*  6†  3  2  2  3  2
20  3,575,000  11+20*  6†  3  3  2  3  2
```

**Table 1.3.9.4b: Ranger saving throws**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–2  16  17  14  15  17
3–4  15  16  13  14  16
5–6  13  13  11  12  14
7–8  12  12  10  11  13
9–10  10  9  8  9  11
11–12  9  8  7  8  10
13–14  7  5  5  6  8
15–16  6  4  4  5  7
17–18  5  4  3  4  6
19+  4  3  2  3  5
```

**Table 1.3.9.4c: Ranger to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
0  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25  26
1  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25
2  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
3  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23
4  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22
5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
6  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20
7  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
8  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20
9  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
10  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20
11  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20
12  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19
13  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18
14  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17
15  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16
16  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14  15
17  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13  14
18  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12  13
19  -8  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11  12
20+  -9  -8  -7  -6  -5  -4  -3  -2  -1  0  1  2  3  4  5  6  7  8  9  10  11
```

### 3.10 Thief (1.3.10)
- Alignment must include "neutral" or "evil". Many GMs allow anything but lawful good.
- Knows Thieves' Cant. Always roll skills: 01 always succeeds, 00 always fails.
- **Backstab.** As the assassin: behind an unaware creature, thief weapon, +4 to hit, multiplied damage.
  Recommended reading: if a fight or other noise is within hearing, a successful Hide alone sets up the backstab;
  in silence both Hide and Move Quietly are needed.
- **Climb.** Only for hard climbs; check again at the midpoint; failure is a fall.
- **Hide.** Needs cover, a crowd or shadow, and observers who do not already know. Moves at half speed hidden. The
  thief knows whether it worked and may retry next round.
- **Listen.** One round, no ear-covering helmet. Any character listens as a 1st-level thief.
- **Pick locks.** Tools, a free hand, one round.
- **Pick pockets.** One round, target unaware; -5% per level or hit die of the target above 3; failing by 20% or
  more is noticed.
- **Read languages.** Any non-magical language of the Prime Material Plane.
- **Move quietly.** Half speed; the thief knows the result; retry next round.
- **Traps.** One round to check one object (not a room). A find reveals the mechanism; a second roll removes it.
  Failure to find does not set it off. Magical parts are not found. Setting a tripwire takes 1d20 rounds.
- 10th: guild (6d4 thieves) or town stronghold; read arcane, phantasmal or druidic scrolls (d4, fails on 1; 5%
  reversed or harmful).
- After 10th: +2 hp and 220,000 XP per level.

| Level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| XP (thousands) | 0 | 1.25 | 2.5 | 5 | 10 | 20 | 40 | 70 | 110 | 160 | 220 | 440 | 660 | 880 | 1,100 | 1,320 | 1,540 | 1,760 | 1,980 | 2,200 |
| Hit dice (d6) | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 10+2 | 10+4 | 10+6 | 10+8 | 10+10 | 10+12 | 10+14 | 10+16 | 10+18 | 10+20 |

**Table 1.3.10.4b: Thief skills**

```
LEVEL  BACKSTAB  CLIMB  HIDE  LISTEN  PICK LOCKS  PICK POCKETS  READ LANGUAGES  MOVE QUIETLY  TRAPS
1  x2, or +1 die  85%  10%  10%  25%  30%  1%  15%  20%
2  x2, or +1 die  86%  15%  10%  29%  35%  5%  20%  25%
3  x2, or +1 die  87%  20%  15%  33%  40%  15%  27%  30%
4  x2, or +1 die  88%  25%  15%  37%  45%  20%  33%  35%
5  x3, or +2 dice  90%  30%  20%  42%  50%  25%  40%  40%
6  x3, or +2 dice  92%  35%  20%  47%  55%  30%  47%  45%
7  x3, or +2 dice  94%  42%  25%  52%  60%  35%  55%  50%
8  x3, or +2 dice  96%  48%  25%  57%  65%  40%  62%  55%
9  x4, or +3 dice  98%  55%  30%  62%  70%  45%  70%  60%
10  x4, or +3 dice  99%  65%  30%  67%  80%  50%  78%  65%
11  x4, or +3 dice  99%  70%  35%  72%  90%  55%  86%  70%
12  x4, or +3 dice  99%  75%  35%  77%  100%  60%  94%  75%
13  x5, or +4 dice  99%  85%  40%  82%  105%  65%  99%  80%
14  x5, or +4 dice  99%  95%  40%  87%  110%  70%  99%  85%
15  x5, or +4 dice  99%  99%  50%  92%  115%  75%  99%  90%
16  x5, or +4 dice  99%  99%  50%  97%  125%  80%  99%  95%
17  x6, or +5 dice  99%  99%  55%  99%  125%  80%  99%  99%
18  x6, or +5 dice  99%  99%  55%  99%  125%  80%  99%  99%
19  x6, or +5 dice  99%  99%  55%  99%  125%  80%  99%  99%
20  x6, or +5 dice  99%  99%  55%  99%  125%  80%  99%  99%
```

**Table 1.3.10.4c: Thief skills—dexterity adjustments**

```
DEXTERITY  CLIMB  HIDE  LISTEN  PICK LOCKS  PICK POCKETS  MOVE QUIETLY  TRAPS  READ LANGUAGES
9  —  -10%  —  -10%  -15%  -20%  -15%  —
10  —  -5%  —  -5%  -10%  -15%  -10%  —
11  —  —  —  —  -5%  -10%  -5%  —
12  —  —  —  —  —  -5%  —  —
13  —  —  —  —  —  —  —  —
14  —  —  —  —  —  —  —  —
15  —  —  —  —  —  —  —  —
16  —  —  —  +5%  —  —  —  —
17  —  +5%  —  +10%  +5%  +5%  +5%  —
18  —  +10%  —  +15%  +10%  +10%  +10%  —
19  —  +15%  —  +20%  +15%  +15%  +15%  —
```

**Table 1.3.10.4d: Thief skills—ancestry adjustments**

```
ANCESTRY  CLIMB  HIDE  LISTEN  PICK LOCKS  PICK POCKETS  MOVE QUIETLY  TRAPS  READ LANGUAGES
Dwarf  -10%  —  —  +15%  —  -5%  +15%  -5%
Elf  -5%  +10%  +5%  -5%  +5%  +5%  +5%  +10%
Gnome  -15%  —  +5%  +10%  —  —  —  —
Half-elf  —  +5%  —  –—  +10%  —  —  —
Halfling  -15%  +15%  +5%  —  +5%  +15%  —  -5%
Half-orc  +5%  —  +5%  +5%  -5%  —  +5%  -10%
Human  +5%  —  —  +5%  —  —  —  —
```

**Table 1.3.10.4e: Thief saving throw table**

```
LEVEL  AIMED MAGIC ITEMS (ROD, STAFF, WAND)  BREATH WEAPONS  DEATH/PARALYSIS/POISON  PETRIFACTION/POLYMORPH  SPELLS AND UNLISTED
1–4  14  16  13  12  15
5–8  12  15  12  11  13
9–12  10  14  11  10  11
13–16  8  13  10  9  9
17–20  6  12  9  8  7
```

**Table 1.3.10.4f: Thief to-hit table**

```
LEVEL  ROLL REQUIRED TO HIT ARMOUR CLASS
10  9  8  7  6  5  4  3  2  1  0  -1  -2  -3  -4  -5  -6  -7  -8  -9  -10
[10]  [11]  [12]  [13]  [14]  [15]  [16]  [17]  [18]  [19]  [20]  [21]  [22]  [23]  [24]  [25]  [26]  [27]  [28]  [29]  [30]
1–4  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24  25  26
5–8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21  22  23  24
9–12  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20  20  21
13–16  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20  20  20
17–20  2  3  4  5  6  7  8  9  10  11  12  13  14  15  16  17  18  19  20  20  20
```

### 3.11 Multi-classing (1.3.11)
Non-humans only; combinations by ancestry (section 2). Starting age is the highest of the classes.
- XP is split evenly between the classes, fractions dropped, even after a level limit is reached in one.
- Use whichever class's attack table and save table is better, case by case.
- Hit points on gaining a level: roll that class's die, add the Constitution modifier, divide by the number of
  classes, drop fractions.
- Armour, spells and thief skills interact as listed per ancestry in section 2.

### 3.12 Dual-classing (1.3.12)
Humans only. Needs 15+ in the prime requisites of the old class and 17+ in those of the new.
- Keeps hit points; otherwise a 1st-level character of the new class; all XP goes to the new class; no new hp until
  the new level exceeds the old.
- Using old-class abilities before then forfeits all XP for that adventure.
- After the new level exceeds the old: hp as the new class, and old abilities are free to use. Still no magic-user
  or illusionist spells in armour, no druid spells in non-druid armour, no thief skills (except read languages) in
  non-thief armour, no monk abilities in armour.

### 3.13 Weapon specialisation (1.3.13, optional)
Fighters, paladins, rangers, at character creation only. Costs two proficiencies for a melee weapon or crossbow,
three for other missile weapons. One exact weapon type. +1 to hit, +2 damage (not magical). Replaces, does not
stack with, the normal attack combinations for that weapon.

**Table 1.3.13a: Attack rate with specialised weapon**

```
LEVEL OF SPECIALIST  MELEE WEAPON  PULLED BOW (LONG OR SHORT)  LIGHT CROSSBOW  HEAVY CROSSBOW
1-6  3/2  RoF 2 (normal)  RoF 1 (normal)  RoF 0.5 (normal)
7-12  2/1  RoF 3  RoF 2 in odd numbered rounds only  RoF 1
13+  5/2  RoF 4  RoF 2  RoF 2 in odd numbered rounds only
```

- 5/2: three attacks in round one (segments 1, 5, 10), two in round two (segments 1 and 10).
- Rate of fire adds shots in the normal initiative segment; attack rate changes the segments attacked in.
- Double specialisation (optional, GM may disallow): a third proficiency, melee weapons other than pole arms and
  two-handed swords, +3 to hit and +3 damage.

## 4. Alignment, money and equipment (1.4)

### 4.1 Alignment (1.4.1)
Nine alignments on two axes: Law–Chaos (order, hierarchy and rules against individualism and personal loyalty) and
Good–Evil (compassion against selfishness and tyranny). Neutral on an axis is pragmatic. Mortals choose and can
change alignment; creatures of other planes embody theirs.
- Lawful good: backs authority that is not evil or chaotic; helps the weak.
- Neutral good: uses law when it serves good; not bound by promises.
- Chaotic good: trusts people, not systems; helps the weak; does not force others.
- Lawful neutral: obeys and supports authority; helps the needy only when told.
- True neutral: for self, family and community regardless of law or morals.
- Chaotic neutral: opposes authority; keeps oaths as personal honour; pursues a personal goal.
- Lawful evil: obeys non-good authority, to the letter; self-interest without limit except law or leader.
- Neutral evil: follows law only when it serves evil.
- Chaotic evil: no law binds; self-interest without limit.

Class limits are in the class table (section 3). Every speaking creature knows its own alignment tongue (gestures
and code words). Nobody learns another alignment's tongue, except assassins at 9th.

### 4.2 Money (1.4.2)
1 pp = 5 gp. 1 gp = 2 ep = 10 sp = 100 cp. Ten coins weigh a pound.

Starting money is in the class table. A new character also has basic clothes, and a magic-user or illusionist has a
spellbook.

### 4.3 Encumbrance (1.4.2.2)
Total weight carried against the Strength allowance (1.1.2); effects on movement and surprise in section 5.3.
Weight "—" does not count. Weight "0 (n)" counts n only when carried spare, not worn. Worn magical armour weighs
nothing.

### 4.4 General equipment (table 1.4.2.3a)
Parsed from the book's two-column table; if an item seems missing, check the book. The game's list is in
`gcc/adnd-equipment.js`.

| Item | Weight (lb) | Cost |
|---|---|---|
| Ale, pint | 1 | 1 sp |
| Bedroll | 5 | 2 sp |
| Bell | — | 1 gp |
| Belt | — | 5 sp |
| Blanket, woollen | 2 | 2 sp |
| Block and tackle | 5 | 5 gp |
| Boots, heavy | 0 (5) | 2 gp |
| Boots, soft | 0 (3) | 1 gp |
| Bottle (wine) | 1 | 2 gp |
| Bracer, leather | 0 (.1) | 8 sp |
| Caltrops | 2 | 1 gp |
| Candle, beeswax | — | 1 cp |
| Canvas (per sq. yd) | 1 | 1 sp |
| Cauldron and tripod | 15 | 2 gp |
| Chain (per 10ft) | 10 | 30 gp |
| Chalk, piece | — | 1 cp |
| Cloak | 0 (1) | 3 sp |
| Crowbar | 5 | 2 gp |
| Dice, bone, pair | — | 5 sp |
| Dice, loaded, pair | — | 5 gp |
| Doublet, linen | 0 (.5) | 3 gp |
| Firewood (per day) | 3 | 1 cp |
| Fish hook | — | 1 sp |
| Fishing net (per 25 sq.ft) | — | 1 sp |
| Flask (leather) | — | 3 cp |
| Flint and steel | — | 1 gp |
| Gloves, kidskin, pair | — | 3 gp |
| Gown, linen | 0 (1) | 3 gp |
| Gown, silk | 0 (1) | 50+ gp |
| Gown, woollen | 0 (1) | 5 sp |
| Grappling hook | 4 | 1 gp |
| Hammer (tool, not war) | 2 | 5 sp |
| Holy symbol, pewter | 0 (1) | 5 gp |
| Holy symbol, silver | 0 (1) | 25 gp |
| Hose | — | 1 gp |
| Holy symbol, wooden | 0 (.5) | 6 sp |
| Iron spikes, dozen | 5 | 1 gp |
| Ladder (per 10ft) | 20 | 5 sp |
| Lamp (bronze) | 1 | 1 sp |
| Lantern, bullseye | 3 | 12 gp |
| Lantern, hooded | 2 | 7 gp |
| Lock | .5 | 20+ gp |
| Manacles | 2 | 15 gp |
| Mirror (small silver) | .5 | 45 gp |
| Mirror (small steel) | .5 | 20 gp |
| Needle and thread | — | 3 cp |
| Oil (lamp) (per pint) | 1 | 1 sp |
| Parchment (per sheet) | — | 2 sp |
| Pin (cloak) | — | 4 sp |
| Piton | .5 | 1 sp |
| Pole (per 10ft) | 8 | 2 sp |
| Pot, iron | 5 | 5 sp |
| Quill (pen) | — | 1 sp |
| Rations, standard (per day) | 2 | 2 gp |
| Rations, trail (per day) | 1 | 6 gp |
| Reins, bit and bridle | 0 (5) | 2 gp |
| Robe, linen | 0 (1) | 3 gp |
| Robe, silk | 0 (1) | 60+ gp |
| Rope, hemp (per 50ft) | 10 | 1 gp |
| Rope, silk (per 50ft) | 5 | 10 gp |
| Saddle and stirrups | 0 (20) | 10 gp |
| Scrollcase, bone | .5 | 4 gp |
| Scrollcase, leather | .5 | 1 gp |
| Shoes, common | 0 (1) | 5 sp |
| Shoes, noble | 0 (1) | 30+ gp |
| Shovel | 8 | 2 gp |
| Signal whistle | — | 8 sp |
| Skillet | 5 | 1 gp |
| Soap (per lb) | 1 | 5 sp |
| Spell book (blank) | 5 | 25 gp |
| Tent | 20 | 10 gp |
| Thieves’ Tools | 1 | 30 gp |
| Torch | 1 | 1 cp |
| Tunic, banqueting | 0 (1) | 10+ gp |
| Tunic, woollen | 0 (1) | 3 sp |
| Twine, linen (per 100ft) | .5 | 8 cp |
| Vellum (per sheet) | — | 3 sp |
| Wagon, large | N/A | 250 gp |
| Wagon, small | N/A | 100 gp |
| Water, holy (per vial) | .5 | 25 gp |
| Whetstone | .5 | 2 cp |
| Wine, pint | 1 | 5 sp |

Containers: backpack 3 cu ft or 30 lb, 2 gp; barrel 6 cu ft, 2 gp; box 1 cu ft, 1 gp; chest 3 cu ft or 30 lb, 2 gp;
small pouch or purse ¼ cu ft or 2.5 lb, 2 sp; large pouch ½ cu ft or 5 lb, 4 sp; small sack 1 cu ft or 10 lb, 10 cp;
large sack 4 cu ft or 40 lb, 15 cp; satchel (spellbook and parchment) 1 gp; waterskin 3 pints, 1 gp.

| Mount | Encumbered at | Maximum load | Cost |
|---|---|---|---|
| Horse, cart (draft) | 400 lb | 800 lb | 15 gp |
| Horse, nag | 100 lb | 300 lb | 8 gp |
| Horse, palfrey (riding) | 300 lb | 350 lb | 40+ gp |
| Horse, rouncey (all-purpose) | 200 lb | 400 lb | 25 gp |
| Horse, war, heavy | 500 lb | 800 lb | 500+ gp |
| Horse, war, light | 300 lb | 500 lb | 200+ gp |
| Horse, war, medium | 400 lb | 700 lb | 350+ gp |
| Mule (the only one that goes underground) | 200 lb | 600 lb | 18 gp |
| Ox | 400 lb | 800 lb | 15 gp |
| Pony | 200 lb | 300 lb | 12 gp |

### 4.5 Weapons

**Table 1.4.2.3b: Melee weapons table1**

```
WEAPON  HANDS REQUIRED  DAMAGE VS M AND SMALLER  DAMAGE VS L+  WEIGHT (LB)  COST
Axe, battle  2, or 1 (STR 15+)  1d8  1d8  7  5 gp
Axe, hand  1  1d6  1d4  5  1 gp
Club  1  1d6  1d3  3  2 cp or found
Dagger  1  1d4  1d3  1  2 gp
Fist or kick  1  1d2  1d2  —  —
Flail, heavy  2, or 1 (STR 14+)  1d6+1  2d4  10  3 gp
Flail, light  1  1d4+1  1d4+1  4  6 gp
Halberd  2  1d10  2d6  18  9 gp
Javelin†  1  1d6  1d4  2  5 sp
Lance‡  1  2d4+1  3d6  15  6 gp
Mace, heavy  2, or 1 (STR 13+)  1d6+1  1d6  10  10 gp
Mace, light  1  1d4+1  1d4+1  5  4 gp
Morning star  2, or 1 (STR 16+)  2d4  1d6+1  12  5 gp
Pick, heavy  2, or 1 (STR 14+)  1d6+1  2d4  1  8 gp
Pick, light  1  1d4+1  1d4  4  5 gp
Pole arm†  2  1d6+1  1d10  8  6 gp
Spear  2 or 1  1d6  1d8  5  1 gp
Staff  2  1d6  1d6  5  Found
Sword, bastard/claymore  2, or 1 (STR 15+)  2d4  2d8  10  25 gp
Sword, broad  2, or 1 (STR 12+)  2d4  1d6+1  8  15 gp
Sword, long  1  1d8  1d12  7  15 gp
Sword, scimitar/cutlass  1  1d8  1d8  5  15 gp
Sword, short  1  1d6  1d8  3  8 gp
Sword, two-handed  2  1d10  3d6  25  30 gp
Torch§  1  1d4  1d4  1  1 cp
Trident†  2, or 1 (STR 14+)  1d6+1  3d4  5  4 gp
Warhammer, heavy  2, or 1 (STR 15+)  1d6+1  1d6  10  7 gp
Warhammer, light  1  1d4+1  1d4  5  1 gp
```

The heavy pick's weight of 1 lb is as printed.

| Weapon | Speed factor | Space required | Length | Damage type |
|---|---|---|---|---|
| Axe, battle | 7 | 4 ft | 4 ft | slashing |
| Axe, hand | 4 | 1 ft | 1.5 ft | slashing |
| Club | 4 | 3 ft | 3 ft | blunt |
| Dagger | 2 | 1 ft | 1 ft | piercing or slashing |
| Fist or kick | 1 | 0 | 0 | blunt |
| Flail, heavy | 7 | 6 ft | 4 ft | blunt |
| Flail, light | 6 | 4 ft | 2 ft | blunt |
| Halberd | 9 | 5 ft | 5 ft | piercing or slashing |
| Javelin | 8 | 1 ft | 5 ft | piercing |
| Lance | 8 | 1 ft | 10 ft | piercing |
| Mace, heavy | 7 | 4 ft | 2.5 ft | blunt |
| Mace, light | 6 | 2 ft | 2 ft | blunt |
| Morning star | 7 | 5 ft | 4 ft | blunt or piercing |
| Pick, heavy | 7 | 4 ft | 4 ft | blunt or piercing |
| Pick, light | 5 | 2 ft | 2 ft | blunt or piercing |
| Pole arm | 13 | 1 ft | 8 ft | blunt, piercing or slashing |
| Spear | 7 | 1 ft | 6 ft | piercing |
| Staff | 4 | 3 ft | 6 ft | blunt |
| Sword, bastard/claymore | 6 | 4 ft | 4.5 ft | slashing |
| Sword, broad | 5 | 4 ft | 3.5 ft | slashing |
| Sword, long | 5 | 3 ft | 3.5 ft | slashing |
| Sword, scimitar/cutlass | 5 | 2 ft | 3 ft | slashing |
| Sword, short | 3 | 1 ft | 2 ft | slashing |
| Sword, two-handed | 10 | 6 ft | 6 ft | slashing |
| Torch | 4 | 2 ft | 3 ft | blunt or fire |
| Trident | 6 | 1 ft | 5 ft | piercing |
| Warhammer, heavy | 7 | 5 ft | 4 ft | blunt |
| Warhammer, light | 6 | 2 ft | 2 ft | blunt |

- A one-or-two-handed weapon used one-handed below its Strength requirement takes the class non-proficiency penalty.
- Damage "vs M and smaller" covers tiny, small, medium; "vs L+" large and up.
- Spear, javelin, dismounted lance, pole arm, trident: double damage set against a charge that happens; they reach
  from the second rank.
- Lance: double damage from a charging heavy warhorse (GM reduces for lesser mounts).
- Torch burns 6 turns.
- Speed factor orders simultaneous attacks on tied initiative, lowest first.
- Space required: a figure takes 3 ft; wider weapons limit how many fight abreast (1.6.11).
- Prices include a scabbard or the like.

**Table 1.4.2.3d: Missile weapons**

```
WEAPON  HANDS  USE  DAMAGE TYPE  RANGE INCREMENT  RATE OF FIRE (PER ROUND)  DAMAGE VS S OR M  DAMAGE VS L+  WEIGHT (LB)  COST
Axe, hand  1  H  Slashing  10ft  1  1d6  1d4  5  1 gp
Bow, long  2  L  Piercing  70ft  2  1d6  1d6  12  60 gp
Bow, short  2  L  Piercing  50ft  2  1d6  1d6  8  15 gp
Club  1  H  Blunt  10ft  1  1d6  1d3  3  2 cp
Composite bow,
2  L  Piercing  60ft  2  1d6  1d6  8  100 gp
long
Composite bow,
2  L  Piercing  50ft  2  1d6  1d6  5  75 gp
short
Crossbow,
2  L  Piercing  80ft  1/2  1d6+1  1d6+1  12  20 gp
heavy‡
Crossbow, light  2  L  Piercing  60ft  1  1d4+1  1d4+1  4  12 gp
Dagger  1  H  Piercing  10ft  2  1d4  1d3  1  2 gp
Dart  1  H  Piercing  15ft  3  1d3  1d2  0.5  2 sp
Javelin  1  H  Piercing  20ft  1  1d6  1d4  2  5 sp
1d4+1  1d6+1
Sling  1  L  Blunt  35ft  1  0.5  5 sp
or 1d4  or 1d4
Spear  1  H  Piercing  15ft  1  1d6  1d8  5  1 gp
Warhammer,
1  H  Blunt  10ft  1  1d4+1  1d4  5  1 gp
light
```

- H = hurled (Strength damage bonus applies), L = launched (it does not).
- -2 to hit per range increment after the first; nothing beyond five increments (long bow 350 ft, short bow 250 ft).
- Heavy crossbow cannot be used mounted.

Ammunition: arrows 2 gp a dozen (4 lb); heavy bolts 4 gp a dozen (4 lb); light bolts 2 gp a dozen (2 lb); sling
bullets 1 gp a dozen (4 lb); sling stones found (2 lb a dozen).

Grenade-like missiles (1.4.2.3f): acid, holy water, oil. Range increment 10 ft. A miss scatters by d8 direction and
hits whoever is in that adjacent space, else splashes. A flask fails to break 25% of the time unless a round was
spent preparing it (then it must be thrown or it leaks); oil can be lit while preparing, otherwise it needs a hit
with a lit torch (AC 10). Acid: 2d4, splash 1 within 5 ft. Holy water on undead: 2d4, splash 2. Burning oil: 2d6,
then 1d6 next round, splash 1d3.

### 4.6 Armour

**Table 1.4.2.g: Armour**

```
ARMOUR TYPE±  WEIGHT (IN POUNDS)  MOVEMENT CAP  ARMOUR CLASS  COST
Banded  35  90ft  4 [16]  90 gp
Chain mail  30  90ft  5 [15]  75 gp
Elfin mail  15  120ft  5 [15]  Not sold*
Leather  15  120ft  8 [12]  5 gp
Helmet  n/a  n/a  n/a  Free
Padded  10  90ft  8 [12]  4 gp
Plate mail  45  60ft  3 [17]  400 gp
Ring mail  35  90ft  7 [13]  30 gp
Scale or lamellar  40  60ft  6 [14]  45 gp
Shield, large  10  —  -1 [+1]**  15 gp
Shield, medium  8  —  -1 [+1]**  12 gp
Shield, small  5  —  -1 [+1]**  10 gp
Splint  40  60ft  4 [16]  80 gp
Studded leather  20  90ft  7 [13]  15 gp
```

- A shield improves AC by 1, only against attackers in front or on the shield side that the bearer knows of. Small
  shield: against one attack a round; medium: two; large: three. The bearer chooses before the attack roll.
- A helmet comes free with any armour.
- Movement cap is absolute, encumbered or not. Magical armour raises the cap by 30 ft (to 120 ft at most).
- Druids: wooden shields with no metal fittings, treated as small shields.
- Magic armour and magic shield bonuses both apply (+1 plate and +1 shield = AC 0).
- Descending AC is OSRIC's default. Ascending AC = 20 - descending AC; with the ascending formula, add the class's
  base to-hit bonus to the d20 and a natural 20 counts +5.

Base to-hit bonus by class level (for the ascending formula; the per-class to-hit tables already contain it):

```
Level        1   2   3   4   5   6   7   8   9  10  11  12  13  14  15  16  17  18  19  20
Assassin    -1  -1  -1  -1  +1  +1  +1  +1  +4  +4  +4  +4  +6  +6  +6   -   -   -   -   -
Cleric      +0  +0  +0  +2  +2  +2  +4  +4  +4  +6  +6  +6  +8  +8  +8 +10 +10 +10 +11 +11
Druid       +0  +0  +0  +2  +2  +2  +4  +4  +4  +6  +6  +6  +8  +8   -   -   -   -   -   -
Fighter     +0  +1  +2  +3  +4  +5  +6  +7  +8  +9 +10 +11 +12 +13 +14 +15 +16 +17 +18 +19
Illusionist -1  -1  -1  -1  -1  +1  +1  +1  +1  +1  +3  +3  +3  +3  +3  +5  +5  +5  +5  +5
Magic-user  -1  -1  -1  -1  -1  +1  +1  +1  +1  +1  +3  +3  +3  +3  +3  +5  +5  +5  +5  +5
Monk        +0  +0  +0  +2  +2  +2  +4  +4  +4  +6  +6  +6  +8  +8  +8 +10 +10   -   -   -
Paladin, ranger: as fighter
Thief       -1  -1  -1  -1  +1  +1  +1  +1  +4  +4  +4  +4  +6  +6  +6  +6  +8  +8  +8  +8
```

Monsters by hit dice: below 1-1: -1; 1-1: +0; 1: +1; 1+: +2; 2 to 3+: +4; 4 to 5+: +5; 6 to 7+: +7; 8 to 9+: +8;
10 to 11+: +10; 12 to 13+: +11; 14 to 15+: +12; 16 and up: +13.

## 5. Time, movement, light, experience (1.5)

### 5.1 Time
Segment = 6 seconds. Round = 1 minute = 10 segments. Turn = 10 minutes = 10 rounds.

### 5.2 Movement (1.5.3)
The movement rate (base from ancestry: 120 ft, or 90 ft for dwarfs, gnomes, halflings) is feet per round in combat
and feet per turn when exploring.

| Mode | Speed | Notes |
|---|---|---|
| Cautious (exploring) | rate per turn | allows mapping |
| Fast (following a map) | rate × 5 per turn | no mapping; underground only through explored areas |
| Combat | rate per round | one tenth of it per segment |
| Hiking, level terrain | rate × 0.2 miles a day (120 → 24) | use the encumbered rate |
| Hiking, rugged | rate × 0.15 miles a day | |
| Hiking, very rugged | rate × 0.10 miles a day | |
| Forced march | up to double | see below |

Mounted parties use the mount's rate. Outdoors the GM may triple combat movement and missile ranges (not spell
areas).

Forced march: the percentage added to speed is the chance of exhaustion (one check for the group). Exhausted
travellers rest a full day or suffer: mounts 10% chance to die unless led unladen; characters and monsters lose a
level or hit die until rested (death at 0).

Pursuit underground: run it round by round; pursuers within 10 ft at a round's end fight. After 5 rounds with no
gain, 50% they give up. Out of perception, they continue 5 rounds and give up if they do not regain sight.

Pursuit outdoors, per hour: base 80% to escape. Slowest creature is among the pursuers +10%, among the pursued
-10%. Plains, desert, water -50%; rough, hills, marsh +10%; forest, mountain +30%. Fleeing group under 6 +10%,
12–50 -20%, over 50 -50%. Pursuers under 12 -20%; pursuers have a flyer -20%. Daylight -30%, twilight -10%,
night +25%.

### 5.3 Encumbrance and movement (1.5.3.3)

| Weight carried | Movement | Surprise |
|---|---|---|
| Within allowance | full | +1 (only in armour lighter than chain) |
| 1–40 lb over | three quarters | normal bonuses apply |
| 41–80 lb over | half | no bonuses (penalties still apply) |
| 81–120 lb over | quarter | no bonuses; -1 extra |
| 121+ lb over | cannot move | |

Armour's movement cap applies on top (section 4.6).

### 5.4 Light and vision (1.5.4)
- Bullseye lantern: 80 ft beam 10 ft wide; a pint of oil lasts 4 hours; can be shuttered.
- Hooded lantern: 30 ft radius; a pint lasts 4 hours; can be shuttered.
- Torch: 40 ft; 6 turns. Candle: 20 ft; 30 minutes.
- Magic weapons glow when drawn: dagger 10 ft, long sword 20 ft.
- A light is seen from far beyond its radius; the GM adjusts surprise.
- Infravision: 60 ft unless stated; does not work within any light; no colours, poor for searching.

### 5.5 Falling (1.5.5)
Under 10 ft none; 10 ft 1d6; 20 ft 3d6; 30 ft 6d6; 40 ft 10d6; 50 ft 15d6; over 50 ft 20d6. Optional save for half.

### 5.6 Experience and levels (1.5.6)
- 1 XP per gp of monetary treasure (coin, gems, jewellery) won adventuring and brought back to a settlement. No XP
  for income such as taxes.
- Magic items sold count as money; kept, they give a tenth of base value (half for potions).
- XP for monsters defeated (killed, captured or overcome): values are in the GM Guide.
- The GM may award XP for mission goals.
- Gaining a level needs training: 1d3 weeks and 1,500 gp × current level.

## 6. Combat (1.6)

The game implements this chapter; `gcc/RULES-1e-combat.md` is an older DMG-based note and is superseded by this
section where they differ.

### 6.1 Order of events (1.6.1)
1. Surprise (d6 each side) and encounter distance.
2. Declare spells and actions.
3. Initiative (d6 each side; the number is the segment that side acts in, low is better).
4. The side with initiative acts; results apply at once, except spells, which land when their casting time ends.
5. The other side acts.
6. Next round from step 2.

Encounter distance: (1d4+4) × 10 ft indoors (yards outdoors); if either side is surprised, 1d3 × 10.

### 6.2 Surprise (1.6.1.1)
- Checked once, at the start. A side already alerted does not roll.
- Each side rolls d6: 1 = surprised one segment, 2 = two segments, otherwise not surprised. Against a foe that
  surprises on 3+ (or more), a roll in that range means that many segments.
- The Dexterity surprise modifier removes (or adds) surprise segments for that character only; it cannot create
  surprise on the other side.
- An unsurprised side acts in each segment the other is still surprised. A full round's action fits in one
  surprise segment if it could be done in six seconds (attack, charge, close, flee, set weapon, start a spell; a
  one-segment spell completes); movement is one tenth of the round's.

### 6.3 Declaring actions (1.6.1.2)
Before initiative each player declares: move, a combat action, a named spell, or another action; contingencies are
allowed. Once initiative is rolled the plan cannot change unless it has become impossible; then the GM allows the
closest action. A declared spell cannot be swapped.

### 6.4 Initiative (1.6.1.3)
- Each side's d6 is the earliest segment it may act. A side may delay, but must act by segment 6 or lose the action.
  Segments 7–10 are for after-effects (spells completing, second attacks).
- Dexterity does not change melee initiative. With a missile weapon in hand and an attack declared, the Dexterity
  missile adjustment moves that character's segment.
- Fighters, paladins, rangers with attack combinations strike in segments 1 and 10 (3.4) if they declared an attack.
- Ties are simultaneous: all attacks land, even from combatants killed in that segment. Exception: against a foe
  using a weapon, the lower speed factor lands first, and a kill stops the slower blow. Not used against
  weaponless attackers.
- Movement runs from segment 1 at one tenth of the rate per segment when timing matters.
- A spell begins in the caster's initiative segment, which counts as the first segment of its casting time (start
  in 4, three segments: lands in 6). Unfinished casting carries into the next round.

### 6.5 Combat actions (1.6.2)
Melee reach is 10 ft for any weapon.
- **Charge (1.6.2.1).** Double movement, ending within 10 ft; +2 to hit. A defender with a longer weapon strikes
  first (unless surprised or already acted) and the charger has no Dexterity bonus against that blow (those with no
  bonus are 1 worse). Once per turn. Not at maximum encumbrance. A lance from a trained mount doubles weapon damage
  (not bonuses). The attack is melee, hurled or unarmed.
- **Close (1.6.2.2).** Up to full movement to within 10 ft. No attack that round except a hurled weapon, and the
  foe closed with cannot attack the closer that round either.
- **Flee (1.6.2.3).** Leaving melee gives each opponent in reach an immediate attack at +4, even if it has already
  attacked. None from foes who cannot reach (second rank). The fleer may parry.
- **Hold initiative (1.6.2.4).** Delay the declared action (not change it) to no later than segment 6.
- **Melee attack (1.6.2.5).** d20 plus modifiers against the class table. Strength adds to hit and damage. No
  attacking through an ally's space without a reach weapon, nor past an enemy to another.
- **Missile attack (1.6.2.6).** Dexterity adds to hit. Into a melee the target is random among all in it. Over an
  ally only if the ally is a size smaller. No movement that round unless the weapon is hurled.
- **Move (1.6.2.7).** Full movement in the side's segment.
- **Negotiate (1.6.2.8).** d100 plus the Charisma reaction modifier: 01–05 very hostile, attacks; 06–25 hostile,
  probably attacks unless outmatched; 26–45 unfavourable, probably attacks, 55% biased against; 46–55 neutral,
  attacks only if sure to win; 56–75 favourable, hears an offer, 55% biased in favour; 76–95 friendly, helps if
  profitable; 96–00 very friendly.
- **Parry (1.6.2.9).** No attack; subtract own Strength and specialisation to-hit bonuses from attacks against the
  parrier. Needs a weapon in hand.
- **Set against a charge (1.6.2.10).** Spear, javelin, dismounted lance, pole arm, trident. Set in segment 1;
  attacks only if charged, strikes first, double damage.
- **Spells (1.6.2.11).** May be cast within melee range. Damage taken after declaring and before the spell lands
  loses it (gone from memory), even before casting has begun. No Dexterity AC bonus while casting. No movement in a
  round casting begins or continues.

### 6.6 Modifiers (1.6.3)
- Concealment (vision only): quarter -1, half -2, three quarters -3, total -4. Does not stack with invisibility.
- Cover: 25% -2, 50% -4, 75% -7, 90% -10. With 25% or more, +2 on Dexterity-related saves.
- Rear attack: +2, no shield, no Dexterity bonus.
- Two weapons: off hand must be a dagger or hand axe; -2 primary, -4 off hand, each adjusted by the Dexterity
  missile modifier but never above +0. The off-hand weapon does not parry.
- No helmet: 1 attack in 6 goes to the head at AC 10.
- Invisible: -4 if the location is known, else cannot be attacked; +4 on saves. Paralysed or held: automatic hit,
  at least maximum damage; killed or bound outright if no ally is in reach to protect. Prone or stunned: +4, no
  shield or Dexterity. Staggered: +2.

### 6.7 Item saving throws (1.6.4)
Only when the owner fails a save. Magic items +2 (a +2 item +3, a +3 item +4, and so on). Falls: one save per 10 ft
unless the landing is soft.

**Table 1.6.4a: Item saving throws**

```
ITEM IS MOST LIKE  ACID/CORROSION  COLD (MAGICAL)  CRUSHING BLOW  DISINTEGRATE  FALL (EACH 10FT)  FIRE (MAGICAL)  FIRE (NORMAL)  LIGHTNING
Crystal/Glass  5  5  19  20  10  5  3  15
Leather  10  3  4  20  1  6  4  13
Metal  7  1  6  20  1  2  1  11
Paper  16  2  11  20  1  20  18  20
Pottery or Bone  10  3  17  20  5  6  3  5
Rope or cloth  12  1  10  20  1  15  10  14
Stone or gem  3  1  17  18  1  2  1  14
Wood  10  1  10  20  2  7  5  10
```

### 6.8 Turning undead (1.6.5)
One d20 roll. 180° arc to 100 ft; the creature must perceive the holy symbol directly. One attempt a day against a
given group in the area. Counts as a zero-time spell; no attack or spell that round.

**Table 1.6.5a: Turning the undead**

```
TYPE  EXAMPLE  CLERIC LEVEL 1  2  3  4  5  6  7  8  9-13  14-18  19+
Type 1  Skeleton  10  7  4  T  T  D  D  D*  D*  D*  D*
Type 2  Zombie  13  10  7  T  T  D  D  D  D*  D*  D*
Type 3  Ghoul  16  13  10  4  T  T  D  D  D  D*  D*
Type 4  Shadow  19  16  13  7  4  T  T  D  D  D  D*
Type 5  Wight  20  19  16  10  7  4  T  T  D  D  D
Type 6  Ghast  —  20  19  13  10  7  4  T  T  D  D
Type 7  Wraith  —  —  20  16  13  10  7  4  T  T  D
Type 8  Mummy  —  —  —  19  16  13  10  7  4  T  D
Type 9  Spectre  —  —  —  20  19  16  13  10  7  T  T
Type 10  Vampire  —  —  —  —  20  19  16  13  10  7  4
Type 11  Ghost  —  —  —  —  —  20  19  16  13  10  7
Type 12  Lich  —  —  —  —  —  —  20  19  16  13  10
Type 13  Fiend  —  —  —  —  —  —  —  20  19  16  13
```

- Number: roll it or higher to turn 2d6 of that type (1d2 fiends or paladins) for 3d4 rounds.
- T: turned automatically. D: 2d6 destroyed (good or neutral cleric). D*: 1d6+6 destroyed.
- Evil clerics: affected undead do not attack; d100 61–00 they are controlled, up to the cleric's henchman limit.
- Turned creatures move away as fast as they can and fight only something blocking the way out; attacking them
  ends the turning. A turned creature cannot be turned again until it recovers.
- Fiends over 10 hit dice or 65% magic resistance are immune.
- Evil clerics against paladins: level 1–2 Type 8, 3–4 Type 9, 5–6 Type 10, 7–8 Type 11, 9–10 Type 12, 11+ Type 13;
  never destroyed.
- No XP for undead destroyed by turning.

### 6.9 Damage, death and healing (1.6.6)
- At 0 hp: unconscious and losing 1 hp a round; dead at -10. Any further damage to an unconscious creature kills.
  Aid stops the bleeding that round.
- Brought back above 0: coma for 1–6 turns, then a week of rest before strenuous activity. At -6 or below, scars.
- Raising by an NPC priest costs at least 1,000 gp. Elves and half-orcs cannot be raised.
- **Natural healing.** 1 hp per day of uninterrupted rest. A Constitution penalty delays the start by that many
  days. A Constitution bonus is added to the second week's recovery. Four weeks restores anyone fully.
- **Subdual.** By choice, damage is half real and half subdual; subdual heals 1 hp an hour; a creature dropped by
  subdual alone is not dying. Humanoids and special creatures (dragons) only. Not with unarmed attacks.
- **Temporary damage** (unarmed combat): heals 1 hp a round; non-living monsters are immune.
- Damage types: blunt, piercing, slashing, temporary; cold, corrosive, electrical, fire, magical, poison. Immunity
  to non-magical weapons does not stop the second group (a torch's fire still burns).

### 6.10 Level drain (1.6.7)
Lose one level, to the start of the new level. Multi- or dual-class: the highest level (random if tied). Below
level 1 the character dies.

### 6.11 Morale (1.6.8)
- Monsters: 50% + 5% per hit die; d100 at or under passes. Trolls, most undead and mindless creatures never check.
- Checked when the fight is going badly; at most twice a battle, and passing twice means fighting to the death.
- Player characters never check; hirelings, henchmen and men-at-arms do, with the leader's Charisma loyalty.
- Fail by 25 or less: retreat. Fail by 51 or more: surrender. A cornered creature surrenders. One that has seen
  surrendered foes killed never surrenders.
- Modifiers to the roll (cumulative): per friend killed, surrendered or fled +5; own side at 25% casualties +5;
  outnumbered +10; own side at 50% casualties +15; outnumbered 2:1 +20; leader down +25; per foe killed,
  surrendered or fled -5; inflicted 25% casualties -5; superior numbers -10; inflicted 50% casualties -15.

### 6.12 Poison, disease, insanity (1.6.9)
- Poison: save vs poison (+2 for weak venom to -4 for deadly) or die, incapacitated at once; slow poison or
  neutralise poison can still help. Some poisons deal damage, save for half. Venom loses potency within hours;
  handling risks a save; paladins and the like will not use it.
- Plague: save vs poison (+4 thereafter if passed); infection from open wounds in filth works the same with onset
  in hours.
- Insanity (d6): 1 ability decline (lose 1d6 each of Int, Wis, Cha), 2 amnesia (50% to lose a spell that round;
  each morning 50% to forget a proficiency), 3 divergent personality (25% to switch each morning or under stress),
  4 disinterest (25% to do nothing in a fight until attacked), 5 pathological liar, 6 phobia.

### 6.13 Conditions (1.6.10)
- Blinded: -4 to hit, -4 on saves, AC 4 worse.
- Confused: acts at random as the druid confusion spell.
- Deafened: no rules effect beyond not hearing.
- Engaged in melee: anyone within 10 ft of an enemy. Moving into that range ends movement (closed into combat);
  moving out of it draws an attack from any enemy able to make one.
- Ethereal: cannot affect or be affected by the material plane.
- Grappling: cannot fend off, cannot cast, attacks only with dagger-length or natural weapons.
- Invisible: see 6.6; cannot be attacked from behind or flank by those who cannot see it; many strong monsters
  sense the location.
- Held, magically asleep or unconscious: helpless. An attacker with a hand weapon and no other enemy in melee
  range kills automatically. With another enemy in range: always hits, may take maximum damage; attacks are doubled
  if every target is helpless.
- Normal sleep: attacked at +4 with no Dexterity or shield; the attacker then rolls an assassination chance
  (50% + 5% per own level or hit die - 5% per two of the target's); failure still does damage.
- Overborne: cannot rise or recover from staggered while the attacker keeps it up.
- Prone: cannot attack; attacked at +4; rises as an action.
- Staggered: attacked at +2. Stunned: no actions, no shield or Dexterity, attacked at +4.

### 6.14 Spacing (1.6.11)
- Basic: each small or medium figure takes a 5 ft square; weapon space is ignored; any weapon attacks into an
  adjacent square (and across an empty one, since reach is 10 ft). Reach weapons attack through an ally's square,
  never through an enemy's.
- Tiny creatures share squares; at most 8 attack one small target, 10 a medium, 12 a large.
- Large needs 10 × 10 ft to fight, huge 15 × 15, gigantic 20 × 20.
- Battle line (1.6.11.2): a small or medium figure needs 3 ft side to side, or its weapon's space required if
  more. Three spears (3 ft) fit a 10 ft corridor; three battle axes (4 ft) do not. A 5 ft corridor is single file.
  The game's ruling (Dec 2026) holds monsters to the same rule.
- A second rank screened by its front rank can withdraw without drawing fleeing attacks.

### 6.15 Unarmed combat (1.6.12)
Not built in the game. Outline only; the tables (1.6.12a–c) are in the book.
- Brawling: an ordinary attack for 1d2; everyone is proficient.
- Grappling (both hands free) and overbearing (hands may be full): the attacker declares which; an armed defender,
  and armed allies adjacent or with long weapons behind, each get a free to-hit roll to fend it off (no damage);
  if not fended off, an unarmed to-hit roll by armour worn with movement-rate modifiers, a natural 1 always
  failing; then d6 on the overbearing table or d8 on the grappling table.
- Damage is mostly temporary. Non-living creatures are immune to it. Many-legged creatures cannot be grappled or
  overborne.

## 7. Exploring (1.7)

### 7.1 Dungeon turn (1.7.1.1)
1. Wandering monster check: standard is once every third turn, 1 in 6.
2. Actions.
3. Encounter, if any: surprise, distance, reaction, then combat.
4. Book-keeping: time, light, spell durations.

| Action | Time | Chance |
|---|---|---|
| Move, cautious | rate per turn | mapping possible |
| Move, known ground | rate × 5 per turn | no mapping |
| Flee | rate × 10 per turn | no mapping; double rest after |
| Listen | 1 round | 10% (15% elf, gnome, halfling, half-orc; thieves and assassins by skill); helmet off, party silent; three tries, then rest a turn |
| Force a stuck door | 1 round a try | Strength minor test (2 in 6 standard); retries free but noisy; one failure and those inside cannot be surprised |
| Pick a lock | 1 round to 1 turn, usually 1–4 rounds | thief skill |
| Chop down a door | a turn or more | wandering check for the noise; no surprise |
| Glance into a room | 1 segment, light needed | sees the obvious; elf or half-elf 1 in 6 to notice a secret door |
| Quick check of a room | 1 turn per 20 × 20 ft | finds open pits; 2 in 6 each for closed pits and trapdoors; chance for secret doors |
| Search for secret doors | 1 turn per 10 × 10 ft (1.7.1.8.1 says a round) | 1 in 6 (2 in 6 elf, half-elf) |
| Find a found door's catch | 1 turn | same chance again |
| Search for traps | 1–4 rounds, one object or 5 × 5 ft | thief skill, or stone-kenning for stonework |
| Rest | 1 turn in 6, 1 turn after each fight, 2 after a pursuit | skipping it fatigues the party (GM's penalties) |

- Monsters open doors freely; a spiked door slips about 20–30% of the time.
- Three abreast in a 10 ft corridor, fewer with wide weapons. The second rank fights only with long weapons or
  over a shorter ally.
- A map is an object in the game: it needs light, materials and cautious speed, and can be lost.
- No skill system: ordinary tasks succeed; for the unusual the GM sets a chance, by analogy with Strength tests,
  system shock, spell learning or saving throws.

### 7.2 Wilderness day (1.7.2.1)
Weather and direction; secret check for getting lost; wandering monster check; move and act; encounter; camp;
second wandering monster check.

## 8. Spell rules (1.8.1)
Spell descriptions are not summarised here; the game's spell data is in `engine/src/spells.js`.

- Only memorised spells can be cast; a slot holds a spell of exactly its own level; casting empties the slot; a
  spell may be dropped unused.
- **Memorising.** At least four hours of uninterrupted rest in a quiet place, then 15 minutes per spell level
  (one 3rd, two 2nd, four 1st = 165 minutes).
- A clear straight line from origin to target is needed unless the spell says otherwise.
- The same spell does not stack on one target unless its duration is instantaneous. A second casting to extend
  duration is a fresh casting with its own save.
- **Interruption.** Losing any hit points, being unable to perform a component (grappled, silenced), moving or being
  moved 5 ft or more: the spell is forgotten with no effect.
- Casting time counts the segment casting begins in; "fast" means one segment.
- Range: "caster" moves with the caster; "nil" stays where it was cast; "touch" needs a to-hit roll against an
  unwilling target, may be retried in later rounds, and the slot is spent either way.
- Duration: permanent effects can be dispelled; instantaneous ones cannot be undone by dispel magic. "Per level"
  means the caster's level in that class.
- Concentration: no other spell, and unless stated no moving, fighting or turning; broken by death, unconsciousness,
  stun, charm (and heavy damage if the GM rules so).
- Schools (labels only, no rules): abjuration, conjuration/summoning, divination, enchantment, evocation, illusion,
  necromancy, transmutation.
- Same-named spells differ between classes; use the class's own version.
- Starting books, learning and copying: sections 3.5 and 3.6.

## 9. Open questions against the game

Readings that still need a ruling, and places the game differs from the text above:

- Druid shields: OSRIC says wooden shields only, treated as small shields. The game lets druids take any shield
  because wooden is not modelled.
- Monk "pole arm": the game allows the pole arm but not the halberd.
- Cleric and druid "hammer": the game counts both warhammers.
- Monk and ranger start with two hit dice; the game's hit point roll has not been checked for it.
- Class weapon and armour limits are enforced in character creation only, not in shops or when wielding.
- Henchman magic-user books still follow the 5 Dec ruling, not OSRIC's two rolled, two chosen.
- Copying spells from scrolls and books (ink at 100 gp a level, an hour a level, the roll to understand) is not built.
- Training cost and time to gain a level (1,500 gp × level, 1d3 weeks): compare with the game's training.
- Natural healing in the game: compare with 1 hp a day and the four-week rule.
- Resting one turn in six and after fights is not enforced.

Rulings made since (also in the game):
- Spells and blows in the same segment (GM ruling, 14 Dec 2026): damage taken before the segment a spell goes off
  loses it; damage taken in that very segment does not. The spell and the blow both resolve, even if the caster, the
  attacker or both are killed in that segment. Tests: `damage_in_the_spells_own_segment_does_not_spoil_it`,
  `a_foe_slain_by_a_spell_in_its_segment_still_strikes`, `a_charger_slain_as_it_arrives_still_strikes`.
- Timed movement (1.6.1.3, Dec 2026): charges run a tenth of the doubled move a segment from segment 1 and strike in the
  segment they reach striking range (or the side's own segment, if later); a figure still closing stands where it has
  got to when anything else lands. Other movement stays immediate unless timing matters.
- Henchmen have the same fighter extras as the player character; a henchman's later combination strikes go, without a
  prompt, at the foe he last struck.
- Heroic assault for henchmen (GM ruling, 14 Dec 2026): a henchman the game runs takes it when it is plainly better (two
  or more eligible foes in reach, or one, alone in reach, when his side acts after segment 1). A henchman the player
  commands makes one only when it is declared for him before initiative; with no eligible foe in reach then, he attacks
  as usual. A foe is eligible by the most hit points its hit dice allow (under 8), not its rolled or remaining hit
  points. Taken, the heroic assault replaces all his other attacks that round, the melee attack combination included.
  Tests: `henchman_makes_a_heroic_assault`, `a_commanded_henchman_heroic_assault_only_when_ordered`,
  `heroic_assault_replaces_the_attack_combination`.
- Interception (GM ruling, 14 Dec 2026): moving into the reach of an enemy other than the one charged ends a charge
  there (1.6.10), and the charger may attack that enemy under the normal charge rules — weapon length, a weapon set
  against the charge, the charge's +2 and its once-a-turn limit. The interceptor is the defender; he gets no extra blow
  for having stepped in. Tests: `a_charger_running_into_a_henchman_is_stopped`,
  `an_interceptor_with_a_set_spear_meets_the_charge`.
- Two figures charging each other meet in the segment the gap closes (`opposing_charges_meet_in_the_segment_they_close`).
- Leaders and morale (1.6.8; GM ruling, 14 Dec 2026): a monster leader may command several groups. Leader-down checks —
  a monster leader killed, fled, surrendered or helpless, or the player character fallen for the company — count against
  the two-check limit for monsters and the party's followers alike. Triggers that come at once (a leader and others
  falling to one blow or blast) make one check with every modifier that applies. A group that passed its second check
  makes no further checks that battle. Tests: `a_fallen_leader_shakes_every_band_he_leads`,
  `leader_and_losses_at_once_make_one_check`, `the_company_leader_check_counts_in_the_two`.
- Flight (GM ruling, 14 Dec 2026): a flight runs a tenth of the move a segment from segment 1 whenever timing matters —
  monsters and the game's own followers, the player character, and a henchman the player commands falling back. The
  player picks the destination once (a click on the ground, or the Flee button for the game's choice); the parting
  blows of foes in reach land first, then the run is worked out segment by segment with no further prompts. Whether a
  runner got away is judged at the end of the round. Tests: `a_fleeing_foe_is_where_its_run_has_got_to`,
  `your_flight_is_timed_after_the_parting_blows`, `a_commanded_henchman_falls_back_in_time`.
- The two hands: the main hand holds the wielded weapon; the off hand holds a shield or a lit torch or lantern; a
  two-handed weapon takes both. A shield not on the arm hangs on the back and gives no armour class.
- Nothing is carried loose: gear is worn, slung, on the belt or in a container.
- Coins and treasure need a pouch, sack or pack with room (ten coins to the pound against the container's weight
  limit). Coins fill pouches first, then sacks, then the pack.
- A weapon set against a charge stays set for the round.
- Experience tables are OSRIC 3.0's (`adnd-class-data.js`).
- Traps (GMG 2.7.2 gives none of their effects; `adnd-traps.js`): trap level by dungeon level (1–2 nuisance, 3–5
  hazardous, 6–9 dangerous, 10+ fatal). Every trap allows a saving throw, fatal ones too: a fatal falling block kills
  only on a failed save vs petrification. Pits, trap doors, chutes, collapsing stairs and bridges: save vs
  petrification to avoid, else a 10 ft fall (1d6); spiked +1d6; poisoned save vs poison or die; a locking lid is
  forced by Strength (d20 ≤ Str, a turn a try). Ceiling block, falling door, rolling ball: 2d6, save vs petrification
  for half (4d6 when dangerous). Blocks and portcullises that cut off the way: forced by Strength. Flame jets,
  flammable gas (only with a flame), burning oil: 2d6, save vs breath for half. Lightning bolt 4d6, save vs spells for
  half. Acid spray 2d6, save vs breath for half. Bolts, spears, blades, logs, pile-driver, caltrops, wires attack as a
  1-HD monster (1d6, 2d6, 1d8, 2d6, 3d6, 1d4, 1d6); neck-high blade or wire double; poisoned ones save vs poison.
  Gases save vs poison or lose 1d6 turns (sleep, fear, blinding, slowing; fog has no save). Elevator rooms, chutes
  and teleporters move the character; flooding puts out a torch.
- Finding traps (PG 1.7.1): a turn's search gives each character 2 in 6 for a pit or trap door; thieves and
  assassins (assassin level − 2) roll Traps; dwarfs and gnomes find stonework traps on 50%. Found traps are stepped
  around. Item saving throws (Table 1.6.4a) follow a failed save, or a fall (one per 10 ft).
