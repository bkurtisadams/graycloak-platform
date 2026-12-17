# Gamma World v0.6.89 — Two-player test; rope; party fight fixes

## Rope (ruling, 16 Dec 2026)
"If the PCs have rope then sure they could tie up an unconscious enemy." Tie up, and taking prisoners when a fight is
won, now need rope: a rope, or Travel supplies (rope, lantern, etc.), in the survivor's or a companion's pack. Without
it the Tie up action says "No rope to tie them up with", and at the end of the fight an unconscious foe "lies
unconscious. With no rope, it is left where it fell." One rope ties any number; it is not used up.

## The two-player test
`node gamma-world\tools\two-players.mjs`, from `C:\graycloak-platform`. Two browser windows, two accounts (made in the
real sign-in window), two characters put on the server from Character Select. Then:

1. Party: Ash invites, Bo accepts; one party, one clock.
2. Travel: Ash walks the party to the Valley gate; Bo takes the way out and walks it to the Forest clearing. Each
   time the other screen follows by itself.
3. A shared fight with the lone Badder: only the player who met it decides the meeting; a player cannot act on the
   other's turn; Bo "steps away" and Ash sees "Skip in N s", then "Skip <name>'s turn" after 30 seconds (the script
   moves the server's clock); three missed turns mark Bo away and the server plays the character; Bo comes back with
   "I'm back" and plays again; the fight ends on both screens.
4. Back through the valley into the Ancient annex (the party's own copy) and the fight there, with the security
   robotoid stepping in.

This script is the server: it runs `functions/gw-service.mjs` over the in-memory store the server tests use, with its
own clock and seeded dice (`--seed`). In the two browsers the three Firebase SDK files are replaced by stand-ins
(accounts kept by the script; the gwCommand callable posts to it). Not covered: Firebase sign-in itself, the deployed
wrapper `functions/index.js`, Firestore. No emulator needs to run. 55 checks pass on the default seed. On seed 7 one
character dies in the clearing and the annex part is skipped (noted in the report).

`tools/harness.mjs` holds what both scripts share (finding Playwright and a browser, serving the repository, seeded
dice, the report); `playthrough.mjs` uses it and now buys Travel supplies for the rope.

## Fixed (found by the two-player test)
- **A party's fight stopped dead when the annex robotoid stepped in on the party's side.** The robotoid is nobody's
  character, so the server waited for a player who could never act for it, until someone skipped it after 30
  seconds, every round. The server now plays such a fighter itself, like the foes.
- **A player marked away could never come back in that fight.** The server played their turns at once and refused
  their own commands. Their screen now says "Away: your character is being played for you" with an **I'm back**
  button; the server takes it at any time.
- **A skipped player's screen went on saying it was their turn.** A screen now also asks the server for news during
  its own turn.
- **The meeting choices (Attack, Talk, Gift, Back away) were offered to every player,** though only the one who met
  them can choose. The others now read "<name> is deciding how to meet them".
- **An encounter that was over the moment it began** (the creatures left) opened a made-up fight with one Badder in
  the browser, which the server then refused ("A change made in this browser was not kept"). This also happened to a
  lone online character. The play screen now says what happened and stays on the map.
- **The other players' characters were missing from the PARTY cards in a fight.**
- Right after another player's "I'm back", a key could be answered "This fight was changed elsewhere; it has been
  reloaded": the command is now sent again by itself.

## Seen, not changed (for review)
- **Without rope a subdued foe cannot be dealt with.** A helpless creature cannot be attacked, so with no rope the
  only way on is to wait until it wakes (4d4 hours for a paralysis rod) and fight it again; "Stragglers in the
  Annex" cannot be finished meanwhile. Options: allow a killing blow on a helpless foe, or leave it as it is (buy
  supplies first).
- The meeting line counts the robotoid standing by among the foes ("Meeting 3 Iron Society stragglers").
- The Party tab shows the species as its code ("psh").
- A player learns that their turn has come within 2 seconds (the screens ask the server every 2 seconds).
- In the annex the party attacked first, so the robotoid subdued both player characters. That is the 3 Dec ruling
  working as written; with two players it ends most annex fights that the party starts.

## Files
`gamma-world/`: `tools/two-players.mjs` (new), `tools/harness.mjs` (new), `tools/playthrough.mjs`, `combat-scene.js`,
`play.js`, `unit-frames.js`, `party-fight.js`, `fight-rules.js`, `hud.css`, `functions/gw-service.mjs`,
`functions/test/gw-service.test.mjs`, `functions/package.json`, `version.js`, `README.md`, `RELEASE-0.6.89.md`;
`packages/gamma-world-rules/`: `encounter.js`, `package.json`, `test/knockout.test.js`; `.gitignore`.
