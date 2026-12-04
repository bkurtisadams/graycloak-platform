// Everything else a survivor does in the world, as the browser and the server both run it (v0.6.61): an entry goes in,
// the next entry comes out with what to tell the player. play.js runs an action itself for a character played offline;
// for a character kept on the server it sends the action's name and arguments (gwCommand { op: 'act' }) and the server
// runs the same function on its own copy, with its own dice. Each action checks what the play screen checks before it
// offers the action, so the server never does what the screen would not.
//
// An action is (entry, args, rng) => { entry, news: [lines], ...what the screen needs to tell the player }.
import * as gw from '../packages/gamma-world-rules/index.js';
import { quest, setQuest, findItem, mapItem, consume, countOf } from './items.js';
import { transferLoad, dropCargo, recoverCargo, dropItems, dropItem, dropGear } from './load-inventory.js';
import { purse, owned, characterFor, equip, awardExperience } from './settlement.js';
import { manifestRadiation } from './campaign.js';
import { sceneOf, getScene, hasScene, siteAt, sitePosition, startOf, clockOf, addMinutes, FIRST_SCENE } from './scenes.js';
import { enterFacility, leaveFacility, markCleared } from './facility.js';
import { initializeLiving, requestLivingEncounter, living, sceneActors, detects, explorationPath, activeSceneActors } from './living-encounters.js';
import { localGeometry } from './local-interactions.js';
import { followLocalParty } from './local-party.js';
import { moveLocal, actLocal, searchLocal } from './local-movement.js';
import { rememberSight, sightCells } from './discovery.js';
import { seekCompanion, approach, takeOn, dismiss } from './party.js';
import { clockTotal, payDays as payDaysLogged, restCheck } from './travel-rules.js';
import { accept as acceptQuest, handIn, abandon, progressQuests, NPCS } from './quests.js';
// Wages for the days that passed, as plain lines for `news`.
const payDays = (e, beforeDay, news) => { const logs = []; const out = payDaysLogged(e, beforeDay, logs); news.push(...logs.map(l => l.text)); return out; };

const sceneHere = e => hasScene(e.scene ?? 'legacy') ? sceneOf(e) : sceneOf({ scene: FIRST_SCENE });
const busy = e => !!(e.encounter || e.pendingEncounter);
function able(e, { inFight = false } = {}) {
    if (!e) throw Error('No such character');
    if (e.wizardDraft) throw Error('Finish this draft from Character Select before playing.');
    if (!inFight && busy(e)) throw Error('Finish the encounter first.');
    if (characterFor(e).hp <= 0) throw Error('This character is dead.');
}
const inTown = e => siteAt(e)?.kind === 'town';
const int = (v, what) => { const n = Number(v); if (!Number.isInteger(n) || n < 0) throw Error(`Bad ${what}`); return n; };
const str = (v, what) => { if (typeof v !== 'string' || !v || v.length > 120) throw Error(`Bad ${what}`); return v; };

// Experience for a find is awarded once it is correctly identified (printed p.42).
export function withArtifact(e, uid, artifact) {
    const old = findItem(e, uid)?.artifact, next = mapItem(e, uid, i => ({ ...i, artifact }));
    const points = artifact.identified && !old?.identified ? gw.ARTIFACT_EXPERIENCE[artifact.definition.name] ?? 0 : 0;
    if (!points) return next;
    const out = awardExperience(next, points);
    out.advancement = { bonuses: out.advancement?.bonuses ?? [], news: [`Identified the ${artifact.definition.name}: ${points.toLocaleString('en-US')} experience.`, ...(out.advancement?.news ?? [])] };
    return out;
}

// Opening a character for play: a missing or revised map, a first start, the creatures of the place, a facility
// cleared by a fight just won. Nothing is rolled except the placing of a place's creatures the first time.
function prepare(entry, args, rng) {
    let e = entry;
    const news = [];
    if (e.wizardDraft) throw Error('Finish this draft from Character Select before playing.');
    if (!e.scene && !busy(e)) e = { ...e, ...startOf(FIRST_SCENE) };
    // A missing scene sends the survivor home; revised scenes retain a valid saved position.
    if (e.scene && !hasScene(e.scene)) e = { ...e, ...startOf(FIRST_SCENE) };
    else if (e.scene && !busy(e) && (getScene(e.scene).rev ?? null) !== (e.sceneRev ?? null)) {
        const sc = localGeometry(e, getScene(e.scene));
        // The illustrated village has a new grid origin and dimensions. Old coordinates have no matching landmark.
        const p = sc.id === 'ape-village' && (e.sceneRev ?? 0) < 2 ? null : e.position;
        e = p && p.x >= 0 && p.y >= 0 && p.x < sc.cols && p.y < sc.rows && !sc.blocked.has(`${p.x},${p.y}`) ? { ...e, sceneRev: sc.rev ?? null } : { ...e, ...startOf(e.scene) };
    }
    const c = characterFor(e);
    if (c.hp > 0 && !e.started) e = { ...e, started: true, domars: purse(e), owned: owned(e) };
    const home = () => localGeometry(e, sceneHere(e));
    if (!busy(e) && (home().interior || home().living)) e = rememberSight(followLocalParty(initializeLiving(e, home(), rng), home()), home(), characterFor(e));
    // A fight just won may have cleared a facility for good.
    if (!busy(e) && home().facility) { const r = markCleared(e, home()); e = r.entry; news.push(...r.news); }
    return { entry: e, news };
}
// News for the log: radiation that has come due (a week after), and what the character has gained since.
function takeNews(entry, args, rng) {
    let e = entry;
    if (e.radiation?.some(r => !r.done && (e.days ?? 0) >= r.due)) e = manifestRadiation(e, rng);
    const news = e.advancement?.news ?? [];
    if (news.length) e = { ...e, advancement: { ...e.advancement, news: [] } };
    return { entry: e, news };
}

// ── The bag ──
function equipOwned(e, { kind, id }) { able(e); if (!['weapon', 'armor'].includes(kind)) throw Error('Bad kind'); return { entry: equip(e, kind, str(id, 'item')), news: [] }; }
function drop(e, { kind, uid, id, n = 1 }) {
    able(e);
    const next = kind === 'item' ? dropItems(e, str(uid, 'item'), Math.max(1, int(n, 'count'))) : kind === 'artifact' ? dropItem(e, str(uid, 'item')) : dropGear(e, str(kind, 'kind'), str(id, 'item'));
    return { entry: next, news: [] };
}
function dropFromBag(e, { index }) { able(e); return { entry: dropCargo(e, int(index, 'item')), news: [] }; }
function give(e, { member, index }) { able(e); return { entry: transferLoad(e, str(member, 'companion'), int(index, 'item')), news: [] }; }
function takeBack(e, { member, index }) { able(e); return { entry: transferLoad(e, str(member, 'companion'), int(index, 'item'), true), news: [] }; }
function recover(e, { cargo }) { able(e); return { entry: recoverCargo(e, str(cargo, 'cargo')), news: [] }; }

// ── Ancient devices ──
function experiment(e, { uid }) {
    able(e);
    const c = characterFor(e), item = findItem(e, str(uid, 'item'));
    if (!item?.artifact || item.artifact.identified) throw Error('Nothing to experiment on.');
    if (!gw.canIdentify(item.artifact, { IN: c.attributes.IN, mutations: c.mutations, scientificGenius: c.effects.scientificGenius })) throw Error('This line of experiment is a dead end.');
    const a = gw.experiment(item.artifact, { IN: c.attributes.IN, mutations: c.mutations, scientificGenius: c.effects.scientificGenius });
    // The attempt's minutes go on the clock (v0.6.65).
    const spent = Math.max(0, Math.round(a.minutes - (item.artifact.minutes ?? 0)));
    return { entry: addMinutes(withArtifact(e, uid, a), spent), news: [a.identified ? 'Identified ' + a.definition.name + '.' : a.last.hazard ? 'Hazardous result; identification restarts. Harm requires referee ruling.' : `Experimentation continues: ${spent} minutes, ${Math.round(a.minutes)} in all.`] };
}
function restartIdentification(e, { uid }) {
    able(e);
    if (!findItem(e, str(uid, 'item'))?.artifact) throw Error('No such device.');
    return { entry: mapItem(e, uid, i => ({ ...i, artifact: gw.interruptIdentification(i.artifact) })), news: [] };
}
function maraResearch(e, { uid }) {
    able(e);
    if (!inTown(e)) throw Error('Whisker is at the trading post in Eden Valley.');
    const item = findItem(e, str(uid, 'item'));
    if (!item?.artifact || item.artifact.identified) throw Error('Nothing to research.');
    return { entry: withArtifact(e, uid, gw.experiment(item.artifact, { IN: 12, assistants: 1 })), news: [] };
}
function install(e, { uid }) {
    able(e);
    const item = findItem(e, str(uid, 'item'));
    if (!countOf(e, 'hydrogen-cell') || !item?.artifact?.identified) throw Error('No charged cell to install, or the device is not identified.');
    const a = gw.installCell(item.artifact, 'hydrogen');
    return { entry: mapItem(consume(e, 'hydrogen-cell'), uid, i => ({ ...i, artifact: a })), news: [`Charged cell installed in the ${a.definition.name.toLowerCase()}. Ready in combat.`] };
}

// ── Companions (at the trading post) ──
function maraExpedition(e, { report }) {
    able(e);
    if (!inTown(e)) throw Error('Speak to Whisker at the trading post.');
    if (report && !quest(e, 'outpostSearched')) throw Error('Recover the device from the Ancient annex first.');
    if (!report) return { entry: setQuest(e, 'maraAnnexLead'), news: [] };
    const device = (e.inventory ?? []).find(item => item.id === 'outpost-device');
    const reply = device?.artifact?.identified
        ? 'An Ancient pistol. Keep a charged cell handy. If you want to know what those people were rebuilding, ask Kondo at Ape Village’s communal fire about the Restorationists on the roads toward Ditroyt.'
        : device
            ? 'Set the device down carefully. If you want help identifying it, open it in your inventory and ask me to lead the research. The Restorationists on the roads toward Ditroyt may know more about the old world.'
            : 'I hear you found the cache. If you want to learn more about the old world, ask Kondo at Ape Village’s communal fire about the Restorationists on the roads toward Ditroyt.';
    return { entry: setQuest(e, 'maraAnnexReported'), news: [], reply };
}

function apeVillageLead(e) {
    able(e);
    if (siteAt(e)?.villageAction !== 'fire') throw Error('Speak with Kondo at the communal fire.');
    return { entry: setQuest(e, 'apeVillageDitroytLead'), news: [] };
}

// ── Quests (quests.js): taken from, and handed in to, whoever stands at the site the survivor is on. ──
function npcHere(e, npc) {
    if (!NPCS[npc] || siteAt(e)?.npc !== npc) throw Error(`${NPCS[npc]?.name ?? 'They'} ${NPCS[npc] ? 'is not here' : 'are not here'}.`);
}
function questAccept(e, { id, npc }) { able(e); npcHere(e, str(npc, 'giver')); return acceptQuest(e, str(id, 'quest'), npc); }
function questHandIn(e, { id, npc, choice }) { able(e); npcHere(e, str(npc, 'giver')); return handIn(e, str(id, 'quest'), npc, choice == null ? null : str(choice, 'reward')); }
function questAbandon(e, { id }) { able(e); return abandon(e, str(id, 'quest')); }

function seek(e) { able(e); if (!inTown(e)) throw Error('You are no longer with Whisker at the trading post.'); return { entry: seekCompanion(e), news: [] }; }
function speak(e, { offer }) { able(e); if (!inTown(e)) throw Error('You are no longer with Whisker at the trading post.'); return { entry: approach(e, !!offer), news: [] }; }
function join(e) { able(e); if (!inTown(e)) throw Error('You are no longer with Whisker at the trading post.'); return { entry: takeOn(e), news: [] }; }
function leave(e, { member }) { able(e); return { entry: dismiss(e, str(member, 'companion')), news: [] }; }

// Total Healing outside a fight, on the campaign clock: once in 24 hours, four times in any seven days.
function totalHealing(e) {
    able(e);
    const c = characterFor(e), healed = gw.totalHealing(c, clockTotal(e) * 60);
    const next = { ...e, progress: { ...(e.progress ?? {}), damage: 0, experience: c.experience, MS: c.attributes.MS, mentalResistance: c.effects.mentalResistance, bleeding: c.bleeding, totalHealingUses: healed.totalHealingUses } };
    return { entry: next, news: [`Total Healing: ${c.hp} to ${characterFor(next).hp} HP. ${clockOf(next).text}.`] };
}

// ── The place the survivor stands at (key 1): a way to another map, the clearing, the ruin. ──
function interact(e) {
    able(e);
    const s = siteAt(e);
    if (!s) throw Error('There is nothing here.');
    if (s.kind === 'exit') {
        if (!hasScene(s.to)) throw Error('The country beyond is not available.');
        const to = getScene(s.to), here = localGeometry(e, sceneHere(e));
        // Facilities: leaving one stamps the day; entering one applies its instance rules (facility.js).
        const left = { ...leaveFacility(e, here), ...(e.wandering?.at != null ? { wandering: { ...e.wandering, at: null } } : {}) };
        const { entry: came, news } = enterFacility(left, to);
        const next = { ...came, scene: to.id, sceneRev: to.rev ?? null, position: sitePosition(to, s.arrive), localParty: null };
        const sc = localGeometry(next, to);
        return { entry: rememberSight(followLocalParty(initializeLiving(next, sc), sc), sc, characterFor(next)), news: [...news, `${s.label}. ${clockOf(next).text}.`], kind: 'exit', to: to.id };
    }
    if (s.kind === 'encounter') {
        if (e.clearingResolved) return { entry: e, news: [], kind: 'quiet', say: 'The clearing is quiet.' };
        return { entry: { ...e, pendingEncounter: { creature: 'badder', count: 1, site: 'clearing' } }, news: [`${s.name}: a lone Badder is foraging here. ${gw.CREATURES.badder.notes}`], kind: 'encounter' };
    }
    if (s.kind === 'ruin') {
        if (quest(e, 'outpostSearched')) return { entry: e, news: [], kind: 'searched', say: 'You already recovered the device.' };
        const found = awardExperience({ ...setQuest(e, 'outpostSearched'), inventory: [...e.inventory, { id: 'outpost-device', name: 'Unidentified Ancient device', artifact: { ...gw.discoverArtifact(gw.TECHNOLOGY.laserPistol), functioning: true } }, { id: 'hydrogen-cell', name: 'Charged hydrogen cell' }] }, gw.ARTIFACT_EXPERIENCE['Hydrogen energy cell']);
        found.advancement = { bonuses: found.advancement?.bonuses ?? [], news: [`Recovered a charged hydrogen energy cell: ${gw.ARTIFACT_EXPERIENCE['Hydrogen energy cell']} experience.`, ...(found.advancement?.news ?? [])] };
        return { entry: found, news: ['Recovered an unidentified device. Open Inventory (I) and press Experiment on its row.'], kind: 'ruin' };
    }
    return { entry: e, news: [], kind: s.kind };
}

// ── Inside a facility: a step, a door or container, a search, confronting someone. ──
function interiorOnly(e) { const sc = localGeometry(e, sceneHere(e)); if (!sc.interior) throw Error('That is done inside a facility.'); return sc; }
function localStep(e, { x, y, pace }, rng) {
    able(e);
    const sc = interiorOnly(e), p = { x: int(x, 'square'), y: int(y, 'square') }, from = clockTotal(e), news = [];
    if (explorationPath(sc, activeSceneActors(e, sc), e.position, p)?.length !== 1) throw Error('The route is blocked by an actor or wall.');
    const r = moveLocal(e, sceneHere(e), characterFor(e), p, rng, { pace: pace === 'search' ? 'search' : 'travel' });
    let next = payDays(r.entry, Math.floor(from / 1440), news);
    news.unshift(...(r.news ?? []));
    if (r.detected) return { entry: next, news: [...news, `Alert! ${r.detected.name} detects the party. ${next.pendingEncounter?.hostile ? 'Combat begins.' : 'Resolve the encounter.'}`], stop: 'encounter' };
    if (r.stop) return { entry: next, news, stop: 'stop' };
    const t = restCheck(next, sc, {}, rng, []);
    return { entry: t.entry, news: [...news, ...t.logs.map(l => l.text)], stop: t.stop, say: t.say };
}
function useObject(e, { id }) {
    able(e);
    const sc = sceneHere(e), from = clockTotal(e), news = [];
    const r = actLocal(e, sc, str(id, 'object'), characterFor(e));
    const next = payDays(r.entry, Math.floor(from / 1440), news);
    return { entry: next, news: [...(r.news ?? []), ...news], stop: r.detected ? 'encounter' : null, detected: r.detected?.name ?? null };
}
function search(e) {
    able(e);
    const from = clockTotal(e), news = [];
    const r = searchLocal(e, sceneHere(e), characterFor(e));
    const next = payDays(r.entry, Math.floor(from / 1440), news);
    return { entry: next, news: [...(r.news ?? []), ...news], stop: r.detected ? 'encounter' : null };
}
// Confronting a creature of the place the survivor can see.
function engage(e, { target }) {
    able(e);
    const sc = localGeometry(e, sceneHere(e)), id = str(target, 'target'), a = sceneActors(e, sc).find(x => x.id === id);
    const visible = sightCells(e, sc, characterFor(e));
    if (!a || a.ally || a.fled || !living(a) || !(visible ? visible.has(`${a.x},${a.y}`) : detects(sc, a, e.position, 30))) throw Error('There is no one there to confront.');
    const next = requestLivingEncounter(e, sc, { hostile: true, targetId: id });
    return { entry: next, news: next.pendingEncounter ? [`${characterFor(e).name || 'The survivor'} confronts ${a.name}.`] : [], stop: next.pendingEncounter ? 'encounter' : null };
}
// A new name (Character Select).
function rename(e, { name }) {
    const n = String(name ?? '').trim().slice(0, 60);
    if (!n) throw Error('A name is needed.');
    const next = structuredClone(e);
    next.record.base.name = n;
    if (next.record.character) next.record.character.name = n;
    const p = next.encounter?.actors?.find(a => a.id === 'player');
    if (p) p.name = n;
    return { entry: next, news: [] };
}

export const ACTIONS = {
    prepare, news: takeNews, rename,
    equip: equipOwned, drop, dropFromBag, give, takeBack, recover,
    experiment, restartIdentification, maraResearch, install,
    maraExpedition, apeVillageLead, seek, speak, join, dismiss: leave, totalHealing,
    interact, localStep, useObject, search, engage,
    questAccept, questHandIn, questAbandon,
};
// Runs an action by name. Throws when it is refused (nothing changes).
export function runAction(entry, name, args = {}, rng = Math.random) {
    const fn = Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null;
    if (!fn) throw Error(`Unknown action ${name}`);
    const out = fn(entry, args && typeof args === 'object' ? args : {}, rng);
    // Whatever the action changed may have finished a quest step (quests.js).
    const q = progressQuests(out.entry);
    return q.news.length ? { ...out, entry: q.entry, news: [...(out.news ?? []), ...q.news] } : out;
}
