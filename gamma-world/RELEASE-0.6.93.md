# Gamma World v0.6.93 — A character joins the server fresh

The zip holds every file changed since the repository's v1.922.00 (v0.6.91, v0.6.92 and this release).

## Ruling (19 Dec 2026)
Players gain experience and loot by playing, so the server accepts changes to a character, but only through the game's
own code. A player must not be able to change a character's experience, money or items.

## What was already true
Once a character is on the server, everything it does is played by the server: fights, travel, trade, quests. The
browser cannot write to it (a push is refused and the server's copy is brought back). Experience, money and items
gained there are the server's own.

## What changes
The one way in for edited values was the upload of a character played offline, whose save lives in the browser. A
character now joins the server as the creator made it:

- **Kept:** name, type, attributes, mutations, starting weapon and armour, body weight, the rolled starting money.
- **Not carried over:** the purse, the pack, bought or found gear, experience and bonuses, wounds, companions, quests,
  the clock, the position, and anything dropped on a shared map. The character stands at the Eden Valley trading post
  on day 1, unhurt.

Character Select asks before it puts a character that has been played on the server, and says what is kept. The
v0.6.92 checks still run first, so an illegal character (an attribute over 18, an unknown weapon) is refused.

Offline play is unchanged for characters that stay offline.

## What is still in the player's hands
Attributes and mutations are rolled in the browser by the creator, so a save could be edited to better rolls within the
legal range before it is put on the server. Closing that means the server makes the character (rolls the attributes,
mutations and starting money itself). Not built; say if you want it.

## Tests
379 rules tests and 42 server tests pass. `playthrough.mjs` passes on seed 1981. `two-players.mjs` passed (55 checks) on
one run; an earlier run failed once at "Into the annex" when a roadside meeting interrupted the walk and the script's
click on Enter timed out. The same test passes on the unchanged repository, and I could not reproduce the failure.

## Files changed in this release
`gamma-world/functions/gw-service.mjs`, `gamma-world/functions/game.mjs`, `gamma-world/functions/test/gw-service.test.mjs`,
`gamma-world/survivors.js`, `gamma-world/tools/two-players.mjs`, version files, `gamma-world/README.md`,
`gamma-world/RELEASE-0.6.92.md`, `gamma-world/RELEASE-0.6.93.md`.
