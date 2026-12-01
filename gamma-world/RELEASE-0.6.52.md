# Gamma World v0.6.52 — Random encounters: the times made right

Baseline: v0.6.51.

## What was wrong
A random-encounter 6 books the encounter for an hour of that day or night (d12). If travel stopped before that hour, nothing said the encounter was still to come. It came on the next step past that hour, which looked as if the 6 had been lost. Three more problems:
- **Wrong log times.** Every check was stamped with the time the step ended. One long step could put a night check and a day check under the same time, hours after either was made.
- **Fights at the end of the step.** An encounter due partway through a step was fought at the end of the step, hours later.
- **Stale bookings.** An encounter booked before the party went into Eden Valley or a facility came the moment it left, days later.

## Now
- **Check times:** each check is logged at the time it was made, the start of the day or night, or when travel entered it.
- **Booked encounters are named:** a 6 for a later hour says when, e.g. "an encounter in hour 2 of the day (07:00), if the party is still on the road then".
- **Meeting time:** an encounter due partway through a step is met at its hour. The clock stops there, and the time not travelled doesn't count toward fatigue.
- **Dropped bookings:** a booking is dropped when the party goes into a settlement or facility, or when its day or night ends before travel resumes. The journal says so.
- **Cryptic Alliance:** a daily meeting is met at the start of that day's travel.
- **Clock fix:** the clock can now step back across midnight. A negative time used to come out wrong.
- **Hiring text:** it now says hirelings are paid by the week, as they have been since the 2e wage ruling. It used to say "each dawn".

## Files
- `packages/gamma-world-rules/wandering.js`: `advanceWandering` returns when each check was made (`check.made`) and when a due encounter happens (`at`); it drops stale bookings (`expired`).
- `gamma-world/play.js`: timed log lines; the clock stops at an encounter; bookings dropped on going inside; wage text.
- `gamma-world/game-log.js`: a line can carry its own game time.
- `gamma-world/scenes.js`: `addMinutes` with negative minutes.
- New `test/wandering-times.test.js` (5 tests). Suite: 313 passing.
