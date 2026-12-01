// Encounter-table results that are not single bestiary creatures: Tribesmen, Androids and Cryptic Alliances, built as
// creature definitions the tactical engine plays (encounter.js createEncounter). Robotic Units: content/robot-foes.js.
// The engine fields one kind of foe per encounter, so a group is armed and typed alike (a ruling). Every choice the
// book leaves to the referee is marked "ruling" here and listed in the release notes.
import { die, dice } from '../index.js';
import { ALLIANCES } from './alliances.js';
import { robotEncounter } from './robot-foes.js';

// Rank and file have Constitution 10, so 10 hit dice (hit points are Constitution d6, CREATING CHARACTERS): ruling.
const RANK_AND_FILE_HD = 10;
// Village weapons: "Villages will usually have a very low level of technology, with the crossbow being the 'ultimate
// weapon'" (SETTLEMENTS). A band is armed alike; d6 picks its kit (ruling). Armour class as the ARMOR CLASS TABLE.
export const TRIBAL_KIT = Object.freeze([
    { weapon: 'spear', ac: 8, armor: 'furs or skins' }, { weapon: 'club', ac: 7, armor: 'furs or skins and shield' },
    { weapon: 'hand-axe', ac: 6, armor: 'cured hide' }, { weapon: 'short-sword', ac: 5, armor: 'cured hide and shield' },
    { weapon: 'arrow', ac: 8, armor: 'furs or skins' }, { weapon: 'crossbow', ac: 6, armor: 'cured hide' }
]);
const pick = (list, rng) => list[die(list.length, rng) - 1];
const TYPE_NAME = { psh: 'human', humanoid: 'humanoid', animal: 'mutated animal', android: 'android' };

// "Tribesmen will be a wandering band of 1-100 (2d10) Pure Strain Humans or humanoids" (ENCOUNTERS TABLE).
export function tribesmen(number, rng = Math.random) {
    const type = die(2, rng) === 1 ? 'psh' : 'humanoid', kit = pick(TRIBAL_KIT, rng);
    return {
        key: 'tribesmen', count: number, hostile: false,
        definition: { name: 'Tribesman', plural: 'Tribesmen', meeting: 'roll', speaks: true, intelligent: true, ac: kit.ac, hd: RANK_AND_FILE_HD, move: 12, ms: null, dx: 10, weapon: kit.weapon, large: false, people: type,
            notes: `A band of ${number} ${type === 'psh' ? 'Pure Strain Humans' : 'humanoids'}, armed with ${kit.weapon.replace('-', ' ')}s and wearing ${kit.armor}.${type === 'humanoid' ? ' Their mutations are not played yet.' : ''}` }
    };
}

// ANDROIDS: thinker, worker or warrior (d3, ruling). "Androids consider humans to be a threat to their existence, travel
// heavily armed, and will always fight to the death." Hit points and attributes as printed; unlisted attributes 10.
// Their Ancient weapons are not played yet: thinkers carry crossbows, workers maces, warriors long swords (ruling).
export const ANDROID_KINDS = Object.freeze({
    thinker: { name: 'Android thinker', hp: 50, ac: 6, move: 12, attributes: { MS: 18, IN: 18 }, dx: 10, weapon: 'crossbow' },
    worker: { name: 'Android worker', hp: 40, ac: 5, move: 12, attributes: { PS: 18, CN: 18 }, dx: 10, weapon: 'mace' },
    warrior: { name: 'Android warrior', hp: 75, ac: 4, move: 15, attributes: { IN: 18, CH: 18, CN: 18, PS: 18, DX: 18 }, dx: 18, weapon: 'long-sword' }
});
export function androids(number, rng = Math.random, kind = pick(Object.keys(ANDROID_KINDS), rng)) {
    const k = ANDROID_KINDS[kind];
    return {
        key: `android-${kind}`, count: number, hostile: true,
        definition: { name: k.name, plural: `${k.name}s`, intelligent: true, speaks: true, fearless: true, ac: k.ac, hp: k.hp, hd: 10, move: k.move, ms: k.attributes.MS ?? null, dx: k.dx, attributes: k.attributes, weapon: k.weapon, large: false, people: 'android',
            notes: `Looks like a Pure Strain Human. Fights to the death. Its Ancient weapons are not played yet (carries a ${k.weapon.replace('-', ' ')}).` }
    };
}

// How each alliance meets a party led by a Pure Strain Human, humanoid or mutated animal: 'hostile' attacks at once,
// otherwise a number added to the reaction roll. Read from each alliance's aims (CRYPTIC ALLIANCES); the numbers are
// rulings. Alliances not listed meet everyone on an ordinary reaction roll.
export const ALLIANCE_ATTITUDES = Object.freeze({
    'iron-society': { psh: 'hostile', humanoid: 1, why: 'bent on destroying Pure Strain Humans' },
    'knights-of-genetic-purity': { humanoid: 'hostile', psh: 2, why: 'sworn to destroy mutated humans' },
    'friends-of-entropy': { psh: 'hostile', humanoid: 'hostile', animal: 'hostile', robot: 'hostile', why: 'out to end all life and machines' },
    zoopremisists: { animal: 2, psh: -2, humanoid: -2, why: 'want the beasts to rule' },
    healers: { psh: 3, humanoid: 3, animal: 3, why: 'care for all, without regard for origin' },
    'brotherhood-of-thought': { psh: 2, humanoid: 2, animal: 2, why: 'seek coexistence among all thinking creatures' },
    seekers: { animal: -1, why: 'think mutated animals inferior' },
    'ranks-of-the-fit': { animal: 1, psh: -1, humanoid: -1, why: 'only intelligent animals may rule' },
    created: { psh: 'hostile', humanoid: 'hostile', why: 'androids who see humans as a threat' }
});
// Kit by the alliance's use of technology (ruling): users and hoarders are better armed than those who shun it.
const ALLIANCE_KIT = Object.freeze({
    uses: { weapon: 'long-sword', ac: 4 }, hoards: { weapon: 'crossbow', ac: 6 }, worships: { weapon: 'spear', ac: 6 },
    shuns: { weapon: 'club', ac: 7 }, destroys: { weapon: 'battle-axe', ac: 6 }
});
const KIT_OVERRIDE = Object.freeze({ 'knights-of-genetic-purity': { weapon: 'lance', ac: 4, notes: 'Mounted on any available beast, with sword and lance; many carry Ancient energy weapons, not played yet.' } });
// Group size: as printed where the book gives one (Brotherhood in threes; Archivists never fewer than 10), otherwise
// 2d4 (ruling). The engine fields at most 8; the rest stand off.
export function allianceGroupSize(a, rng = Math.random) { return a.groupSize?.max ?? (a.groupSize?.min ? Math.max(a.groupSize.min, dice(2, 4, rng)) : dice(2, 4, rng)); }

// "Cryptic Alliance encountered will be per the referee's map": the alliance whose territory the party is in or near on
// the campaign map (content/territory.js), otherwise a d13 roll over the book's list (ruling).
export function allianceEncounter(leaderSpecies, rng = Math.random, alliance = pick(ALLIANCES, rng)) {
    if (alliance.id === 'created') { const a = androids(dice(1, 4, rng), rng); return { ...a, key: 'alliance-created', alliance: alliance.id, definition: { ...a.definition, notes: `${alliance.name}: ${alliance.aims} ${a.definition.notes}` } }; }
    const people = pick(alliance.members, rng), size = allianceGroupSize(alliance, rng), kit = { ...ALLIANCE_KIT[alliance.technology], ...(KIT_OVERRIDE[alliance.id] ?? {}) };
    const attitude = ALLIANCE_ATTITUDES[alliance.id] ?? {}, stance = attitude[leaderSpecies] ?? 0, hostile = stance === 'hostile';
    const member = alliance.id === 'brotherhood-of-thought' ? 'traveller' : 'member';
    const reaction = typeof stance === 'number' ? stance : 0;
    return {
        key: `alliance-${alliance.id}`, count: size, hostile, alliance: alliance.id,
        definition: { name: `${alliance.name} ${member}`, plural: `${alliance.name} ${member}s`, meeting: 'roll', speaks: true, intelligent: true, ac: kit.ac, hd: RANK_AND_FILE_HD, move: 12, ms: null, dx: 10, weapon: kit.weapon, large: false, people,
            reaction, reactionWhy: attitude.why ?? '',
            notes: [`${alliance.name}: ${alliance.aims}`, alliance.id === 'brotherhood-of-thought' ? 'They travel as a human, a humanoid and a mutated animal; all three are played as one kind.' : `Members are ${TYPE_NAME[people]}s.`,
                hostile ? `They attack on sight: ${attitude.why}.` : reaction ? `Reaction ${reaction > 0 ? '+' : ''}${reaction}: ${attitude.why}.` : '', kit.notes ?? '', alliance.sign ? `Their sign: ${alliance.sign}` : '', alliance.marks ?? ''].filter(Boolean).join(' ') }
    };
}

// The engine-ready encounter for a special table result, or null (No Encounter). A Robotic Unit not yet played comes
// back with `definition: null` and the unit's name, to be reported as a sighting.
// `allianceId`: the alliance whose territory the party is in or near, if any.
export function specialEncounter(name, number, leaderSpecies, rng = Math.random, allianceId = null) {
    if (name === 'Tribesmen') return tribesmen(number ?? dice(2, 10, rng), rng);
    if (name === 'Android') return androids(number ?? 1, rng);
    if (name === 'Robotic Unit') { const r = robotEncounter(rng); return { key: r.id, count: 1, definition: r.definition, hostile: r.hostile, robot: r }; }
    if (name === 'Cryptic Alliance') { const near = allianceId && ALLIANCES.find(a => a.id === allianceId); return near ? allianceEncounter(leaderSpecies, rng, near) : allianceEncounter(leaderSpecies, rng); }
    return null;
}
