// Timed effects on a combatant (v0.6.75), kept in one list: a.conditions. In the manner of Foundry's active effects,
// but with a fixed set of changes rather than paths into the data, so each one can be ruled on and tested.
//
//   { kind, label, source?, ends: { round } | { seconds }, changes?: { hitModifier }, data }
//
// kind: one condition of a kind at a time; a new one replaces the old (no stacking; ruling still open).
// ends: the fight clock at which it ends: { round: n } ends when the round counter reaches n, { seconds: n } when the
//   fight's seconds reach n (10 seconds a melee round). A condition with no end stays until removed.
// changes: modifiers the attack rolls add up (hitModifier). data: what the condition itself needs (who, intensity).
//
// Kinds so far: 'exposed' (data {}; +3 to hit against), 'helpless' (paralysed, stunned or unconscious: no actions, not a target; data { why, until }),
// 'poisoned' (an antidote is needed before the deadline; data { intensity, deadline, stone }), 'willForce' (data
// { until, mode, bonus }). The data keeps the shape the old single fields had, so older saves read the same.

export const conditionsOf = a => a?.conditions ?? [];
export const conditionOf = (a, kind) => conditionsOf(a).find(c => c.kind === kind) ?? null;
export function addCondition(a, c) { a.conditions = [...conditionsOf(a).filter(x => x.kind !== c.kind), c]; return c; }
export function removeCondition(a, kind) { const had = conditionOf(a, kind); a.conditions = conditionsOf(a).filter(x => x.kind !== kind); return had; }
// The sum of one change over every condition on the combatant, and the same as labelled card modifiers.
export const conditionChange = (a, key) => conditionsOf(a).reduce((t, c) => t + (c.changes?.[key] ?? 0), 0);
export const conditionMods = (a, key = 'hitModifier') => conditionsOf(a).filter(c => c.changes?.[key]).map(c => [c.label, c.changes[key]]);
export const conditionEnded = (c, s) => c.ends?.round != null ? s.round >= c.ends.round : c.ends?.seconds != null ? s.seconds >= c.ends.seconds : false;
// Remaining time, for the frames and tooltips: { rounds } or { seconds }, or null for no end.
export const conditionLeft = (c, s) => c.ends?.round != null ? { rounds: Math.max(0, c.ends.round - s.round) } : c.ends?.seconds != null ? { seconds: Math.max(0, c.ends.seconds - s.seconds) } : null;

// Views by kind, reading an older save's single fields too (a.helpless, a.poisoned, a.willForce).
export const helplessOf = a => conditionOf(a, 'helpless')?.data ?? a?.helpless ?? null;
export const poisonOf = a => conditionOf(a, 'poisoned')?.data ?? a?.poisoned ?? null;
export const willForceOf = a => conditionOf(a, 'willForce')?.data ?? a?.willForce ?? null;

const cap = w => w[0].toUpperCase() + w.slice(1);
export const helplessCondition = (why, until, source = null) => ({ kind: 'helpless', label: cap(why), ...(source ? { source } : {}), ends: { seconds: until }, data: { why, until } });
export const poisonCondition = (intensity, deadline, stone = false, source = null) => ({ kind: 'poisoned', label: stone ? 'Poisoned (petrifying)' : 'Poisoned', ...(source ? { source } : {}), ends: { round: deadline }, data: { intensity, deadline, stone } });
// Trying to knock someone out (GW 2e TAKING PRISONERS): attacks against the attacker get +3 to hit until their next
// turn, read as the next round.
export const exposedCondition = round => ({ kind: 'exposed', label: 'Exposed (knock-out attempt)', ends: { round: round + 1 }, changes: { hitAgainst: 3 }, data: {} });
export const willForceCondition = (until, mode) => ({ kind: 'willForce', label: 'Will Force', source: 'mental-49', ends: { round: until + 1 }, ...(mode === 'hit' ? { changes: { hitModifier: 1 } } : {}), data: { until, mode, bonus: mode === 'hit' ? 1 : 0 } });

// An older fight's single fields become conditions (a fight saved mid-way before v0.6.75). Will Force's +1 was then
// folded into the character's effects; it is taken back out, as the condition now carries it.
export function migrateConditions(s) {
    for (const a of s.actors ?? []) {
        if (a.helpless) addCondition(a, helplessCondition(a.helpless.why, a.helpless.until));
        if (a.poisoned) addCondition(a, poisonCondition(a.poisoned.intensity, a.poisoned.deadline, !!a.poisoned.stone));
        if (a.willForce) {
            if (a.willForce.bonus) a.effects = { ...a.effects, hitModifier: (a.effects?.hitModifier ?? 0) - a.willForce.bonus };
            addCondition(a, willForceCondition(a.willForce.until, a.willForce.mode));
        }
        delete a.helpless; delete a.poisoned; delete a.willForce;
    }
    return s;
}

// For the frames: an icon (hud.css ico-*) and a line of text with the time left on the fight clock.
export const CONDITION_ICONS = Object.freeze({ helpless: 'stop', poisoned: 'poison', willForce: 'power', exposed: 'attack' });
export const conditionIcon = c => CONDITION_ICONS[c.kind] ?? 'power';
const span = sec => { const m = Math.ceil(sec / 60), h = Math.floor(m / 60), r = m % 60; return sec < 60 ? `${sec} seconds` : h ? `${h} hour${h === 1 ? '' : 's'}${r ? ` ${r} minute${r === 1 ? '' : 's'}` : ''}` : `${m} minute${m === 1 ? '' : 's'}`; };
export function conditionText(c, s) {
    const left = conditionLeft(c, s), time = !left ? '' : left.rounds != null ? `${left.rounds} round${left.rounds === 1 ? '' : 's'}` : span(left.seconds);
    if (c.kind === 'poisoned') return `Poisoned: ${time} more to take an antidote`;
    if (c.kind === 'willForce') return `Will Force: ${c.data?.mode === 'double' ? 'mutations doubled' : '+1 to hit'}, ${time} left`;
    if (c.kind === 'helpless') return `${c.label}: ${time} left`;
    if (c.kind === 'exposed') return 'Exposed: +3 to hit this fighter until their next turn (knock-out attempt)';
    return time ? `${c.label}: ${time} left` : c.label;
}
