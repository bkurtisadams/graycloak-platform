// Content schemas: every creature, alliance, artifact, robot and shop entry the game reads is checked against one of
// these before play. A field spec is [type, required?] or a function returning an error string. No dependencies.
const T = {
    string: v => typeof v === 'string' && v.trim() !== '',
    int: v => Number.isInteger(v),
    number: v => typeof v === 'number' && Number.isFinite(v),
    bool: v => typeof v === 'boolean',
    array: v => Array.isArray(v),
    object: v => v !== null && typeof v === 'object' && !Array.isArray(v)
};
const oneOf = (...values) => v => values.includes(v) ? '' : `must be one of ${values.join(', ')}`;
const between = (lo, hi) => v => Number.isInteger(v) && v >= lo && v <= hi ? '' : `must be an integer ${lo}-${hi}`;
const dice = v => T.object(v) && T.int(v.count) && v.count >= 0 && T.int(v.sides) && v.sides > 0 ? '' : 'must be { count, sides }';
const range = v => T.object(v) && T.number(v.effective) && v.effective > 0 && T.number(v.max) && v.max >= v.effective ? '' : 'must be { effective, max } in meters';

export const KINDS = Object.freeze({
    creature: {
        key: ['string', true], name: ['string', true], source: oneOf('game', 'gcc'),
        kind: ['string', true], intelligent: ['bool', true], ac: between(1, 10),
        hd: v => v == null || (Number.isInteger(v) && v > 0) ? '' : 'must be a positive integer or null (fixed hit points)',
        hp: v => v == null || (Number.isInteger(v) && v > 0) ? '' : 'must be a positive integer or null (hit dice)',
        move: v => T.object(v) && ['ground', 'fly', 'swim'].every(k => v[k] == null || (T.number(v[k]) && v[k] >= 0)) ? '' : 'must be { ground, fly, swim } meters per round or null',
        ms: v => v == null || between(3, 18)(v) === '' ? '' : 'must be 3-18 or null',
        attacks: ['array', true], mutations: ['array', true], traits: ['array', true]
    },
    alliance: {
        id: ['string', true], name: ['string', true], members: ['array', true], aims: ['string', true],
        opposes: ['array', true], friendlyWith: ['array', true], technology: oneOf('shuns', 'uses', 'hoards', 'worships', 'destroys'),
        groupSize: v => v == null || (T.object(v) && T.int(v.min) && v.min > 0) ? '' : 'must be { min, max? } or null'
    },
    artifact: {
        id: ['string', true], name: ['string', true], category: oneOf('pistol', 'rifle', 'energy-weapon', 'grenade', 'bomb', 'missile', 'armor', 'vehicle', 'device', 'medical'),
        chart: oneOf('A', 'B', 'C'), xp: v => Number.isInteger(v) && v >= 0 ? '' : 'must be experience points (integer)',
        wc: v => v == null || between(1, 16)(v) === '' ? '' : 'must be weapon class 1-16 or null',
        range: v => v == null || range(v) === '' ? '' : range(v),
        damage: v => v == null || dice(v) === '' || (T.object(v) && (T.int(v.points) || T.string(v.effect))) ? '' : 'must be dice, { points } or { effect }',
        power: v => v == null || (T.object(v) && T.string(v.cell) && T.int(v.cells ?? 1)) ? '' : 'must be { cell, cells?, life? } or null',
        ac: v => v == null || between(1, 10)(v) === '' ? '' : 'must be armour class 1-10 or null',
        complexity2e: v => v == null || /^[A-H]I{1,3}$/.test(v) ? '' : 'must be a 2e code such as DIII or null'
    },
    robot: {
        id: ['string', true], name: ['string', true], power: ['array', true], sensors: ['array', true],
        stage: v => v == null || between(1, 5)(v) === '' ? '' : 'must be an I.D. stage 1-5 or null (no vocal control)',
        hp: v => v === null || (Number.isInteger(v) && v > 0) ? '' : 'must be hit points, or null for a unit that cannot be attacked', ac: v => v === null || between(1, 10)(v) === '' ? '' : 'must be armour class 1-10, or null for a unit that cannot be attacked',
        attackable: ['bool', true],
        kph: v => v == null || (T.number(v) && v >= 0) ? '' : 'must be kilometers per hour or null',
        xp: v => v == null || (Number.isInteger(v) && v >= 0) ? '' : 'must be experience points or null', chart: oneOf('B', 'C')
    },
    shopItem: {
        id: ['string', true], name: ['string', true], kind: oneOf('weapon', 'armor', 'item', 'mount', 'transport'),
        domars: v => Number.isInteger(v) && v > 0 ? '' : 'must be a price in domars', gold: v => v == null || (Number.isInteger(v) && v > 0) ? '' : 'must be gold pieces or null'
    }
});

// Errors for one record, as "field: problem" strings. An empty list means the record is valid.
export function check(kind, record) {
    const spec = KINDS[kind];
    if (!spec) throw Error(`Unknown content kind: ${kind}`);
    if (!T.object(record)) return ['record: must be an object'];
    const errors = [];
    for (const [field, rule] of Object.entries(spec)) {
        const value = record[field];
        if (typeof rule === 'function') { const e = rule(value); if (e) errors.push(`${field}: ${e}`); continue; }
        const [type, required] = rule;
        if (value === undefined || value === null) { if (required) errors.push(`${field}: required`); continue; }
        if (!T[type](value)) errors.push(`${field}: must be ${type}`);
    }
    return errors;
}
// Checks a whole collection: every record valid and keys unique. Returns { ok, errors: ["<key> field: problem"] }.
export function checkAll(kind, records, keyField = kind === 'creature' ? 'key' : 'id') {
    const errors = [], seen = new Set();
    for (const r of records) {
        const key = r?.[keyField] ?? '?';
        if (seen.has(key)) errors.push(`${key} ${keyField}: duplicate`);
        seen.add(key);
        for (const e of check(kind, r)) errors.push(`${key} ${e}`);
    }
    return { ok: errors.length === 0, errors };
}
