# Gamma World v0.6.56 — Fights on the server

A character kept on the server now fights there. Every command in a fight (move, attack, throw, mutation, gift, rest,
end turn, and each foe's turn) is sent to the server. The server rolls the dice, saves the fight, and sends the result
back. Reloading the page or editing the browser's save can no longer change how a fight goes. Signed out, or for a
character not kept on the server, fights run in the browser exactly as before.

## How it works
- `gwCommand { op: 'fight', id, command, base }` plays one command in one transaction (gw-service.mjs).
- `fight-rules.js` (new) is the fight step both sides run: the server for online characters, the browser offline. It
  holds what used to be inside the combat screen's save step: wounds, purse (gifts), companions, where the survivor
  stands, and experience when the fight ends (the d10 bonus rolls are the server's too).
- The server refuses:
  - a command made against an old copy of the fight (another tab or device): the browser reloads the server's fight;
  - a command when there is no fight;
  - a command for someone else's character;
  - on a foe's turn, anything but that foe's own action or the end of its turn.
- While the server answers, the action bar dims and waits; one command at a time.
- When the fight ends, the server sends the final fight with its answer, so the result screen shows as usual.

## Not yet on the server
- The start of a fight (surprise and the first initiative) is still rolled in the browser and sent up. That and
  travel move to the server next.

## To try it
1. Run `gamma-world\functions\emulators.bat` and `gw.bat emu`.
2. Sign in (create an account in the panel; the emulator keeps its own accounts) and put a character on the server.
3. Travel until something attacks, and fight.

To go live: `gamma-world\functions\deploy.bat` (no rules change this time).
