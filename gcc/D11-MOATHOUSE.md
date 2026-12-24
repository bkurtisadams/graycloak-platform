# D11 · Bell of the Watch

An optional rescue for the shared Moathouse. The original dungeon art, solo game, Abbey and D10 Firestore rules are unchanged. The new default shared site has eight encounter groups and 18 creatures, up from six groups and 14 creatures.

## Install and enter

Extract the gcc folder over main at ca49063 and commit the files. Refresh everyone to adnd-game v0.82.0. No additional Firebase deployment is needed if D10 rules are already installed.

- **New party, no published campaign edition.** Enter the Moathouse, open Party and join the shared expedition. The Bell of the Watch panel appears during exploration. A gold exclamation mark indicates a nearby clue, object or objective. Get within ten feet with a clear line and use the corresponding button. The sidebar also offers nearby doors and stairs, including those hidden under a token.
- **Existing party using the original unversioned site.** On the ground floor outside combat, the active party leader can choose **Add Bell of the Watch** and confirm. This permanent opt-in preserves existing enemies, injuries, rewards and doors. It replaces upper-floor collision geometry, adds two new groups and limits the ogre's awareness to the east side of the cellar. An older seat without a lock skill needs to return to solo and rejoin to load it.
- **Custom editions, including published D10 maps.** Existing snapshots and saved drafts keep their own content. To make D11 the default for new parties when an older version is published, first preserve any unpublished work. In GM → World → Dungeon editor, select the Moathouse, open Draft and revisions and choose Original map. This replaces the local map draft with the bundled D11 layout. Reapply desired custom edits, validate and publish. Use a new party for the new edition. No existing custom expedition is converted. Previous publications remain in history.
- The editor shows the seven fixed story locations. The regular editor can change the encounters, doors, stairs and lighting. Keep access to the markers clear. Walk test previews navigation. Use shared play for quest interactions and combat.

## GM route and rewards

1. Find Tavi's satchel inside the courtyard gate. The west spiral leads to the battlements. The north stairs in the main hall descend to the cellar.
2. Take the north door from the southwest tower and read the watch book in the northwest tower.
3. At the north bell, sound the relief call before meeting the east watch to dismiss the sentries. The party earns 30 XP without kill or loot credit. Fighting the lookouts or negotiating during their encounter is also possible.
4. Collect the ring in the east tower. It belongs to the whole expedition and stays with the party if its finder disconnects.
5. Optional detour through the south wall walk. Defeat the pay chest nest and search the chest for 10 XP and 18 gp.
6. Gather the party at either spiral. Return to the ground floor and take the northern stairway down. The gaoler's spare ring under the ogre's furs is an alternative to visiting the ramparts. The ogre now notices intruders within four squares instead of seven, so a party keeping west can avoid it.
7. The third cell is in the west line of cells. The keys work on all five. A thief or eligible assassin with carried tools may try the existing OSRIC Pick Locks skill instead. Each eligible character gets one attempt per lock per expedition. A failed check leaves the keys available. The shared flags distinguish an unlocked door from an open door.
8. Free Tavi inside the third cell. The expedition divides 100 base XP and 40 gp among active members. Existing sheet XP rules still apply. Keeping the chest, signal and rescue rewards on the shared record prevents repeat collection.

## Verification

Run node tests/moathouse_d11.cjs from gcc. Coverage includes upper-floor reachability, the signal, both key sources, opening and picking locks, reward replay, edition isolation and the original-site upgrade. For two isolated Chromium clients use the D2 emulator setup and a fresh demo-d2 database. Run python tests/spells_d4.py --martial --watch. Add --editor to publish an edited edition and check revision pinning during play.

The browser scenario uses two ninth-level fighters and live rolls. It exercises multiplayer synchronization and navigation. It does not establish difficulty for first-level parties. The editor run includes one extra test rat on the north wall, which is absent from the bundled expansion. The spare-key and lockpicking routes have separate automated checks.
