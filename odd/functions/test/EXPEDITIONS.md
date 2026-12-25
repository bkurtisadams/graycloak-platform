# OD&D expedition regressions

Run from the repository root with Node 22 or later.

```sh
node --test odd/functions/test/expedition.test.mjs
```

On main, **Deploy static content to Pages** runs the shared gameplay checks
before granting the deployment job access to production. On pull requests and
manual test runs, **OD&D expedition regression** invokes the same checks with
read-only permissions. Both use `.github/workflows/odd-expedition.yml`. The local action in
`.github/odd/regression/action.yml` installs the browser and checks it launches.
Unrelated pushes can skip OD&D when the previous release succeeded.

The checks run the complete Node suite, then three separate browser processes.
The default expedition tests combat through negotiation. TEST_ESCAPE=1 starts
with a prepared escape result and verifies automatic return and history.
TEST_PARTY=1 checks independent departure and rejoining after reload. Set only
one flag per run. CI installs Playwright Core 1.56.1 and its matching Chromium
headless shell outside the checkout. If the download or launch fails, it probes
the runner’s installed Chrome and runs the same checks. No production accounts are used.

## Running the browser check locally

In Windows PowerShell with Chrome installed in Program Files, run the following.

```powershell
$tools = Join-Path $env:TEMP 'odd-browser'
npm install --prefix $tools --ignore-scripts --no-audit --no-fund playwright-core@1.56.1
$env:PLAYWRIGHT_CORE = Join-Path $tools 'node_modules/playwright-core'
$env:CHROME_PATH = Join-Path $env:ProgramFiles 'Google/Chrome/Application/chrome.exe'
node odd/functions/test/browser-expedition.mjs
```

On other platforms set PLAYWRIGHT_CORE to the absolute playwright-core package
directory and CHROME_PATH to the local Chrome or Chromium executable. The
shared action contains the Linux commands. Leave CHROME_PATH unset to use the Playwright-managed shell.

## What is tested

- The expedition starts with an empty campaign and a small authored Fosscraig
  level. Each player joins, rolls a fighter, buys equipment and finishes the
  character. The leader recruits a footman. They take the track from Langstead,
  camp, descend, force a door and fight. Player orders, server dice and monster
  actions determine the result. The test never sets a winner or edits a character.
- One goblin produces a victory with seed 7. Check 110 total combat XP, then
  search the entrance room and load 40 gp. The fighters' prime requisite bonus
  brings the recovery award to 44 total XP. Only the carrier receives the gold.
  Check the party back in town and restart the services from serialized records.
- Multiplayer drops a committed Ready reply, sends a stale command from the
  other player, reconnects, and races settlement requests. Repeated settlement,
  pickup and exit must not duplicate rewards. Four goblins exercise defeat
  and creation of a replacement.
- The browser check starts at initiative using the same expedition setup.
  Two independent Chromium contexts use the real combat page, one at phone
  dimensions with touch enabled. The phone disconnects while the desktop
  chooses movement order, then reconnects, submits and reloads. The server
  must be waiting only for the desktop player. The service driver then
  plays out the battle. The desktop clicks the settlement control. Both
  pages must show the dungeon, wilderness and village as the party travels
  home. Reloading the phone must restore the village.

## Interpreting failures

Check the failed step and run summary. The artifact includes test and browser setup logs when those steps ran. On a browser assertion or
timeout, open the failed run’s **Artifacts** section and download the
`odd-browser` archive within seven days. Each failed scenario includes
`failure.json` plus a screenshot and a Playwright trace per open player.
Bob is desktop and Ann is the phone. Inspect a trace with Playwright Trace
Viewer. Local failures write to `odd-test-results` or the ODD_RESULTS directory.
Setup failures and runner termination may only have logs.

The camera test waits for a stable layout across the 400 ms character refresh.
It repeats a drag once only if the SVG was replaced during the gesture.
An unchanged board that fails to pan fails immediately.


The client, service handlers and rules are production modules. The Firebase
SDK boundary, authentication, time, dice and storage are controlled locally.
Browser traffic is intercepted. These checks never contact a campaign and
do not cover deployed permissions, real network latency or physical devices.
Transactions run serially in memory. A browser failure prints page errors
and the failed Playwright operation. For a rules change, inspect the first
failed action and resulting player view before changing the expected totals.
