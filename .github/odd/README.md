# Auto-deploy OD&D Functions with GitHub Pages

Prepared for bkurtisadams/graycloak-platform main at b13f46a64422e30e1ac029c416dad52f94cdf800. No game files or data migrations.

## One-time setup

1. Protect main and restrict changes to Actions workflows and build scripts to trusted maintainers. Keep the odd-actions pool exclusive to this provider. If using GitHub environments, limit odd-production to main. Required reviewers will pause automatic deployment.
2. Open https://shell.cloud.google.com/?project=graycloaks-campaign-corner as a project administrator. Upload odd-auto-deploy.zip using the Cloud Shell menu. Run these commands in that directory.

       unzip -p odd-auto-deploy.zip .github/odd/setup.sh > setup-odd.sh
       cat setup-odd.sh
       bash setup-odd.sh

3. Authorize Cloud Shell and review the printed account names and grants before entering graycloaks-campaign-corner. The script looks up the existing Gen 2 oddWorld function in us-central1. It expects the existing Firebase APIs, service identities and working Cloud Build permissions. Stop and investigate unexpected accounts. If setup fails, resolve the reported issue before pushing. Partial grants can persist. Allow five minutes for IAM propagation.
4. Extract the ZIP into your updated local repository root, including the hidden .github directory. Merge any newer static.yml changes first. Review the diff and commit the files together.

       git add .github/odd .github/workflows/static.yml
       git diff --cached
       git commit -m "Deploy OD&D Firebase Functions before publishing compatible Pages updates"
       git push origin main

5. Watch https://github.com/bkurtisadams/graycloak-platform/actions/workflows/static.yml for four green jobs (change detection, gameplay checks, Functions and Pages). Verify the Firebase log lists only OD&D endpoints. Reload the game and verify the server meets the page requirement. The initial run deploys the current OD&D backend. For a retry or forced sync, choose Run workflow on main.

## Access and recovery

No long-lived key or GitHub secret is needed. Google Workload Identity Federation checks the repository and owner IDs, branch, workflow path, event and environment. The workflow selects functions:odd. The deployer has project-wide Functions Developer, Firebase Viewer, Cloud Run Viewer and Service Usage Consumer access plus Service Account User on the listed user-managed identities. These grants can affect other functions and inherit substantial runtime privileges. Review those identities before approving. Never grant this deployer Owner. Legacy Google-owned Cloud Build accounts are skipped.

A successful previous release allows UI-only commits to run tests without deploying Functions. Unrelated pushes can skip OD&D. Server, shared rules, workflow or Firebase config changes trigger deployment. After a failed run or missing baseline, the workflow conservatively retries the server. The version check compares source files. It cannot detect out-of-band server changes.

A failed check or deployment holds the entire shared Pages release, including other games. Releases are sequential and can partially deploy. Keep server changes compatible with the previous page. Inspect Actions logs for missing permissions or API errors. Resolve the issue and run the workflow again on main. For rollback revert the game change on main and run the workflow manually. The existing Windows odd/functions/deploy.bat remains available.

To turn automation off, restore the previous static.yml and odd-expedition.yml together before removing .github/odd. Disable the dedicated identity provider in Google Cloud IAM and remove the deployer's bindings if retiring it. Leave the game's runtime accounts intact.
