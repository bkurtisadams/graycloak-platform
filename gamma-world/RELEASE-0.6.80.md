# Gamma World v0.6.80 — Fix: Mutations tab for the new mind powers

## Fixed
- Clicking Life Leech (and the other new powers with no attack roll) in the character sheet's Mutations tab did
  nothing: the detail panel failed on a power that rolls against nothing. It now reads "No roll".
- The detail panel shows proper figures for the new powers: Death Field "All but 1 hit point, all within 20 m, twice a
  day"; Life Leech "6 from each, healing you, 10 m + 3 m per 4 MS, every round"; Pyrokinesis and Cryokinesis "1d6
  rising to 10d6"; Molecular Disruption "hidden d6 days"; Mental Control "mental attack matrix, once a day"; Repulsion
  Field and Density Control (others) their range and daily use.

## Files
`gamma-world/sheet.js`, `packages/gamma-world-rules/mutation-rules.js`; `gamma-world/version.js`, `README.md`,
`RELEASE-0.6.80.md`, `functions/package.json`, `packages/gamma-world-rules/package.json`.

## Deploy
`gamma-world\functions\deploy.bat` keeps the server's rules version in step (nothing in play changed).
