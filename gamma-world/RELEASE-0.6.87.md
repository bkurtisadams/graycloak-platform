# Gamma World v0.6.87 — Scripted playthrough

## The playthrough
`node gamma-world\tools\playthrough.mjs`, from `C:\graycloak-platform`, plays the basic loop in a real browser the way a
player does:

1. Create a survivor in the creator (Pure Strain Human, rolled, random name).
2. At the trading post: Talk, Trade, buy a long sword and hide armour, equip both from the Gear tab, Look for companions.
3. Walk to the Dogs, enter their camp, walk to the parade ground and take Prince's "Stragglers in the Annex".
4. Walk to Complex entrance and into the annex. Meet the stragglers, attack, then **Pause fight**: the log and notice
   say it is paused, the fight is kept at the same round, and the survivor cannot walk away. Resume, then
   **Withdraw (6)**: the fight ends and the survivor can move again.
5. Find the stragglers again (or Engage target if they parted in peace) and fight until the annex is clear.
6. Walk back to Prince and hand the quest in: the quest is done and 120 domars paid.

The dice are seeded (`--seed`, default 1981), so a run can be repeated; another seed gives other rolls and other
fights. It uses a throwaway browser profile, so your own survivors are never touched, and it serves the repository on
a free port itself. Results: `gamma-world\tools\playthrough-out\report.md`, a screenshot per step, and a screenshot
(and for a stuck fight, the saved fight as JSON) for each failure. The exit code is 1 when a check fails or the
browser logs an error. Seeds 1981, 7 and 42 pass all 41 checks.

It needs playwright-core, which `pnpm install` at the repository root already puts in `traveller\node_modules`, and
Chrome or Edge.

## Fixed (found by the playthrough)
- **A fight in the annex could not open after the robotoid had subdued a straggler.** The straggler lies unconscious
  and paralysed for 4d4 hours; the next meeting counted it, the fight refused to start ("Invalid persistent scene
  actors") and the survivor was left with an encounter that could neither be resumed nor walked away from. A helpless
  scene creature now enters the fight lying where it is.
- **A paralysis rod's victim could never be taken prisoner,** so the stragglers quest could not be finished: only
  "unconscious" foes could be tied up. Ruling taken (please confirm): a foe unconscious and paralysed can be tied up in
  a fight and is taken prisoner when the fight is won. It still cannot be roused.

## Seen, not changed (for review)
- **The robotoid steps in against the stragglers "who struck first"** even when the survivor chose Engage target.
  The stragglers had the first strike in that fight (the survivor was surprised), so the code's reading is
  consistent, but it means the robotoid fights on the survivor's side in most annex fights.
- **Hostile stragglers can part in peace.** The reaction roll at every meeting applies to them too; afterwards they
  stand in the hall until the survivor uses Engage target.
- **A key pressed during the foes' turns restarts their 650 ms timer.** Holding or repeating a key (T, a number
  key) keeps the foes from acting until it stops.
- **T can pick a foe lying helpless across the room** before the one standing next to the survivor.

## Files
`gamma-world/`: `tools/playthrough.mjs` (new), `version.js`, `README.md`, `RELEASE-0.6.87.md`,
`functions/package.json`; `packages/gamma-world-rules/`: `encounter.js`, `actions.js`, `package.json`,
`test/knockout.test.js`; `.gitignore`.
