// Game content: book data owned by the game (alliances, artifacts, robots, trade goods) plus the campaign map's
// bestiary and encounter tables read through an adapter. checkContent() validates everything the game will read.
import { checkAll } from './schema.js';
import { ALLIANCES, withRegions } from './alliances.js';
import { ARTIFACTS } from './artifacts.js';
import { ROBOT_UNITS } from './robots.js';
import { TRADE_GOODS } from './trade.js';
import { buildBestiary, resolveTableName } from './bestiary.js';
import { getWeapon, getArmor } from '../equipment.js';
export * from './schema.js';
export * from './alliances.js';
export * from './artifacts.js';
export * from './robots.js';
export * from './trade.js';
export * from './bestiary.js';
export * from './specials.js';
export * from './territory.js';
export * from './robot-foes.js';

// Trade goods named after a game weapon or armour take its name from there.
export const tradeGoods = () => TRADE_GOODS.map(t => t.name ? t : { ...t, name: t.kind === 'weapon' ? getWeapon(t.id).name : getArmor(t.id).name });

// Everything in one place. `map` is the campaign map's data: { creatures: GWCreatures.creatures, encounters: GWEncounterData }.
export function loadContent(map = {}) {
    const creatures = map.creatures ? buildBestiary(map.creatures) : [];
    return { creatures, alliances: withRegions(ALLIANCES, map.encounters?.CRYPTIC_ALLIANCES), artifacts: ARTIFACTS, robots: ROBOT_UNITS, trade: tradeGoods() };
}
// Validates all content and checks every name the encounter tables can roll. Returns { ok, errors, unresolved }.
export function checkContent(map = {}) {
    const c = loadContent(map), errors = [];
    for (const [kind, list] of [['creature', c.creatures], ['alliance', c.alliances], ['artifact', c.artifacts], ['robot', c.robots], ['shopItem', c.trade]]) errors.push(...checkAll(kind, list).errors.map(e => `${kind} ${e}`));
    const unresolved = [];
    if (map.creatures && map.encounters) for (const [table, rows] of Object.entries(map.encounters.ENCOUNTER_TABLES))
        for (const row of rows) if (resolveTableName(map.creatures, row.creature).kind === 'unknown') unresolved.push(`${table}: ${row.creature}`);
    return { ok: !errors.length && !unresolved.length, errors, unresolved };
}
// How much of the content the tactical engine can play today, for the coverage report.
export function coverage(map = {}) {
    const { creatures } = loadContent(map), by = k => creatures.filter(c => c.engine === k).map(c => c.name);
    return { creatures: { total: creatures.length, handBuilt: by('hand-built'), auto: by('auto'), notYet: by('not yet') } };
}
