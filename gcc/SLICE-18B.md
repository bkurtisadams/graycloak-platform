# Slice 18B • Storage & Sync

Based on GitHub main 2034f7b (v1.930.00). Merge the gcc folder into that version. Preserve other files. If main has moved, merge the changes before deploying. Close old game tabs after saving and hard-refresh. No new rules, cloud collections or billing changes are required. The recovery tool uses Web Crypto and should run on HTTPS or localhost.

## Recovery

From a scene or either map scale open sidebar Settings → Storage & Sync. Check the login, current sync issues, travel status, queued journeys and map edits. Figures are approximate serialized sizes, not free disk space or Firestore billing. Pause play and close other game tabs before exporting or restoring. Save an export before testing restore. Keep files private. They contain readable game data.

- Export backup saves a JSON file and checks the serialized contents. Default coverage includes the synced lists and campaigns in this browser, current-account actor folders and creatures, retinues, riding, local scene and travel records, overflow, travel archives and pending solo checkpoints, knowledge and its edit queue.
- Shared maps and images optionally includes geography working data, roads and deletion markers, terrain overrides including the full IndexedDB subhex store, regions, landmarks and images. It also covers older shared backup entries such as the MP campaign list and Gamma World starter draft. This option can contain other users' work on this browser. Include it to recover local portraits.
- Traveller registry is an independent opt-in for the shared local registry. It does not migrate or clear Traveller. Neither option is a complete backup of the other games.
- Inspect file checks format, current login, key scope and SHA-256 checksum before offering Restore. The checksum detects corruption but cannot prove who created the file. Use only trusted files. The older GCCBackup interface remains available for its original format.
- Restore replaces matching local keys and IndexedDB records, keeps unrelated entries and reloads after read-back verification. It stores an inverse copy before writing. On failure it attempts rollback. If interrupted, return to Storage & Sync under the same account and use Undo restore before retrying. Restored records can participate in normal cloud synchronization. An older backup does not guarantee a rollback of newer Firestore records. Use a fresh browser profile with the same login to test recovery.

## Account scope

Switching signed-in accounts parks the outgoing recognized local keys in a verified IndexedDB vault before replacing them. An interrupted switch can recover on the next sign-in. The first account keeps the legacy travel, overflow and knowledge database names. Subsequent accounts use separate databases. Account-specific creature and actor directory keys remain scoped by their existing UID. A prior guest profile can still be adopted on first login, with a snapshot retained in the vault. If multiple accounts previously shared unlabelled records the app cannot reconstruct historical ownership.

This is application-level separation during account changes. Signing out does not erase offline data. Anyone with access to the browser profile can inspect its storage. Use separate browser profiles on a shared computer. Shared authoring data, images and the Traveller registry remain device-wide. The recovery file excludes parked accounts, authentication state, session-only drafts, cloud-only documents and unsaved edits. No automatic cloud restore is performed.

## Verification

Run tests/storage-18b.py and tests/storage-18a.py using Python Playwright and Chromium. Set CHROMIUM to a custom executable path if needed. Tests use isolated browser contexts. The recovery tests check the downloaded file, opt-in boundaries, full fresh-profile round trip, reload, wrong-account and checksum rejection, rollback on quota failure and A → B → A account switching. Also tested Settings from scene and map, roster merging and eight browser travel scenarios. No production Firebase, live credentials or deployment were used.
