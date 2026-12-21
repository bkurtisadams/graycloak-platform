# OD&D MMO v1.1000.08 — Phone combat and navigation

Apply over GitHub main 37e48529f1db61ae768f6e5682e0cc6aacfc6ff8 (v1.1000.07). Extract at the repository root, commit and publish. Reload open tabs. This is a client update. The server stays on v1.1000.07 and shared rules stay on 0.49.0. If the server still reports an earlier version, finish the .07 server deployment first.

## Using the phone layout

- The phone sidebar starts closed. Tap a bottom tab to open its panel. Tap Close or the same tab to return to the map. The map toolbar can open a narrower floating tracker.
- A green ring marks the character whose action is due. While inspecting another figure, use the named Select button to return to the acting character without spending a move. A downed figure shows Down.
- Tap a destination or drag the active figure. Choose Finish Movement after moving or Hold Position to stay put. Orders follow movement. On smaller screens scroll the action panel to see additional choices.
- The minimap starts off on phones. Toggle it in the toolbar. Tap Fit fight to reframe the combatants.

## Commit message

    v1.1000.08 Give phone combat more map space and clarify whose turn it is

    Collapse the sidebar into bottom tabs and make the minimap optional.
    Separate inspected figures from pending actions and name the next character.
    Keep touch targeting aligned with the visible map and test turn prompts.
