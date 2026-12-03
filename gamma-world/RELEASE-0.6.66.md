# Gamma World v0.6.66 — Indoor search pace

## Ruling (3 Dec 2026)
GW 1e, SEARCH MOVEMENT: a search move is 10 seconds; a walking man covers 1 m indoors, and the pace includes a
thorough examination of the surroundings. The Pace toggle now applies inside facilities, as it does on route travel:
- **Searching:** the book's rate, 1 m per 10 seconds for an unencumbered man (a twelfth of his 12 m normal rate),
  slowed by load in the same proportion: about 30 seconds a 3 m square, 45 when Burdened. Before each step the
  survivor looks around: anything hidden within 3 m is found, and a pit found in the square ahead stops the step
  ("You stop short of Collapsed floor trap.").
- **Travelling:** normal walking, 12 m per 10 seconds less load, as before. Hidden things are walked past unless you
  use Search area.
- **Search area** stays one search turn, 10 seconds.

Forced march is hidden indoors; the Pace button's tooltip gives the indoor rates there.

## How it works
- `local-movement.js`: `localStepSeconds(…, pace)` and `moveLocal(…, rng, { pace })`; `SEARCH_FRACTION = 1/12`.
- `actions.js` `localStep` takes `pace`; `play.js` sends the Pace setting offline and online. The server runs the same
  files: redeploy the functions.
- Test: `discovery.test.js`, "indoor pace".
