// The combat bar's keys and each character's bar layout (v0.6.84).
// Keys are kept for this browser (graycloak.gw.combatKeys): slot -> key name, e.g. "Digit7" or "Shift+Digit1".
// A layout is kept per character (graycloak.gw.bar.<id>): { slots: { '7': actionId, 's1': null (kept empty), ... } }.
import { SPECIAL_SLOTS } from '../packages/gamma-world-rules/index.js';
import { loadLetters } from './grid-adapter.js';

const KEYS_STORE = 'graycloak.gw.combatKeys';
export const BAR_PREFIX = 'graycloak.gw.bar.';
export const ALL_SLOTS = Object.freeze(['1', '2', '3', '4', '5', '6', ...SPECIAL_SLOTS]);
export const DEFAULT_COMBAT_KEYS = Object.freeze(Object.fromEntries(ALL_SLOTS.map(s => [s, s.startsWith('s') ? `Shift+Digit${s.slice(1)}` : `Digit${s}`])));
const RESERVED = new Set(['space', 'escape', 'enter', 'tab', 'home', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'k', 'p', 'i', 'm', 'j', 't', 'f']);

// The key an event names: Shift and the key, digits by their position on the keyboard so Shift+1 is not "!".
export function eventKey(e) {
    const code = String(e?.code ?? ''), raw = String(e?.key ?? '');
    let base = /^Digit[0-9]$/.test(code) ? code : /^[0-9]$/.test(raw) ? `Digit${raw}` : /^F([1-9]|1[0-2])$/.test(raw) ? raw : raw.length === 1 ? raw.toLowerCase() : '';
    if (!base) return '';
    return e?.shiftKey ? `Shift+${base}` : base;
}
export function keyLabel(k) { return String(k ?? '').replace(/Digit/g, '').replace('Shift+', '⇧'); }
function reserved(k) {
    const base = k.replace(/^Shift\+/, '');
    return RESERVED.has(base) || Object.values(loadLetters('square')).includes(base) || Object.values(loadLetters('hex')).includes(base);
}
export function validateCombatKeys(keys) {
    const out = {}, seen = new Set();
    for (const s of ALL_SLOTS) {
        const k = String(keys?.[s] ?? '').trim();
        if (!k) { out[s] = ''; continue; }
        if (!/^(Shift\+)?(Digit[0-9]|F([1-9]|1[0-2])|[a-z]|[-=[\];',./`\\])$/.test(k)) throw Error(`Slot ${s.replace('s', 'second row ')}: ${keyLabel(k)} cannot be used.`);
        if (reserved(k)) throw Error(`${keyLabel(k)} is already used for moving, targeting or a window.`);
        if (seen.has(k)) throw Error(`${keyLabel(k)} is set for two slots.`);
        seen.add(k); out[s] = k;
    }
    return out;
}
export function loadCombatKeys() {
    try { const v = JSON.parse(globalThis.localStorage?.getItem(KEYS_STORE) ?? 'null'); if (v) return validateCombatKeys({ ...DEFAULT_COMBAT_KEYS, ...v }); } catch { /* back to the defaults */ }
    return { ...DEFAULT_COMBAT_KEYS };
}
export function saveCombatKeys(keys) { const v = validateCombatKeys(keys); globalThis.localStorage?.setItem(KEYS_STORE, JSON.stringify(v)); return v; }
export function resetCombatKeys() { globalThis.localStorage?.removeItem?.(KEYS_STORE); return { ...DEFAULT_COMBAT_KEYS }; }
// The slot a key press is for, or null.
export function slotForEvent(e, keys = loadCombatKeys()) {
    const k = eventKey(e);
    if (!k) return null;
    return ALL_SLOTS.find(s => keys[s] === k) ?? null;
}

export function loadBarLayout(owner) {
    try { const v = JSON.parse(globalThis.localStorage?.getItem(BAR_PREFIX + owner) ?? 'null'); if (v && typeof v.slots === 'object') return v; } catch { /* none */ }
    return { slots: {} };
}
export function saveBarLayout(owner, layout) { try { globalThis.localStorage?.setItem(BAR_PREFIX + owner, JSON.stringify(layout)); } catch { /* storage full or off */ } return layout; }
// Put an action in a slot (null keeps the slot empty, undefined gives it back to automatic filling). An action moves:
// it leaves any other slot it held.
export function assignSlot(owner, slot, actionId) {
    const l = loadBarLayout(owner), slots = { ...l.slots };
    if (actionId) for (const [k, v] of Object.entries(slots)) if (v === actionId) slots[k] = null;
    if (actionId === undefined) delete slots[slot]; else slots[slot] = actionId;
    return saveBarLayout(owner, { ...l, slots });
}
