# Gamma World v0.6.53 — Attack cards, 2e cover, and fixes from play

Baseline: v0.6.52.

## Attack cards (approved mockup, 1 Dec 2026)
Each attack shows as a card in the Information feed, in place of its bare text lines:
- **Who and with what:** attacker → target, and the weapon or attack (long sword, club, laser, mental blast, paralysis rod...).
- **The roll:** d20 with each modifier named (Dexterity, mutation, military genius, cover, long range), the total, and the number needed.
- **The matrix it was read on,** e.g. "WC 3 vs AC 4", "6 HD vs AC 6" or "MS 12 vs MS 10", with distance for missiles.
- **The effect:** damage dice and the damage done; or the effect, such as "Unconscious and paralysed 4d4 = 11 hours" or stunning damage.
- **The target afterwards:** a bar, with hit points as numbers for your side, and a condition word ("Wounded") for foes.
- **A note** where something needs explaining, e.g. "Second blow (Increased Speed)".
- **Discovery mode** ("Creature stats: discovery") keeps a foe's armour class, hit dice and hit points hidden, as the target frame does: the card gives only the number needed and the foe's condition.

The text lines are still kept in the fight log underneath, for saves, tests and the journal.

## Cover (ruling, 1 Dec 2026: 2e UNDER COVER)
- A character "wholly or partially hidden by something solid (door, wall, etc.)" is harder to hit with ranged or thrown attacks: −3 on the attacker's roll.
- The one in cover takes no penalty. Melee ignores cover.
- Solid cover is the map's heavy cover. Light cover (brush) hides but no longer protects.
- This replaces the 28 Nov house rule (light +2 AC and −1 to hit, heavy +4 and −2).

## Fixes from play
- **The clearing fight said nothing.** The Eden Valley clearing's lone Badder now announces itself. It isn't a random encounter; the site starts it when you press the interact key there.
- **"Gen attacks." at a meeting** now reads "Gen chooses to fight." It was logged before any blow.
- **Ending a turn without attacking** now reads "rests (no attack this round)". Resting works off weapon fatigue.
- **Two hits in one turn** were Increased Speed, which in 1e strikes "twice each melee turn". This was correct; the card now says so.
- **Creature notes** no longer show my development notes (page numbers, "sandbox", "pending"). They describe the creature and list what is not yet played.
- **The welcome line** names the map you are on, not always Eden Valley.

## Files
- `packages/gamma-world-rules/encounter.js`: attack cards (`s.cards`), 2e cover, wording, creature notes.
- `packages/gamma-world-rules/battlefield.js`: `COVER` per 2e.
- `gamma-world/combat-scene.js`: cards handed to the feed, discovery mode respected; cover text.
- `gamma-world/game-log.js`: `postCard`.
- `gamma-world/play.js`: cards shown; clearing announcement; welcome line; cover text.
- `gamma-world/hud.css`: card styles.
- Tests: new `attack-cards.test.js` (4); cover tests rewritten for 2e. Suite: 317 passing.
