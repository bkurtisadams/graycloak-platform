# Combat scenario tests

Each scenario opens the real game in a headless browser, sets up a fight and checks the outcome
(melee reach, shifting, charge, flee, targeting, click and drag controls, weapon-specialisation rates).
`run.py` also runs `adnd-chargen-test.js` and `adnd-companions-test.js`.

One-time setup (Command Prompt):

    pip install playwright
    python -m playwright install chromium

Run from the repo root:

    python gcc\tests\run.py              all scenarios
    python gcc\tests\run.py flee         only scenarios whose name contains "flee"

To add a scenario, write an `async def` in `scenarios.py` decorated with `@scenario`: use `scene()` to
start a fight, assert on the result, and return the page errors.
