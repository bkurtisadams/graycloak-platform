# OD&D expedition regressions

Run from the repository root with Node 22 or later.

```sh
node --test odd/functions/test/expedition.test.mjs
```

The standard OD&D test command also discovers these three cases. The separate
**OD&D expedition regression** workflow runs them and a Chromium check on
relevant pull requests, pushes to main, or manual dispatch. This workflow uses
read-only repository access and runs independently of deployment.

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
workflow contains the Linux commands.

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

The client, service handlers and rules are production modules. The Firebase
SDK boundary, authentication, time, dice and storage are controlled locally.
Browser traffic is intercepted. These checks never contact a campaign and
do not cover deployed permissions, real network latency or physical devices.
Transactions run serially in memory. A browser failure prints page errors
and the failed Playwright operation. For a rules change, inspect the first
failed action and resulting player view before changing the expected totals.
