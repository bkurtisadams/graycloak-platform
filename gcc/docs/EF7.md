# EF7 · Exhaustion, sleep, rest and recovery · v1.1039.56

Apply the archive at the repository root over EF6 (cfe8d2a). Publish the game, world map and scripts together. Refresh open tabs. No Firestore rules change is required.

## Using the Effects tab

The character sheet shows march exhaustion, recorded consecutive missed nights and any pending GM ruling for pushing on. March exhaustion and EF6 injury recovery have independent IDs. Rest can clear exhaustion while a GM decision remains outstanding. The existing GM control on the map party card records that decision.

The field book retains the group's daily roll and peak pace. Each exhausted traveller gets a separate effect starting at the resolving midnight. The concealed roll stays out of the effect until resolution. Elapsed clock time alone grants no recovery. Existing rest checks update the recorded minutes and movement interrupts consecutive rest.

## Time accounting

The effects history records completed intervals for rest, sleep, watches, spell study and recovery. The wilderness planner records off-duty time as rest because it can include meals and other quiet activities. Scene sleep and rotating dungeon watches use the existing scene schedule. Interrupted camps log only elapsed blocks. Replaying the same interval does not add another entry.

The existing march and camp code continues to decide eligibility, interruptions and spell restoration. Effect records never make a second roll or award healing. The field book and campaign effect book remain in the existing save system. Active older field-book conditions migrate during clock reconciliation. When the original onset is unavailable, the record starts when first observed. Old camp summaries lack exact activity boundaries and are not expanded into guessed intervals.

## Verification

Run `node tests/ef7.cjs` and `node tests/pt982.cjs` from gcc. The Chromium scenarios in tests/pt972.py and tests/pt973.py check four travellers, individual watches, interrupted camps, midnight exhaustion and GM review. The Copper Vault test in tests/pt982.py uses the local Firestore emulator and checks effect IDs across scene changes and reload.
