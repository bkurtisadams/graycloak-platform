# D5 · Enemy spellcasting in shared dungeons

Apply the gcc folder over v1.1029.00 (d440e89). No Firestore rules change. Refresh every browser. Finish any ongoing battle, return to solo and rejoin to refresh character saving throws and equipment bonuses. An older seat without this data defaults to a spell save of 15 and no bonuses.

## Testing at the Moathouse

Use a party of at least two with a living courtyard patrol. Cleared encounters stay cleared. The first courtyard footman becomes a bandit acolyte when a shared battle begins. He keeps the original HP, weapon, treasure and XP. His caster level applies to spells only. Solo combat and the Abbey lineup are unchanged.

Watch the warning above your actions. Click **Select caster** to target the enemy. Damage, Sleep or Hold Person interrupts a spell. Moving out of range or breaking line of sight can foil a targeted spell. Each cast spends a preparation at declaration and replaces that enemy's action. The spell resolves after the party's actions, even when enemies win initiative. This gives players a response window in the shared turn system. Solo casting segments do not apply.

The acolyte tries Hold Person against the nearest visible free PC within 60 feet if another PC is free. A failed save costs seven rounds starting next round. The log includes applicable Wisdom, equipment, Stalwart, familiar and Protection from Evil adjustments. Held characters skip their turns. If all survivors are held, one can advance the round with **Wait one round** or the leader can withdraw. The acolyte can heal a wounded nearby ally or himself and bless unengaged allies. Spent spells stay spent across withdrawal and reconnects.

## Encounter authoring

Set sharedCaster on a fixed encounter member in the encounter JSON. The acolyte role prepares Hold Person, Cure Light Wounds and Bless once each at level 3. The optional apprentice role prepares Shield and Magic Missile once each at level 2. Neither role requires an extra monster. Remove the field to leave future unassigned enemies mundane. No editor controls were added. Already assigned enemies keep their saved role.

## Verification

Run from gcc with the D2 Firestore emulator setup, a fresh demo-d2 database and the D4 SDK and Chromium environment variables.

- python tests/spells_d4.py --enemy uses two isolated browser sessions with mock authentication, local character storage and the repository rules. It loads the Moathouse directly, plays through the frogs, lets the acolyte cast, reconnects and fights the courtyard patrol. It uses a level 12 magic-user and level 8 cleric with live dice. Outcomes can vary.
- node tests/enemy_spells_d5.cjs exercises deterministic saves, interruptions, lost targets, held turns, spell duration, enemy buffs, healing, missile damage and defeat.
- node tests/shared_dungeon.cjs, node tests/spell_targets_d3.cjs and node tests/spell_effects_d4.cjs cover previous behavior.
