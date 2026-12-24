# D9 · Shared combat actions

Apply the gcc folder over main at a989f72 (D8). Finish ongoing encounters first. Refresh the leader and each player's browser. Return to solo and rejoin the shared expedition to load weapon choices, light sources and potion quantities. No rules deployment or data reset is needed.

## At the table

During exploration, open **Equipment and aid** under the party list. In combat, select the maneuver before initiative, then click the specific weapon, dose, ally or door when your segment comes up. Each costs the action. If no choice remains legal, end the turn. A contingency can substitute another action, including a targeted charge, close or missile attack. Set a separate fallback target when prompted. An unavailable fallback leaves the original declaration in place.

- **Switch weapon** changes your attack, damage, reach, speed, attack rate, missile options and AC. Your choice persists in the shared expedition, including across reloads. Your solo weapon remains unchanged. Weapons using the same ammunition share one supply. Thrown copies stay unavailable until recovered. Reserve choices may be capped to fit Firestore's existing 6,000-byte order rule. Ready the preferred weapon on the sheet before joining if the panel reports this.
- **Drink potion** uses a healing potion (2d4+2), extra healing (3d8+3), or one third of extra healing (1d8). The dose leaves inventory immediately. A + on the segment track marks healing due in 2–5 segments. Unconscious drinkers get no healing from a pending dose. Successful encounter completion settles pending doses for conscious characters. Retreat forfeits pending healing. Outside combat the passage of time is abstracted and the healing resolves immediately.
- **Bind wounds** stops a downed ally's bleeding within 10 feet and clear reach. Binding gives no HP. A healing spell can restore consciousness. D9 uses the MMO recovery system with a ten-round limit for unaided casualties. At ten bleeding rounds the PC needs recovery at the entrance. This is a campaign ruling. Bleeding advances at round boundaries during fights only.
- **Toggle light** occupies the off hand and suspends the shield bonus. Put the light out before switching to a two-handed weapon. Lights extend exploration visibility in dark areas with clear lines of sight. Radius indicators are approximate. Bullseye lanterns use a circular radius in shared play. Fuel depletion and directional beams are outside this release. Known combatants remain visible during a fight.
- **Frost Brand** makes one 50% check against eligible flames within 10 feet, including party lights. Extinguished map flames stay out in this expedition. **Use door** opens or closes a nearby unlocked, discovered door. Direct map interaction is still available.
- Use one browser per character. Avoid editing equipment elsewhere while joined. The existing leader processes all orders. Each client applies its own cumulative ammunition, potion and spell receipts.

## Test coverage

From gcc, run node tests/actions_d9.cjs. The checks include door interaction, Frost Brand, hand restrictions, ammunition across swaps, throwing and recovery, stabilization and its deadline, potion replay, a dose crossing into the next round and fallback actions. The fixtures insert a flame and door near the party.

For browser tests use the D2 emulator setup with a fresh demo-d2 database for each run. Run python tests/spells_d4.py --martial for two fighters or omit --martial for the spell party. The tests use live dice, two isolated Chromium sessions, mocked authentication, local character sheets and the project's Firestore rules in the emulator. The martial scenario needs a clear shot and time for a follow-up weapon change. It checks torch use, partial potion consumption, sheet ammunition, the weapon change and shared state across reconnects.

## Two-browser check at the Moathouse

1. Use separate browser profiles and separate PCs in the same campaign. Form a party, accept the invitation and enter the Moathouse through Party. Choose Join expedition in both browsers.
2. Bring an injured PC with an identified extra-healing potion, a one-handed weapon and a torch. Bring a second PC with a bow, arrows and a melee weapon. Toggle the torch before the frogs and verify that both party panels show the change.
3. In combat, choose Drink potion and then One third on the acting segment. Check the announced due segment, the next HP change and the remaining bottle. Have the archer fire, then declare Switch weapon on the next round and ready the melee weapon.
4. Reload the second client at a resolution checkpoint. Verify that it resumes at the same segment. After the courtyard bandits, compare both logs and check the inventories.

During local validation, the first fighter party cleared both encounters. The partial dose restored 7 HP on segment 6 and the archer switched to a sword and interrupted Bless. The spellcaster party cleared the courtyard with Nera at 12 HP and Bryn down after one bleeding round. No production campaign data was used.
