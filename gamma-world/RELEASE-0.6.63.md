# Gamma World v0.6.63 — Parties of player characters

Characters kept on the server can now form a party: they travel together on one clock and fight together, each
player playing their own character. Characters played offline are unchanged.

## Decisions (1 Dec 2026)
- **Joining.** Characters standing in the same place (the same square or hex) can join up. One invites (Party tab,
  Here with you), the other accepts. Everyone in the party goes to the latest clock among them (nobody goes back in
  time); days skipped forward pay that character's hirelings. At most 6. Invitations last 24 hours.
- **Moving.** Any member moves the party: wherever one goes (travel, camping, ways between maps, a facility's
  squares), everyone goes, at the same time. The others' screens catch up within 10 seconds ("Your party moved on").
- **Fighting.** One fight for the party, with every member who is alive and all their companions. Each player
  commands only their own character and companions; the server plays the foes.
- **Missed turns.** When another player is waiting, a player has 30 seconds for their turn. After that anyone can
  press Skip: the character attacks the target its player last chose, or holds if there is none. Three missed turns
  in a row marks the player away: their turns are then played that way at once, until they act again.
- **Leaving.** Any time outside a fight. The last one left is on their own again.
- **Companions** stay with their own patron, and travel and fight with the party.

## An assumption to confirm
- **Experience in a party's fight is shared evenly among the player characters still standing** (a character who
  fell gets none). The engine gave the whole award to one survivor; this is the common convention. Rule otherwise and
  it is one line in party-fight.js.

## How it works
- `party-fight.js` (new): the fight is kept once, with the member who met the encounter as the engine's 'player' and
  every other member an ally 'pc-<id>'; each player is sent the fight with their own character as 'player', so the
  combat screen works as it does alone. Each member's result (wounds, antidotes, companions, radiation, experience) is
  written to their own character.
- Server: `gwCommand { op: 'party', args: { do: 'info' | 'invite' | 'accept' | 'decline' | 'leave' } }`; travel,
  camp, actions and resting move every member; `begin` makes the party's fight; `fight` checks whose turn it is,
  takes `skip`, and plays the foes and anyone away; `{ type: 'watch' }` gives the fight as it stands.
- New collections `gwParties/{id}` and `gwInvites/{characterId}` (written only by the server). Character records now
  carry `place` (map and square) so the server can find who is standing where.
- Radiation results in a fight are now recorded for each player character, not only the survivor.
- The combat screen, online, opens a fight already on the server as it is (it used to save it again locally).

## Known limits
- If the member who met the encounter flees, the fight ends as a withdrawal for everyone (the engine's rule for its
  survivor). Fleeing by other members works as for companions.
- One person with two of their characters in the same party, in the same browser, would see the two views of the
  party's fight overwrite each other there. Use one character per party per browser.
- Another member's moves reach your screen within 10 seconds, and their turns within 2 (the screen asks the server).

## Deploy
`gamma-world\functions\deploy.bat` (no rules change: the new collections are the server's).
