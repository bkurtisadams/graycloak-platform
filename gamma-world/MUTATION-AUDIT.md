# Gamma World 1e mutation audit, v0.6.32

Every mutation in the catalog, what the game does with it, how far that reaches play, and what it rests on. The tables
are generated from `packages/gamma-world-rules/mutation-rules.js`, the same definitions the game reads, so this file and
the code cannot disagree. (D) marks a defect.

**Sources.** The referee supplied the printed mutation tables and descriptions (pp. 9-16) on 28 Nov 2026. Every coded
mutation and all five roll tables below were checked against that text for this version. "RAW" means the game does what
the text says. "Ruling" means the text leaves something open and the entry says how it was settled and by whom.

## Counts

| Level | Meaning | Mutations |
|---|---|---|
| In play | Every coded effect reaches play | 20 |
| Partly in play | Some effects reach play; the Missing column lists the rest | 14 |
| Creation check only | Only checked when a character is made | 1 |
| Abstracted | The playable form already assumes it | 3 |
| Reference only | Listed and rollable, no mechanical effect | 102 |
| Total | | 140 |

## Tables

All five roll tables match the print: human and animal physical, human and animal mental, plant; the reroll and
free-choice bands (physical 91-94 and 95-100, mental 96-99 and 100, plant 98-99 and 100); and every (D) flag.

One slip in the book itself: Density Control (others) refers to Density Control as "#30 under PHYSICAL MUTATIONS". It is #4.

## What the check found

Agreeing with the earlier comparison: Double Physical Pain, No Sensory Nerve Endings' +2, Heightened Precision,
Heightened Strength, Sonic Attack hitting companions with one shared roll, Heightened Intelligence, Mental Defense
Shield, Total Carapace. Also RAW as coded: Heightened Constitution, Heightened Dexterity, Hemophilia, Regeneration's
rate, Radiated Eyes' intensity and range, Mental Blast, Total Healing's limits, Temperature Sensitivity, plant
Electrical Generation's recharge.

Found by this check and not in the earlier comparison:

1. **Heightened Touch does nothing in the game.** The book says it gives a better chance to figure out ancient devices and points to ARTIFACT USE AND OPERATION for the amount. That section is needed.
2. **Electrical Generation is not an attack in the book.** It does 3d6 each melee turn "to those touching the mutant", with no roll. The ruling in force (roll to establish contact) stands, but by the text a creature that bites or claws the mutant is touching it. Settled 1 Dec 2026 with 2e ("those touched by" the user): attackers that strike the mutant do not take the shock; only plants with the mutation shock whatever touches them.
3. **Heat Generation's attack roll has support in the text.** The plant version speaks of a "to-hit" die roll for heat beams, so keeping the roll is consistent with the book, not only a ruling.
4. **Mental Defenselessness.** The book only sets Mental Strength to 3. The game also stops it ever improving through mental combat; that is game policy, not RAW.
5. **Vision Defect's -4 is on any roll to hit in combat.** The game applied it to weapons only. Corrected.
6. **No Sensory Nerve Endings and Regeneration.** The defect says the mutant cannot know "when to regenerate lost hit points". What that does to a mutant with both needs a ruling.
7. **Economic genius.** "Triple profit on anything he or she tries to sell" cannot simply be coded: the trading post buys back at half price, so tripling it pays more than the purchase price and makes endless money. Needs a ruling.
8. **Dual Brain's extra mutations** are "up to 3 additional mental mutations": the number and how they are chosen is the referee's.

## Corrected in v0.6.32

- **Heat Generation, Radiated Eyes, Sonic Attack Ability, Mental Blast:** these entries still said companions and creatures never use them. They have used them since v0.6.30, so the gap is removed and the four are now counted as in play. Electrical Generation keeps its gaps: nobody but the survivor uses it.

## Corrected in v0.6.29 from the printed text

- **Molecular Understanding:** one extra die on any damage inflicted in combat (weapons, natural attacks, the laser, Mental Blast, physical powers).
- **Genius Capability:** military genius gets +4 to hit with any weapon and one extra damage die; economic genius gets +3 Charisma (max 18). Scientific was already there.
- **Dual Brain and Heightened Brain Talent:** two saving throws against a mental attack, never four. Read as: the attack must succeed on two rolls.
- **Dual Brain:** Mental Strength gained in mental combat comes at half the normal rate.
- **Vision Defect:** -4 on natural attacks and directed powers as well as weapons.
- **Photosynthetic Skin:** a day of rest heals four times as fast (a day of rest is taken as basking).

## Referee rulings in force

Proposed in the first comparison and passed on by the referee, 28 Nov 2026:
- Heat Generation keeps its attack roll; Radiated Eyes keeps one provisionally.
- Electrical Generation needs an attack roll to establish contact and none once contact exists.
- Cover applies to directed physical mutation attacks.
- Double Physical Pain and Multiple Damage stack multiplicatively.
- Multiple Damage doubles (the book allows double or triple).
- The two-round poison antidote deadline stays as a house rule (the book says "quickly").
- No hit-location system is invented for Partial Carapace.
- Total Healing's week is a rolling seven days.

Game policies recorded with their entries: two saving throws means two attack rolls; a day of rest counts as basking;
Mental Blast has no effect on robots; Mental Defenselessness never improves; a played plant is treated as intelligent
and chooses when to discharge.

## Still open

| Item | Needed |
|---|---|
| Heightened Touch | The ARTIFACT USE AND OPERATION text |
| Electrical Generation | Ruling: what counts as existing contact (whether striking creatures take the shock was settled 1 Dec 2026: they don't) |
| Economic genius: triple profit | Ruling on what it means at the trading post |
| Dual Brain: extra mental mutations | Ruling: how many, how chosen, and whether existing characters get them |
| No Sensory Nerve Endings with Regeneration | Ruling |
| Plant Sonic Attack: own kind unharmed | A record of a plant's kind (the game stores none) |
| Photosynthetic Skin: own food, half speed in darkness | Wait for food and night-travel rules |
| Heightened Hearing, Vision Defect, Mental Defense Shield: ranges | Wait for sight and detection rules (fog of war) |
| Carnivorous Jaws (up to 12), heat organs (up to 3) | Ruling on how many a played plant has |
| Mental saving throws | Nothing attacks the survivor mentally yet, so they cannot come up in play |

## Deferred by decision

- Companions and creatures using attack powers (comes with ranged AI).
- An optional playable-mutations-only generation mode; the original tables stay complete either way.
- Unsupported mutations on existing characters are left as they are, never replaced.
- The mutation book window, fed from these definitions.
- Order after this: plain passive effects, then more tactical mutations, then the complex powers.

## In play (20)

| Mutation | What the game does | Rests on | Missing |
|---|---|---|---|
| Double Physical Pain (D) | All damage taken is doubled. | RAW. Stacks multiplicatively with Multiple Damage (x4). | - |
| Heat Generation | Heat beam: 4d6, 15 m, once every 3 rounds, rolled to hit; cover applies. | RAW numbers, ruling on the working. Damage, range and recovery are RAW. The attack roll is a ruling; the plant version of the mutation does speak of a "to-hit" die roll. | - |
| Heightened Constitution | Hit points +2 x Constitution; poison resistance 18; radiation resistance +3 (max 18). | RAW | - |
| Heightened Dexterity | Natural armour class 4. | RAW. The book lets the referee reduce it when encumbered; no reduction is applied. | - |
| Heightened Precision | +2 damage dice with any weapon. | RAW | - |
| Heightened Strength | +3 damage dice with non-powered weapons. | RAW | - |
| Hemophilia (D) | Any damage starts bleeding: 2 HP a round until bound. | RAW | - |
| No Resistance to Poison (D) | Any poison is fatal unless an antidote is taken within 2 rounds. | RAW numbers, ruling on the working. The book says "quickly administered"; two rounds is a house rule. | - |
| Radiated Eyes | Radiation of intensity 3d6, 10 m, once every 4 rounds, rolled to hit; cover applies. | RAW numbers, ruling on the working. Intensity, range and recovery are RAW. The attack roll is a provisional ruling. | - |
| Regeneration | Rest heals an extra 1 HP per 5 kg of body weight a day (rounded down). | RAW | - |
| Sonic Attack Ability | Sonic: 3d6, one roll, to every other being within 10 m including companions, once every 4 rounds. | RAW | - |
| Total Carapace | Natural armour class 4; all damage halved; movement reduced by a quarter. | RAW | - |
| Heightened Intelligence | Mental resistance +4 (max 18); -2 on artifact identification rolls. | RAW | - |
| Mental Blast | Mental attack matrix, 3d6, 15 m, every other round. No effect on robots. | RAW. No effect on robots is game policy. | - |
| Mental Defenselessness (D) | Mental Strength becomes 3 and never improves. | RAW. The book only sets it to 3; that it never improves through mental combat is game policy. | - |
| Molecular Understanding | One extra die on any damage inflicted in combat; -2 on artifact identification rolls; chart A artifacts identified at once. | RAW | - |
| Multiple Damage (D) | All damage taken is doubled. | RAW numbers, ruling on the working. The book allows double or triple at the referee's option; double is used. Stacks multiplicatively with Double Physical Pain. | - |
| Total Healing | Restores all hit points; once in 24 hours, four times in any seven days, by the campaign clock; in a fight it is the round's action. | RAW numbers, ruling on the working. The book says four times a week; the week is taken as a rolling seven days. | - |
| Electrical Generation | Contact shock to a touching target with no attack roll; charge builds 1d6 a round to a maximum of 4d6 and whatever has built is discharged. | RAW. The book has most plants (80%) wait for a full charge; a played plant chooses. | - |
| Temperature Sensitivity (D) | +2 damage per die from heat, cold or energy weapon attacks. | RAW | - |

## Partly in play (14)

| Mutation | What the game does | Rests on | Missing |
|---|---|---|---|
| Electrical Generation | Electrical contact: 3d6 to a touching target, every round, rolled to hit; cover penalty applies to the user. | RAW numbers, ruling on the working. The book gives 3d6 each melee turn "to those touching the mutant" and no attack roll. Ruling: a roll is needed to establish contact, none once contact exists. Settled 1 Dec 2026 with 2e: the shock goes to those the mutant touches, not to creatures that strike it. | "Contact already exists" is not modelled: every use rolls to hit; Companions and creatures never use it (they do use the heat, radiation, mental and sonic attacks) |
| Heightened Hearing | Cannot be surprised. | RAW | Hearing and identifying sounds to 60 m: there are no detection mechanics to use it |
| Increased Speed | Movement doubled; two weapon or natural attacks a round. | RAW | Mental tasks done in much less time (no figure given); Both attacks go against the same target |
| No Sensory Nerve Endings (D) | +2 on artifact identification rolls. | RAW | Cannot detect a surprise attack from behind; Cannot tell when to regenerate lost hit points: its effect on a mutant who also has Regeneration is undecided |
| Partial Carapace | Natural armour class 6. | RAW numbers, ruling on the working. No hit-location system is invented for the half damage to back and head. | Half damage to back and head is never applied |
| Photosynthetic Skin | +1 damage per die from heat or cold; a day of rest heals four times as fast. | RAW. A day of rest at a settlement is taken as basking (policy). | Makes its own food in sunlight; Half speed in darkness |
| Vision Defect (D) | -4 on every roll to hit in combat (weapons, natural attacks, directed powers). | RAW | Difficulty seeing beyond 15 m: there are no detection mechanics to use it |
| Dual Brain | -1 on artifact identification rolls; two saving throws against a mental attack; Mental Strength gained in mental combat at half rate. | RAW. Two saving throws are read as: the attack must succeed on two rolls. | Up to 3 additional mental mutations: how many, and how chosen, is undecided; One brain keeps the mutant acting while the other suffers a mental effect; Nothing attacks the survivor mentally yet, so the saving throws cannot come up |
| Genius Capability | A d6 at creation. 1-2 military: +4 to hit with any weapon and one extra damage die. 3-4 scientific: -1 on artifact rolls. 5-6 economic: +3 Charisma (max 18). | RAW. The economic genius's Charisma bonus is applied as +3 Charisma. | Scientific: weapons the mutant makes do +4 damage and take three times as long (no crafting); Economic: triple profit on anything sold (undecided: with resale at half price it would pay more than the purchase price); Characters made before the d6 was recorded have no variant |
| Heightened Brain Talent | Artifact experiments take a third of the time; two saving throws against a mental attack (never four with Dual Brain). | RAW. Two saving throws are read as: the attack must succeed on two rolls. | An undetected lie cannot be told to this mutant; Nothing attacks the survivor mentally yet, so the saving throws cannot come up |
| Mental Defense Shield | Mental resistance +4 (max 18). | RAW | Senses any being with mental powers within 30 m: there are no detection mechanics to use it |
| Carnivorous Jaws | One 1d8 bite, rolled to hit. | RAW | A plant may have up to 12 jaws; the game gives one |
| Heat Generation | As Heat Generation: 4d6, 15 m, once every 3 rounds, rolled to hit. | RAW | Up to 3 heat organs; the game gives one; A plant without intelligence or senses misses 25% of the time before any roll: the played plant is treated as intelligent |
| Sonic Attack Ability | 3d6 to all creatures within 10 m, once every 4 rounds. | RAW | The plant and others of its kind nearby are unharmed: the game has no record of a plant's kind, so other plants are not exempt |

## Creation check only, and abstracted (4)

| Mutation | What the game does | Rests on | Missing |
|---|---|---|---|
| Time Field Manipulation | Flags a reroll unless Intelligence is 18 with Heightened Intelligence. | RAW | The power itself |
| Manipulation Vines | The playable plant already has manipulators. | RAW | - |
| Mobility | The playable plant can already move. | RAW | - |
| New Senses | The playable plant already has senses. | RAW | - |

## Reference only (102)

**Physical:** Attraction Odor (D), Body Structure Change (D), Chameleon Powers, Density Control, Diminished Sense (D), Fat Cell Accumulation (D), Gas Generation - Musk, Heightened Balance, Heightened Smell, Heightened Taste, Heightened Touch, Heightened Vision, Increased Metabolism (D), Infravision, Light Generation, Multiple Body Parts, New Body Parts, No Resistance to Bacteria (D), Oversized Body Parts, Physical Reflection, Poor Respiratory System (D), Quills/Spines, Shapechange, Shorter, Skin Structure Change (D), Symbiotic Attachment, Taller, Ultravision, Weight Decrease (D), Wings.

**Mental:** Absorption, Anti-reflection (D), Complete Mental Block (D), Cryokinesis, Death Field Generation, De-evolution, Density Control (others), Directional Sense, Empathy, Epilepsy (D), Fear Impulse (D), Force Field Generation, Hostility Field (D), Illusion Generation, Intuition, Life Leech, Light Wave Manipulation, Magnetic Control, Mass Mind, Mental Control, Mental Control over Physical State, Molecular Disruption, Planar Travel, Poor Dual Brain (D), Precognition, Pyrokinesis, Radar/Sonar, Reflection, Repulsion Field, Sound Imitation, Telekinesis, Telekinetic Arm, Telekinetic Flight, Telepathy, Teleportation, Thought Imitation, Weather Manipulation, Will Force.

**Plant:** Adaptation, Aromatic Powers, Attraction Odor (D), Bacterial Symbiosis, Barbed Leaves, Berries, Boring Tendrils, Color Sensitivity and Imitation, Contact Poison Sap, Daylight Stasis (D), Dissolving Juices, Divisional Body Segments, Explosive and/or Radiated Fruit or Seeds, Increased Senses, Low Fertility (D), New Plant Parts, Parasitic Attachment, Physical Reflection, Poison Throwing Thorns, Poison Vines, Radiated Plant Fiber, Razor-edged Leaves, Saw-edged Leaves, Seed Mobility, Size Decrease, Size Increase, Squeeze Vines/Roots, Spore Cloud and/or Shooting Seeds, Sucker Vines, Tangle Vines, Texture Change, Thorns/Spines, Throwing Thorns, Wings/Gas Bag.
