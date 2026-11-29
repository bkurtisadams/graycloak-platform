// Structured mutation definitions: what each mutation does in this game, how far that reaches play, and what it rests on.
// One record feeds the coverage report, the audit document and (later) the mutation book, targeting and AI.
//
// level    play       every coded effect reaches play
//          partial    some effects reach play; `gaps` lists what does not
//          engine     a rule exists in the package but nothing in play calls it
//          creation   only checked when a character is made
//          abstracted the playable form already assumes it; no separate effect
//          reference  listed and rollable, no mechanical effect
// basis    raw        compared with the printed text (referee's comparison, 28 Nov 2026) and found to match
//          ruling     rests on a referee ruling; `ruling` says which
//          unverified coded from the book but not yet confirmed line by line
// use      passive | attack | utility | defect
const rule = (level, use, basis, summary, more = {}) => Object.freeze({ level, use, basis, summary, gaps: Object.freeze(more.gaps ?? []), ruling: more.ruling ?? '', action: more.action ? Object.freeze(more.action) : null });
export const MUTATION_RULES = Object.freeze({
    'physical-6': rule('play', 'defect', 'raw', 'All damage taken is doubled.', { ruling: 'Stacks multiplicatively with Multiple Damage (x4).' }),
    'physical-7': rule('partial', 'attack', 'ruling', 'Electrical contact: 3d6 to a touching target, every round, rolled to hit; cover penalty applies to the user.', { ruling: 'An attack roll is needed to establish contact; none once contact exists.', gaps: ['"Contact already exists" is not modelled: every use rolls to hit', 'Companions and creatures never use it'], action: { range: 0, contact: true, interval: 1, dice: 3, type: 'electrical', roll: 'armour class' } }),
    'physical-10': rule('partial', 'attack', 'ruling', 'Heat beam: 4d6, 15 m, once every 3 rounds, rolled to hit; cover applies.', { ruling: 'Attack roll retained.', gaps: ['Companions and creatures never use it'], action: { range: 15, interval: 3, dice: 4, type: 'heat', roll: 'armour class' } }),
    'physical-12': rule('play', 'passive', 'unverified', 'Hit points +2 x Constitution; poison resistance 18; radiation resistance +3 (max 18).'),
    'physical-13': rule('partial', 'passive', 'unverified', 'Natural armour class 4.', { gaps: ['Encumbrance condition not handled'] }),
    'physical-14': rule('partial', 'passive', 'unverified', 'Cannot be surprised.', { gaps: ['60 m hearing range is computed but there are no detection mechanics to use it'] }),
    'physical-15': rule('play', 'passive', 'raw', '+2 damage dice with any weapon.'),
    'physical-17': rule('play', 'passive', 'raw', '+3 damage dice with non-powered weapons.'),
    'physical-21': rule('play', 'defect', 'unverified', 'Any damage starts bleeding: 2 HP a round until bound.'),
    'physical-23': rule('partial', 'passive', 'unverified', 'Movement doubled; two weapon or natural attacks a round.', { gaps: ['Second attack is made at once against the same target: scheduling under review', 'No effect outside combat'] }),
    'physical-29': rule('play', 'defect', 'ruling', 'Any poison is fatal unless an antidote is taken within 2 rounds.', { ruling: 'The two-round antidote deadline is a house rule.' }),
    'physical-30': rule('play', 'defect', 'raw', '+2 on artifact identification rolls.'),
    'physical-32': rule('partial', 'passive', 'ruling', 'Natural armour class 6.', { ruling: 'No hit-location system is invented for the half damage to back and head.', gaps: ['Half damage to back and head is never applied'] }),
    'physical-33': rule('partial', 'passive', 'unverified', '+1 damage per die from heat or cold; rest heals four times as fast when basking (rule only).', { gaps: ['Food consumption, basking, and half movement in darkness are not connected to play'] }),
    'physical-37': rule('partial', 'attack', 'ruling', 'Radiation of intensity 3d6, 10 m, once every 4 rounds, rolled to hit; cover applies.', { ruling: 'Attack roll retained provisionally.', gaps: ['Companions and creatures never use it'], action: { range: 10, interval: 4, dice: 3, type: 'radiation', roll: 'armour class' } }),
    'physical-38': rule('play', 'passive', 'unverified', 'Rest heals an extra body weight / 5 HP a day (rounded down).'),
    'physical-42': rule('partial', 'attack', 'raw', 'Sonic: 3d6, one roll, to every other being within 10 m including companions, once every 4 rounds.', { gaps: ['Companions and creatures never use it'], action: { range: 10, interval: 4, dice: 3, type: 'sonic', area: true, roll: 'none' } }),
    'physical-45': rule('play', 'passive', 'raw', 'Natural armour class 4; all damage halved; movement reduced by a quarter.'),
    'physical-47': rule('partial', 'defect', 'unverified', '-4 to hit with weapons.', { gaps: ['15 m sight limit is computed but there are no detection mechanics to use it'] }),
    'mental-9': rule('partial', 'passive', 'unverified', '-1 on artifact identification rolls.', { gaps: ['Second mental saving throw (does not stack with Heightened Brain Talent)', 'Additional mutation generation', 'Half-rate Mental Strength improvement'] }),
    'mental-14': rule('partial', 'passive', 'unverified', 'A d6 at creation; on 3-4 a scientific genius: -1 on artifact identification rolls.', { gaps: ['Military and economic genius do nothing', 'Scientific genius beyond the artifact roll'] }),
    'mental-15': rule('partial', 'passive', 'unverified', 'Artifact experiments take a third of the time.', { gaps: ['Second mental saving throw (does not stack with Dual Brain)'] }),
    'mental-16': rule('play', 'passive', 'raw', 'Mental resistance +4 (max 18); -2 on artifact identification rolls.'),
    'mental-24': rule('partial', 'attack', 'unverified', 'Mental attack matrix, 3d6, 15 m, every other round. No effect on robots.', { gaps: ['Companions and creatures never use it'], action: { range: 15, interval: 2, dice: 3, type: 'mental', roll: 'mental matrix' } }),
    'mental-27': rule('play', 'defect', 'unverified', 'Mental Strength becomes 3 and never improves.'),
    'mental-28': rule('partial', 'passive', 'raw', 'Mental resistance +4 (max 18).', { gaps: ['30 m detection of mental powers is computed but there are no detection mechanics to use it'] }),
    'mental-30': rule('partial', 'passive', 'unverified', '-2 on artifact identification rolls; chart A artifacts identified at once.', { gaps: ['Additional damage die'] }),
    'mental-31': rule('play', 'defect', 'ruling', 'All damage taken is doubled.', { ruling: 'Defaults to double (not triple); stacks multiplicatively with Double Physical Pain.' }),
    'mental-46': rule('creation', 'utility', 'unverified', 'Flags a reroll unless Intelligence is 18 with Heightened Intelligence.', { gaps: ['The power itself'] }),
    'mental-47': rule('play', 'utility', 'ruling', 'Restores all hit points; once in 24 hours, four times in any seven days, by the campaign clock; in a fight it is the round\'s action.', { ruling: 'The weekly limit is a rolling seven days.', action: { range: 0, self: true, type: 'healing', roll: 'none' } }),
    'plant-8': rule('partial', 'attack', 'unverified', 'One 1d8 bite, rolled to hit.', { gaps: ['Number of jaws under review'], action: { range: 0, contact: true, interval: 1, dice: 1, sides: 8, type: 'bite', roll: 'armour class' } }),
    'plant-14': rule('partial', 'attack', 'unverified', 'Contact shock to a touching target with no attack roll; charge builds 1d6 a round to a maximum of 4d6.', { gaps: ['Recharge behaviour under review', 'Whether contact needs an attack roll, as ruled for Electrical Generation'], action: { range: 0, contact: true, type: 'electrical', roll: 'none' } }),
    'plant-16': rule('partial', 'attack', 'unverified', 'As Heat Generation: 4d6, 15 m, once every 3 rounds.', { gaps: ['Plant sensory and organ rules under review'], action: { range: 15, interval: 3, dice: 4, type: 'heat', roll: 'armour class' } }),
    'plant-19': rule('abstracted', 'passive', 'unverified', 'The playable plant already has manipulators.'),
    'plant-20': rule('abstracted', 'passive', 'unverified', 'The playable plant can already move.'),
    'plant-22': rule('abstracted', 'passive', 'unverified', 'The playable plant already has senses.'),
    'plant-33': rule('partial', 'attack', 'unverified', 'As Sonic Attack: 3d6 within 10 m, once every 4 rounds.', { gaps: ['Plants of the same kind as the user should be exempt: the game has no record of a plant\'s kind yet'], action: { range: 10, interval: 4, dice: 3, type: 'sonic', area: true, roll: 'none' } }),
    'plant-38': rule('play', 'defect', 'unverified', '+2 damage per die from heat, cold or energy.'),
});
const REFERENCE = rule('reference', 'passive', 'unverified', 'No mechanical effect yet');
export const mutationRule = id => MUTATION_RULES[id] ?? REFERENCE;
// The old three-word status is kept for saved review notes: only `play` counts as implemented.
export const coverageStatus = level => level === 'play' ? 'implemented' : level === 'reference' ? 'catalog-only' : 'partial';
