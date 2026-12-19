# Slice 18C • Free browser space used by Traveller

Base b98fdf9bcfd6be64e4994ec9456ed82cdebfe52d (v1.931.00). This patch updates both gcc and traveller. Traveller client 0.378.1 includes the project's generated version stamps. Merge onto that revision and deploy both folders together. The existing Pages workflow stages traveller/src, including registry-storage.js. For localhost serve the repository root with gcc and traveller as siblings. When running Traveller locally, run node scripts/sync-vendor.mjs from traveller first. No new Firebase rules or billing changes.

## First use

1. Finish saving in all Traveller tabs and close them. Use the same browser profile and origin where you saw the quota problem. Do not clear site data.
2. In OSRIC open sidebar Settings → Storage & Sync. For a portable pre-migration recovery file select Include shared Traveller registry and Export backup. Keep that file private.
3. Click Move Traveller to IndexedDB and confirm. Refresh the panel afterward. The move button is hidden if no legacy registry exists or the migration is complete. Opening the updated Traveller lobby, main client or play page also migrates automatically.
4. Verify your campaigns in Traveller. In OSRIC, retry the journey. A fresh recovery export with Traveller selected should include the current documents. Download original Traveller JSON retrieves the retained pre-migration registry when available. That raw reference file is not an importable GCC recovery bundle.

## Scope and recovery

The old key becomes a small version marker. Each document has its own IndexedDB record. Metadata preserves document order, active and archived ship combat and additional top-level fields. The active campaign preference remains in localStorage. The current registry still loads into memory. It remains shared by this browser profile. No new cloud uploads, permissions, automatic data purges or changes to other games' saves are introduced. Gamma World already uses split records. Its usage label now recognizes graycloak.gw keys.

Initial migration commits a copy of the legacy JSON and the new records, checks a fresh read against the original and only then replaces the large key. Parsing, quota and conflict errors stop the migration. IndexedDB also has storage limits. Keep the page open if a pending-save warning appears. If saving stops, download the affected tab's local copy before reloading. The new code checks revisions to protect against stale saves. If an old client recreates a different registry, close old tabs and use Move Traveller to IndexedDB again. You can download and archive the older tab's copy while retaining the current IndexedDB version. Conflicting records are not automatically merged.

The 18B recovery format is unchanged. With Traveller selected, restoring replaces the shared registry, so close other tabs first. Use Inspect file and confirm only after checking the date and contents. Restoring an older application version alone does not reverse this migration. Older clients cannot read the marker.

## Verification

Run npm test in traveller with TRAVELLER_LAYOUT_BROWSER pointing to Chromium. Run test/storage-18c.py with Python Playwright and a Chromium installation (optional CHROMIUM executable path). Recheck gcc/tests/storage-18a.py and storage-18b.py. The tests use disposable profiles, synthetic quota pressure, sample campaigns and simulated Firebase access. No live campaign or production deployment was changed.
