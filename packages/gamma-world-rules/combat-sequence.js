// Side initiative is authoritative; Dexterity ordering within a side is an explicit referee convention.
export const eligibleCombatant = a => !!a && !a.fled && !a.standby && (a.hp > 0 || a.dying);
export function activationQueue(actors, first, meeting = false) {
    const side = first === 'right' ? 'right' : 'left';
    return actors.filter(eligibleCombatant).sort((a,b) =>
        (meeting ? Number(b.id === 'player') - Number(a.id === 'player') : 0) ||
        Number(b.side === side) - Number(a.side === side) || b.attributes.DX - a.attributes.DX || a.id.localeCompare(b.id)).map(a => a.id);
}
export function freshTurn(a) {
    return { moved: 0, action: null, queued: null, origin: {x:a.x,y:a.y}, pace:'normal' };
}
export function activeCombatant(s) {
    return s?.actors.find(a => a.id === (s.sequence ? s.sequence.activeId : 'player'));
}

// Prevent changing the equipment underlying an already queued simultaneous action.
export function hasDeclaredAction(s,id) {
    return !!(s?.sequence && (s.sequence.activeId===id && s.turn?.queued || s.sequence.declarations.some(d=>d.id===id)));
}
