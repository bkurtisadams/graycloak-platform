// The game modules the server runs: the same files the browser loads, imported by relative path. The deployable
// folder (scripts/build.mjs) keeps the repository's layout, so these paths hold there too.
import { splitEntry, joinEntry, ownerOf } from '../save-store.js';
import { withItemIds } from '../items.js';
import { hasScene, getScene, registerScene, sceneOf, startOf, FIRST_SCENE } from '../scenes.js';
import { localGeometry } from '../local-interactions.js';
import { walkRoute, camp, wait, payDays } from '../travel-rules.js';
import { runAction } from '../actions.js';
import * as partyFight from '../party-fight.js';
import { interactiveCommand } from '../../packages/gamma-world-rules/index.js';
import { loadRegionNode } from './region.mjs';
import { buy, sell, sellItem, equip, rest, repair, characterFor } from '../settlement.js';
import { fightStep, fightBegin, fightCost } from '../fight-rules.js';

// The region outside Eden Valley, built from the GCC map scripts as the browser builds it (region.mjs). Without it the
// server can still run everything that happens inside the valley.
export const regionReady = loadRegionNode().then(sc => { registerScene(sc); return sc; }, err => { console.error('Gamma World region not loaded:', err.message); return null; });

export const game = {
    splitEntry, joinEntry, ownerOf, withItemIds,
    // A facility (an interior scene) is a party's private copy; every other scene is shared (campaign.js).
    isPrivate: id => hasScene(id) && !!getScene(id).interior,
    settlement: { buy, sell, sellItem, equip, rest, repair },
    fight: { step: fightStep, begin: fightBegin },
    ready: regionReady,
    // The map a character stands on, as the play screen sees it (with any doors opened or things moved there).
    sceneFor: e => hasScene(e.scene ?? 'legacy') ? localGeometry(e, sceneOf(e)) : null,
    travel: { walk: walkRoute, camp, wait },
    act: runAction,
    characterFor,
    // A party's fight (party-fight.js), and the engine's command for the server's own turns in it.
    partyFight, command: interactiveCommand, fightCost,
    payDays,
    // A character as it joins the server (v0.6.93, Kurt 19 Dec 2026: experience, money and items come only from playing
    // the game). Only what the creator made is kept: name, type, attributes, mutations, starting weapon and armour, body
    // weight and the rolled starting money. It stands at the trading post on day 1, unhurt, with an empty pack.
    freshEntry: e => {
        const r = e.record, record = { format: r.format, version: r.version, base: { ...structuredClone(r.base), hp: r.base.maxHp, experience: 0 }, generation: structuredClone(r.generation), choices: structuredClone(r.choices ?? []), equipment: { weaponId: r.equipment?.weaponId, armorId: r.equipment?.armorId }, weightKg: r.weightKg, ...(r.startingDomars != null ? { startingDomars: r.startingDomars } : {}) };
        return { id: e.id, record, progress: null, inventory: [], ...startOf(FIRST_SCENE), encounter: null, started: true };
    },
};
