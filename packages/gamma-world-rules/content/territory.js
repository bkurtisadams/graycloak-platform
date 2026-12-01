// Cryptic Alliance territory from the campaign map (gw-map.html "Alliance territory" layer: parent-hex col,row -> alliance
// key, committed in gw-authored.js stores['gw-territory'], working edits in localStorage 'gw-territory', '' = cleared).
// CRYPTIC ALLIANCES: "All such groups should be based in specific areas of the map and any adventurers approaching
// within a certain radius (established by the referee) should have a 75% chance per day of encountering representatives
// of that particular group. This chance is in addition to the basic encounter chance listed on the ENCOUNTER TABLE."
// Referee ruling (1 Dec 2026): the radius is one parent hex (30 miles); inside or within it, a Cryptic Alliance result on
// the table is that alliance too. Elsewhere the alliance is a d13 roll over the book's list.
import { die } from '../index.js';
export const TERRITORY_RADIUS_HEXES = 1;
// The map's alliance keys (gcc/gw-stock.js ALLIANCES) and the game's ids.
export const MAP_ALLIANCE_IDS = Object.freeze({ brotherhood: 'brotherhood-of-thought', seekers: 'seekers', purists: 'knights-of-genetic-purity', entropy: 'friends-of-entropy',
    iron: 'iron-society', zoo: 'zoopremisists', healers: 'healers', restorationists: 'restorationists', voice: 'followers-of-the-voice', ranks: 'ranks-of-the-fit',
    archivists: 'archivists', radioactivists: 'radioactivists', created: 'created' });
// Committed territory with working edits laid over it, as the map shows it. Keys "col,row", values game alliance ids.
export function territoryMap(committed = {}, working = {}) {
    const out = {};
    for (const [k, v] of Object.entries({ ...committed, ...working })) if (v && MAP_ALLIANCE_IDS[v]) out[k] = MAP_ALLIANCE_IDS[v];
    return out;
}
// The alliance whose territory is nearest a parent hex, within the radius: { id, inside, hexes } or null.
// `hexDistance(a, b)` measures parent hexes apart on the map's own grid.
export function allianceNear(territories, parent, hexDistance, radius = TERRITORY_RADIUS_HEXES) {
    let best = null;
    for (const [k, id] of Object.entries(territories)) {
        const [col, row] = k.split(',').map(Number), hexes = hexDistance(parent, { col, row });
        if (hexes <= radius && (!best || hexes < best.hexes)) best = { id, inside: hexes === 0, hexes };
    }
    return best;
}
// The book's daily chance near a territory: d100, 75 or less meets its representatives.
export function allianceDailyCheck(rng = Math.random) { const roll = die(100, rng); return { roll, met: roll <= 75 }; }
