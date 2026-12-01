// One step of a fight, as the browser and the server both run it (v0.6.56). No storage and no page in here: an entry
// goes in, the next entry comes out. combat-scene.js runs it inside updateEntry when playing offline; the server
// (functions/gw-service.mjs, op 'fight') runs it on its own copy, with its own dice, for a character kept online.
import * as gw from '../packages/gamma-world-rules/index.js';
import { settleExperience, storeCombat } from './campaign.js';
import { finishLiving } from './living-encounters.js';
import { rememberCombatParty } from './local-party.js';

export const GIFT = 10;

// What a command costs from the purse: a gift at a meeting.
export const fightCost = c => c?.type === 'meet' && c.choice === 'gift' ? GIFT : 0;

// Saves `next` (the encounter after a command) into the entry. `previous` is the encounter the command was made
// against: if the saved one has moved on since (another tab), nothing is saved. When the fight is over, the survivor
// keeps where they stood, companions keep their wounds, and experience is settled.
export function fightResult(e0, next, previous, cost = 0, rng = Math.random) {
    if (cost && (e0.domars ?? 100) < cost) throw Error(`A gift costs ${cost} domars.`);
    const e = cost ? { ...e0, domars: (e0.domars ?? 100) - cost } : e0;
    const saved = e.encounter;
    if (previous ? (!saved || saved.round !== previous.round || saved.seconds !== previous.seconds || (saved.revision ?? 0) !== (previous.revision ?? 0)) : !!saved)
        throw Error('Encounter changed in another tab. Reload to resume.');
    const me = next.actors.find(a => a.id === 'player'), here = next.field?.sceneId && (e.scene ?? null) === next.field.sceneId;
    // A fight on the survivor's own map leaves them where they ended it.
    const stored = rememberCombatParty(finishLiving({ ...storeCombat(e, next), ...(here ? { position: { x: me.x, y: me.y } } : {}) }, next), next);
    return next.status === 'active' ? stored : settleExperience(stored, e.progress?.experience ?? 0, me.attributes, rng);
}

// Who may be ordered about on the survivor's side: on a foe's turn (in turn order) only its AI action or the end of
// its turn may be asked for; the foe's moves are never the player's to choose.
function allowed(state, c) {
    const active = state.sequence?.activeId ? state.actors.find(a => a.id === state.sequence.activeId) : null;
    if (active && active.side !== 'left' && !['ai', 'end'].includes(c.type)) throw Error(`It is ${active.name}'s turn.`);
}

// One command against the entry's fight: { entry, state }. Throws (and changes nothing) when the command is refused.
export function fightStep(entry, c, rng = Math.random) {
    const state = entry.encounter;
    if (!state) throw Error('No fight in progress.');
    if (state.status !== 'active') throw Error('The fight is over.');
    if (c?.expectedRevision != null && c.expectedRevision !== (state.revision ?? 0)) throw Error('Encounter changed in another tab. Reload to resume.');
    allowed(state, c ?? {});
    const next = gw.interactiveCommand(state, { ...c, expectedRevision: state.revision }, { rng });
    return { entry: fightResult(entry, next, state, fightCost(c), rng), state: next };
}
