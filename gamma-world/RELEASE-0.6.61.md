# Gamma World v0.6.61 — Everything on the server for online characters

A character kept on the server is now played only by the server. With fights (v0.6.56, v0.6.59) and travel (v0.6.60)
already there, everything else moves too, and the server stops accepting saves sent from the browser for these
characters. Characters played offline (not on the server) are unchanged.

## Actions (actions.js, new)
Every remaining thing a survivor does is an action: a function the browser runs offline and the server runs online
(`gwCommand { op: 'act', name, args }`), with the server's dice. Each checks what the play screen checks before it
offers the action (alive, no fight waiting, at the trading post where Mara is needed, a legal square), so the server
never does what the screen would not.

- Opening a character for play: a missing or revised map, a first start, the creatures of a place, a facility cleared.
- News: radiation that comes due a week later (the mutation roll), and what was gained since.
- The place underfoot (key 1): ways between maps (Eden Valley, the region, the Ancient annex, with the facility's
  copy and restock rules), the forest clearing, the outpost ruin.
- Inside facilities: each step (the creatures there notice the party on the server), doors and containers, searching,
  confronting a creature.
- The bag: equip, drop, give to and take back from companions, pick up from the ground.
- Ancient devices: experiment, restart identification, Mara's research, install a cell.
- Companions: asking around, making a case or an offer, taking them on, dismissing them.
- Total Healing, and a new name (Character Select).
- Resting at the trading post now pays hirelings their wages on the server.

## No more saves from the browser
- `push` is refused for characters on the server (`locked`), and the refusal brings the server's copy back. A change
  made in the browser's copy anyway (an old tab, an edited save) is put back, with a line in the log.
- A character kept on the server cannot be played while nobody is signed in on that browser: the play screen shows it
  and says to sign in. (Before, such play was sent up on the next sign-in; now it would not be kept.)
- Online, a walk inside a facility goes one square at a time to the server, and like travel cannot be stopped partway.

## Console check
`tools/live-check.js` now uses three throwaway characters (trading post, forest clearing, road) and checks the lock,
the bag, companions, renaming, the clearing, the fight, and travel. It gives times for actions too.

## Deploy
`gamma-world\functions\deploy.bat` (no rules change).
