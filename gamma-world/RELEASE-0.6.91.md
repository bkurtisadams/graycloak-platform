# Gamma World v0.6.91 — Audit fixes: helpless foes, killing blow, paralytic poison, Iron Society, reaction column

Built on v0.6.89 as it stands in the repository (v1.922.00). The v0.6.90 killing-blow build was never committed, so the
killing blow is built again here; this release replaces it whether or not that zip was extracted.

## Helpless foes (audit bug 1)
A foe stunned or paralysed in one fight used to stay that way for good: its timer counted the fight's own seconds and
every new fight starts at 0. It could not be attacked, knocked out or tied up, and each fight with it ended "Victory,
0 experience", which blocked "Stragglers in the Annex".

- **Timers run on the campaign clock.** Each timed condition is stamped with the campaign time at which it ends. A
  creature that keeps its place on a map is read back against the new fight's clock: it has the time that is left, or
  is on its feet again. A condition saved before this release carries no stamp and ends at the next fight (this frees
  foes already stuck in a save).
- **Tie up** works on any helpless foe (unconscious, stunned, paralysed, in a seizure), with rope as before. This
  widens the 16 Dec ruling, which named an unconscious enemy: say if stunned and paralysed foes should not be bound.
- **Killing blow** (ruling, 17 Dec 2026): a combat-bar action when a helpless or bound foe lies next to the fighter.
  No roll and no rope; it takes the round's action; the foe is dead and worth its experience. Creatures and companions
  acting on their own never use it.
- **No rope:** a fight no longer ends while a foe lies helpless and unbound and someone on the survivor's side can
  act. The log says so once. Move next to the foe for a killing blow, or Withdraw: withdrawing then counts as the
  fight won (the foe is left where it lies, and gives no experience).

## Paralytic poison (ruling, 19 Dec 2026)
A D result from a paralytic poison paralyses for 20 minutes less one per point of Constitution (the needler's rule), at
least one minute. It no longer kills, and companions fight on. One case still kills: when no one on the survivor's side
is left standing and the creature drains blood (the Soul Besh), the paralysed survivor is drained and dies. That is a
referee policy, not a printed rule.

## Iron Society stragglers (ruling, 19 Dec 2026)
As Iron Society members they attack a Pure Strain Human on sight: no meeting, no reaction roll. Humanoids and mutated
animals still meet them on the reaction roll.

## Reaction roll: the type of whoever is met
The CHARISMA TABLE MODIFIERS column is now read from who is met (tribesmen, alliance members and stragglers record
their type; beasts count as mutated animals) instead of always using the mutated-animal column. The table itself was
already as printed.

## Smaller fixes
- The target frame's distance is measured from your own fighter, not from whoever is acting (it read 0 m on the
  target's own turn).
- The laser pistol adds Heightened Precision's two dice ("any weapon used").
- The Mental Blast card shows the two Mental Strengths instead of "MS ? vs MS ?".
- The character sheet's title bar shows key K, and the sheet no longer runs off the bottom of a short window.

## Not in this release
Audit bug 3 (the server takes an uploaded character as sent) and bug 11 (no experience when companions win while the
survivor is down). `playthrough.mjs` still stops when a meeting ends in peace or the survivor is subdued.

## Tests
378 rules tests and 40 server tests pass. `playthrough.mjs --seed 11`, which could not finish the quest before, passes
(37 checks). The killing blow was played in the browser with no rope and a stunned foe.

## Files
`packages/gamma-world-rules/`: `encounter.js`, `actions.js`, `package.json`, `test/helpless-foes.test.js` (new),
`test/knockout.test.js`, `test/scenes.test.js`, `test/specials.test.js`;
`gamma-world/`: `combat-scene.js`, `sheet.js`, `version.js`, `README.md`, `RELEASE-0.6.91.md`, `functions/package.json`.
