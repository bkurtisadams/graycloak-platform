# PT9.9.4 — Copper-accurate treasure and purse values

Extract v1.1039.47 over 7144248 at the repository root. Publish the changed scripts and pages together, then refresh open tabs. Existing balances need no migration. Historical log entries are unchanged.

Purse equivalents, loot previews, pending treasure and the Hommlet settlement report retain the value of silver and copper. Shop affordability previews now compare against the full purse. A purse containing 10 gp and 775 cp is worth 17.75 gp. The coins stay in their original denominations.

Settlement keeps the full monetary amount separate from the existing whole-GP basis for XP and NPC shares. A 950 cp haul is worth 9.5 gp. A solo character receives 9 treasure XP for that haul. Splitting 3,100 cp among four returning PCs still gives each 775 cp and 7 XP. No change to remainder allocation, coin weights or XP rules.

## Verification

From gcc run node tests/pt983.cjs for monetary values, settlement, NPC shares and returning characters. Run python3 tests/pt983.py with the existing Playwright and Firestore emulator setup for the four-PC Copper Vault route, including controlled treasure, HUD values, reload and settlement rollback.
