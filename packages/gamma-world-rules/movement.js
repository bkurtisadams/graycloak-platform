// Printed ten-second melee movement guidelines. Maximum speed is not a charge bonus.
export const MOVEMENT_PACES = Object.freeze({ normal: 1, trot: 4 / 3, charge: 2, maximum: 5 });
export function robotMetersPerRound(kph) {
    if (!Number.isFinite(kph) || kph < 0) throw new RangeError('Robot speed must be nonnegative');
    return kph * 2.8;
}
export function movementMeters(normal, pace = 'normal', modifier = 1) {
    if (!Object.hasOwn(MOVEMENT_PACES, pace)) throw new RangeError('Unknown pace');
    if (!Number.isFinite(normal) || normal < 0 || !Number.isFinite(modifier) || modifier < 0) throw new RangeError('Invalid movement rate');
    return normal * MOVEMENT_PACES[pace] * modifier;
}
// A robot's printed kph rating is a speed, not a biological walking rate. Do not multiply it by five.
export function baseMovement(actor) {
    return actor.species === 'robot' && actor.robotKph != null ? robotMetersPerRound(actor.robotKph) : actor.normalMove ?? 12;
}
