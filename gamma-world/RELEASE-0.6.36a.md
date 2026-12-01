# v0.6.36a — Encumbrance

## Installation
Extract the complete or incremental archive into the graycloak-platform repository root. Keep the existing gcc directory. Hard-refresh the browser. Back up localStorage saves before testing. The update uses the v0.6.36 uploaded archive, not a freshly fetched GitHub checkout.

## Rules
- Physical Strength (PS) in kg: unburdened at or below PS, burdened above PS through 2 × PS, heavily burdened above 2 × PS. Multipliers 1, 2/3, 1/3, adopted from second edition's normal movement proportions.
- First-edition normal/trot/charge rates are 12/16/24 m per ten seconds; burdened 8/10⅔/16; heavily burdened 4/5⅓/8. The first-edition text explicitly gives a trot of 16 m, correcting the earlier proposed 8 m. Existing maximum pace and mutation movement modifiers retained. Robots exempt from biological burden penalties.
- The supplied first-edition weights override the supplied second-edition KILO tables. Projectile weapons use the printed weapon-and-ammunition package weight (the existing inventory does not track individual arrows/bolts). Cells and other packages represented as individual units are divided by the printed quantity.
- Worn armor exempt; shields count as carried. First-edition armor IDs combine multiple actual armor types; chosen representatives: hide = leather (9 kg), metal = sheath (12 kg), plate/plastic = plastic (10 kg), powered-defense = powered alloy (40 kg), powered-assault = powered attack (450 kg). Combined armor/shield IDs include the 5 kg shield. Advanced armor remains subject to the existing equipment restrictions. No new powered locomotion is implemented.
- Travel supplies (2 kg), spare parts (1 kg), mechanical salvage (1 kg), maintenance notes (0.1 kg) are referee estimates for existing abstract items. Other unknown items are flagged and excluded from the numerical total until a weight is provided. No lifting cap enforced; 5 × PS is exposed as lifting reference only.
- Existing local walking and regional movement model is retained; this does not introduce the distinct first-edition search-turn rates (6 m outdoors, 1 m indoors, with additional armor/load penalties). It does not import second-edition terrain, swimming or fatigue rules. Regional travel applies the slowest load multiplier; local walking takes the slowest actual party movement speed. Combat uses each participant's own load. Existing saved active combats retain their original snapshot until finished.

## Gameplay
- Gear and Bag show burden category and carried mass. Bag displays per-item weights, allows eligible loose cargo transfers to living companions and return, and shows cargo dropped at the current location. Drops retain original item identity and persist across reloads; return to the exact location and open Bag to recover. No ground token yet.
- Functional artifacts, antidotes, spare parts, hydrogen cells and abstract travel supplies are excluded from companion transfers to preserve existing action and campaign ownership assumptions. Artifacts and abstract supplies cannot be dropped. Owned weapon/armor transfers and dropping remain deferred. Dismissing a companion returns loose cargo; dead/unpaid departing companions do not automatically return cargo. Companion inventories are saved as part of party records.
- Existing saves derive loads on demand; body mass remains separate. Inventory is not automatically expanded with new equipment. Combat-start character derivation shares the campaign load calculation. Consumption during a fight does not yet recalculate the actor's load until after combat.
- Rules Lab → Local World Laboratory: add 12 kg atomic cells or remove test cells, inspect movement and weight, move, serialize/reload, reset. Existing mutation and hazard fixtures retained.

## Validation
225 application/rules tests passed, including eight new encumbrance tests. One preexisting scene suite cannot load missing gcc/gw-authored.js. All three lobby tests passed. JavaScript syntax and archive integrity checked. No live browser playthrough performed. No GitHub files pushed.

## Deferred
Full general-equipment catalog import into trade stock, all weapon/armor variants as distinct inventory records, ammunition depletion weight, complete item transfer/drop support, ground markers, explicit loot/purchase threshold-change warnings, distinct first-edition search movement, powered armor locomotion, hard lifting limits and live browser validation.
