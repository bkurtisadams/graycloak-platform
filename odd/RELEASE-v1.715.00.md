# OD&D v1.715.00 · rules 0.48.0

Built against bkurtisadams/graycloak-platform main f6371375f7dec55da3d110b9e1872bfe23ca9540.
This ZIP contains only changed files. Extract at the repository root so odd and packages merge with the existing directories. Review local edits before overwriting files.

## Rollout

1. Finish active encounters on the current release. Apply the files and run the checks below.
2. Deploy the OD&D functions with the existing odd/functions/deploy.bat. Publish the updated odd client and packages/odd-chainmail-rules together through your normal web deployment.
3. Refresh open clients. Check table and server v1.715.00 and rules 0.48.0. Mismatched clients must reload.

No database migration runs. Previous sessions did not record all lost data. Review previously miscleared rooms and already replenished resources manually. Previously eligible characters can advance at their next settlement. No retroactive awards are generated on login.

## Behavior

- Room clearance requires a completed party win with no remaining defenders. Casualties reduce stored numbers. Off-board reserves remain. The game tracks counts, not individual surviving monster HP.
- Eligible living characters advance on settlement. Racial limits apply. The adventure cap uses the starting level during a dungeon expedition and resets with town rest. A level gain rolls only additional hit dice, applies the change in fixed bonus and adds nonnegative HP growth to current and maximum HP.
- Remaining arrows and bolts persist as full and partial packs. Partial packs retain their count during storage and exchange. Their half-price resale is prorated down to whole gp. The attack preview respects ammunition.
- Spending a prepared spell removes it across encounters. A full rest day on the road or qualifying rest at the inn restores the original selection. Ending a march alone does not. Editing preparation cannot refill spent spells.
- Overloaded members block normal travel and dungeon walking. A half day owed after pursuit consumes 1.5 of 3 foot movement factors. Longer debts are reduced by the actual rest taken. Consecutive inn rests now combine for healing, including qualifying recruiting days.
- Extra copies of readied weapons add weight. Empty hands provide no automatic weapon attack or parry. The character can ready an owned weapon or draw a spare.

## Verification

Run in the repository root with Node. The first command runs everything, including the targeted checks in the second.

    node --test odd/test/*.mjs odd/functions/test/*.test.mjs packages/odd-chainmail-rules/test/*.js
    node --test odd/functions/test/odd-audit.test.mjs

Two existing expectations reflect corrected elapsed rest and pursuit timing. The added suite covers the eleven audit cases and nine related checks. Settlement tests use controlled final states and an in-memory transaction store. No production data is required.

Suggested commit message

    Fix OD&D encounter settlement, advancement, supplies, load, pursuit and healing (v1.715.00)
