# Gamma World v0.6.76 — Knock-out blows, prisoners, attribute checks

GW 2e TAKING PRISONERS and CHARACTER UNCONSCIOUSNESS, with Kurt's rulings of 3 Dec 2026.

## Added
- **Knock out** on the combat bar (after the fighter's own powers). Declared before the blow; it does **no damage**,
  hit or miss.
  - Any weapon with something blunt on it will do in melee (pommel, butt, shaft, stave), fists without one; at range
    only a sling (or a thrown club). The blow rolls as a **club, weapon class 1**; fists on **column 1 of Matrix II**.
  - Not against a target whose hit point score is more than **3 times** the attacker's, robots, plants, or anyone in
    **powered armour** (only a mutation can knock its wearer out). The reason shows on the greyed button.
  - The attacker is **exposed**: +3 to hit them until their next turn (read as the next round). It shows as
    "target exposed +3" on the cards of attacks against them, and as a mark on their token.
  - A hit: the target checks **d% against 5 x CN** (creatures without a CN have 10). Failing, it is **unconscious for
    1d10 minutes**, a timed effect.
- **Rouse <name>**: shown when an unconscious companion lies beside the fighter. Water, a slap, a shake: they come
  round (ruling: it always works and takes the action). A paralysis rod's victim cannot be roused.
- **Tie up <name>**: shown when an unconscious foe lies beside the fighter. The foe becomes a **prisoner**, out of the
  fight. A fight won with foes still unconscious ties them up at leisure. Prisoners are worth their experience as if
  defeated, are gone from the map afterwards, and can be searched like the fallen ("Badder 2, bound prisoner").
- **Attribute checks** (`attributeCheck(score, multiple, rng)`): d% at or under the attribute times a multiple. Used for
  the knock-out now; ready for doors, ledges and the like.
- **Time passes while helpless:** a fight won (or left) with someone on the survivor's side still unconscious or
  paralysed puts that time on the campaign clock.

## Already in
- Dying strokes: the 2e 150% limit was already played (no stroke if the killing blow did 150% or more of the
  remaining hit points).

## Not yet
- Foes trying to knock the survivor out (intelligent foes, ruled yes; needs the AI to choose it and a rule for what
  captors do with a captive survivor).
- Questioning a prisoner (meeting and reaction rules); for now prisoners are left bound when you go.

## Files
`packages/gamma-world-rules/`: `index.js`, `conditions.js`, `encounter.js`, `actions.js`, `package.json`,
`test/knockout.test.js` (new), `test/combat-scene.test.js`; `gamma-world/`: `campaign.js`, `living-encounters.js`,
`local-interactions.js`, `combat-scene.js`, `version.js`, `README.md`, `RELEASE-0.6.76.md`;
`gamma-world/functions/package.json`.

## Deploy
`gamma-world\functions\deploy.bat` (the fight engine and campaign clock run on the server).
