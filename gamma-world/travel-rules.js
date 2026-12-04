// Travel on the open maps, as the browser and the server both run it (v0.6.60). No storage and no page in here: an
// entry goes in, the next entry comes out with what happened. play.js runs it for a character played offline; the
// server (functions/gw-service.mjs, ops 'travel' and 'camp') runs it with its own dice for a character kept online.
// Moving inside a facility (interior maps, with their searching and sneaking) is not here: it stays in play.js.
//
// A result is { entry, logs: [{ text, at }], stop, say }. `at` is the clock (total minutes) a line happened at, or
// null for "now". `stop` is why walking stopped early: 'encounter' (a fight is waiting: pendingEncounter is set),
// 'avoided' (something was met that cannot be played yet; the party kept its distance), 'collapse' (no rest in two
// days: the survivor slept where they stood), 'blocked', or null.
import { progressQuests } from './quests.js';
import * as gw from '../packages/gamma-world-rules/index.js';
import { specialEncounter, allianceEncounter } from '../packages/gamma-world-rules/content/specials.js';
import { ALLIANCES } from '../packages/gamma-world-rules/content/alliances.js';
import { allianceDailyCheck } from '../packages/gamma-world-rules/content/territory.js';
import { addMinutes, clockOf } from './scenes.js';
import { characterFor } from './settlement.js';
import { advanceLiving, explorationPath, activeSceneActors } from './living-encounters.js';
import { hazardStep, radiationAt } from './discovery.js';
import { party, payWages } from './party.js';

export const PACES = ['travel', 'search'];
export const clockTotal = e => (e.days ?? 0) * 1440 + (e.minutes ?? 360);
export const hhmm = total => { const m = ((total % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const options = o => ({ pace: o?.pace === 'search' ? 'search' : 'travel', forced: !!o?.forced });

// Walking minutes for one step, before any stop for sleep. A step along an old road or trail goes faster (travel.js).
// On route maps it is the terrain's rate (1 km a turn in mountains or swamp to 8 km in the open); the slowest member
// of the party sets the pace.
export function walkMinutes(entry, sc, from, p, { pace = 'travel', halved = false } = {}) {
    const load = Math.min(gw.loadMultiplier(characterFor(entry)), ...(entry.party ?? []).filter(m => !m.dead).map(m => gw.loadMultiplier(gw.withLoad(m.character, m.owned, m.inventory))));
    if (!(sc.route && sc.terrain)) return Math.max(sc.minutesPerCell ? 1 : 0, Math.round((sc.minutesPerCell ?? 0) * (sc.layout === 'hex' ? 1 : Math.hypot(p.x - from.x, p.y - from.y)) / gw.PACE[pace] * (halved ? 2 : 1) / load));
    const a = sc.ways?.[from.y * sc.cols + from.x], b = sc.ways?.[p.y * sc.cols + p.x], way = a && b ? (a === 'road' && b === 'road' ? 'road' : 'trail') : null;
    return gw.travelMinutes(sc.cellMeters / 1000, gw.wayRate(gw.routeRate(sc.terrain[p.y * sc.cols + p.x], pace), way, gw.routeRate('clear', pace)), { halved, multiplier: load });
}
// The party camps when four route turns have passed without rest, unless it is on a forced march; then it keeps going,
// at half rate once exhausted.
export function stepPlan(entry, sc, p, o = {}, awake = entry.awake ?? 0, from = entry.position) {
    const { pace, forced } = options(o);
    return gw.marchTime(walkMinutes(entry, sc, from, p, { pace, halved: forced && gw.restState(awake).exhausted }), awake, { forced });
}
// A legal step: the way there is exactly one step, around walls and anyone standing in the way (the play screen's test).
export function legalStep(entry, sc, p) {
    if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= sc.cols || p.y >= sc.rows) return false;
    return explorationPath(sc, activeSceneActors(entry, sc), entry.position, p)?.length === 1;
}

// Hirelings are paid for each day that passes.
export function payDays(entry, beforeDay, logs) {
    const days = (entry.days ?? 0) - beforeDay;
    if (days <= 0 || !party(entry).some(m => m.role === 'hireling')) return entry;
    const paid = payWages(entry, days);
    for (const line of paid.news) logs.push({ text: line, at: null });
    return { ...entry, domars: paid.entry.domars, party: paid.entry.party };
}

// Route movement through uncharted country: one d6 check each day and each night, a six is an encounter (ENCOUNTERS).
// A slow step can run through more than one day or night: each period entered gets its own check, in order. Near an
// alliance's territory: 75% a day of meeting its representatives, besides the table (CRYPTIC ALLIANCES).
export function wanderCheck(entry, sc, from, o = {}, rng = Math.random) {
    const { pace } = options(o), logs = [], log = (text, at = null) => logs.push({ text, at });
    const species = characterFor(entry)?.species ?? 'psh';
    const to = clockTotal(entry);
    let r = null, t = from, state = entry.wandering ?? null, allianceMet = null, allianceDay = entry.allianceDay ?? null;
    const near = sc.alliances?.[entry.position.y * sc.cols + entry.position.x] ?? null;
    while (t < to) {
        const end = Math.min(to, gw.travelPeriod(t).start + gw.PERIOD - 1);
        r = gw.advanceWandering(state, t, end, rng);
        state = r.state;
        if (r.expired != null) log(`The encounter due at ${hhmm(r.expired)} never came: the party was off the road.`, t);
        if (r.check) log(`Random encounter check (${r.check.night ? 'night' : 'day'}): d6 = ${r.check.roll}${r.check.roll !== 6 ? ', none' : r.due ? `, an encounter in hour ${r.check.hour} of the ${r.check.night ? 'night' : 'day'}` : `, an encounter in hour ${r.check.hour} of the ${r.check.night ? 'night' : 'day'} (${hhmm(r.check.at)}), if the party is still on the road then`}.`, r.check.made);
        const day = Math.floor(gw.travelPeriod(t).index / 2);
        if (near && allianceDay !== day && !r.due) {
            allianceDay = day;
            const a = ALLIANCES.find(x => x.id === near.id), d = allianceDailyCheck(rng);
            log(`${a.name} ${near.inside ? 'territory' : 'territory nearby'}: d100 = ${d.roll}${d.met ? ', their people are about' : ', none met today'} (75% a day).`, Math.max(t, gw.travelPeriod(t).start));
            if (d.met) { allianceMet = a; break; }
        }
        if (r.due) break;
        t = end + 1;
    }
    // An encounter partway through a step: the party meets it then, not at the end of the step (the clock stops there).
    const dueAt = r?.due ? r.at : allianceMet ? Math.max(t, gw.travelPeriod(t).start) : null;
    const back = dueAt == null ? 0 : clockTotal(entry) - dueAt;
    let e = { ...entry, wandering: state, allianceDay };
    if (back > 0) e = { ...addMinutes(e, -back), awake: Math.max(0, (entry.awake ?? 0) - back) };
    const meet = pending => ({ entry: { ...e, pendingEncounter: { ...pending, site: 'wandering', unwary: pace === 'travel' } }, logs, stop: 'encounter', say: null });
    if (allianceMet) {
        const sp = allianceEncounter(species, rng, allianceMet), count = Math.min(sp.count, 8);
        log(`Cryptic Alliance: ${sp.count} ${sp.definition.plural}${count < sp.count ? ` (${count} take the field, the rest stand off)` : ''}. ${sp.definition.notes}`);
        return meet({ creature: sp.key, definition: sp.definition, count, ...(sp.hostile ? { hostile: true } : {}) });
    }
    if (!r?.due) return { entry: e, logs, stop: null, say: null };
    const i = e.position.y * sc.cols + e.position.x, place = sc.places?.find(p => p.x === e.position.x && p.y === e.position.y);
    const key = gw.tableKey(sc.encounters, { terrain: sc.terrain[i], hazard: sc.hazards?.[i], feature: place?.kind }), met = gw.rollEncounter(sc.encounters, key, rng);
    const where = `${sc.terrainNames?.[sc.terrain[i]] ?? sc.terrain[i]}, ${key} table`;
    if (met.creature === 'No Encounter') { log(`Encounter (${where}): d20 = ${met.roll}, no encounter.`); return { entry: e, logs, stop: null, say: null }; }
    const playable = sc.bestiary && gw.playableCreature(sc.bestiary, met.creature);
    // Tribesmen, Androids and Cryptic Alliances are built from the content data (content/specials.js).
    const special = !playable && specialEncounter(met.creature, met.number, species, rng, sc.alliances?.[i]?.id ?? null);
    if (special?.robot && !special.definition) {
        log(`Encounter (${where}): d20 = ${met.roll}, Robotic Unit: d18 = ${special.robot.roll}, a ${special.robot.name.toLowerCase()} (${special.robot.mode}). Robots other than the security robotoid are not played yet; you keep your distance and travel on.`);
        return { entry: e, logs, stop: 'avoided', say: `${clockOf(e).text}. You came upon a ${special.robot.name.toLowerCase()} and kept your distance. Click a destination to continue.` };
    }
    if (special?.robot) {
        log(`Encounter (${where}): d20 = ${met.roll}, Robotic Unit: d18 = ${special.robot.roll}, a ${special.robot.name.toLowerCase()}, ${special.robot.mode === 'wild' ? 'wild: its circuits are damaged and it attacks' : 'programmed: it patrols and subdues violence'}. ${special.definition.notes}`);
        return meet({ creature: special.key, definition: special.definition, count: 1, ...(special.hostile ? { hostile: true } : {}) });
    }
    if (special) {
        const n = special.count, count = Math.min(n, 8);
        log(`Encounter (${where}): d20 = ${met.roll}, ${met.creature}: ${n} ${n === 1 ? special.definition.name : special.definition.plural}${count < n ? ` (${count} take the field, the rest stand off)` : ''}. ${special.definition.notes}`);
        return meet({ creature: special.key, definition: special.definition, count, ...(special.hostile ? { hostile: true } : {}) });
    }
    const count = Math.min(met.number ?? 1, 8);
    if (!playable) {
        const why = met.creature === 'Cryptic Alliance' ? 'which alliance is per the referee\'s map' : met.creature === 'Tribesmen' ? `a band of ${met.number}` : `${met.number ?? 1} sighted`;
        log(`Encounter (${where}): d20 = ${met.roll}, ${met.creature} (${why}). This encounter cannot be played yet; you avoid it and travel on.`);
        return { entry: e, logs, stop: 'avoided', say: `${clockOf(e).text}. You came upon ${met.creature} and kept your distance. Click a destination to continue.` };
    }
    log(`Encounter (${where}): d20 = ${met.roll}, ${met.creature}, ${met.number ?? 1} appearing${count < (met.number ?? 1) ? ` (${count} take the field)` : ''}. ${playable.definition.notes ?? ''}`);
    return meet({ creature: playable.key, definition: playable.definition, count });
}

// Searching finds what travelling walks past: a lair, vault or other unmarked feature in the hex entered.
function discover(entry, sc, pace, logs) {
    if (pace !== 'search') return entry;
    const here = (sc.secrets ?? []).filter(x => x.x === entry.position.x && x.y === entry.position.y && !(entry.found ?? []).includes(x.id));
    if (!here.length) return entry;
    for (const x of here) logs.push({ text: `Searching the ${sc.terrainNames?.[sc.terrain[x.y * sc.cols + x.x]]?.toLowerCase() ?? 'ground'}, you find ${x.name} (${x.kind}). It is marked on your map.`, at: null });
    return { ...entry, found: [...(entry.found ?? []), ...here.map(x => x.id)] };
}

// The day's rest: two route turns of sleep. Without it travel is at half rate and combat fatigue doubles; after two days
// of exertion the referee "may have to enforce this rule by declaring the players unconscious".
export function camp(entry, sc, o = {}, rng = Math.random, { forced = false } = {}) {
    if (!forced && radiationAt(sc, entry.position).length) return { entry, logs: [], stop: 'blocked', say: 'This location is unsafe for sleeping. Move away first.' };
    if (entry.encounter || entry.pendingEncounter) return { entry, logs: [], stop: 'blocked', say: 'Finish the encounter first.' };
    if (characterFor(entry).hp <= 0) return { entry, logs: [], stop: 'blocked', say: 'This character is dead.' };
    const from = clockTotal(entry), logs = [];
    let e = addMinutes({ ...entry, awake: 0 }, gw.REST_MINUTES);
    if (radiationAt(sc, entry.position).length) { const h = hazardStep(e, sc, characterFor(e), gw.REST_MINUTES * 60, rng); e = h.entry; for (const n of h.news) logs.push({ text: n, at: null }); }
    e = payDays(e, Math.floor(from / 1440), logs);
    const name = characterFor(e).name || 'the survivor';
    logs.push({ text: forced ? `After two days without rest ${name} collapses and sleeps for two route turns. ${clockOf(e).text}.` : `Slept for two route turns (8 hours). ${clockOf(e).text}.`, at: null });
    if (sc.encounters) { const w = wanderCheck(e, sc, from, o, rng); return { entry: w.entry, logs: [...logs, ...w.logs], stop: w.stop ?? (forced ? 'collapse' : null), say: w.say }; }
    return { entry: e, logs, stop: forced ? 'collapse' : null, say: null };
}

// Waiting where the survivor stands (v0.6.73, Kurt's call 3 Dec 2026): the clock runs on without sleep, so fatigue still
// builds; hirelings are paid for each day begun; out on a map with encounters the wait is checked like a night's camp.
export const WAIT_CHOICES = Object.freeze([[60, '1 hour'], [240, '4 hours'], ['morning', 'until morning'], [1440, '1 day']]);
export function waitMinutes(entry, choice) { if (choice !== 'morning') return Number(choice); const t = clockTotal(entry) % 1440; return t < 360 ? 360 - t : 1440 - t + 360; }
export function wait(entry, sc, choice, o = {}, rng = Math.random) {
    if (entry.encounter || entry.pendingEncounter) return { entry, logs: [], stop: 'blocked', say: 'Finish the encounter first.' };
    if (characterFor(entry).hp <= 0) return { entry, logs: [], stop: 'blocked', say: 'This character is dead.' };
    const minutes = Math.round(waitMinutes(entry, choice));
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return { entry, logs: [], stop: 'blocked', say: 'Wait from 1 minute to a day.' };
    const from = clockTotal(entry), logs = [];
    let e = addMinutes({ ...entry, awake: (entry.awake ?? 0) + minutes }, minutes);
    if (radiationAt(sc, entry.position).length) { const h = hazardStep(e, sc, characterFor(e), minutes * 60, rng); e = h.entry; for (const n of h.news) logs.push({ text: n, at: null }); }
    e = payDays(e, Math.floor(from / 1440), logs);
    const h = +(minutes / 60).toFixed(1);
    logs.push({ text: `Waited ${minutes >= 60 ? `${h} hour${h === 1 ? '' : 's'}` : `${minutes} minute${minutes === 1 ? '' : 's'}`}. ${clockOf(e).text}.`, at: null });
    const rested = restCheck(e, sc, o, rng, logs);
    if (rested.stop) return rested;
    e = rested.entry;
    if (sc.encounters) { const w = wanderCheck(e, sc, from, o, rng); return { entry: w.entry, logs: [...rested.logs, ...w.logs], stop: w.stop ?? null, say: w.say }; }
    return { entry: e, logs: rested.logs, stop: null, say: null };
}

// No rest in four route turns: half rate and doubled combat fatigue; after two days the survivor collapses.
export function restCheck(entry, sc, o, rng, logs) {
    const state = gw.restState(entry.awake ?? 0);
    if (state.collapse) { const s = camp(entry, sc, o, rng, { forced: true }); return { entry: s.entry, logs: [...logs, ...s.logs], stop: s.stop ?? 'collapse', say: s.say }; }
    let e = entry;
    if (state.exhausted && !e.tiredTold) { e = { ...e, tiredTold: true }; logs.push({ text: 'No rest in four route turns: travel is at half rate and combat fatigue is doubled until you sleep.', at: null }); }
    if (!state.exhausted && e.tiredTold) e = { ...e, tiredTold: false };
    return { entry: e, logs, stop: null, say: null };
}

// One step into a neighbouring cell of an open map (not a facility's interior).
export function travelStep(entry, sc, p, o = {}, rng = Math.random) {
    const opts = options(o), logs = [];
    if (entry.encounter || entry.pendingEncounter) return { entry, logs, stop: 'blocked', say: 'Finish the encounter first.' };
    if (characterFor(entry).hp <= 0) return { entry, logs, stop: 'blocked', say: 'This character is dead.' };
    if (sc.interior) throw Error('Moving inside a facility is played in the browser.');
    if (!legalStep(entry, sc, p)) return { entry, logs, stop: 'blocked', say: 'You cannot go that way.' };
    const from = clockTotal(entry), plan = stepPlan(entry, sc, p, opts);
    const moved = addMinutes({ ...entry, position: { x: p.x, y: p.y }, steps: (entry.steps ?? 0) + 1, awake: plan.awake }, plan.total);
    const lived = advanceLiving(moved, sc);
    let e = lived.entry;
    if (lived.detected) {
        e = payDays(e, Math.floor(from / 1440), logs);
        logs.push({ text: `Alert! ${lived.detected.name} detects the party. ${e.pendingEncounter?.hostile ? 'Combat begins.' : 'Resolve the encounter.'}`, at: null });
        return { entry: e, logs, stop: 'encounter', say: null };
    }
    if (plan.camps) logs.push({ text: `Made camp ${plan.camps === 1 ? 'once' : plan.camps + ' times'} on the way: two route turns of sleep each.`, at: null });
    e = payDays(e, Math.floor(from / 1440), logs);
    if (sc.encounters) {
        const w = wanderCheck(e, sc, from, opts, rng);
        logs.push(...w.logs);
        if (w.stop) return { entry: w.entry, logs, stop: w.stop, say: w.say };
        e = w.entry;
    }
    e = discover(e, sc, opts.pace, logs);
    const r = restCheck(e, sc, opts, rng, logs);
    // Arriving somewhere may finish a quest step (quests.js).
    const q = progressQuests(r.entry);
    return q.news.length ? { ...r, entry: q.entry, logs: [...r.logs, ...q.news.map(text => ({ text, at: null }))] } : r;
}

// A route of steps, walked until it ends or something stops it. { entry, logs, walked: [positions], stop, say }.
export function walkRoute(entry, sc, route, o = {}, rng = Math.random) {
    let e = entry;
    const logs = [], walked = [];
    for (const p of route ?? []) {
        const r = travelStep(e, sc, p, o, rng);
        logs.push(...r.logs);
        if (r.stop === 'blocked') return { entry: e, logs, walked, stop: 'blocked', say: r.say };
        e = r.entry; walked.push({ x: e.position.x, y: e.position.y });
        if (r.stop) return { entry: e, logs, walked, stop: r.stop, say: r.say };
    }
    return { entry: e, logs, walked, stop: null, say: null };
}
