# EF3 — Lighting and fuel

Apply OSRIC v1.1039.52 to 8b77528 at the repository root. Publish the game,
map, sheet and scripts together. Refresh open tabs. No Firestore rules change
or manual character conversion is needed.

## Behavior

The shared lighting module uses EF1/EF2 instance IDs and absolute campaign
deadlines for torches, lanterns and the implemented Light spell. A partially
used torch keeps its remaining fuel when put out. Relighting creates a new
instance. Each lantern pint has its own interval on the same item. Available
oil is consumed in the existing order. A large time jump records each refill
and burnout at its own minute. Travel reports are sorted across carriers.

Equipment carries the timed record in st.lightFx. The remaining burn and
fuel fields keep gear, saves and older displays compatible. Existing lit
equipment starts from its remaining supply on adoption. The original ignition
time of a legacy light cannot be inferred. Spell rows keep their prior until,
off and caster metadata. Light uses its timed record for visibility and
retains the game's existing recast, suppression, dispel and duration controls.
New records are indexed in the owning campaign effects book. Use the game
controls for source changes rather than editing the index directly.

The tactical scene uses the light radius and beam on the source, including
lit equipment on personal companions. The map accounts for elapsed fuel.
Existing fixed map lights, Frost Brand glow, detection rules and inactive
inventory restrictions remain separate. This release adds no new spells or
transfer permissions. No shared multiplayer effects service is required.

## Regression checks

From gcc run node tests/ef12.cjs and node tests/pt992.cjs.
Run tests/pt992.py with Chromium and the project's Firestore emulator setup.
The controlled Copper Vault scenario supplies test gear and a treasure pile,
and disables random interruptions. It checks physical and magical light,
extinguishing and relighting, a dungeon reload, timed wilderness events,
overnight camp, companion illumination, settlement and reload in Hommlet.

Expected activity on Fireseek 1, 570 CY

| Time | Event |
| --- | --- |
| 6:45 PM | Bran lights a torch |
| 7:02 PM | Bran extinguishes and relights it with 43 minutes left |
| 7:29 PM | Party starts home with 16 minutes left |
| 7:41 PM | Cal runs out of oil |
| 7:45 PM | Bran's torch burns out |
| 7:59 PM | Alda uses one pint of oil |

After eight hours of camp, Alda has 60 minutes of fuel and no spare oil.
