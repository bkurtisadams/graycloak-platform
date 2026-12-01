// The game modules the server runs: the same files the browser loads, imported by relative path. The deployable
// folder (scripts/build.mjs) keeps the repository's layout, so these paths hold there too.
import { splitEntry, joinEntry, ownerOf } from '../save-store.js';
import { withItemIds } from '../items.js';
import { hasScene, getScene } from '../scenes.js';
import { buy, sell, sellItem, equip, rest, repair } from '../settlement.js';
import { fightStep } from '../fight-rules.js';

export const game = {
    splitEntry, joinEntry, ownerOf, withItemIds,
    // A facility (an interior scene) is a party's private copy; every other scene is shared (campaign.js).
    isPrivate: id => hasScene(id) && !!getScene(id).interior,
    settlement: { buy, sell, sellItem, equip, rest, repair },
    fight: { step: fightStep },
};
