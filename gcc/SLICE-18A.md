# Slice 18A • Save reliability

Built from graycloak-platform main df47b9f020417ffe5ad0b9de5187f5d489193603 (v1.929.00). Copy the gcc directory over that revision, preserving all other files. If main has moved, merge changes first. Deploy the HTML and JS together. Close older game tabs after saving, then reload. No Firestore rules, billing changes, data purge or migration required.

## What to expect

The map toolbar shows solo checkpoint status. Settings has Back up travel now and Restore travel from Firestore. Checkpoints use the existing private path and retain the version 1 payload. A different checkpoint from an older build or another device can require review. Pause before choosing. To keep this device's journey, use Back up travel now and confirm replacement after checking the date. To use the cloud copy, choose Restore travel from Firestore. Restoration replaces local travel fields. A stale-tab warning means reload after checking the newest tab. Shared parties retain their separate synchronization.

IndexedDB stores the latest pending solo checkpoint by user, campaign and PC. Automatic retries use backoff, reconnect and reopening the same signed-in traveller. If IndexedDB and localStorage are both unavailable, keep the tab open until cloud confirmation. Timed travel pauses when a pending local failure has no cloud acknowledgement. If neither a durable local store nor the server accepts data, closing the tab can lose work. This is checkpoint backup, not automatic cross-device loading or a full account backup.

Account sync reports acknowledged keys and failures. Normal locally saved keys still use existing sign-in reconciliation and retry failed keys on reconnect. A failed local GCC.save blocks stale manual upload for that key in this session. Correct the local storage problem and save the edit again before leaving. General account data has no new separate cloud-only fallback. Lists publish their manifest after the item writes. This is not an atomic batch across all items. Only explicit dated tombstones trigger conditional deletion. The old full collection cleanup scan and duplicate save notification have been removed. Sign-in reconciliation and full-list item writes remain candidates for optimization.

## Diagnostics and verification

The supplied 59 rule denials are aggregate counts. No historical request logs or live project access were used. The rules allow the authenticated owner at users/{uid}/data/osric-travel/checkpoints/{id}. Future denials can be correlated with the browser console labels [Travel checkpoint] and [GCCSync], the failed key and error code. GCCSync.issues() shows current account sync failures. No permissions were broadened.

Tested with disposable Chromium data and a mocked Firestore interface. No live cloud or rules emulator test. Run python gcc/tests/storage-18a.py with Playwright and Chromium installed. Optionally set CHROMIUM to the executable path. The test covers quota overflow, stale replay and removal, retries, remote conflict, failed local and cloud saves, access denied, manifest order and duplicate notifications. Also ran node gcc/tests/flight.cjs and eight browser scenarios covering full_storage_flight, full_storage_march, travel_identity_and_clock, encounter_roundtrip, trek_encounter_retry, sidebar_travel_bar, flight_overnight and map_shared_party_tag.

For a live smoke test use a disposable solo traveller. Back up, confirm Cloud saved, disconnect during travel, reconnect, verify confirmation and restore on a second profile. Confirm another login cannot access the first user's checkpoint. Keep the original profile until verified.
