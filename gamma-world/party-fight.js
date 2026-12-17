// A party's fight (v0.6.63): one fight for every player character in the party, on the server.
//
// The fight is kept once, in the form the combat engine knows: the member who met the encounter is 'player', every
// other member is an ally 'pc-<id>' (pc: true), and every fighter on the party's side carries the member it belongs to
// (memberId). Each player is shown the fight with their own character as 'player' (viewFor), so the play screen works
// as it does alone; what a player sends is turned back (fromView).
//
// state.party: { begin, members, at, missed, away, targets }: who began it, the members, when the current turn began
// (server time), turns missed in a row, who is away (3 missed), and each player's last target (for a missed turn).
import * as gw from '../packages/gamma-world-rules/index.js';
import { fighterOf, fightField, fightResult, fightCost } from './fight-rules.js';
import { partyFor } from './party.js';

export const TURN_SECONDS = 30, AWAY_AFTER = 3;
export const pcId = memberId => `pc-${memberId}`;

// Renames ids everywhere in a value (ids are whole strings; names and log text are not ids).
function mapIds(v, map) {
    if (typeof v === 'string') return Object.hasOwn(map, v) ? map[v] : v;
    if (Array.isArray(v)) return v.map(x => mapIds(x, map));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mapIds(x, map)]));
    return v;
}
// In a member's view their own character is 'player' and the one who began the fight is 'pc-<begin>'.
const toView = (state, m) => ({ player: pcId(state.party.begin), [pcId(m)]: 'player' });
const fromViewMap = (state, m) => ({ player: pcId(m), [pcId(state.party.begin)]: 'player' });
// The fight as one member sees it.
export function viewFor(state, memberId) {
    if (!state?.party || state.party.begin === memberId) return state;
    const v = mapIds(state, toView(state, memberId));
    // Radiation results are each fighter's own.
    if (v.pendingEffects) v.pendingEffects = v.pendingEffects.filter(e => (e.actorId ?? 'player') === 'player');
    return v;
}
// What a member sends, in their view, as the fight is kept.
export const fromView = (value, memberId, state) => !state?.party || state.party.begin === memberId ? value : mapIds(value, fromViewMap(state, memberId));
export const memberOf = (state, actor) => actor?.memberId ?? (actor?.id === 'player' ? state.party?.begin : null);
export const activeActor = s => s?.sequence?.activeId ? s.actors.find(a => a.id === s.sequence.activeId) : null;

// The party meets an encounter: everyone fights, with their companions. entries: { id: entry } of every member;
// beginId: who met it (it is in their records). { state }.
export function partyBegin(entries, beginId, rng = Math.random, now = Date.now()) {
    const first = entries[beginId];
    if (first.encounter) throw Error('A fight is already in progress.');
    const pending = first.pendingEncounter;
    if (!pending) throw Error('No encounter is waiting.');
    const others = Object.keys(entries).filter(id => id !== beginId);
    const base = fighterOf(first);
    const own = partyFor(first, base).map(c => ({ c, memberId: beginId }));
    const theirs = others.flatMap(id => { const pc = fighterOf(entries[id]); return [{ c: pc, memberId: id, pc: true }, ...partyFor(entries[id], pc).map(c => ({ c, memberId: id }))]; });
    const allies = [...theirs.filter(x => x.pc), ...own, ...theirs.filter(x => !x.pc)];
    const fresh = gw.createEncounter(base, {
        unwary: !!pending.unwary, allies: allies.map(x => x.c), rng,
        definition: pending.definition ?? null, creature: pending.creature ?? 'badder', count: pending.count ?? 1,
        surprisePossible: true, meeting: !pending.hostile, intelligentMorale: true,
        clock: ((first.days ?? 0) * 1440 + (first.minutes ?? 360)) * 60, field: fightField(first, rng),
    });
    if (pending.site) fresh.site = pending.site;
    // The allies were placed in order: name the player characters and say whose each fighter is.
    fresh.actors.find(a => a.id === 'player').memberId = beginId;
    allies.forEach((x, i) => { const a = fresh.actors.find(y => y.id === `ally-${i + 1}`); a.memberId = x.memberId; if (x.pc) { a.id = pcId(x.memberId); a.pc = true; a.ally = false; } });
    fresh.party = { begin: beginId, members: [beginId, ...others], at: now, missed: {}, away: {}, targets: {} };
    return { state: gw.beginSequenced(fresh, { rng }) };
}

// The fight's result for every member, as each sees it: wounds, antidotes, companions, radiation, where they stand,
// and at the end experience shared among the player characters still standing. { id: entry }, with each entry's
// encounter the fight as kept (not a member's view), or null when it is over.
export function partyResults(entries, next, previous, callerId, cost = 0, rng = Math.random) {
    const out = {}, over = next.status !== 'active';
    const pcs = next.party.members.map(id => next.actors.find(a => memberOf(next, a) === id && (a.id === 'player' || a.pc))).filter(Boolean);
    const standing = pcs.filter(a => a.hp > 0), share = over && next.status === 'victory' && next.xpAwarded ? Math.floor(next.xpAwarded / Math.max(1, standing.length)) : 0;
    for (const [id, entry] of Object.entries(entries)) {
        const v = viewFor(next, id), pv = previous ? viewFor(previous, id) : null, me = v.actors.find(a => a.id === 'player');
        if (over && next.status === 'victory') {
            // The engine gave the whole award to 'player' (who began it): everyone gets an even share instead.
            const before = id === next.party.begin ? me.experience - (next.xpAwarded ?? 0) : me.experience;
            me.experience = before + (me.hp > 0 ? share : 0);
        }
        // A member who is down when others still stand is not 'defeated' alone: the party's result is everyone's.
        // previous null: the fight was over the moment it began (a meeting that ended at once).
        const e = previous ? fightResult({ ...entry, encounter: previous }, v, { ...pv, round: previous.round, seconds: previous.seconds, revision: previous.revision }, id === callerId ? cost : 0, rng)
            : fightResult({ ...entry, encounter: null }, v, null, 0, rng);
        // How it ended, for a member whose screen was waiting on someone else's turn.
        out[id] = { ...e, encounter: over ? null : structuredClone(next), ...(over ? { lastFight: { status: next.status, round: next.round, log: v.log.slice(-12) } } : {}) };
    }
    return out;
}

// The server's turns: the foes, and members who are away, until it is a present player's turn (or the fight ends).
// command(state, c) applies one engine command and returns the next state (keeping state.party).
export function playServerTurns(state, command) {
    for (let i = 0; i < 200 && state.status === 'active'; i++) {
        const a = activeActor(state);
        if (!a) break;
        // The foes, and a fighter on the party's side who is no player's (a guard who stepped in), play themselves.
        if (a.side !== 'left' || !memberOf(state, a)) { state = command(state, { type: state.turn?.action ? 'end' : 'ai' }); continue; }
        if (!state.party.away[memberOf(state, a)]) break;
        const was = a.id;
        if (!state.turn?.action) state = command(state, autoCommand(state, a));
        if (state.status === 'active' && state.sequence?.activeId === was) state = command(state, { type: 'end' });
    }
    return state;
}
// What a missed turn does: the character attacks the target its player last chose, if it can; otherwise it holds.
export function autoCommand(state, actor) {
    const target = state.party?.targets?.[memberOf(state, actor)];
    const acts = gw.combatActions(state, target && state.actors.some(a => a.id === target && a.hp > 0 && !a.fled) ? target : null);
    const attack = target ? acts.find(a => a.id === 'attack' && a.visible && a.enabled) : null;
    if (attack) return attack.command;
    const rest = acts.find(a => a.id === 'rest' && a.enabled);
    return rest ? rest.command : { type: 'end' };
}
