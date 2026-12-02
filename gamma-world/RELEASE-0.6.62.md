# Gamma World v0.6.62 — Target kept between turns; chat stays at the newest line

## Fixed
- **The target was lost every round.** When a foe's turn came, the combat screen cleared the player's target (a rule
  meant for the laboratory, where one person plays both sides), and nothing brought it back. In the campaign the
  target now stays through the foes' turns. If it falls or flees, choose another (T). Clearing it yourself keeps it
  clear. The laboratory keeps its rule, but now restores the target when the other side acts again.
- **The chat stopped following new lines.** It followed only if the last line had reached within 40 px of the bottom,
  and an attack card is filled in after it is added, so after one card the chat thought you had scrolled up. It now
  follows the newest line unless you scroll up yourself; scrolling back to the bottom follows again. Opening the Chat
  tab, or changing its filter or dice-roll setting, brings it to the newest line.
