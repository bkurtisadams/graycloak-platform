// One step of a fight, as the browser and the server both run it (v0.6.56). No storage and no page in here: an entry
// goes in, the next entry comes out. combat-scene.js runs it inside updateEntry when playing offline; the server
// (functions/gw-service.mjs, op 'fight') runs it on its own copy, with its own dice, for a character kept online.
import * as gw from '../packages/gamma-world-rules/index.js';
import { settleExperience, storeCombat } from './campaign.js';
import { finishLiving } from './living-encounters.js';
import { rememberCombatParty } from './local-party.js';
import { livingField } from './living-encounters.js';
import { localGeometry } from './local-interactions.js';
import { characterFor } from './settlement.js';
import { partyFor } from './party.js';
import { readiedArtifact, antidoteDoses } from './items.js';
import { sceneOf, hasScene } from './scenes.js';
import { tallyFight, progressQuests } from './quests.js';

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
    if (next.status === 'active') return stored;
    // The fight is over: count who fell and who was taken (quests.js), and see whether a quest step is done.
    const settled = settleExperience(previous?.status === 'active' || !previous ? tallyFight(stored, next) : stored, e.progress?.experience ?? 0, me.attributes, rng);
    const q = progressQuests(settled);
    return q.news.length ? { ...q.entry, advancement: { bonuses: q.entry.advancement?.bonuses ?? [], news: [...(q.entry.advancement?.news ?? []), ...q.news] } } : q.entry;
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

// Rope to tie a prisoner with: a rope, or travel supplies (rope, lantern, etc.), in the survivor's or a companion's pack.
export const hasRope = entry => [entry?.inventory, ...(entry?.party ?? []).map(m => m.inventory)].some(list => (list ?? []).some(i => ['rope', 'supplies'].includes(i?.id) && (i.qty ?? 1) > 0));
// The survivor as they go into a fight: the character with antidotes, rest and a readied artifact (combat-scene.js).
export function fighterOf(entry) {
    const ch = characterFor(entry);
    ch.antidotes = antidoteDoses(entry);
    ch.rope = hasRope(entry);
    ch.exhausted = gw.restState(entry.awake ?? 0).exhausted;
    ch.artifact = readiedArtifact(entry)?.artifact;
    if (ch.hp <= 0 && !entry.encounter) throw Error('Character is dead');
    return ch;
}
// The ground for a new fight: the survivor's own map when it is drawn at 3 m squares, otherwise a field made for the
// terrain underfoot (play.js used to make it).
export function fightField(entry, rng = Math.random) {
    if (!hasScene(entry.scene ?? 'legacy')) throw Error(`The map ${entry.scene} is not available`);
    const sc = localGeometry(entry, sceneOf(entry)), p = entry.position;
    if (sc.layout !== 'hex' && sc.cellMeters === 3) return livingField(entry, sc);
    return gw.generateField(sc.terrain ? sc.terrain[p.y * sc.cols + p.x] : sc.ground ?? 'clear', { rng });
}
// The encounter waiting in the entry (pendingEncounter) becomes the fight: the foes are placed, surprise and the first
// initiative are rolled, in turn order (the play screen's 'assisted' mode). { entry, state }.
export function fightBegin(entry, rng = Math.random, field = fightField(entry, rng)) {
    if (entry.encounter) throw Error('A fight is already in progress.');
    const pending = entry.pendingEncounter;
    if (!pending) throw Error('No encounter is waiting.');
    const base = fighterOf(entry);
    const fresh = gw.createEncounter(base, {
        unwary: !!pending.unwary, allies: partyFor(entry, base), rng,
        definition: pending.definition ?? null, creature: pending.creature ?? 'badder', count: pending.count ?? 1,
        surprisePossible: true, meeting: !pending.hostile, intelligentMorale: true,
        clock: ((entry.days ?? 0) * 1440 + (entry.minutes ?? 360)) * 60, field,
    });
    if (pending.site) fresh.site = pending.site;
    const state = gw.beginSequenced(fresh, { rng });
    return { entry: fightResult(entry, state, null, 0, rng), state };
}
