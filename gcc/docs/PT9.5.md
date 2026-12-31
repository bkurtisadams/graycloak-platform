# PT9.5 — The road east

Extract at the repository root over PT9.4 (97f2827). Publish the updated
game page and campaign dungeon script together. Refresh open game tabs.
No rules deployment, migration or save reset is required.

## Leaving Hommlet

Choose **Open world map** or **Stay in Hommlet**. The road dialog still
checks the party's lighting supplies. It no longer queries the campaign
dungeon catalog or offers creation, refresh or direct entry.

On the 3-mile map, select a shared entrance and plan a route. Once there,
select the entrance or use **View entrances** on the party card, then
choose **Enter dungeon**. Climbing out returns you to your entry subhex.

## GM tools

Create or place a campaign dungeon by right-clicking or long-pressing a
3-mile subhex and choosing **Campaign dungeons**. Enable **Show on player
maps** to publish it. Existing unplaced dungeons can be placed this way.

Expand **Local expeditions** in the road dialog to start or resume a
device-local GM test. Existing local saves and older underground saves
retain their previous behavior. No gameplay or Firestore permissions changed.

## Tests

From gcc, run tests/pt95.py and tests/pt7.py with Python Playwright and
CHROMIUM. Run tests/pt94.py for travel and tests/rd2.py for persistence
with the emulator setup from PT9.4. Legacy persistence and rescue tests
use named sites as fixtures independently of the removed menu.
