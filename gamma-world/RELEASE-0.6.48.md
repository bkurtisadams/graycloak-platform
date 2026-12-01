# Gamma World v0.6.48 — The facility template

Baseline: v0.6.47. A facility (ruin, complex, installation, lair) is now authored as data: an ASCII map and a legend. One set of instance rules decides what comes back between visits. The Ancient annex is the first facility built this way and plays exactly as before.

## Authoring a facility (`gamma-world/facility.js`)
```js
const VAULT = build(facility({
    id: 'test-vault', name: 'Test vault', parent: 'eden-valley', rev: 1,
    map: [
        '#########',
        'E..d..g.#',
        '#.,#..;.#',
        '#h.#.c.R#',
        '####L####',
    ],
    legend: {
        E: { site: { id: 'door-out', name: 'Way out', kind: 'exit', to: 'eden-valley', arrive: 'complex', label: 'Leave' } },
        d: { object: { id: 'inner-door', kind: 'door', name: 'Inner door', open: false } },
        c: { object: { id: 'crate', kind: 'container', name: 'Supply crate', restock: true, items: [...] } },
        L: { object: { id: 'cache', kind: 'container', name: 'Sealed cache', items: [...] } },
        g: { spawn: { id: 'guard-a', route: [[0, 0], [0, 1]] } },
        h: { spawn: { id: 'guard-b' } },
        R: { spawn: { id: 'warden', group: 'robots' } },
    },
    groups: [
        { id: 'default', creature: 'badder', disposition: 'hostile', detectionMeters: 9 },
        { id: 'robots', creature: 'security-robotoid', definition: robotDefinition('security-robotoid'), disposition: 'neutral' },
    ],
    respawn: { creatures: 7, containers: 30 },
    clearedFlag: 'vaultCleared',
}));
```
- **Map:** `#` (or a blank) is wall, `.` floor, `,` light cover, `;` heavy cover. Any other character is a legend entry, and its square is floor.
- **Legend entries:**
  - `site`: exits, places, ruins.
  - `object`: doors, with or without security, and containers, with items and optionally `hidden` or `restock`.
  - `hazard`: pits, or radiation. Radiation can cover several squares with `area: true`.
  - `spawn`: a creature in a group. Its patrol `route` is given as offsets from where it starts.
- **Groups:** a group may carry its own creature `definition`, such as a robot from `content/robot-foes.js`.
- **Mistakes** are reported with the square: ragged rows, unknown or doubled characters, legend entries left off the map, and groups with no one in them.
- **Order:** things keep their legend order. That order names the creatures ("Badder 1", "Badder 2").

## Instance rules (referee policy, 1 Dec 2026)
Each character (later, each party) has a private copy of a facility, per the "mixed areas" decision. What it found, opened, looted and killed is kept on its save.
- **Inhabitants come back** after `respawn.creatures` days away (the annex: 7), fully and with fresh hit points. The remains of the old ones are gone.
- **Cleared for good:** when every hostile inhabitant is dead, `clearedFlag` is set (the annex: `annexCleared`) and they never come back. Neutral inhabitants don't count.
- **Containers marked `restock`** fill again after `respawn.containers` days. Authored loot never comes back.
- **Lasting state:** doors stay as they were left, and hidden things once found stay found.
- Visits and the day the party last left are kept in `entry.facilities[id]`. The journal reports returns, restocks and clears.

## The Ancient annex
Rewritten as a 24 × 16 ASCII map with the template. The walls, sites, objects, hazards, inhabitants and patrols are identical, and it keeps revision 4, so saved annex state carries over. One change: the old definition had light cover on a wall square at (19,5), which no one could stand on. It is dropped.

## Files
- New `gamma-world/facility.js`: `facility`, `enterFacility`, `leaveFacility`, `markCleared`, `isCleared`.
- `gamma-world/scenes.js`: the annex built from the template.
- `gamma-world/play.js`: facility rules applied when entering and leaving; the cleared check after fights.
- `gamma-world/living-encounters.js`: a group's own creature `definition`.
- New `test/facility.test.js` (6 tests). Suite: 293 passing.

## Not yet
- Shared world flags across players (they need the server); for now the flags live on each character's save.
- How a programmed security robotoid joins fights between others inside a facility. It can be placed as a neutral guard.
- Image backgrounds for facilities. The template takes the map grid; an image can be added the way Eden Valley's is.
