# Slice 24G combat audit

Base commit 98861dc on main. Run the Python browser checks from gcc/tests with Playwright Chromium installed.

| Area | Finding and change |
| --- | --- |
| Roster | A saved position could put a guard from another scene into the fight. Check the posted scene and level, exclude carried, fallen and dead members, and retain the existing quest, recovery and proximity checks. |
| Map and tracker | Companions who stay nearby outside combat now appear dimmed with a sitting out label. Only participants can receive Act now. |
| Turn handoff | A callback alone could not survive a reload. Store interrupted actors in order, prevent circular switches and restore the pending turns from the checkpoint. |
| Automatic actions | Switching to standing orders now records the henchman's action. Delayed initiative callbacks check the battle identity. |
| Pathfinding | Two functions shared the name stuck. Give the blocked companion message its own function, separate from monster status checks. |
| Road test | Choose Fight through the encounter UI, including the peaceful confirmation when present. |

## Verification

- participation24g.py covers roster exclusions, control switches, reload and replacement combat.
- combat22c.py covers enemy and henchman turns, spell references, continuation and cleanup in scene and road fights.
- declare24a.py and tracker24c.py cover declarations and tracker lifecycle.

These are offline browser tests. Live multiplayer and a full independent playthrough remain untested. Older checkpoints without the interrupted actor list cannot reconstruct a handoff already lost before this release.
