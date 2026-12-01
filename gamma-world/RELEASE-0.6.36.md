# v0.6.36 — Exploration and Discovery

Based on the supplied v0.6.35 complete archive. No changes to the external GCC files. Existing local-world state is preserved; Annex scene revision increases from 2 to 3 to introduce authored features. Discovery records are additive and keyed by scene ID.

## What's new
- `discovery.js`: wall/door-aware sight, remembered cells, persistent discoveries and hazard state, search and perception hints, environmental exposure.
- The Annex exploration map distinguishes currently visible, remembered and unexplored terrain. Hidden actors are not drawn; the minimap excludes unknown walls and landmarks. Route previews use explored cells for long routes. The underlying map remains authoritative for collisions.
- Search Area takes 10 seconds, advances patrols and exposes concealed objects and environmental clues. The concealed service panel contains maintenance notes; discovery does not automatically transfer loot. Journal lists observed named sites and discovered objects/hazards.
- The Annex has a one-use floor trap (6 HP base damage) and a four-square residual radiation zone (intensity 3). Known hazards are outlined in amber. Hazard encounters interrupt automatic travel. Radiation checks use the existing character hazard matrix, with damage, mutation, defect or death outcomes; new mutations use the existing seven-day manifestation queue.
- Heightened Balance avoids the floor trap; Heightened Touch expands search reach; Heightened Hearing and Smell give generic hints about unseen beings; Heightened Vision extends sight, and Vision Defect reduces it. Mutation coverage records updated to partial, not full implementation.
- Local World Laboratory has direct start fixtures for the entrance, concealed panel, trap and radiation, plus a mutation fixture switch. The radiation fixture pacifies the guards solely for repeatability. No campaign saves are touched.

## RAW versus referee policy
The supplied first-edition text describes Heightened Balance, Hearing (60 m), Smell (60 m), Touch and Vision (3 km), Vision Defect, radiation matrix and one ten-second melee round of exposure. These inform the implementation. Normal indoor sight of 30 m, deterministic searches within 3 m (6 m with Heightened Touch), a ten-second search, generic sensory hints, one-use floor trap and its damage, and the Annex hazard layout are automated-referee choices. Radiation is counted in ten-second intervals while occupying affected cells; a completed movement step is charged to its destination cell and partial exposure resets when leaving the source. The warning placard provides an authored clue rather than granting a radiation-detection ability.

## Test instructions
Open Rules Lab > Local world laboratory. Select a start fixture. For the panel, search and loot it, then simulate save/reload and check it remains empty. For the pit, step south once with and without the mutation fixture. For radiation, search at the warning placard, step south into the zone and search again to accumulate exposure. Check HP, discovery records and hazard messages. Reset between runs. On the campaign map, enter the Annex, explore and check the Journal, leave and return to verify persistence.

## Validation and limits
- 217 application/rules tests passed, including 10 new discovery tests; one preexisting suite (`scenes.test.js`) could not load `gcc/gw-authored.js` from the supplied archive. All three lobby tests passed. JavaScript syntax checks passed.
- Chromium navigation was blocked by `ERR_BLOCKED_BY_ADMINISTRATOR`; live layout and pointer behavior remain unverified.
- Fog is local to authored exploration scenes (currently the Annex) and exploration mode; the combat board still displays its normal tactical field. This is not multiplayer security or a server-side visibility system.
- Environmental exposure currently applies to the player survivor during local movement, searches and object interactions; companion/NPC environmental damage and combat-round environmental checks are not yet implemented. Voluntary sleep on radiation tiles is refused; forced collapse resolves exposure. General action time integration (dialogue, other utilities), lighting, weather, poison traps, disarming, acoustic obstruction, wind/tracking, climbing and the remaining sensory powers are deferred. No generalized procedural trap system or treasure generation was added.
- Robot radiation tolerance remains a referee ruling, consistent with the existing rules engine. The pit is an authored single-use hazard, not a permanent obstacle. Discovering it does not automatically make walking onto it safe.

Next milestone: v0.6.37 Technology and Ancient Security.
