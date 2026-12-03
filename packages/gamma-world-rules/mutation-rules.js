// Structured mutation definitions: what each mutation does in this game, how far that reaches play, and what it rests on.
// One record feeds the coverage report, the audit document and (later) the mutation book, targeting and AI.
//
// level    play       every coded effect reaches play
//          partial    some effects reach play; `gaps` lists what does not
//          engine     a rule exists in the package but nothing in play calls it
//          creation   only checked when a character is made
//          abstracted the playable form already assumes it; no separate effect
//          reference  listed and rollable, no mechanical effect
// basis    raw        checked against the printed descriptions (pp. 9-16) supplied by the referee, 28 Nov 2026
//          ruling     the numbers are RAW but the working rests on a referee ruling; `ruling` says which
//          unverified not yet checked
// `ruling` on a raw entry records a small policy or referee option that goes with it.
// use      passive | attack | utility | defect
const rule = (level, use, basis, summary, more = {}) => Object.freeze({ level, use, basis, summary, gaps: Object.freeze(more.gaps ?? []), ruling: more.ruling ?? '', action: more.action ? Object.freeze(more.action) : null });
export const MUTATION_RULES = Object.freeze({
    'physical-6': rule('play', 'defect', 'raw', 'All damage taken is doubled.', { ruling: 'Stacks multiplicatively with Multiple Damage (x4).' }),
    'physical-7': rule('partial', 'attack', 'ruling', 'Electrical contact: 3d6 to a touching target, every round, rolled to hit; cover penalty applies to the user.', { ruling: 'The book gives 3d6 each melee turn "to those touching the mutant" and no attack roll. Ruling: a roll is needed to establish contact, none once contact exists. Settled 1 Dec 2026 with 2e (range touch, once every 10 seconds, 3d6 to "those touched by" the user): the shock goes to those the mutant touches, so creatures that strike the mutant with claw or bite do not take it. Only plants with the mutation shock whatever touches them.', gaps: ['"Contact already exists" is not modelled: every use rolls to hit', 'Companions and creatures never use it (they do use the heat, radiation, mental and sonic attacks)'], action: { range: 0, contact: true, interval: 1, dice: 3, type: 'electrical', roll: 'armour class' } }),
    'physical-10': rule('play', 'attack', 'ruling', 'Heat beam: 4d6, 15 m, once every 3 rounds, rolled to hit; cover applies.', { ruling: 'Damage, range and recovery are RAW. The attack roll is a ruling; the plant version of the mutation does speak of a "to-hit" die roll.', action: { range: 15, interval: 3, dice: 4, type: 'heat', roll: 'armour class' } }),
    'physical-11': rule('partial', 'passive', 'raw', 'Avoids authored floor pits during Annex exploration.', {gaps:['Climbing, tightwire walking and other falls are not automated']}),
    'physical-12': rule('play', 'passive', 'raw', 'Hit points +2 x Constitution; poison resistance 18; radiation resistance +3 (max 18).'),
    'physical-13': rule('play', 'passive', 'raw', 'Natural armour class 4.', { ruling: 'The book lets the referee reduce it when encumbered; no reduction is applied.' }),
    'physical-14': rule('partial', 'passive', 'raw', 'Cannot be surprised; hints at unseen creatures within 60 m in exploration scenes.', { gaps: ['Individual sound identification and acoustic obstruction not modeled'] }),
    'physical-15': rule('play', 'passive', 'raw', '+2 damage dice with any weapon.'),
    'physical-16': rule('partial', 'passive', 'ruling', 'Hints at nearby unseen non-plant creatures within 60 m.', {ruling:'Scent hints abstract odor detection; wind is not simulated.',gaps:['Tracking, scent identification and upwind ambush immunity']}),
    'physical-17': rule('play', 'passive', 'raw', '+3 damage dice with non-powered weapons.'),
    'physical-19': rule('partial', 'utility', 'ruling', 'Search radius for hidden local objects is 6 m instead of 3 m.', {ruling:'Search radius and duration are referee policies.',gaps:['General lock picking, structural manipulation and artifact tactile bonus']}),
    'physical-20': rule('partial', 'passive', 'raw', 'Extends local exploration vision up to 3 km with walls blocking sight.', {gaps:['Infrared and ultraviolet sensing, regional long-distance observation']}),
    'physical-21': rule('play', 'defect', 'raw', 'Any damage starts bleeding: 2 HP a round until bound.'),
    'physical-23': rule('partial', 'passive', 'raw', 'Movement doubled; two weapon or natural attacks a round.', { gaps: ['Mental tasks done in much less time (no figure given)', 'Both attacks go against the same target'] }),
    'physical-29': rule('play', 'defect', 'ruling', 'Any poison is fatal unless an antidote is taken within 2 rounds.', { ruling: 'The book says "quickly administered"; two rounds is a house rule.' }),
    'physical-30': rule('partial', 'defect', 'raw', '+2 on artifact identification rolls (a penalty: lower rolls are better).', { gaps: ['Cannot detect a surprise attack from behind', 'Cannot tell when to regenerate lost hit points: its effect on a mutant who also has Regeneration is undecided'] }),
    'physical-32': rule('partial', 'passive', 'ruling', 'Natural armour class 6.', { ruling: 'No hit-location system is invented for the half damage to back and head.', gaps: ['Half damage to back and head is never applied'] }),
    'physical-33': rule('partial', 'passive', 'raw', '+1 damage per die from heat or cold; a day of rest heals four times as fast.', { ruling: 'A day of rest at a settlement is taken as basking (policy).', gaps: ['Makes its own food in sunlight', 'Half speed in darkness'] }),
    'physical-37': rule('play', 'attack', 'ruling', 'Radiation of intensity 3d6, 10 m, once every 4 rounds, rolled to hit; cover applies.', { ruling: 'Intensity, range and recovery are RAW. The attack roll is a provisional ruling.', action: { range: 10, interval: 4, dice: 3, type: 'radiation', roll: 'armour class' } }),
    'physical-38': rule('play', 'passive', 'raw', 'Rest heals an extra 1 HP per 5 kg of body weight a day (rounded down).'),
    'physical-42': rule('play', 'attack', 'raw', 'Sonic: 3d6, one roll, to every other being within 10 m including companions, once every 4 rounds.', { action: { range: 10, interval: 4, dice: 3, type: 'sonic', area: true, roll: 'none' } }),
    'physical-45': rule('play', 'passive', 'raw', 'Natural armour class 4; all damage halved; movement reduced by a quarter.'),
    'physical-47': rule('partial', 'defect', 'raw', '-4 on every roll to hit in combat; exploration vision limited to 15 m.', { gaps: ['Visibility limit is not yet enforced across combat and regional travel'] }),
    'mental-9': rule('partial', 'passive', 'raw', '-1 on artifact identification rolls; two saving throws against a mental attack; Mental Strength gained in mental combat at half rate.', { ruling: 'Two saving throws are read as: the attack must succeed on two rolls.', gaps: ['Up to 3 additional mental mutations: how many, and how chosen, is undecided', 'One brain keeps the mutant acting while the other suffers a mental effect', 'Nothing attacks the survivor mentally yet, so the saving throws cannot come up'] }),
    'mental-14': rule('partial', 'passive', 'raw', 'A d6 at creation. 1-2 military: +4 to hit with any weapon and one extra damage die. 3-4 scientific: -1 on artifact rolls. 5-6 economic: +3 Charisma (max 18).', { ruling: 'The economic genius\'s Charisma bonus is applied as +3 Charisma.', gaps: ['Scientific: weapons the mutant makes do +4 damage and take three times as long (no crafting)', 'Economic: triple profit on anything sold (undecided: with resale at half price it would pay more than the purchase price)', 'Characters made before the d6 was recorded have no variant'] }),
    'mental-15': rule('partial', 'passive', 'raw', 'Artifact experiments take a third of the time; two saving throws against a mental attack (never four with Dual Brain).', { ruling: 'Two saving throws are read as: the attack must succeed on two rolls.', gaps: ['An undetected lie cannot be told to this mutant', 'Nothing attacks the survivor mentally yet, so the saving throws cannot come up'] }),
    'mental-16': rule('play', 'passive', 'raw', 'Mental resistance +4 (max 18); -2 on artifact identification rolls.'),
    'mental-24': rule('play', 'attack', 'raw', 'Mental attack matrix, 3d6, 15 m, every other round. No effect on robots.', { ruling: 'No effect on robots is game policy.', action: { range: 15, interval: 2, dice: 3, type: 'mental', roll: 'mental matrix' } }),
    'mental-27': rule('play', 'defect', 'raw', 'Mental Strength becomes 3 and never improves.', { ruling: 'The book only sets it to 3; that it never improves through mental combat is game policy.' }),
    'mental-28': rule('partial', 'passive', 'raw', 'Mental resistance +4 (max 18).', { gaps: ['Senses any being with mental powers within 30 m: there are no detection mechanics to use it'] }),
    'mental-30': rule('play', 'passive', 'raw', 'One extra die on any damage inflicted in combat; -2 on artifact identification rolls; chart A artifacts identified at once.'),
    'mental-31': rule('play', 'defect', 'ruling', 'All damage taken is doubled.', { ruling: 'The book allows double or triple at the referee\'s option; double is used. Stacks multiplicatively with Double Physical Pain.' }),
    'mental-46': rule('creation', 'utility', 'raw', 'Flags a reroll unless Intelligence is 18 with Heightened Intelligence.', { gaps: ['The power itself'] }),
    'mental-47': rule('play', 'utility', 'ruling', 'Restores all hit points; once in 24 hours, four times in any seven days, by the campaign clock; in a fight it is the round\'s action.', { ruling: 'The book says four times a week; the week is taken as a rolling seven days.', action: { range: 0, self: true, type: 'healing', roll: 'none' } }),
    'plant-8': rule('partial', 'attack', 'raw', 'One 1d8 bite, rolled to hit.', { gaps: ['A plant may have up to 12 jaws; the game gives one'], action: { range: 0, contact: true, interval: 1, dice: 1, sides: 8, type: 'bite', roll: 'armour class' } }),
    'plant-14': rule('play', 'attack', 'raw', 'Contact shock to a touching target with no attack roll; charge builds 1d6 a round to a maximum of 4d6 and whatever has built is discharged.', { ruling: 'The book has most plants (80%) wait for a full charge; a played plant chooses.', action: { range: 0, contact: true, type: 'electrical', roll: 'none' } }),
    'plant-16': rule('partial', 'attack', 'raw', 'As Heat Generation: 4d6, 15 m, once every 3 rounds, rolled to hit.', { gaps: ['Up to 3 heat organs; the game gives one', 'A plant without intelligence or senses misses 25% of the time before any roll: the played plant is treated as intelligent'], action: { range: 15, interval: 3, dice: 4, type: 'heat', roll: 'armour class' } }),
    'plant-19': rule('abstracted', 'passive', 'raw', 'The playable plant already has manipulators.'),
    'plant-20': rule('abstracted', 'passive', 'raw', 'The playable plant can already move.'),
    'plant-22': rule('abstracted', 'passive', 'raw', 'The playable plant already has senses.'),
    'plant-33': rule('partial', 'attack', 'raw', '3d6 to all creatures within 10 m, once every 4 rounds.', { gaps: ['The plant and others of its kind nearby are unharmed: the game has no record of a plant\'s kind, so other plants are not exempt'], action: { range: 10, interval: 4, dice: 3, type: 'sonic', area: true, roll: 'none' } }),
    'plant-38': rule('play', 'defect', 'raw', '+2 damage per die from heat, cold or energy weapon attacks.'),
});
const REFERENCE = rule('reference', 'passive', 'unverified', 'No mechanical effect yet');
export const mutationRule = id => MUTATION_RULES[id] ?? REFERENCE;
// The old three-word status is kept for saved review notes: only `play` counts as implemented.
export const coverageStatus = level => level === 'play' ? 'implemented' : level === 'reference' ? 'catalog-only' : 'partial';
