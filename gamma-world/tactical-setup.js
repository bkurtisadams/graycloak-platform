// Practice-only scenario controls. No campaign writes or global RNG replacement.
export function seededRandom(seed) {
    let n = 2166136261;
    for (const c of String(seed)) { n ^= c.codePointAt(0); n = Math.imul(n, 16777619); }
    return () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function moveStagedActor(state, id, x, y) {
    if (state.turn || state.status !== 'active') throw Error('Placement is only available before combat');
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= state.width || y >= state.height) throw Error('Outside the scene');
    if (!state.actors.some(a => a.id === id)) throw Error('Select a combatant first');
    if (state.blocked.some(b => b.x === x && b.y === y) || state.actors.some(a => a.id !== id && a.x === x && a.y === y && !a.fled)) throw Error('That square is occupied or blocked');
    return { ...state, actors: state.actors.map(a => a.id === id ? { ...a, x, y } : a) };
}
