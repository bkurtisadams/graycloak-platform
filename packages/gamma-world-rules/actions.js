// Shared availability policy; actual commands remain validated by encounter.js.
import { availableActions, interactivePlan, canParley, meetingOptions, willForceState, canBeBound } from './encounter.js';
import { activeCombatant } from './combat-sequence.js';
import { getWeapon } from './equipment.js';
import { antidoteChance } from './index.js';
import { poisonOf, helplessOf } from './conditions.js';
export const isTextEntry = target => !!target?.closest?.('input,select,textarea,[contenteditable]:not([contenteditable="false"])');
const status = (id, label, visible, reason = '', extra = {}) => ({ id, label, visible, enabled: visible && !reason, reason, ...extra });
export function combatActions(s, targetId) {
    const p = activeCombatant(s);
    if (!p)
        return [];
    const meet = meetingOptions(s);
    if (meet) {
        const choice = (id, label, visible, name) => status(id, label, visible, '', { command: { type: 'meet', choice: name } });
        return [choice('attack', 'Attack', true, 'attack'), choice('parley', 'Talk', meet.talk, 'talk'), choice('gift', meet.talk ? 'Offer a gift and talk' : 'Make another offer', meet.gift, 'gift'), choice('flee', 'Back away', true, 'leave'),
            status('throw', 'Throw', false), status('bind', 'Bind wounds', false), status('endTurn', 'End Turn', true, 'Decide how to meet them first')];
    }
    const list = availableActions(p), active = s.status === 'active', weapon = p.equipment?.weaponId && getWeapon(p.equipment.weaponId), mode = ['arrow', 'crossbow', 'sling-stone', 'sling-bullet'].includes(p.equipment?.weaponId) ? 'missile' : 'melee';
    const check = (id, label, action, attackMode, visible = true) => { let reason = ''; if (visible) {
        try {
            interactivePlan(s, action, targetId, attackMode);
        }
        catch (e) {
            reason = e.message;
        }
    } return status(id, label, visible, reason, { command: { type: 'attack', action, targetId, mode: attackMode } }); };
    const result = [check('attack', p.natural ? 'Natural attack' : weapon ? `Attack · ${weapon.name}` : 'Attack', p.natural ? 'natural' : 'weapon', p.natural ? 'melee' : mode, !!weapon || !!p.natural), check('throw', 'Throw', 'weapon', 'missile', !!weapon && mode === 'melee' && weapon.range !== null)];
    for (const a of list.filter(a => !['weapon', 'advance', 'rest', 'bind', 'flee', 'rouse', 'tieUp', 'finish', ...(p.natural ? ['natural'] : [])].includes(a.id)))
        if (a.id !== 'knockout') result.push(check(a.id, a.label, a.id));
    // Rouse a companion or tie up a foe: shown only when someone unconscious lies beside the fighter, who is the one meant.
    // A paralysis rod's victim (unconscious and paralysed) can be tied up but not roused.
    const beside = (t, mine) => t.id !== p.id && t.hp > 0 && !t.captive && Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) <= 1 && (mine ? helplessOf(t)?.why === 'unconscious' : canBeBound(t));
    for (const [id, label, mine] of [['rouse', 'Rouse', true], ['tieUp', 'Tie up', false]]) {
        if (!list.some(a => a.id === id)) continue;
        const who = s.actors.find(t => beside(t, mine) && (t.side === p.side) === mine);
        if (!who) continue;
        let reason = ''; try { interactivePlan(s, id, who.id); } catch (e) { reason = e.message; }
        result.push(status(id, `${label} ${who.name}`, true, reason, { command: { type: 'attack', action: id, targetId: who.id } }));
    }
    // The killing blow (Kurt, 17 Dec 2026): shown when a helpless or bound foe lies beside the fighter.
    if (list.some(a => a.id === 'finish')) {
        const who = s.actors.find(t => t.side !== p.side && t.hp > 0 && !t.fled && (t.captive || canBeBound(t)) && Math.max(Math.abs(t.x - p.x), Math.abs(t.y - p.y)) <= 1);
        if (who) { let reason = ''; try { interactivePlan(s, 'finish', who.id); } catch (e) { reason = e.message; } result.push(status('finish', `Killing blow: ${who.name}`, true, reason, { command: { type: 'attack', action: 'finish', targetId: who.id } })); }
    }
    // Will Force does not take the round's action (encounter.js willForceState).
    const will = willForceState(p, s);
    // GW 2e: either +1 to hit, or the effects of mutations used meanwhile doubled (offered when the fighter has a power).
    if (will && active) {
        result.push(status('mental-49', 'Will Force: +1 to hit', true, will.ready ? '' : will.reason, { command: { type: 'willForce', mode: 'hit' } }));
        if (list.some(x => /^(physical|plant)-|^mental-24$/.test(x.id))) result.push(status('mental-49-double', 'Will Force: double mutations', true, will.ready ? '' : will.reason, { command: { type: 'willForce', mode: 'double' } }));
    }
    // The knock-out blow (GW 2e), after the fighter's own powers so their keys stay where they were.
    if (list.some(a => a.id === 'knockout')) result.push(check('knockout', 'Knock out', 'knockout', p.natural ? 'melee' : mode));
    if (s.sequence) result.push(check('rest', 'Rest / wait', 'rest'));
    result.push(check('bind', 'Bind wounds', 'bind', undefined, !!p.bleeding), check('flee', 'Withdraw', 'flee'), status('parley', 'Parley', canParley(s), '', { command: { type: 'parley' } }), status('endTurn', 'End Turn', true, active ? '' : 'Encounter ended', { command: { type: 'end' } }));
    // Poisoned with a D result: each antidote carried may be tried, at the printed chance, until the 2 rounds run out.
    if (active && poisonOf(p)) for (const n of [...new Set(p.antidotes ?? [])].sort((a, b) => antidoteChance(poisonOf(p).intensity, b) - antidoteChance(poisonOf(p).intensity, a)))
        result.push(status(`antidote-${n}`, `Antidote ${n} (${antidoteChance(poisonOf(p).intensity, n)}%)`, true, s.turn?.action ? 'Your action has already been used' : '', { command: { type: 'antidote', intensity: n } }));
    return result;
}
export function worldActions({ entry, character, site, moving = false }) {
    const c = character, e = entry, locked = !c ? 'Select a character' : c.hp <= 0 ? 'Character is deceased' : e.encounter || e.pendingEncounter ? 'Resume encounter first' : '';
    // Quest progress is a flag (entry.quests), not the presence of an item; devices are any carried artifact.
    const devices = (e?.inventory ?? []).filter(i => i.artifact).map(i => i.artifact), searched = !!e?.quests?.outpostSearched || !!e?.inventory?.some(i => i.id === 'outpost-device');
    return [status('interact', site?.kind === 'exit' ? site.label : site?.talkLabel && ['town', 'place'].includes(site.kind) ? site.talkLabel : site?.kind === 'town' ? 'Talk' : site?.kind === 'encounter' ? 'Investigate clearing' : 'Search outpost', !!site && (site.kind !== 'place' || !!site.talkLabel) && !(site.kind === 'encounter' && e?.clearingResolved) && !(site.kind === 'ruin' && searched), locked), status('resume', 'Resume encounter', !!(e?.encounter || e?.pendingEncounter)), status('experiment', 'Experiment', devices.some(a => !a.identified), locked), status('install', 'Install hydrogen cell', devices.some(a => a.identified) && !!e?.inventory?.some(i => i.id === 'hydrogen-cell'), locked), status('stop', 'Stop', moving)];
}
// Slots retain order even if temporarily disabled. Unsupported/passive mutations never become commands.
export function powerSlots(actions, preferred = []) { const powers = actions.filter(a => !['attack', 'throw', 'bind', 'flee', 'parley', 'gift', 'rest', 'endTurn'].includes(a.id) && a.visible); const late = ['knockout', 'rouse', 'tieUp', 'finish'], ids = [...new Set([...preferred, ...powers.map(a => a.id).filter(id => !late.includes(id)), ...late])]; return ids.map(id => powers.find(a => a.id === id)).filter(Boolean); }
// The combat bar: every action keeps its key for the whole fight. A slot that cannot be used stays in place, greyed, with the reason.
const BAR = [['1', 'attack', 'Attack'], ['2', 'throw', 'Throw'], ['3', 'bind', 'Bind'], ['4', 'antidote', 'Antidote'], ['5', 'parley', 'Parley'], ['6', 'flee', 'Withdraw']];
const MEETING_BAR = [['1', 'attack', 'Attack'], ['2', 'parley', 'Talk'], ['3', 'gift', 'Gift'], ['4', 'flee', 'Back away']];
export const SPECIAL_SLOTS = Object.freeze(['7', '8', '9', '0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's0']);
const IDLE = { attack: 'No weapon in hand', throw: 'Nothing in hand to throw', bind: 'No bleeding wound to bind', antidote: 'Not poisoned, or no antidote carried', parley: 'No parley is possible now' };
export function combatBar(actions, options = {}) {
    const l = combatLayout(actions, options);
    return [...l.core, ...l.special.filter(s => s.id), ...l.more];
}
// The bar in its parts: core actions on 1-6; the special slots (7-0 and the second row) holding mutations and other
// actions, placed by the player's layout ({ slot: actionId, or null for a slot kept empty }) or filled in order; and
// what did not fit (`more`, without a key).
export function combatLayout(actions, { preferred = [], meeting = false, layout = null } = {}) {
    const by = id => actions.find(a => a.id === id);
    const slot = (key, id, label, a) => ({ key, id: a?.id ?? id, label, action: a?.visible ? a : null, enabled: !!a?.visible && a.enabled, reason: a?.visible ? a.reason : IDLE[id] ?? 'Not available' });
    if (meeting)
        return { core: MEETING_BAR.map(([key, id, label]) => slot(key, id, label, by(id))).filter(s => s.action), special: [], more: [] };
    const doses = actions.filter(a => a.id.startsWith('antidote-') && a.visible), dose = doses.find(a => a.enabled) ?? doses[0];
    const core = BAR.map(([key, id, label]) => id === 'antidote' ? slot(key, id, dose ? dose.label.replace(/ \(.*$/, '') : label, dose) : slot(key, id, label, by(id)));
    const powers = powerSlots(actions, preferred).filter(a => !a.id.startsWith('antidote-')), placed = new Map(), used = new Set();
    for (const key of SPECIAL_SLOTS) {
        const want = layout?.[key];
        if (want === null) placed.set(key, null);
        else if (want && !used.has(want) && powers.some(a => a.id === want)) { placed.set(key, want); used.add(want); }
    }
    const rest = powers.filter(a => !used.has(a.id));
    // Only the first row fills itself; the second row holds what the player put there.
    for (const key of SPECIAL_SLOTS.filter(k => !k.startsWith('s'))) if (!placed.has(key) && rest.length) placed.set(key, rest.shift().id);
    const special = SPECIAL_SLOTS.map(key => { const a = powers.find(p => p.id === placed.get(key)); return a ? { ...slot(key, a.id, a.label, a), row: key.startsWith('s') ? 2 : 1 } : { key, id: null, label: '', action: null, enabled: false, reason: 'Empty slot', row: key.startsWith('s') ? 2 : 1 }; });
    return { core, special, more: rest.map(a => slot('', a.id, a.label, a)), powers: powers.map(a => ({ id: a.id, label: a.label })) };
}
