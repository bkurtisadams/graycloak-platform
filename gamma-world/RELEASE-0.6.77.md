# Gamma World v0.6.77 — The robotoid steps into fights

Kurt's ruling (3 Dec 2026): the annex's security robotoid steps into a fight beside it and subdues whoever struck
first; attacking under its eye makes you kill-on-sight to it, as in the old MMOs.

## Added
- **Guards standing by.** A scene group can carry `intervenes: <metres>`. When a fight starts within that distance of
  the survivor or the foes, the guard joins the fight **standing by**: on the map and in the tracker ("Standing by"),
  but it takes no turns and cannot be targeted. The annex robotoid has 9 m (three squares), which takes in the Badder
  that patrols beside the security door.
- **It steps in against whoever strikes first.** The first attack in the fight decides:
  - the survivor's side struck first: the robotoid turns on the survivor and companions ("steps in to subdue Quill
    and companions, who struck first") and is **provoked**;
  - the foes struck first: it fights on the survivor's side, on its own (the same AI as companions), and shows in the
    Party frames for that fight.
- **Provoked stays provoked.** A robotoid turned on the survivor is hostile to them from then on: it attacks on sight
  when it sees them, wherever it stands. Each survivor has their own copy of the annex, so it stays friendly to others.

## Notes
- Its paralysis rods do no damage; a survivor left helpless by them is subdued as before.
- Withdrawing from the fight holds everyone off until out of sight, the robotoid included.

## Files
`packages/gamma-world-rules/`: `encounter.js`, `combat-sequence.js`, `package.json`, `test/living-encounters.test.js`,
`test/combat-scene.test.js`; `gamma-world/`: `living-encounters.js`, `scenes.js`, `combat-scene.js`, `version.js`,
`README.md`, `RELEASE-0.6.77.md`; `gamma-world/functions/package.json`.

## Deploy
`gamma-world\functions\deploy.bat`.
