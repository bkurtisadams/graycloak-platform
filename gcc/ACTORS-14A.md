# Slice 14A — Actor identity and relationships

Apply over v1.909.03 (c1460af) from the repository root. Reload both the game and the map. The index builds automatically when an active roster is available and refreshes on Actors access and service, riding, mount and sync events.

## Storage audit

| Existing source | Data retained there |
|---|---|
| gcc-add1e-chars | Character IDs, advancement, HP, spells, familiar and inventory |
| gcc-campaigns, characters array | Campaign roles, references and service metadata |
| gcc-retinue-<pc> | Company member IDs, embedded sheets, hirelings and mounts |
| campaigns/{id}/henchmen | Existing revision-controlled service records |
| gcc-ride and gcc-ride-member keys scoped by campaign and PC | Current rider choices |
| gcc-foes scene records | Encounter instances outside this migration |

A member's company ID can differ from the embedded character ID. Service and release use the company ID. Mount ownership accepts either ID in that company. An absent owner defaults to the PC. A missing explicit owner produces a warning. Riding is recorded independently of ownership.

## Index contract

GCCSidebar.actorIndex() rebuilds from the visible roster. lookup(pc, member) returns an ID, get(id) resolves its current sheet and record, and related(id, kind) follows outgoing links. Relations are serves, ownedBy, rides and familiarOf. The directory resolves a selected ID again before opening its sheet.

The localStorage key starts with gcc-actor-index and includes the account and campaign. Version 1 stores identity, source pointers, relationships and warnings only. Existing gameplay records remain authoritative. No additional Firestore writes or access grants are introduced. IDs depend on stable legacy IDs. Familiars without an ID use owner, since and kind. Changing those fallback fields changes that identity.

Conflicting IDs or riders abort rebuilding and leave existing records untouched. Check the browser console for Actor migration warnings. Quota failures and incompatible index versions allow an in-memory view. To roll back, restore the two HTML files and adnd-travel-panel.js from the prior release and remove adnd-actors.js. The unused derived key can remain. Do not clear browser storage.

## Checks

Run node tests/actor-index.cjs from gcc. Also check service-revisions, actor-inventory, movement-13a and mount-ownership. Browser scenarios cover release_recruit, actor_sheet_transfers, company_tabs, mount_full_sheet, two_hippogriffs and travel_actors. The map initializes automatic riding once per eligible rider group per page load to avoid reselecting a mount on ordinary refreshes.

The existing Company controls remain. Independent monster creation, assignment UI, directory redesign and aerial movement are later work.
