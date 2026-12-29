# RD6 • Faction warfare and territorial conflicts

Extract at the repository root over RD5 (f4e2169). Publish the GCC files
together and refresh open game tabs. Existing named floors gain conflict
history on their next visit. No migration or Firestore rule changes are needed.

## Finding a war

Open **GM Tools → World → Factions & territory** on a named dungeon floor.
Red passages connect rival organized holdings. The last 12 border conflicts
show the factions, room numbers, result, routed residents and size of the
occupying force. Week numbers count processed weeks away on this floor.
The diagram shows present ownership. A red passage can disappear after a
successful conquest.

Players see signs of recent fighting when they reach an affected floor.
Survivors, patrols and reinforcements follow the new ownership. A party can
weaken a faction by defeating its leader or reducing its garrison. Clearing
a border room can also end a rivalry there.

## Campaign house rules

- Each full week away gives each floor a one-in-three chance to resolve one
  conflict after vacancy checks and before succession and recruitment.
  Both rooms then sit out the next two weeks. The existing RD3 limit of
  52 weeks per return applies. No checks run during play or on a resume.
- Distinct organized banners are rivals. Only direct room connections count.
  The simulation uses the generated layout, independent of door positions.
  Personal dungeons, authored adventures, sealed or protected groups,
  independent species, and wandering visitors do not launch attacks.
- An attacker needs a living faction chief and three saved residents at home.
  Patrols away from home and recruits awaiting their first placement do not
  contribute. One eligible attack direction is chosen uniformly.
- Each side rolls a d6 and adds the square root of its home strength rounded
  up (maximum +6) and one if its chief is present. Defenders get another +1.
  A tie is a standoff. A failed attack routes one attacker. A successful raid
  routes half the winning margin rounded up, capped by available defenders.
  Routed monsters leave the active population. Player XP and body loot are
  never awarded for these losses.
- When the last defenders fall, up to three non-leaders move into vacated
  positions, limited by available cells and half the attacking force rounded
  down. Their HP and XP records travel with them. Prisoners, visiting monsters
  or surviving residents prevent takeover. The original treasure and existing
  loot stay in place. A conquest generates no additional treasure cache.
- Outcomes use the campaign, site, seed, floor and week. The existing site
  lease and floor save store changes together. Battles resolve as background
  events. The game does not play out tactical NPC combat on an occupied map.

## Regression checks

Run `node gcc/tests/rd6.cjs` for deterministic conflict, transfer, cooldown
and protection checks. The existing Chromium and local Firestore harness
`gcc/tests/full-rd2.py` adds a four-PC scenario in Border War, seed war0,
a 15-room crypt with two floors. It stages a weakened bandit holding next to
wounded kobolds, advances 52 weeks and verifies the garrison, GM report,
casualty count and immediate return. Use a disposable emulator project.
