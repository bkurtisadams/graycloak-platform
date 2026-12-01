// Bestiary: the GCC map's creature list (gcc/gw-creatures.js, window.GWCreatures.creatures) turned into checked game
// records. The GCC file stays the one source, shared with the campaign map; this adapter only reads it.
// Movement is meters per melee round (PLAY OF THE GAME: "The movement rates listed in the CREATURES section are the
// normal movement rates"; a man moves 12 m a round).
import { findCreature, playableCreature } from '../wandering.js';
import { CREATURES } from '../encounter.js';

// Encounter-table results that are not single bestiary entries (ENCOUNTERS TABLE notes).
export const SPECIAL_RESULTS = Object.freeze({
    'No Encounter': 'nothing',
    'Tribesmen': 'band',            // "a wandering band of 1-100 (2d10) Pure Strain Humans or humanoids"
    'Cryptic Alliance': 'alliance', // "per the referee's map (see CRYPTIC ALLIANCES)"
    'Robotic Unit': 'robot',        // one of ROBOTIC UNITS
    'Android': 'android'            // thinker, worker or warrior
});
export const ANDROIDS = Object.freeze(['Android (Thinker)', 'Android (Worker)', 'Android (Warrior)']);

const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const firstInt = s => { const m = /(\d+)/.exec(String(s ?? '')); return m ? Number(m[1]) : null; };

export function parseMove(raw) {
    const s = String(raw ?? '').trim();
    const water = /(\d+)\s*\(water\)/i.exec(s), land = /(\d+)\s*\(land\)/i.exec(s), fly = /(\d+)\s*\(fly/i.exec(s);
    if (water || land || fly) return { ground: land ? +land[1] : null, fly: fly ? +fly[1] : null, swim: water ? +water[1] : null, special: null };
    const split = /^(\d+)\s*\/\s*(\d+)$/.exec(s);          // "3/16": ground / flying
    if (split) return { ground: +split[1], fly: +split[2], swim: null, special: null };
    if (/^\d+$/.test(s)) return { ground: +s, fly: null, swim: null, special: null };
    if (/^(n\/a|none)/i.test(s) || s === '') return { ground: 0, fly: null, swim: null, special: s && !/^n\/a$/i.test(s) ? s : null };
    return { ground: null, fly: null, swim: null, special: s };   // telekinetic flight, teleportation
}
export function parseAttack(a) {
    const text = `${a.n ?? ''} ${a.d ?? ''}`, d = String(a.d ?? '');
    const roll = /^(\d+)d(\d+)/.exec(d), intensity = /intensity (\d+)/i.exec(d), reach = /\((\d+)\s*m\)|(\d+)\s*m\b(?! radius)/i.exec(d), radius = /(\d+)\s*m radius/i.exec(d);
    return {
        name: a.n, raw: d,
        dice: roll ? { count: +roll[1], sides: +roll[2] } : null,
        intensity: intensity ? +intensity[1] : null,
        poison: /poison/i.test(text), paralytic: /paraly/i.test(text), radiation: /radiat|radioactive/i.test(text),
        weapon: /by weapon/i.test(d), range: reach ? +(reach[1] ?? reach[2]) : null, radius: radius ? +radius[1] : null
    };
}
export function normalizeCreature(c) {
    const fixed = /hp/i.test(String(c.hd)), ms = typeof c.ms === 'number' ? c.ms : firstInt(c.ms);
    return {
        key: slug(c.name), name: c.name, source: 'gcc', kind: c.kind, role: c.role ?? null, intelligent: !!c.intelligent, size: c.size ?? null,
        ac: typeof c.ac === 'number' ? c.ac : firstInt(c.ac), acPrinted: typeof c.ac === 'number' ? null : String(c.ac), hd: fixed ? null : c.hd, hp: fixed ? firstInt(c.hd) : null, move: parseMove(c.move),
        ms: ms >= 3 && ms <= 18 ? ms : null, attacks: (c.attacks ?? []).map(parseAttack), mutations: [...(c.mutations ?? [])], traits: [...(c.traits ?? [])], note: c.note ?? ''
    };
}
// The whole bestiary, each record marked with how the tactical engine can play it today:
// 'hand-built' (encounter.js CREATURES), 'auto' (read from its attacks by playableCreature) or 'not yet'.
export function buildBestiary(gccList) {
    return gccList.map(c => {
        const r = normalizeCreature(c), hand = Object.keys(CREATURES).find(k => slug(CREATURES[k].name) === r.key);
        r.engine = hand ? 'hand-built' : playableCreature(gccList, c.name) ? 'auto' : 'not yet';
        return r;
    });
}
// What an encounter-table entry names: a special result, or the bestiary entry (or entries, for Android) it means.
export function resolveTableName(gccList, name) {
    if (SPECIAL_RESULTS[name] === 'android') return { kind: 'android', creatures: ANDROIDS.map(n => findCreature(gccList, n)).filter(Boolean) };
    if (SPECIAL_RESULTS[name]) return { kind: SPECIAL_RESULTS[name], creatures: [] };
    const c = findCreature(gccList, name);
    return c ? { kind: 'creature', creatures: [c] } : { kind: 'unknown', creatures: [] };
}
