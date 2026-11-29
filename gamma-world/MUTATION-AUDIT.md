# Gamma World 1e mutation audit, v0.6.28

Every mutation in the catalog, what the game does with it, how far that reaches play, and what it rests on. The tables
are generated from `packages/gamma-world-rules/mutation-rules.js`, the same definitions the game reads, so this file and
the code cannot disagree. (D) marks a defect.

**Sources.** The code side was read and traced by Claude. The rulebook side is the referee's comparison of the printed
first-edition descriptions and tables with the v0.6.27 audit (run through ChatGPT, 28 Nov 2026). Claude has not seen the
printed text, so "RAW, confirmed" means confirmed by that comparison, and nothing new has been coded from memory of the book.

## Counts

| Level | Meaning | Mutations |
|---|---|---|
| In play | Every coded effect reaches play | 14 |
| Partly in play | Some effects reach play; the Missing column lists the rest | 20 |
| Engine only | A rule exists but nothing in play calls it | 0 |
| Creation check only | Only checked when a character is made | 1 |
| Abstracted | The playable form already assumes it | 3 |
| Reference only | Listed and rollable, no mechanical effect | 102 |
| Total | | 140 |

The v0.6.27 audit counted 3 "implemented", 29 "partial" and 108 "catalog-only" from the code's old list. That list
missed five mutations that change artifact identification and called things implemented that only had a helper function.
`mutationCoverage(id)` now returns the level, what the rule rests on, and what is missing; only "In play" reports as implemented.

## Rulebook verdicts

**Roll ranges.** All five generation tables (human and animal physical, human and animal mental, plant) match the printed text.

**Confirmed correct (RAW):**
- Double Physical Pain doubles damage.
- No Sensory Nerve Endings adds +2 to artifact identification rolls.
- Heightened Precision adds two damage dice with any weapon.
- Heightened Strength adds three damage dice with non-powered weapons.
- Sonic Attack (humanoid) affects companions and every other being in range, with one shared damage roll.
- Heightened Intelligence and Mental Defense Shield each add four to mental resistance, to the printed maximum.
- Total Carapace: armour class 4, half damage, movement reduced by a quarter.

**Referee rulings in force** (proposed in the comparison and passed on by the referee, 28 Nov 2026; say so if any is not yours):
- Heat Generation keeps its attack roll; Radiated Eyes keeps one provisionally.
- Electrical Generation needs an attack roll to establish contact and none once contact exists.
- Cover applies to directed physical mutation attacks.
- Double Physical Pain and Multiple Damage stack multiplicatively.
- Multiple Damage defaults to double damage.
- The two-round poison antidote deadline stays, as a house rule.
- No hit-location system is invented for Partial Carapace.
- Total Healing's weekly limit is a rolling seven days.

## Corrected in v0.6.28

- **Total Healing.** Correction to the v0.6.27 audit: it could already be used in a fight (as a power slot); the audit was wrong to say no action offered it. The real fault was that each use was stamped with the fight's own seconds, so the 24-hour and weekly limits broke between fights. Uses are now stamped with the campaign clock, the log reports the healing, and a Total Healing button is on the exploration bar.
- **Regeneration** is connected to resting: a day's rest heals 1 HP plus body weight / 5. "Rest until healed" takes correspondingly fewer days.
- **Cover** now applies to Electrical Generation, Heat Generation, Radiated Eyes and plant Heat Generation (target's armour class and the user's own penalty).
- **Coverage** restructured as above.

## Not corrected yet, and what is needed

These need the printed wording in front of the coder; none has been guessed at.

| Item | Needed |
|---|---|
| Molecular Understanding: additional damage die | The text: which attacks, when |
| Genius Capability: military, scientific, economic | The text for all three |
| Dual Brain and Heightened Brain Talent: mental saving throws (not stacking to four) | The text. The game has a mental attack matrix but no saving throw yet, so say how the save is rolled |
| Dual Brain: additional mutation generation, half-rate Mental Strength improvement | The text |
| Photosynthetic Skin: food, basking, healing, darkness movement | The text. Rules for basking and dark movement are coded but unconnected |
| Heightened Hearing, Vision Defect, Mental Defense Shield: detection | The text. The game has no detection or sight-range mechanics to attach them to; this likely waits for fog of war |
| Plant Sonic Attack: same-kind plants exempt | A ruling on what records a plant's kind (the game stores none) |
| Plant Electrical Generation recharge, Carnivorous Jaws count, plant Heat Generation sensory and organ rules | The text |
| Increased Speed: second attack scheduling, effects outside combat | The text |
| Electrical Generation: "contact already exists" | A ruling on what counts as existing contact; nothing tracks a hold or touch between rounds |
| Partial Carapace half damage | Nothing: ruled out for now |

Coded from the book with no discrepancy reported, but not named among the confirmed items: Heightened Constitution,
Heightened Dexterity, Hemophilia, No Resistance to Poison, Regeneration's rate, Mental Blast, Mental Defenselessness,
Vision Defect's -4. A line each from the text would settle them.

## Deferred by decision

- Companions and creatures using attack powers (comes with ranged AI).
- An optional playable-mutations-only generation mode; the original tables stay complete either way.
- Unsupported mutations on existing characters are left as they are, never replaced.
- The mutation book window, fed from these definitions.
- Order after the corrections: plain passive effects, then more tactical mutations, then the complex powers (Planar Travel, Mental Control, Time Field Manipulation).

## In play (14)

| Mutation | What the game does | Rests on | Missing |
|---|---|---|---|
| Double Physical Pain (D) | All damage taken is doubled. | RAW, confirmed: Stacks multiplicatively with Multiple Damage (x4). | - |
| Heightened Constitution | Hit points +2 x Constitution; poison resistance 18; radiation resistance +3 (max 18). | Coded from the book, no discrepancy reported | - |
| Heightened Precision | +2 damage dice with any weapon. | RAW, confirmed | - |
| Heightened Strength | +3 damage dice with non-powered weapons. | RAW, confirmed | - |
| Hemophilia (D) | Any damage starts bleeding: 2 HP a round until bound. | Coded from the book, no discrepancy reported | - |
| No Resistance to Poison (D) | Any poison is fatal unless an antidote is taken within 2 rounds. | Referee ruling: The two-round antidote deadline is a house rule. | - |
| No Sensory Nerve Endings (D) | +2 on artifact identification rolls. | RAW, confirmed | - |
| Regeneration | Rest heals an extra body weight / 5 HP a day (rounded down). | Coded from the book, no discrepancy reported | - |
| Total Carapace | Natural armour class 4; all damage halved; movement reduced by a quarter. | RAW, confirmed | - |
| Heightened Intelligence | Mental resistance +4 (max 18); -2 on artifact identification rolls. | RAW, confirmed | - |
| Mental Defenselessness (D) | Mental Strength becomes 3 and never improves. | Coded from the book, no discrepancy reported | - |
| Multiple Damage (D) | All damage taken is doubled. | Referee ruling: Defaults to double (not triple); stacks multiplicatively with Double Physical Pain. | - |
| Total Healing | Restores all hit points; once in 24 hours, four times in any seven days, by the campaign clock; in a fight it is the round's action. | Referee ruling: The weekly limit is a rolling seven days. | - |
| Temperature Sensitivity (D) | +2 damage per die from heat, cold or energy. | Coded from the book, no discrepancy reported | - |

## Partly in play (20)

| Mutation | What the game does | Rests on | Missing |
|---|---|---|---|
| Electrical Generation | Electrical contact: 3d6 to a touching target, every round, rolled to hit; cover penalty applies to the user. | Referee ruling: An attack roll is needed to establish contact; none once contact exists. | "Contact already exists" is not modelled: every use rolls to hit; Companions and creatures never use it |
| Heat Generation | Heat beam: 4d6, 15 m, once every 3 rounds, rolled to hit; cover applies. | Referee ruling: Attack roll retained. | Companions and creatures never use it |
| Heightened Dexterity | Natural armour class 4. | Coded from the book, no discrepancy reported | Encumbrance condition not handled |
| Heightened Hearing | Cannot be surprised. | Coded from the book, no discrepancy reported | 60 m hearing range is computed but there are no detection mechanics to use it |
| Increased Speed | Movement doubled; two weapon or natural attacks a round. | Coded from the book, no discrepancy reported | Second attack is made at once against the same target: scheduling under review; No effect outside combat |
| Partial Carapace | Natural armour class 6. | Referee ruling: No hit-location system is invented for the half damage to back and head. | Half damage to back and head is never applied |
| Photosynthetic Skin | +1 damage per die from heat or cold; rest heals four times as fast when basking (rule only). | Coded from the book, no discrepancy reported | Food consumption, basking, and half movement in darkness are not connected to play |
| Radiated Eyes | Radiation of intensity 3d6, 10 m, once every 4 rounds, rolled to hit; cover applies. | Referee ruling: Attack roll retained provisionally. | Companions and creatures never use it |
| Sonic Attack Ability | Sonic: 3d6, one roll, to every other being within 10 m including companions, once every 4 rounds. | RAW, confirmed | Companions and creatures never use it |
| Vision Defect (D) | -4 to hit with weapons. | Coded from the book, no discrepancy reported | 15 m sight limit is computed but there are no detection mechanics to use it |
| Dual Brain | -1 on artifact identification rolls. | Coded from the book, no discrepancy reported | Second mental saving throw (does not stack with Heightened Brain Talent); Additional mutation generation; Half-rate Mental Strength improvement |
| Genius Capability | A d6 at creation; on 3-4 a scientific genius: -1 on artifact identification rolls. | Coded from the book, no discrepancy reported | Military and economic genius do nothing; Scientific genius beyond the artifact roll |
| Heightened Brain Talent | Artifact experiments take a third of the time. | Coded from the book, no discrepancy reported | Second mental saving throw (does not stack with Dual Brain) |
| Mental Blast | Mental attack matrix, 3d6, 15 m, every other round. No effect on robots. | Coded from the book, no discrepancy reported | Companions and creatures never use it |
| Mental Defense Shield | Mental resistance +4 (max 18). | RAW, confirmed | 30 m detection of mental powers is computed but there are no detection mechanics to use it |
| Molecular Understanding | -2 on artifact identification rolls; chart A artifacts identified at once. | Coded from the book, no discrepancy reported | Additional damage die |
| Carnivorous Jaws | One 1d8 bite, rolled to hit. | Coded from the book, no discrepancy reported | Number of jaws under review |
| Electrical Generation | Contact shock to a touching target with no attack roll; charge builds 1d6 a round to a maximum of 4d6. | Coded from the book, no discrepancy reported | Recharge behaviour under review; Whether contact needs an attack roll, as ruled for Electrical Generation |
| Heat Generation | As Heat Generation: 4d6, 15 m, once every 3 rounds. | Coded from the book, no discrepancy reported | Plant sensory and organ rules under review |
| Sonic Attack Ability | As Sonic Attack: 3d6 within 10 m, once every 4 rounds. | Coded from the book, no discrepancy reported | Plants of the same kind as the user should be exempt: the game has no record of a plant's kind yet |

## Creation check only, and abstracted (4)

| Mutation | What the game does | Rests on | Missing |
|---|---|---|---|
| Time Field Manipulation | Flags a reroll unless Intelligence is 18 with Heightened Intelligence. | Coded from the book, no discrepancy reported | The power itself |
| Manipulation Vines | The playable plant already has manipulators. | Coded from the book, no discrepancy reported | - |
| Mobility | The playable plant can already move. | Coded from the book, no discrepancy reported | - |
| New Senses | The playable plant already has senses. | Coded from the book, no discrepancy reported | - |

## Reference only (102)

**Physical:** Attraction Odor (D), Body Structure Change (D), Chameleon Powers, Density Control, Diminished Sense (D), Fat Cell Accumulation (D), Gas Generation - Musk, Heightened Balance, Heightened Smell, Heightened Taste, Heightened Touch, Heightened Vision, Increased Metabolism (D), Infravision, Light Generation, Multiple Body Parts, New Body Parts, No Resistance to Bacteria (D), Oversized Body Parts, Physical Reflection, Poor Respiratory System (D), Quills/Spines, Shapechange, Shorter, Skin Structure Change (D), Symbiotic Attachment, Taller, Ultravision, Weight Decrease (D), Wings.

**Mental:** Absorption, Anti-reflection (D), Complete Mental Block (D), Cryokinesis, Death Field Generation, De-evolution, Density Control (others), Directional Sense, Empathy, Epilepsy (D), Fear Impulse (D), Force Field Generation, Hostility Field (D), Illusion Generation, Intuition, Life Leech, Light Wave Manipulation, Magnetic Control, Mass Mind, Mental Control, Mental Control over Physical State, Molecular Disruption, Planar Travel, Poor Dual Brain (D), Precognition, Pyrokinesis, Radar/Sonar, Reflection, Repulsion Field, Sound Imitation, Telekinesis, Telekinetic Arm, Telekinetic Flight, Telepathy, Teleportation, Thought Imitation, Weather Manipulation, Will Force.

**Plant:** Adaptation, Aromatic Powers, Attraction Odor (D), Bacterial Symbiosis, Barbed Leaves, Berries, Boring Tendrils, Color Sensitivity and Imitation, Contact Poison Sap, Daylight Stasis (D), Dissolving Juices, Divisional Body Segments, Explosive and/or Radiated Fruit or Seeds, Increased Senses, Low Fertility (D), New Plant Parts, Parasitic Attachment, Physical Reflection, Poison Throwing Thorns, Poison Vines, Radiated Plant Fiber, Razor-edged Leaves, Saw-edged Leaves, Seed Mobility, Size Decrease, Size Increase, Squeeze Vines/Roots, Spore Cloud and/or Shooting Seeds, Sucker Vines, Tangle Vines, Texture Change, Thorns/Spines, Throwing Thorns, Wings/Gas Bag.
