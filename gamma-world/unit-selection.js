// UI selection is independent of targeting and of the rules engine's acting unit.
export function createUnitSelection(initial = null) {
    let id = initial;
    return { get id() { return id; }, select(next) { id = next ?? null; } };
}
