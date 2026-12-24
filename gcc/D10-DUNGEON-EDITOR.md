# D10 · Dungeon editor for shared expeditions

This patch starts from D9 on main at 669aaba. It adds an in-game editor for the Moathouse and Abbey. Original map files, solo saves, the random dungeon generator and existing expedition records are left in place.

## Deploy

1. Extract the gcc folder over the repository root. Review gcc/firestore.rules against the rules in the Firebase console, preserving any independent changes.
2. Publish the updated Firestore rules **before** deploying the new game files. The D10 addition is the dungeonEditions block under campaigns. Opening a shared site for the first time now reads this document even when no edition has been published. A GitHub commit alone does not install the rules.
3. Push the patch and refresh all clients together, including the party leader. The game page should report v0.81.0. Avoid mixing D9 and D10 clients.

## Make an edit

1. Enter the game with a character in the intended campaign. Open GM mode, then **World → Dungeon editor**. Select the site and floor from the top bar. No teleport is needed.
2. Click an encounter in the list or a red marker. Edit the introduction, trigger radius, monster, HP or spellcasting role. Blank HP rolls when a party first opens the site. Click **Add to this group** to place another member. **Creature** can start a new group. The yellow circle shows the selected creature's trigger radius.
3. Use **Move** to reposition a selection. Walls and doors move by their marked first endpoint. Two clicks draw a wall or door. A door drawn along one wall cuts an opening. Deleting or moving the door leaves that opening. Use Undo or patch it with Wall. The background artwork stays fixed.
4. Place paired stairs on a shared grid location and select the connecting floor. Set the party entrance with Entrance. The Abbey has a single floor. Private GM notes and drafts live in this browser under the account, campaign and site. Change fields and tab out to save. Undo and Redo cover the current editing session. Switching sites clears that history.
5. **Validate** checks geometry, duplicate IDs, occupied squares, monster types, HP, floor links and entrance access. Warnings allow publication. Reachability estimates assume unlocked doors can open and omit monsters. Locked doors have no shared key mechanic. Secret stairs are unavailable to shared parties.
6. **Walk test** starts at the draft entrance. Click to walk up to 60 feet, operate nearby doors or use stairs. Encounters interrupt movement and show the introduction. It uses the shared movement and barrier code without creating a party, starting combat or awarding loot. This is a navigation preview. It does not simulate the entire personal vision, secret-search or lighting system.
7. **Publish** writes a numbered edition for this campaign. Firestore authorizes the campaign owner and registered GMs. Enabling local GM mode alone grants no write access. Under **Draft and revisions**, load the current publication, restore the original layout, or copy an earlier revision to the draft. Publish again to make a restored version current. A stale draft cannot overwrite a newer publication.

## Which parties see a change?

A party takes a snapshot when its leader first opens the shared site, before characters join. Use a new test party to see a new edition. Returning to solo and rejoining the same party does not reset its dungeon. Already-opened sites keep their previous layout, door states, injuries, loot and combat. Older expeditions without an edition use the bundled D9 layout. Solo play continues using the original site files.

Only local notes are private. Campaign members can read the published game data, including secret geometry. Do not put confidential GM information in encounter introductions. Browser storage can be cleared, so keep a separate copy of important notes.

## Existing content and tests

The original Abbey giant spider is on a wall. Select Giant spider, click Move and place it one square east at (15.5, 7.5) to clear that error. The Moathouse has warnings for locked doors and secret stairs. No original encounters were changed by this patch.

From gcc run node tests/dungeon_editor_d10.cjs. For two-browser integration use the fresh Firestore emulator and SDK setup in D2-SHARED-DUNGEON.md. Run python tests/spells_d4.py --martial --editor or omit --martial for the spell party. Each run needs an empty demo-d2 database. The tests use mock identities and live dice.

The fighter run corrected the Abbey draft, placed an upper-floor creature, reopened the saved Moathouse draft, walked from the entrance, published v1, read its history, rejected a player publication and verified GM notes stayed local. It checked the new creature in expedition state, fought the frogs and courtyard bandits, published v2 during combat and verified v1 persisted through reconnect and victory. The upstairs creature was not fought. Test edits were confined to the emulator.
