# PT5 — Combat tracker and camera

Apply at repository root over 4401c64 (PT4). Publish gcc/adnd-game.html
and gcc/adnd-travel-panel.js together, then refresh the game tab.
No Firestore changes, saved character conversions or combat rule changes.

## Using the tracker

The tracker starts in the sidebar unless you previously chose to float it.
Pop out detaches it. Dock puts it back. If a detached tracker would cover
the declaration controls, the game repositions the declarations or docks
the tracker for this encounter. That fallback preserves the saved preference.

The declaration list scrolls independently of the header and Commit Actions
button. Minimize the panel to see more of the battlefield.

Fit battle centers the party and visible opponents in the available space
and resumes automatic framing. Manual zoom, right-drag and tracker focus
keep control of the camera until you choose Fit battle or combat ends.
A very spread-out encounter can exceed the minimum zoom limit. Use the
tracker to focus on an individual combatant in that case.

## Checks

Run python3 tests/pt5.py from gcc with Playwright installed and CHROMIUM
set to a Chromium executable. This uses local campaign fixtures and the
Hommlet barn encounter. It checks four PC declarations at four window
sizes, panel overlap, turn changes, movement, zoom and restoration.
tests/framing24d.py checks concealed foes and barn roof visibility with
the existing Playwright setup. The tracker boundary check now works
with either sidebar or floating placement.
