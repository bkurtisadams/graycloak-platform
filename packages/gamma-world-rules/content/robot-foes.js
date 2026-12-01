// Robotic units as combatants: engine creature definitions (encounter.js createEncounter) built from ROBOT_UNITS.
// COMBAT WITH ROBOTIC UNITS: robots are treated like creatures; they may move up to their maximum speed and fire in the
// same melee round; only one type of weapon fires in a round; they cannot initiate mental combat. A unit is played once
// its devices are given a kit here; the rest are still met only as a sighting.
import { die } from '../index.js';
import { robotById, ROBOT_TABLE } from './robots.js';

// What each device does in the engine (encounter.js robotDevice). Rulings, from the printed entries:
// - Security robotoid: two padded tentacles with paralysing devices (two blows a round); paralysis rods with 3 m
//   extensions reach no farther than the tentacles on a 3 m grid. Slug projector: the .75 slug thrower, 3d6 stunning
//   damage, 60 m. "Sleep" grenades are read as the book's STUN GRENADE (there is no sleep grenade): 4 of them, 50 m,
//   10 m cloud. The 5 tear-gas grenades and the tractor/pressor beams are not played yet.
export const ROBOT_KITS = Object.freeze({
    'security-robotoid': Object.freeze({
        paralysis: { name: 'paralysis tentacles', attacks: 2 },
        slug: { name: 'slug projector', dice: 3, range: 60 },
        gas: { name: 'stun gas grenade', range: 50, radius: 10, count: 4 },
    }),
});
const HIT_DICE = { 'security-robotoid': 12 };

export const playableRobot = id => !!ROBOT_KITS[id] && !!robotById(id)?.attackable;

// The engine definition for a robotic unit, or null if it is not played yet. `mode` is the operational mode:
// 'programmed' waits and acts only on violence (a meeting); 'wild' attacks on sight.
export function robotDefinition(id, mode = 'programmed') {
    const r = robotById(id);
    if (!r || !playableRobot(id)) return null;
    return {
        name: r.name, plural: `${r.name}s`, species: 'robot', robotKph: r.kph, hp: r.hp, hd: HIT_DICE[id] ?? Math.max(1, Math.round(r.hp / 6)), ac: r.ac,
        ms: 3, dx: 10, intelligent: false, large: false, fearless: true, xp: r.xp, kit: structuredClone(ROBOT_KITS[id]),
        meeting: mode === 'programmed' ? 'programmed' : undefined, mode,
        notes: `${r.notes} Mode: ${mode}.`,
    };
}

// Which unit a Robotic Unit encounter result is (ROBOT_TABLE in printed order; the book's two-dice read gives an even 1-18),
// and its operational mode. The book
// gives no odds for the mode ("no way in which players may determine"): ruling, d6, 6 is wild, otherwise programmed.
export function robotEncounter(rng = Math.random) {
    const roll = die(ROBOT_TABLE.length, rng), id = ROBOT_TABLE[roll - 1], mode = die(6, rng) === 6 ? 'wild' : 'programmed';
    const definition = robotDefinition(id, mode);
    return { roll, id, name: robotById(id).name, mode, definition, hostile: mode === 'wild' };
}
