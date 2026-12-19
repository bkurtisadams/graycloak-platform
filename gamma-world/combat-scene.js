import { readiedArtifact, antidoteDoses } from './items.js';
import {characterFor} from './settlement.js';
import { knownCells } from './discovery.js';
import { hasScene, getScene } from './scenes.js';
import { localGeometry } from './local-interactions.js';
import { fightResult, fighterOf, GIFT } from './fight-rules.js';
// Combat as a scene of the play screen: the fight is drawn on the shared board, with the shared frames and action bar.
// Sequenced encounters activate one combatant at a time; legacy saves retain half-round controls.
import { readCampaign, updateEntry, applyProgress, applyAdvancement } from './campaign.js';
import * as gw from '../packages/gamma-world-rules/index.js';
import { partyFor } from './party.js';
import { labLivingScene, startLabExploration, labExplorationStep, explorationPath, sceneActors, detection } from './living-encounters.js';
import { seededRandom, moveStagedActor } from './tactical-setup.js';
import { renderTracker } from './combat-tracker.js';
import { editPracticeActor } from './practice-inspector.js';
import { createUnitSelection } from './unit-selection.js';
import { renderTokenMenu } from './token-menu.js';
import { applyArtwork } from './assets.js';
import { mountCanvasControls } from './canvas-controller.js';
import { gridStep, isMovementKey } from './grid-adapter.js';
import { PACE_LABELS, showMovePreview, clearMovePreview } from './movement-controller.js';
import { keyLabel, loadCombatKeys, slotForEvent, loadBarLayout, assignSlot } from './combat-keys.js';

const RESULT = { victory: 'Victory', defeat: 'Defeat', withdrawn: 'You withdrew', peaceful: 'Parted in peace', subdued: 'Subdued' };
const ICON = { attack: 'attack', throw: 'throw', bind: 'bleed', flee: 'flee', parley: 'talk', gift: 'gift' };
const WEAPON = ['attack', 'throw', 'laser'];
const PRACTICE_NAMES = ['Thistle', 'Sable', 'Bracken', 'Ember'], PRACTICE_STOCK = ['badger', 'bear', 'dog', 'cat'];

// Fatigue bar for a unit frame: it fills as the fighter tires, turns amber when the penalty begins and red when the weapon cannot be used.
export function fatigueTrack(a, { text = true } = {}) {
    const f = gw.fatigueOutlook(a);
    if (!f.tires) return null;
    const track = document.createElement('div'), bar = document.createElement('div'), label = f.blocked ? `Too tired to attack · rest ${f.restNeeded}` : f.factor ? `Fatigue −${f.factor} · weapon class ${f.wc} → ${f.wc - f.factor}` : `Fatigue · tires in ${f.ahead} round${f.ahead === 1 ? '' : 's'}`;
    track.className = `fatigue-track${f.blocked ? ' spent' : f.factor ? ' tired' : ''}`;
    track.title = `${label}${a.exhausted ? ' (doubled: no rest)' : ''}. Fatigue builds each round of fighting; a round spent resting takes one off.`;
    bar.style.width = `${Math.round(100 * f.fill)}%`;
    track.append(bar);
    if (text) { const s = document.createElement('span'); s.textContent = label; track.append(s); }
    return track;
}
// Stunning damage bar for a unit frame (slug throwers): it fills toward half the fighter's hit points, where they fall unconscious.
export function stunTrack(a, { text = true } = {}) {
    if (!a?.stun || a.hp <= 0) return null;
    const limit = Math.ceil(a.maxHp / 2), track = document.createElement('div'), bar = document.createElement('div'), label = `Stun ${a.stun} / ${limit}`;
    track.className = `fatigue-track stun-track${a.stun >= limit ? ' spent' : a.stun >= limit * .6 ? ' tired' : ''}`;
    track.title = `Stunning damage ${a.stun} of ${limit}. At ${limit} (half of ${a.maxHp} hit points) ${a.name || 'the survivor'} falls unconscious for 1–6 minutes and wakes with it gone. It is kept apart from hit points.`;
    bar.style.width = `${Math.min(100, Math.round(100 * a.stun / limit))}%`;
    track.append(bar);
    if (text) { const s = document.createElement('span'); s.textContent = label; track.append(s); }
    return track;
}
const GROUNDS = ['open', 'forest', 'ruins', 'rough', 'marsh', 'interior'];
const SEEN = { natural: 'natural attack', radiate: 'radiation', poison: 'poison', laser: 'laser fire' };

export function mountCombat({ root = globalThis.document, characterId = null, practice = null, initialPrinted = 0, onExit = null, onChange = null, openStats = () => false, field = null, onInspect = null, activationMode = null, initialTarget = null, remote = null } = {}) {
    const $ = id => root.querySelector('#' + id);
    const make = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
    const campaign = !!characterId;
    const selection = createUnitSelection();
    let lastTokenClick = null, lastTrackerClick = null, trackerInspectedAt = 0;
    const selected = () => state?.actors.find(a => a.id === selection.id);
    const sequenced = () => !!state?.sequence;
    const acting = () => gw.activeCombatant(state) ?? player();
    const mode = () => campaign ? activationMode ?? 'assisted' : setup?.activationMode ?? 'manual';
    // A party's fight (party-fight.js, v0.6.63): the server plays the foes and anyone away; a player commands only their
    // own fighters (their character is 'player' in their view; each fighter carries its member).
    const inParty = () => !!state?.party;
    const mine = a => !inParty() || !a?.memberId || a.memberId === characterId;
    // Companions fight on their own in the campaign (Kurt, 3 Dec 2026); the player may take one over, and that choice is
    // kept per survivor (localStorage graycloak.gw.takeover.<id>: the companion ids played by hand).
    const TAKE_KEY = `graycloak.gw.takeover.${characterId}`;
    const takenOver = new Set((() => { try { const v = JSON.parse(globalThis.localStorage?.getItem(TAKE_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })());
    const companion = a => campaign && !inParty() && a?.side === 'left' && a.id !== 'player' && !!a.companionId;
    const ownAI = a => companion(a) && !takenOver.has(a.companionId);
    function takeOver(a, on) { if (on) takenOver.add(a.companionId); else takenOver.delete(a.companionId); try { globalThis.localStorage?.setItem(TAKE_KEY, JSON.stringify([...takenOver])); } catch {} cancelAI(); render(); }
    const aiTurn = () => !inParty() && sequenced() && state.status === 'active' && !!state.sequence.activeId && !state.meeting?.open && (mode() === 'automatic' || mode() === 'assisted' && (acting()?.side === 'right' || ownAI(acting()) || acting()?.guard && acting()?.side === 'left'));
    const canControl = () => sequenced() ? selection.id === state.sequence.activeId && !aiTurn() && mine(acting()) : selection.id === 'player';
    // Another player's turn: whose it is (or null).
    // A party's award is shared among the player characters still standing (party-fight.js partyResults).
    const partyShare = () => { if (!inParty()) return state.xpAwarded; const me = player(), standing = state.actors.filter(a => (a.id === 'player' || a.pc) && a.hp > 0).length; return me?.hp > 0 ? Math.floor((state.xpAwarded ?? 0) / Math.max(1, standing)) : 0; };
    const othersTurn = () => inParty() && state.status === 'active' && acting()?.side === 'left' && !mine(acting()) ? acting() : null;
    let aiTimer = null, paused = false, movePace = 'normal';
    function cancelAI() { if (aiTimer !== null) clearTimeout(aiTimer); aiTimer=null; }
    // The foe the player last targeted is kept across turns. In the campaign the foes' side is always the computer's, so
    // the target stays through their turns; in the laboratory (both sides played) it is cleared while its own side acts
    // and comes back when the other side acts again, while it still stands.
    let chosenTarget = null;
    function focusActive() { if (!sequenced() || !state.sequence.activeId || state.status !== 'active') return; const now = acting(); selection.select(campaign && (now?.side !== 'left' || !mine(now)) && alive(player()) ? 'player' : state.sequence.activeId); if (!campaign && target()?.side === acting()?.side) targetId=null;
        const kept = state.actors.find(a => a.id === chosenTarget);
        if (!targetId && acting()?.side === 'left' && alive(kept) && kept.side !== 'left') targetId = chosenTarget; }
    function centerActive() { if (!sequenced()) return; const a=acting(), vp=$('viewport'), board=$('board'); if (!a || !vp?.scrollTo || !board?.offsetWidth) return; vp.scrollTo(Math.max(0,(board.offsetLeft||0)+(a.x+.5)*board.offsetWidth/state.width-vp.clientWidth/2), Math.max(0,(board.offsetTop||0)+(a.y+.5)*board.offsetHeight/state.height-vp.clientHeight/2)); }
    function aiStep() { if (!aiTurn() || waiting) return; after(command({type:state.turn.action?'end':'ai'}), ok => { if (ok) render(); else { paused=true; const msg=$('guidance').textContent; render(); guidance('AI paused: '+msg); } }); }
    function scheduleAI() { cancelAI(); if (!aiTurn() || paused || staged) return; const delay=campaign?650:Math.max(100,Math.min(2000,Number(setup.aiDelay)||650)); aiTimer=setTimeout(()=>{ aiTimer=null; if ((!campaign && $('practiceInspector')?.open) || $('tokenMenu')?.hidden === false && $('tokenMenu')?.children.length) { scheduleAI(); return; } aiStep(); }, delay); }
    function chooseUnit(id) { selection.select(id); auto = null; render(); }
    function fitTurnChip() { const bar=$('combatBar'), chip=$('turnChip'); if (bar?.offsetHeight && chip?.style) chip.style.bottom=`${bar.offsetHeight+20}px`; }
    const barObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(fitTurnChip) : null;
    function closeMenu() { const menu = $('tokenMenu'); if (menu) menu.hidden = true; }
    let exploring=false, labScene=null, labEntry=null;
    let entry = null, base = null, state = null, targetId = null, auto = null, printed = 0, scene = null, mounting = true, setup = practice, staged = false, hoveredId = null, rng = Math.random;
    const addEvent = msg => { const feed = $('events'); feed.append(make('p', msg)); if (feed.children.length > 300) feed.children[0].remove?.(); };
    // An attack card (encounter.js) in place of its log lines. Discovery mode keeps a foe's armour class, hit dice and
    // hit points hidden, as the target frame does: the card then gives only the number needed and the foe's condition.
    const addCard = card => {
        const t = state.actors.find(a => a.id === card.targetId), open = !!openStats(), ours = card.attackerSide === 'left' && t?.side === 'left';
        const view = { ...card, showBasis: open || ours, hpText: !t || !card.hp ? null : (t.side === 'left' || open) && !card.hp.robot ? `${card.hp.now} / ${card.hp.max} HP` : card.hp.helpless ? card.hp.helpless : injury({ ...t, hp: card.hp.now, maxHp: card.hp.max, helpless: card.hp.helpless ? { why: card.hp.helpless } : null }) };
        const p = make('p', state.log.slice(card.at, card.end).join(' '));
        p.dataset.card = JSON.stringify(view);
        const feed = $('events'); feed.append(p); if (feed.children.length > 300) feed.children[0].remove?.();
    };
    const guidance = msg => { $('guidance').textContent = msg; };
    const player = () => state?.actors.find(a => a.id === 'player');
    const target = () => state?.actors.find(a => a.id === targetId);
    const alive = a => !!a && a.hp > 0 && !a.fled;
    const foes = () => state.actors.filter(a => a.side !== (sequenced() ? acting().side : 'left') && alive(a));
    const unfocus = () => globalThis.document?.activeElement?.blur?.();

    function campaignCharacter() {
        entry = readCampaign().characters[characterId];
        if (!entry) throw Error('Select a saved character in the world first');
        return fighterOf(entry);
    }
    // The encounter and anything it costs are saved in one update, so a refused command spends nothing.
    // (fight-rules.js: the same step the server runs for a character kept online.)
    function commit(next, previous, cost = 0) {
        if (campaign) entry = updateEntry(characterId, e0 => fightResult(e0, next, previous, cost));
        state = next;
    }
    function start(options = setup) {
        canvas.cancel(); movePace='normal'; trail=[]; stepTag=null; exploring=false;labScene=null;labEntry=null;
        cancelAI(); paused=false;
        setup = options;
        rng = !campaign && setup.seed !== undefined && setup.seed !== null && setup.seed !== "" ? seededRandom(setup.seed + ":combat") : Math.random;
        staged = !campaign && !!setup.manualSetup; hoveredId = null;
        const old = campaign ? entry.encounter : null, pending = campaign ? entry.pendingEncounter : null;
        if (!campaign) base = { ...setup.character, antidotes: [...(setup.antidotes ?? [])] };
        const allies = campaign ? partyFor(entry, base) : Array.from({ length: setup.allies ?? 0 }, (_, i) => { const made = gw.generateCompanion({ species: 'animal', stock: PRACTICE_STOCK[i % 4], name: PRACTICE_NAMES[i % 4], rng }); return { ...made, equipment: setup.allyWeapon ? { ...made.equipment, weaponId: setup.allyWeapon } : made.equipment, moraleAdjust: gw.leadership(base, 'animal').morale }; });
        const fresh = old ?? gw.createEncounter(base, {
            unwary: !!pending?.unwary, allies, rng,
            definition: pending?.definition ?? setup?.definition ?? null,
            creature: pending?.creature ?? setup?.creature ?? 'badder',
            count: pending?.count ?? setup?.count ?? 1,
            surprisePossible: campaign || setup.surprise !== false,
            meeting: campaign ? !pending?.hostile : !setup.hostile,
            intelligentMorale: true,
            clock: campaign ? ((entry.days ?? 0) * 1440 + (entry.minutes ?? 360)) * 60 : 0,
            // The ground: the map the survivor stands on when it is at 3 m squares, otherwise a field made for the terrain.
            field: campaign ? field?.() ?? gw.generateField('clear') : gw.generateField(setup.ground ?? 'clear', { rng }),
        });
        if (pending?.site) fresh.site = pending.site;
        state = null;
        // Online, a fight already on the server opens as it is: nothing is saved here (the server keeps it).
        if (campaign && old && sending()) state = old;
        else commit(staged ? fresh : !old && (campaign ? activationMode : setup.activationMode) ? gw.beginSequenced(fresh,{rng}) : gw.beginInteractive(fresh, { rng }), old);
        // A fight resumed after a reload keeps its target and auto-attack (v0.6.71).
        const keptAim = old ? readAim() : null;
        targetId = initialTarget&&fresh.actors.some(a=>a.id===initialTarget&&alive(a))?initialTarget:keptAim && state.actors.some(a=>a.id===keptAim.targetId&&alive(a))?keptAim.targetId:null; chosenTarget = targetId;
        selection.select('player'); lastTokenClick = null; lastTrackerClick = null; trackerInspectedAt=0; closeMenu(); focusActive();
        auto = keptAim?.auto && keptAim.auto.targetId === targetId ? keptAim.auto : null;
        // Lines already in the kept chat feed are not printed again after a reload (v0.6.71).
        printed = old ? Math.min(Math.max(initialPrinted, keptAim?.printed ?? 0), state.log.length) : 0;
        scene = { id: 'combat', name: 'Combat', layout: 'square', cols: state.width, rows: state.height, open: { x: 0, y: 0, cols: state.width, rows: state.height }, cellMeters: 3, scale: { cells: 2, label: '6 m' }, sites: [], blocked: new Set(state.blocked.map(b => `${b.x},${b.y}`)), parent: null, home: state.field?.sceneId ?? null };
        const board = $('board');
        board.classList?.remove('hex', 'has-image');
        board.classList?.remove(...GROUNDS.map(g => `g-${g}`));
        board.classList?.add('combat', `g-${state.field?.ground ?? 'open'}`);
        board.style.backgroundImage = '';
        board.style.setProperty('--cols', state.width);
        board.style.setProperty('--rows', state.height);
        board.style.gridTemplateColumns = `repeat(${state.width},var(--cell))`;
        board.style.gridTemplateRows = `repeat(${state.height},var(--cell))`;
        render(); centerActive();
    }
    const actionsFor = id => gw.combatActions(state, !sequenced() && !campaign && state.actors.find(a=>a.id===id)?.side==='left' ? null : id);
    function preferences() {
        try { const p = JSON.parse(localStorage.getItem('graycloak.gw.powerSlots') || '[]'); return Array.isArray(p) ? p.filter(x => typeof x === 'string') : []; }
        catch { return []; }
    }
    // Online (a character kept on the server), the server rolls the dice: the command is sent, and the fight comes back
    // in the character's records. One command at a time; input waits meanwhile. Offline it runs here, as always.
    // Offline every step stays synchronous; online a step returns a promise, and `after` chains either kind.
    let waiting = false;
    const sending = () => campaign && remote?.();
    const after = (v, f) => v && typeof v.then === 'function' ? v.then(f) : f(v);
    function command(c, cost = 0) {
        const server = sending();
        if (server) return waiting ? false : remoteCommand(server, c);
        const before = state.revision, oldActive=state.sequence?.activeId, oldRound=state.round;
        try { commit(gw.interactiveCommand(state, { ...c, expectedRevision: state.revision }, { rng }), state, cost); }
        catch (e) { guidance(e.message); return false; }
        return commanded(before, oldActive, oldRound);
    }
    async function remoteCommand(server, c) {
        const before = state.revision, oldActive=state.sequence?.activeId, oldRound=state.round;
        waiting = true; $('combatBar')?.classList?.add('waiting');
        try {
            const send = () => server.fight(characterId, { ...c, expectedRevision: state.revision, ...(inParty() && targetId ? { hint: targetId } : {}) });
            let r = await send();
            entry = readCampaign().characters[characterId] ?? entry;
            // In a party's fight another player can touch the fight's record without changing the fight itself (saying
            // they are back from being away): the refusal has brought the record up to date, so the command is sent again.
            if (!r.ok && r.code === 'stale' && inParty() && entry.encounter && (entry.encounter.revision ?? 0) === (state.revision ?? 0)) { r = await send(); entry = readCampaign().characters[characterId] ?? entry; }
            // The fight as the server left it (when it is over, the saved fight is gone and only this tells the result).
            if (r.ok) state = r.state ?? entry.encounter ?? state;
            else { if (r.code === 'stale' && entry.encounter) state = entry.encounter; guidance(r.error); render(); return false; }
        } catch (e) { guidance(e.message); return false; }
        finally { waiting = false; $('combatBar')?.classList?.remove('waiting'); }
        return commanded(before, oldActive, oldRound);
    }
    // A party's fight: while another player (or the server) has the turn, ask the server every 2 seconds.
    let waitStart = Date.now(), watching = false;
    async function watchParty() {
        const server = sending();
        // On the player's own turn too: another player may have skipped it after its 30 seconds.
        if (!server || !state || !inParty() || waiting || watching || state.status !== 'active') return;
        watching = true;
        try {
            const before = state.revision, oldActive = state.sequence?.activeId, oldRound = state.round;
            const r = await server.fight(characterId, { type: 'watch' });
            entry = readCampaign().characters[characterId] ?? entry;
            if (r.ok && r.state) {
                waitStart = Date.now() - (r.waited ?? 0);
                if (r.state.revision !== before) { state = r.state; commanded(before, oldActive, oldRound); }
            } else if (!entry.encounter) {
                // Another player's command ended it: how it ended is on the character (lastFight).
                const end = entry.lastFight;
                state = { ...state, status: end?.status ?? 'victory', log: [...state.log, ...(end?.log ?? [])] };
            }
            render();
        } catch { /* the next check will try again */ }
        finally { watching = false; }
    }
    const watchTimer = setInterval(watchParty, 2000);
    function commanded(before, oldActive, oldRound) {
        if (!alive(target())) targetId = null;
        if (auto && !alive(state.actors.find(a => a.id === auto.targetId))) auto = null;
        if (state.round !== oldRound || state.sequence?.activeId !== oldActive) { movePace='normal'; trail=[]; stepTag=null; canvas.cancel(); }
        if (sequenced() && (state.sequence.activeId !== oldActive || state.round !== oldRound)) { focusActive(); centerActive(); }
        return state.revision !== before;
    }
    // The round closes itself once the survivor's action is spent; movement alone leaves it open.
    function settle() { if (!sequenced() && state.status === 'active' && state.turn?.action) return command({ type: 'end' }); }
    function swing() {
        if (!auto || state.status !== 'active' || state.turn?.action || !canControl() || auto.unit !== acting()?.id) return false;
        const a = actionsFor(auto.targetId).find(a => a.id === auto.id);
        if (!a?.visible || !a.enabled) return false;
        return after(command(a.command), ok => ok ? after(settle(), () => true) : false);
    }
    function invoke(id) {
        if (waiting || staged || !state || state.status !== 'active' || !canControl()) return;
        if (id === 'antidote') id = gw.combatBar(actionsFor(targetId)).find(s => s.key === '4').id;
        const a = actionsFor(targetId).find(a => a.id === id);
        if (!a?.visible) { guidance(gw.combatBar(actionsFor(targetId)).find(s => s.id === id)?.reason ?? 'Action unavailable'); return; }
        if (WEAPON.includes(id) && alive(target()) && target().side !== acting()?.side && !gw.meetingOptions(state)) auto = { id, targetId, unit: acting()?.id };
        if (!a.enabled) { render(); guidance(auto?.id === id ? `${a.reason}. Auto-attack is set on ${target().name}: it swings when the attack is legal.` : a.reason || 'Action unavailable'); return; }
        const gift = a.command.type === 'meet' && a.command.choice === 'gift' && campaign;
        if (gift && (entry.domars ?? 100) < GIFT) { guidance(`A gift costs ${GIFT} domars.`); return; }
        return after(command(a.command, gift ? GIFT : 0), ok => { if (ok) return after(settle(), () => render()); });
    }
    function pass() {
        if (waiting || staged || !state || state.status !== 'active' || !canControl()) return;
        if (gw.meetingOptions(state)) { guidance('Decide how to meet them first: talk, attack or back away.'); return; }
        // Auto-attack: Space swings at the marked foe when the attack is legal, then the turn ends (in turn order the swing does not end it).
        return after(swing(), swung => after(state.status !== 'active' || swung && !sequenced() ? null : command({ type: 'end' }), () => render()));
    }
    function explorationRoute(x,y) {
        if(!exploring||selection.id!=='player')return null;
        return explorationPath(labScene,[...sceneActors(labEntry,labScene),...state.actors.filter(a=>a.side==='left'&&a.id!=='player')],labEntry.position,{x,y});
    }
    function exploreTo(x,y) {
        const route=explorationRoute(x,y);if(!route?.length){guidance('Select the survivor and choose an unobstructed destination.');return false;}
        try {
            for(const p of route){
                const r=labExplorationStep(state,labScene,labEntry,p);state=r.state;labEntry=r.entry;
                if(r.detected){state.log.unshift(`Alert! ${r.detected.name} detects the party.`);beginStaged();return true;}
            }
        }catch(err){render();guidance(err.message);return false;}
        render();return true;
    }
    // Movement (v0.6.85): the pace is read from the distance. A drag may run into extra movement (Trot, Charge, Maximum),
    // shown yellow; movement keys stop at the pace already in use unless Shift is held.
    const PACES = ['normal', 'trot', 'charge', 'maximum'];
    const usedPace = () => gw.effectivePace(state, 'normal');
    function paceFor(x, y, cap = 'maximum') {
        const from = PACES.indexOf(usedPace()), to = PACES.indexOf(cap);
        for (let i = from; i <= to; i++) { const path = gw.interactivePath(state, x, y, PACES[i]); if (path?.length) return { pace: PACES[i], path }; }
        return null;
    }
    const COST = ' · no ranged or beam attacks this turn';
    const paceNote = pace => pace === 'normal' ? 'Normal' : `${PACE_LABELS[pace]}${COST}`;
    let trail = [], stepTag = null;
    // Each square of a route is a normal move or extra movement, by the distance run this turn when it is reached.
    function bandsOf(a, path) { const normal = gw.movementLimit(a, 'normal'); let d = state.turn?.moved ?? 0, prev = a; return path.map(p => { d += gw.pathDistance(prev, [p]); prev = p; return d <= normal + 1e-9 ? 'normal' : 'extra'; }); }
    function moveTo(x, y, cap = 'maximum') {
        if (waiting || !state || state.status !== 'active' || !selected()) return false;
        if (staged&&exploring)return exploreTo(x,y);
        if (staged) {try { state=moveStagedActor(state,selection.id,x,y); render();return true; } catch(err) { guidance(err.message);return false; }}
        if (!canControl()) { guidance('Select the acting combatant to move.'); return false; }
        const pick = paceFor(x, y, cap);
        if (!pick) {
            const further = cap !== 'maximum' && paceFor(x, y, 'maximum');
            const msg = further ? `${PACE_LABELS[usedPace()]} move used. Hold Shift with the movement keys to ${further.pace === 'trot' ? 'trot' : 'move faster'} on (${paceNote(further.pace).replace(/^\w+ · /, '')}).` : state.turn?.action && !state.turn?.moved ? 'Movement already finished.' : 'Too far, or blocked.';
            stepTag = { text: further ? `${PACE_LABELS[usedPace()]} move used · Shift to go on` : 'Too far or blocked', at: Date.now() };
            render(); guidance(msg); return false;
        }
        const who = acting()?.id, bands = bandsOf(acting(), pick.path);
        return after(command({ type: 'move', x, y, pace: pick.pace }), ok => {
            if (!ok) return false;
            trail.push(...pick.path.map((p, i) => ({ ...p, band: bands[i], who })));
            const p = acting(), left = +Math.max(0, gw.movementLimit(p, usedPace()) - (state.turn?.moved ?? 0)).toFixed(1);
            stepTag = { text: `${+(state.turn?.moved ?? 0).toFixed(1)} m · ${left} m left at ${PACE_LABELS[usedPace()]}`, at: Date.now() };
            return after(swing(), () => { render(); return true; });
        });
    }
    function step(key, extra = false) {
        const a=selected(); if (!a || (!staged && !canControl())) return false;
        const to=gridStep('square',a,key); if(!to)return false;
        // Never path around an adjacent obstruction when the player requested a single diagonal step.
        if(exploring&&explorationRoute(to.x,to.y)?.length!==1){guidance('That step is blocked.');return false;}
        if(!staged && Math.abs(to.x-a.x) && Math.abs(to.y-a.y)) {
            const path=paceFor(to.x,to.y,'maximum')?.path;
            if(path && path.length!==1){guidance('That diagonal step is blocked.');return false;}
        }
        return moveTo(to.x,to.y,staged || extra ? 'maximum' : usedPace());
    }
    function previewMove(id,point) {
        const board=$('board'), a=selected();
        if(!point || !a || a.id!==id){clearMovePreview(board);return;}
        let path=null, label='Destination unreachable', band='ok';
        if(staged&&exploring){path=explorationRoute(point.x,point.y);label=path?`${gw.pathDistance(a,path).toFixed(1)} m · exploration`:'Only the survivor can explore a clear route';}
        else if(staged) {try {moveStagedActor(state,id,point.x,point.y);path=[point];label='Place token (no time passes)';}catch(err){label=err.message;}}
        else if(canControl()) {
            const pick=paceFor(point.x,point.y);
            if(pick){path=pick.path;band=bandsOf(a,path);const total=(state.turn?.moved??0)+gw.pathDistance(a,path);label=`${+total.toFixed(1)} m · ${paceNote(pick.pace)}`;}
            else {band='invalid';label=`Too far or blocked · ${+gw.movementLimit(a,'maximum').toFixed(0)} m is the most this turn`;}
        }
        else label='Only the acting combatant can move';
        showMovePreview(board,point,path,label,a,path?band:'invalid');guidance(label);
    }
    const foeOf = id => { const a = state?.actors.find(a => a.id === id), me = sequenced() ? acting() : player(); return campaign && !staged && alive(a) && !!me && a.side !== me.side && (!campaign || a.side === 'right'); };
    const AIM_KEY = () => campaign ? `graycloak.gw.aim.${characterId}` : null;
    function readAim() { try { return AIM_KEY() ? JSON.parse(localStorage.getItem(AIM_KEY()) || 'null') : null; } catch { return null; } }
    function keepAim() { try { if (AIM_KEY()) localStorage.setItem(AIM_KEY(), JSON.stringify({ targetId, auto, printed })); } catch { /* storage unavailable */ } }
    function select(id) { if (id !== targetId) auto = null; targetId = id; if (id == null) chosenTarget = null; else if (state?.actors.find(a => a.id === id)?.side === 'right') chosenTarget = id; }
    function cycleTarget(useHover = true) { const list = foes(); const hovered = useHover && state.actors.find(a => a.id === hoveredId && alive(a) && (!campaign || a.side === 'right')); if (hovered) select(hovered.id===targetId?null:hovered.id); else if (list.length) select(list[(list.findIndex(a => a.id === targetId) + 1) % list.length].id); render(); }
    const injury = a => a.hp <= 0 ? 'Down' : a.captive ? 'Prisoner' : a.standby ? 'Standing by' : gw.helplessOf(a) ? gw.helplessOf(a).why[0].toUpperCase() + gw.helplessOf(a).why.slice(1) : a.hp === a.maxHp ? 'Uninjured' : a.hp / a.maxHp > .75 ? 'Lightly wounded' : a.hp / a.maxHp > .5 ? 'Wounded' : a.hp / a.maxHp > .25 ? 'Badly wounded' : 'Near death';
    const leave = () => onExit?.(state);
    function showResult(ended) {
        const host = $('viewport')?.parentElement;
        if (!host?.querySelector) return;
        host.querySelector('.result-banner')?.remove();
        if (!ended) return;
        const box = make('div', null, 'result-banner'), p = player(), fallen = state.status === 'victory' && p.hp <= 0;
        box.append(make('h2', fallen ? 'Fallen' : RESULT[state.status] ?? state.status), make('p', fallen ? `${p.name || 'Your survivor'} has fallen, but the companions held the field.` : state.status === 'victory' ? `${partyShare()} experience gained. ${p.hp} / ${p.maxHp} HP left after ${state.round} round${state.round === 1 ? '' : 's'}.` : state.status === 'defeat' ? `${p.name || 'Your survivor'} has fallen.` : state.status === 'subdued' ? `${p.name || 'Your survivor'} lies ${p.helpless?.why ?? 'helpless'} for ${gw.spanText(state.subdued?.minutes ?? 1)}. Its work done, the robot moves on. ${p.hp} / ${p.maxHp} HP.` : `The encounter is over. ${p.hp} / ${p.maxHp} HP.`));
        const b = make('button', campaign ? (state.status === 'defeat' ? 'Leave the field' : 'Return to exploration') : 'New encounter', 'primary');
        b.type = 'button';
        b.title = 'Enter';
        b.onclick = leave;
        box.append(b);
        host.append(box);
    }
    // A fight on a facility map keeps its fog (v0.6.71): only ground the survivor has seen, or sees from where they now
    // stand, is drawn; the fighters themselves always show.
    function fogCells() {
        try {
            const id = state.field?.sceneId, p = player();
            if (!campaign || !entry || !id || !hasScene(id) || !p) return null;
            const sc = localGeometry(entry, getScene(id));
            return sc.exploration ? knownCells({ ...entry, position: { x: p.x, y: p.y } }, sc, characterFor(entry)) : null;
        } catch { return null; }
    }
    function drawBoard(ended) {
        const fog = fogCells(), mover = !ended&&!staged&&canControl(), near = mover?gw.interactiveReachable(state,usedPace()):new Set(), far = mover?gw.interactiveReachable(state,'maximum'):new Set(), cells=[];
        const steps = new Map(trail.filter(t => t.who === acting()?.id).map(t => [`${t.x},${t.y}`, t.band]));
        const cover = new Map((state.cover ?? []).map(c => [`${c.x},${c.y}`, c.kind])), labels = new Map((state.field?.labels ?? []).map(l => [`${l.x},${l.y}`, l.name]));
        const feature = gw.GROUND_FEATURES[state.field?.ground] ?? gw.GROUND_FEATURES.open, interior = state.field?.ground === 'interior';
        for (let y = 0; y < state.height; y++)
            for (let x = 0; x < state.width; x++) {
                const k = `${x},${y}`, a = state.actors.find(a => !a.fled && a.x === x && a.y === y && a.hp > 0) ?? state.actors.find(a => !a.fled && a.x === x && a.y === y);
                const wall = gw.blockedCell(state, x, y), kind = cover.get(k), label = labels.get(k);
                const hidden = fog && !a && !fog.has(k);
                const cell = make('button', '', ['cell', hidden ? 'unexplored' : '', wall ? 'wall' : '', kind ? `cover cover-${kind}` : '', label ? 'site' : '', steps.has(k) && !(a && a.id === acting()?.id) ? `trail trail-${steps.get(k)}` : '', a ? 'actor' : '', a && a.id === selection.id ? 'selected' : '', a?.id === targetId && a ? 'targeted-unit' : '', a?.id === 'player' ? 'pc' : '', sequenced() && !ended && a?.id === state.sequence.activeId ? 'active-unit' : ''].filter(Boolean).join(' '));
                cell.type = 'button';
                cell.dataset.x = x;
                cell.dataset.y = y;
                if (near.has(k)) cell.dataset.reach = 'normal'; else if (far.has(k)) cell.dataset.reach = 'extra';
                const what = wall ? (interior ? 'Wall' : feature.blocker) : kind ? `${interior ? gw.COVER[kind].label[0].toUpperCase() + gw.COVER[kind].label.slice(1) : feature[kind]} (${gw.COVER[kind].label}: ${gw.COVER[kind].effect})` : label ?? '';
                if (what) { cell.title = what; cell.dataset.what = what; }
                cell.setAttribute('aria-label', a ? `${a.name}, ${a.side === 'left' ? a.hp + ' HP' : injury(a)}, column ${x + 1}, row ${y + 1}${kind ? `, in ${gw.COVER[kind].label}` : ''}` : `${what ? what + ', ' : ''}column ${x + 1}, row ${y + 1}`);
                if (hidden) { cell.title = 'Unexplored'; delete cell.dataset.what; cell.setAttribute('aria-label', 'Unexplored'); }
                if (label && !a && !hidden) cell.append(make('span', label, 'site-label'));
                if (a) {
                    cell.dataset.actor = a.id;
                    cell.append(make('span', (a.name || 'P')[0].toUpperCase() + (a.side === 'right' ? a.name.match(/\d+$/)?.[0] ?? '' : ''), `token ${a.side === 'right' ? 'npc' : a.ally ? 'ally' : ''} ${a.hp <= 0 || a.fled ? 'dead' : a.captive || gw.helplessOf(a) ? 'dead helpless' : ''}${auto?.targetId === a.id ? ' marked' : ''}`));
                    applyArtwork(cell.children[0], 'tokens', a.creatureKey ?? a.companionId ?? a.id);
                    if (a.side === 'right') cell.append(make('small', `${a.name} · ${injury(a)}`, `token-caption ${a.standby ? 'standby' : 'hostile'}`));
                    // Timed effects (conditions, v0.6.75): small marks on the token, with the time left in the tooltip.
                    const marks = a.hp > 0 ? gw.conditionsOf(a) : [];
                    if (marks.length) { const box = make('span', null, 'token-conds'); for (const c of marks) { const i = make('i', null, `ico-${gw.conditionIcon(c)}${c.kind === 'willForce' ? ' good' : ''}`); i.title = gw.conditionText(c, state); box.append(i); } cell.append(box); }
                    if (a.ally) cell.append(make('small', `${a.name} ${a.hp}/${a.maxHp}`, 'token-caption'));
                    if (alive(a) && (a.side === 'right' || !campaign)) cell.dataset.target = a.id;
                }
                cells.push(cell);
            }
        // The last step's tally floats over the moving token for a moment (CSS fades it).
        if (stepTag && Date.now() - stepTag.at < 2500) { const c = cells.find(c => c.dataset.actor === acting()?.id); if (c) c.append(make('span', stepTag.text, 'move-tag')); }
        $('board').replaceChildren(...cells);
    }
    function drawFoe() {
        // Distance is read from the survivor's own fighter in the campaign (v0.6.91), not from whoever is acting.
        const t = target(), frame = $('foeFrame'), p = (!campaign && selected()) || (campaign ? state?.actors.find(a => (a.id === 'player' || a.pc) && mine(a) && a.hp > 0) : null) || acting();
        frame.hidden = false;
        if (!t) { $('foePortrait').disabled=true; $('foePortrait').textContent='?'; applyArtwork($('foePortrait'),'portraits',''); $('foeName').textContent='No target selected'; delete $('foeFrame').dataset.disposition; $('foeAc').textContent=''; $('foeState').textContent='Click an opponent (or hover + T) to target'; $('foeAttack').textContent=''; for(const b of $('foeBands').children)b.className=''; return; }
        const mood = state.meeting?.result?.label;
        $('foePortrait').textContent = t.name[0].toUpperCase();
        applyArtwork($('foePortrait'), 'portraits', t.creatureKey ?? t.id);
        $('foeName').textContent = t.name; $('foeFrame').dataset.disposition = t.standby ? 'neutral' : t.side === 'right' ? 'hostile' : 'friendly';
        const open = !!openStats() || (!campaign && t.side === 'left'), weapon = t.equipment?.weaponId ? gw.getWeapon(t.equipment.weaponId).name : '';
        $('foeAc').textContent = open ? `AC ${t.armorClass}` : '';
        // Creatures are reported by condition, not by number: four bands from uninjured down to near death.
        const left = t.hp <= 0 ? 0 : Math.max(1, Math.ceil(4 * t.hp / t.maxHp));
        [...$('foeBands').children].forEach((b, i) => { b.className = i < left ? 'on' : ''; });
        const shelter = gw.coverOf(state, t);
        $('foeState').textContent = `${mood ? mood[0].toUpperCase() + mood.slice(1) : staged ? exploring?(setup.hostile?'Hostile':'Wary'):'Staged' : t.side === 'left' ? 'Friendly' : 'Hostile'} · ${open && !campaign ? `${t.hp}/${t.maxHp} HP` : injury(t).toLowerCase()} · ${gw.distance(p, t).toFixed(0)} m${shelter ? ` · in ${shelter.label}` : ''}`;
        // Discovery: only what can be seen (a weapon in hand) and what it has been seen to do. Open statistics: the printed numbers.
        const seen = [weapon && `carries ${weapon.toLowerCase()}`, ...(t.seen ?? []).filter(k => SEEN[k]).map(k => SEEN[k])].filter(Boolean);
        $('foeAttack').textContent = open
            ? [t.natural ? (t.natural[0] ? `Attack ${t.natural[0]}d${t.natural[1]}` : 'Touch attack') : weapon, t.poison ? `${t.poison.paralytic ? 'paralytic ' : ''}poison ${t.poison.intensity}` : '', t.radiate ? `radiation ${t.radiate.intensity}, ${t.radiate.range} m` : ''].filter(Boolean).join(', ')
            : seen.length ? `Seen: ${seen.join(', ')}` : 'Nothing seen of its attacks yet';
    }
    // The combat bar (v0.6.84, approved mockup 13 Dec 2026): the weapon and auto-attack, core actions on 1-6, special
    // actions (mutations and the like) on 7-0 and a second row, the pace, and End turn. Slots are placed by the player
    // (combat-keys.js: right-click a special slot) and their keys can be changed under Controls. While another acts, the
    // bar plans the survivor's next turn instead.
    const owner = characterId ?? 'practice';
    const MEET_NOTE = { attack: 'starts the fight', parley: 'reaction roll', gift: `${GIFT} domars`, flee: 'leave slowly' };
    const walk = function* (n) { for (const c of n?.children ?? []) { yield c; yield* walk(c); } };
    const barButtons = () => [...walk($('combatBar'))].filter(b => b.dataset?.key || b.dataset?.action);
    let planned = null, moreOpen = false, menuSlot = null;
    const planning = () => campaign && !staged && state?.status === 'active' && !gw.meetingOptions(state) && sequenced() && !canControl() && alive(player());
    // The survivor's actions as they will be on its own turn: read from a copy of the fight that gives it the turn.
    function ownActions() {
        const me = player();
        if (!me) return [];
        try { return gw.combatActions({ ...state, sequence: { ...state.sequence, activeId: me.id }, turn: { moved: 0, action: null } }, targetId); } catch { return []; }
    }
    function plan(s) {
        if (WEAPON.includes(s.id) && alive(target()) && target().side !== player()?.side) { auto = { id: s.id, targetId, unit: player().id }; planned = null; }
        else planned = { id: s.id, label: s.label, targetId };
        render(); guidance(`Your next turn: ${planned ? planned.label : `${s.label} at ${target().name}`}. Esc clears it.`);
    }
    // The plan is carried out when the survivor's turn comes: a weapon attack as auto-attack, anything else at once.
    function carryOutPlan() {
        if (!planned || planning() || !canControl() || acting()?.id !== player()?.id || state.turn?.action || state.status !== 'active') return;
        const p = planned; planned = null;
        if (p.targetId && alive(state.actors.find(a => a.id === p.targetId))) targetId = p.targetId;
        Promise.resolve().then(() => invoke(p.id));
    }
    const group = (label, cls = '') => { const g = make('div', null, `cb-group ${cls}`.trim()); g.append(make('span', label, 'cb-label')); return g; };
    function flat(text, cls = '') { const b = make('button', text, `cb-flat ${cls}`.trim()); b.type = 'button'; return b; }
    function weaponBox(p) {
        const g = group('WEAPON', 'cb-weapon'), w = p?.equipment?.weaponId ? gw.getWeapon(p.equipment.weaponId) : null, card = make('div', null, 'cb-card'), text = make('span', null, 'cb-card__text');
        const dice = d => `${d[0]}d${d[1]}${d[2] ? `+${d[2]}` : ''}`;
        card.dataset.icon = 'attack';
        text.append(make('strong', p?.natural ? 'Natural attack' : w?.name ?? 'No weapon'), make('small', p?.natural ? (p.natural[0] ? `${p.natural[0]}d${p.natural[1]}` : 'touch') : w ? `${dice(w.small)} · ${w.range ? `range ${w.range} m` : 'melee'}` : 'nothing in hand'));
        card.append(text);
        const on = !!auto && (!auto.unit || auto.unit === p?.id), t = flat(`Auto-attack: ${on ? 'on' : 'off'}`, 'cb-auto'), foe = alive(target()) && target().side !== p?.side;
        t.setAttribute('aria-pressed', String(on));
        t.disabled = !on && (!foe || !canControl());
        t.title = on ? 'Stop repeating the attack (Esc)' : foe ? `Attack ${target().name} each turn: Space swings when it is in reach` : 'Target a foe first';
        t.onclick = () => { unfocus(); auto = on ? null : { id: 'attack', targetId, unit: p.id }; render(); };
        g.append(card, t);
        return g;
    }
    function planBox() {
        const g = group('YOUR NEXT TURN', 'cb-weapon cb-plan'), card = make('div', null, 'cb-card'), text = make('span', null, 'cb-card__text'), at = state.actors.find(a => a.id === auto?.targetId);
        const mine = auto && auto.unit === player()?.id && alive(at);
        text.append(make('strong', planned ? planned.label : mine ? `Attack ${at.name}` : 'Nothing chosen'), make('small', planned ? 'when your turn starts' : mine ? 'auto-attack' : 'press a key or click a slot'));
        card.append(text);
        const clear = flat('Clear', 'cb-auto');
        clear.disabled = !planned && !mine;
        clear.title = 'Clear the plan (Esc)';
        clear.onclick = () => { unfocus(); planned = null; if (mine) auto = null; render(); };
        g.append(card, clear);
        return g;
    }
    function slotButton(s, keys, { plan: planMode = false, note = '', tired = null, broke = false, unit = null } = {}) {
        const b = make('button', null, `cb-slot${note ? ' cb-slot--wide' : ''}`);
        b.type = 'button';
        if (s.key) { b.dataset.key = s.key; const k = keyLabel(keys[s.key]); if (k) b.append(make('span', k, 'cb-key')); }
        const special = !!s.key && !/^[1-6]$/.test(s.key);
        if (special) b.oncontextmenu = e => { e.preventDefault?.(); openSlotMenu(s.key); };
        if (!s.id) {
            b.classList.add('cb-slot--empty'); b.append(make('span', 'Empty', 'cb-name'));
            b.title = 'Empty slot: click or right-click to choose what goes here.';
            b.onclick = () => { unfocus(); openSlotMenu(s.key); };
            return b;
        }
        b.dataset.action = s.id;
        b.dataset.icon = ICON[s.id] ?? (s.id.startsWith('antidote') ? 'poison' : 'power');
        let off = false;
        const tooTired = s.id === 'attack' && !gw.meetingOptions(state) && tired?.blocked && !state.turn?.action && !acting().natural;
        b.append(make('span', tooTired ? 'Too tired' : s.label, 'cb-name'));
        if (note) b.append(make('span', note, 'cb-note'));
        const badge = !s.enabled && s.action ? (/recover|once in 24 hours|once a day/i.test(s.reason) ? 'Used' : /is on until/i.test(s.reason) ? 'On' : '') : '';
        if (badge) b.append(make('span', badge, 'cb-badge'));
        if (planMode) {
            off = !s.action;
            b.classList.add('cb-slot--plan');
            b.title = s.action ? `Plan for your next turn: ${s.label}` : s.reason;
            b.onclick = () => { unfocus(); plan(s); };
        } else {
            const weapon = WEAPON.includes(s.id) && !gw.meetingOptions(state), settable = weapon && !!s.action && alive(target()) && !(sequenced() && state.turn?.action);
            const blocked = s.id === 'gift' && broke ? `A gift costs ${GIFT} domars` : '';
            off = !canControl() || !!blocked || !s.enabled && !settable;
            b.title = blocked || (s.enabled ? s.action.label : `${s.action?.label ?? s.label}: ${s.reason}`);
            if (!s.enabled) { b.classList.add('dim'); b.dataset.reason = s.reason; }
            b.onclick = () => { unfocus(); invoke(s.id); };
        }
        if (auto?.id === s.id && (!auto.unit || auto.unit === unit)) { b.setAttribute('aria-pressed', 'true'); b.title += ' · auto-attack on'; b.append(make('span', 'AUTO', 'cb-tag')); }
        if (special) b.title += ' · right-click to change this slot';
        // Unusable slots are marked, not disabled: a disabled button would swallow the right-click that changes it.
        if (off) b.setAttribute('aria-disabled', 'true');
        const go = b.onclick;
        b.onclick = () => { if (!off) go(); };
        return b;
    }
    function openSlotMenu(slot) { menuSlot = menuSlot === slot ? null : slot; moreOpen = false; render(); }
    function slotMenu(l) {
        const box = make('div', null, 'cb-menu'), title = make('strong', `Slot ${keyLabel(loadCombatKeys()[menuSlot]) || menuSlot}`);
        box.setAttribute('role', 'menu');
        box.append(title);
        const choose = v => { assignSlot(owner, menuSlot, v); menuSlot = null; render(); };
        for (const p of l.powers ?? []) { const b = flat(p.label); b.setAttribute('role', 'menuitem'); if (l.special.find(s => s.key === menuSlot)?.id === p.id) b.setAttribute('aria-pressed', 'true'); b.onclick = () => choose(p.id); box.append(b); }
        const empty = flat('Keep empty'), autoFill = flat('Fill automatically'), cancel = flat('Cancel');
        empty.onclick = () => choose(null); autoFill.onclick = () => choose(undefined); cancel.onclick = () => { menuSlot = null; render(); };
        box.append(make('hr'), empty, autoFill, cancel);
        return box;
    }
    function moreMenu(l, keys, opts) {
        const box = make('div', null, 'cb-menu');
        box.setAttribute('role', 'menu');
        box.append(make('strong', 'Not on the bar'));
        const free = l.special.find(s => s.row === 2 && !s.id)?.key;
        for (const s of l.more) {
            const row = make('div', null, 'cb-menu__row'), b = slotButton(s, keys, opts), pin = flat('Put on bar');
            b.className = `cb-flat${b.getAttribute('aria-disabled') === 'true' ? ' dim' : ''}`; b.replaceChildren(make('span', s.label));
            pin.disabled = !free; pin.title = free ? `Keep it on the second row (${keyLabel(keys[free]) || 'no key'})` : 'The second row is full';
            pin.onclick = () => { assignSlot(owner, free, s.id); moreOpen = false; render(); };
            row.append(b, pin); box.append(row);
        }
        box.append(make('small', 'Right-click any special slot to change it.'));
        return box;
    }
    // The pace is set by how far the survivor goes (v0.6.85); the bar shows which one is in use and how far each reaches.
    function paceGroup(p) {
        const g = group('PACE'), row = make('div', null, 'cb-pace'), current = usedPace();
        row.setAttribute('role', 'status'); row.setAttribute('aria-label', `Pace in use: ${PACE_LABELS[current]}`);
        row.title = 'Set by how far you move: drag your token (green is a normal move, yellow is extra movement) or use the movement keys; hold Shift to go past your normal move.';
        for (const [value, text] of Object.entries(PACE_LABELS)) {
            const b = make('span', null, `cb-pace__step${value === current ? ' on' : ''}${PACES.indexOf(value) < PACES.indexOf(current) ? ' past' : ''}`);
            b.append(make('span', value === 'maximum' ? 'Max' : text), make('small', `${+gw.movementLimit(p, value).toFixed(0)} m`));
            b.dataset.pace = value;
            row.append(b);
        }
        g.append(row);
        return g;
    }
    function drawBar(states, ended, tired) {
        const meeting = gw.meetingOptions(state), broke = meeting && campaign && (entry.domars ?? 100) < GIFT, bar = $('combatBar'), keys = loadCombatKeys(), parts = [];
        bar.className = 'action-bar combat-controls cb';
        if (ended) {
            if (campaign) { const b = flat(state.status === 'defeat' ? 'Leave the field' : 'Return', 'cb-end'); b.dataset.action = 'leave'; b.title = 'Return to exploration (Enter)'; b.onclick = leave; parts.push(b); }
            bar.replaceChildren(...parts);
            if (!campaign) appendLabControls(bar, ended);
            return;
        }
        // In a party the meeting is decided by the player who met them; the others are told so.
        if (meeting && othersTurn()) {
            const g = group('MEETING');
            g.append(make('span', `${othersTurn().name} is deciding how to meet them: talk, attack or back away.`, 'cb-waiting'));
            bar.replaceChildren(g);
            return;
        }
        if (meeting) {
            const l = gw.combatLayout(states, { meeting: true }), g = group('MEET THEM'), row = make('div', null, 'cb-row');
            for (const s of l.core) row.append(slotButton({ ...s, label: s.id === 'parley' ? 'Talk' : s.id === 'gift' ? 'Gift' : s.id === 'flee' ? 'Back away' : s.label }, keys, { note: MEET_NOTE[s.id] ?? '', broke }));
            g.append(row);
            bar.replaceChildren(g);
            if (!campaign) appendLabControls(bar);
            return;
        }
        const planMode = planning(), unit = planMode ? player()?.id : acting()?.id, opts = { plan: planMode, tired, broke, unit };
        const l = gw.combatLayout(planMode ? ownActions() : states, { preferred: preferences(), layout: loadBarLayout(owner).slots });
        if (campaign) parts.push(planMode ? planBox() : weaponBox(acting()));
        const core = group('ACTIONS'), coreRow = make('div', null, 'cb-row');
        for (const s of l.core) coreRow.append(slotButton(s, keys, opts));
        core.append(coreRow); parts.push(core);
        if (l.powers?.length) {
            const sp = group('SPECIAL', 'cb-special'), second = l.special.filter(s => s.row === 2);
            const shown = second.filter(s => s.id || s.key === menuSlot);
            if (shown.length) { const r2 = make('div', null, 'cb-row cb-row--second'); for (const s of shown) r2.append(slotButton(s, keys, opts)); sp.append(r2); }
            const r1 = make('div', null, 'cb-row');
            for (const s of l.special.filter(s => s.row === 1)) r1.append(slotButton(s, keys, opts));
            if (l.more.length) { const m = flat(`+${l.more.length} more`, 'cb-more'); m.setAttribute('aria-expanded', String(moreOpen)); m.title = 'Actions not on the bar'; m.onclick = () => { unfocus(); moreOpen = !moreOpen; menuSlot = null; render(); }; const head = make('div', null, 'cb-head'), [label, ...rest] = [...sp.children]; head.append(label, m); sp.replaceChildren(head, ...rest); }
            sp.append(r1);
            if (menuSlot) sp.append(slotMenu(l)); else if (moreOpen && l.more.length) sp.append(moreMenu(l, keys, opts));
            parts.push(make('span', null, 'cb-divider'), sp);
        }
        if (!planMode) parts.push(paceGroup(acting()));
        // Marked away after three missed turns: the server plays this player's character until they say they are back.
        if (inParty() && state.party.away?.[characterId]) {
            const b = flat('I\'m back', 'cb-end');
            b.dataset.action = 'back'; b.disabled = waiting;
            b.title = 'You missed three turns in a row, so your character is being played for you: it attacks your last target or holds. Press this to play it yourself again.';
            b.onclick = () => { unfocus(); after(command({ type: 'back' }), () => render()); };
            parts.push(make('span', 'Away: your character is being played for you.', 'cb-waiting'), b);
        }
        // On another player's turn: who is acting, and after their 30 seconds (at once if they are away) a Skip.
        const other = othersTurn();
        if (other) {
            const left = Math.max(0, Math.ceil(30 - (Date.now() - waitStart) / 1000)), away = !!state.party.away?.[other.memberId];
            const b = flat(away ? `Play for ${other.name}` : left > 0 ? `Skip in ${left} s` : `Skip ${other.name}'s turn`, 'cb-end');
            b.dataset.action = 'skip'; b.disabled = !away && left > 0 || waiting;
            b.title = away ? `${other.name}'s player is away: their character attacks their target or holds.` : `${other.name}'s player has 30 seconds; then their character attacks their target or holds.`;
            b.onclick = () => { unfocus(); after(command({ type: 'skip' }), () => render()); };
            parts.push(b);
        }
        if (sequenced() && !(campaign && aiTurn()) && !planMode) { const a = states.find(s => s.id === 'rest'), b = flat('Rest / wait', 'cb-small'); b.dataset.action = 'rest'; b.disabled = !canControl() || !a?.enabled; b.title = a?.reason || 'Rest this combatant'; b.onclick = () => invoke('rest'); parts.push(b); }
        bar.replaceChildren(...parts);
        if (!campaign) appendLabControls(bar);
        else if (sequenced()) appendSequenceControls(bar);
        // The small turn controls (rest, pause, take over, acting unit) stand in one column beside End turn.
        const has = (c, k) => ` ${c.className ?? ''} `.includes(` ${k} `), small = [...bar.children].filter(c => has(c, 'cb-small') || has(c, 'lab-pass') && c.dataset?.action !== 'endTurn');
        if (small.length) { const stack = make('div', null, 'cb-stack'); for (const c of small) { c.remove?.(); c.classList?.add?.('cb-flat', 'cb-small'); } stack.append(...small); const end = [...bar.children].find(c => c.dataset?.action === 'endTurn'); if (end && bar.insertBefore) bar.insertBefore(stack, end); else bar.append(stack); }
    }
    function startExploring() {
        if(!staged||exploring||campaign)return;
        exploring=true;labScene=labLivingScene(state,setup.hostile);labEntry=startLabExploration(state,labScene);selection.select('player');
        const contact=detection(labScene,sceneActors(labEntry,labScene),labEntry.position,labScene.living.detectionMeters);
        if(contact){state.log.unshift(`Alert! ${contact.name} detects the party.`);beginStaged();return;}
        render();
    }
    function beginStaged() {
        if (!staged) return;
        try { commit(setup.activationMode ? gw.beginSequenced(state,{rng}) : gw.beginInteractive(state, { rng }), null); } catch (err) { guidance(err.message); return; }
        staged = false; exploring=false;focusActive();
        if (!alive(target())) targetId = null;
        render(); centerActive();
    }
    function editActor(id, patch) {
        if (campaign) throw Error('Combatant overrides are laboratory only.');
        state = editPracticeActor(state, id, patch);
        if(exploring&&labEntry){const local=labEntry.livingScenes[labScene.id];local.actors=local.actors.map(a=>a.id===id?{...a,...state.actors.find(b=>b.id===id)}:a);}
        auto = null; render();
    }
    function appendLabControls(bar, ended = false) {
        const a = selected();
        if (a && (openStats() || a.side === 'left')) {
            const label = make('label', 'Selected weapon', 'lab-weapon');
            const picker = make('select'); picker.setAttribute('aria-label', `Weapon for ${a.name}`);
            const none = make('option', 'Natural / unarmed'); none.value = ''; picker.append(none);
            for (const w of gw.WEAPONS) { const o = make('option', w.name); o.value = w.id; picker.append(o); }
            picker.value = a.equipment?.weaponId ?? '';
            picker.disabled = ended || !alive(a) || !!a.natural || !!a.dying || gw.hasDeclaredAction(state,a.id);
            picker.onchange = () => { try { editActor(a.id, {hp:a.hp, fightRounds:a.fightRounds ?? 0, rest:a.rest ?? 0, exhausted:a.exhausted, weaponId:picker.value}); } catch(err) { picker.value=a.equipment?.weaponId ?? ''; guidance(err.message); } };
            label.append(picker); bar.append(label);
        }
        if (!staged && !ended) appendSequenceControls(bar);
    }
    function appendSequenceControls(bar) {
        const b=make('button',sequenced()?'End turn':'Pass round','lab-pass cb-flat cb-end cb-end--main'); b.type='button'; b.dataset.action='endTurn'; b.append(make('kbd','Space')); b.disabled=!canControl() || !!gw.meetingOptions(state); b.onclick=pass; bar.append(b);
        if (sequenced() && mode() !== 'manual') {
            const pause=make('button',paused?'Resume AI':'Pause AI','lab-pass'); pause.type='button'; pause.dataset.action='pauseAI'; pause.dataset.icon=paused?'resume':'stop'; pause.onclick=()=>{paused=!paused;render();}; bar.append(pause);
            if(aiTurn() && paused) { const step=make('button',state.turn?.action?'Next actor':'AI action','lab-pass'); step.type='button'; step.dataset.action='aiStep'; step.dataset.icon='end'; step.onclick=aiStep; bar.append(step); }
        }
        const mate = companion(selected()) ? selected() : companion(acting()) ? acting() : null;
        if (mate && state.status === 'active' && mode() === 'assisted') { const own = ownAI(mate), t = make('button', own ? `Take over ${mate.name}` : `Let ${mate.name} fight alone`, 'lab-pass'); t.type = 'button'; t.dataset.action = 'takeOver'; t.dataset.icon = own ? 'resume' : 'stop'; t.title = own ? `${mate.name} fights on its own. Take over to choose its moves yourself; the choice is kept.` : `You choose ${mate.name}'s moves. Let it fight on its own again.`; t.onclick = () => takeOver(mate, own); bar.append(t); }
        if (sequenced() && selection.id !== state.sequence.activeId) { const focus=make('button','Acting unit','lab-pass'); focus.type='button'; focus.onclick=()=>{focusActive();render();centerActive();};bar.append(focus); }
    }
    const canInspect = id => !!onInspect && state.actors.some(a=>a.id===id && (openStats() || a.side==='left'));
    const canTarget = id => state.actors.some(a=>a.id===id && alive(a) && (!campaign || a.side==='right'));
    function contextUnit(id,e) {
        const a=state.actors.find(x=>x.id===id), menu=$('tokenMenu');
        if(!a||!menu)return;
        e.preventDefault?.();
        renderTokenMenu(menu,a,e,{select:()=>chooseUnit(id),target:()=>{select(targetId===id?null:id);render();},inspect:()=>onInspect?.(id),canInspect:canInspect(id),canTarget:canTarget(id),laboratory:!campaign});
    }
    function inspectToken(e) { const id=e.target.closest?.('.cell')?.dataset.actor;if(id)contextUnit(id,e); }
    function doubleToken(e) { const id=e.target.closest?.('.cell')?.dataset.actor;if(canInspect(id))onInspect(id); }
    function trackerHover(id) { for(const cell of $('board').children) { if(cell.dataset.actor && cell.dataset.actor===id)cell.classList.add('tracker-hover');else cell.classList.remove('tracker-hover'); } }
    function tracker() {
        if(exploring){const host=$('combatTracker');if(host){host.hidden=true;host.replaceChildren();}return;}
        renderTracker($('combatTracker'),state,{staged,targetId,selectedId:selection.id,inspect:id=>{if(Date.now()-trackerInspectedAt>450){lastTrackerClick=null;onInspect?.(id);}},canInspect,canTarget,hover:trackerHover,context:contextUnit,
            select:id=>{select(id);render();},place:id=>{const now=Date.now(),twice=lastTrackerClick?.id===id&&now-lastTrackerClick.time<450;lastTrackerClick=twice?null:{id,time:now};if(selection.id!==id)chooseUnit(id);else closeMenu();if(twice&&canInspect(id)){trackerInspectedAt=now;onInspect(id);}},pass,canPass:canControl()});
    }
    // Moved so far against the pace limits: green to the normal move, yellow beyond, with a tick at each pace.
    function movedMeter(p, turn, left) {
        const span = make('span', null, 'cb-moved'), meter = make('i'), max = gw.movementLimit(p, 'maximum') || 1, moved = turn.moved ?? 0, normal = gw.movementLimit(p, 'normal');
        const pct = v => `${Math.min(100, 100 * v / max)}%`, zone = make('u'), green = make('b', null, 'normal'), yellow = make('b', null, 'extra');
        zone.style.width = pct(normal);
        green.style.width = pct(Math.min(moved, normal));
        yellow.style.left = pct(normal); yellow.style.width = pct(Math.max(0, moved - normal));
        meter.append(zone, green, yellow);
        for (const pace of ['normal', 'trot', 'charge']) { const tick = make('s'); tick.style.left = `${Math.min(100, 100 * gw.movementLimit(p, pace) / max)}%`; tick.title = `${PACE_LABELS[pace]}: ${+gw.movementLimit(p, pace).toFixed(0)} m`; meter.append(tick); }
        meter.title = `Green: normal move (${+normal.toFixed(0)} m). Yellow: extra movement, up to ${+max.toFixed(0)} m; no ranged or beam attacks after it.`;
        span.append(make('em', PACE_LABELS[usedPace()]), meter, make('em', `${+moved.toFixed(1)} m moved · ${left} m left`));
        return span;
    }
    function meetingChip(meeting) {
        const foes = state.actors.filter(a => a.side === 'right' && alive(a)), name = foes[0]?.name.replace(/ \d+$/, '') ?? 'Someone';
        return [make('span', `${foes.length} ${name}${foes.length === 1 ? '' : 's'}`), make('span', meeting.result ? `Reaction: ${meeting.result.label}` : 'No blows yet', 'cb-reaction')];
    }
    function render() {
        if (!state) return;
        closeMenu();
        tracker();
        if (staged) {
            showResult(false);
            drawBoard(false); drawFoe();
            const b = make('button', 'Begin Combat', 'primary'); b.type = 'button'; b.onclick = beginStaged;
            $('combatBar').replaceChildren(b);
            if(!exploring){const explore=make('button','Start Exploration');explore.type='button';explore.dataset.action='explore';explore.onclick=startExploring;$('combatBar').append(explore);}
            appendLabControls($('combatBar'));
            $('turnChip').hidden = false; $('turnChip').textContent = exploring?'EXPLORATION · Patrols active':'SCENE SETUP · No time passes'; fitTurnChip();
            guidance(exploring?'Explore with the survivor. Patrols move each step; detection starts combat on this map.':selection.id ? 'Drag the selected token or use movement keys to place it. Hover + T targets independently. Begin Combat when ready.' : 'Select a token to place it, or hover and press T to target it.');
            if (!mounting) onChange?.(state, selection.id, targetId);
            return;
        }
        const p = acting(), t = target(), ended = state.status !== 'active', turn = state.turn ?? { moved: 0, action: null }, tired = gw.combatFatigue(p), meeting = gw.meetingOptions(state), states = actionsFor(targetId);
        drawBoard(ended);
        drawFoe();
        drawBar(states, ended, tired); fitTurnChip();
        const showActingStats = p.side==='left' || openStats();
        const chip = $('turnChip'), left = turn.action || p.hp <= 0 ? 0 : +Math.max(0, gw.movementLimit(p, gw.effectivePace(state, movePace)) - turn.moved).toFixed(1), marked = !ended && auto && (!auto.unit || auto.unit === p.id) && state.actors.find(a => a.id === auto.targetId);
        chip.hidden = false;
        const weaponName = p.equipment?.weaponId ? gw.getWeapon(p.equipment.weaponId).name : 'Attack', swingReady = marked && !turn.action && actionsFor(auto.targetId).find(x => x.id === auto.id)?.enabled;
        const pill = marked ? make('span', null, 'auto') : null;
        if (pill) {
            const stop = make('button', 'Stop');
            stop.type = 'button';
            stop.title = 'Stop auto-attack (Esc)';
            stop.onclick = () => { unfocus(); auto = null; render(); };
            pill.append(make('b', 'Auto-attack'), make('i', `${auto.id === 'throw' ? `Throw ${weaponName.toLowerCase()}` : auto.id === 'laser' ? 'Laser pistol' : weaponName} → ${marked.name}`), stop);
        }
        chip.replaceChildren(...[
            make('span', ended ? `${RESULT[state.status] ?? state.status} · ${state.seconds} seconds` : meeting ? 'Meeting' : sequenced() ? `Round ${state.round} · ${p.name} · ${aiTurn()?'AI turn':turn.action?'Action chosen':'Acting'}${state.order.first==='simultaneous'?' · Simultaneous':''}` : `Round ${state.round} · ${state.order.first === 'left' ? 'You act first' : state.order.first === 'right' ? 'Creatures acted first' : 'Simultaneous'}`),
            ended || meeting || !showActingStats ? null : movedMeter(p, turn, left),
            !ended && showActingStats && tired.factor ? make('span', `Fatigue −${tired.factor}: ${tired.blocked ? 'too tired to attack' : `weapon class ${tired.wc} → ${tired.wc - tired.factor}`}`) : null,
            !ended && gw.coverOf(state, p) ? make('span', `In ${gw.coverOf(state, p).label}: AC +${gw.coverOf(state, p).ac} from a distance, ${gw.coverOf(state, p).hit} to hit`, 'cover-note') : null,
            pill,
            ...(meeting && !ended ? meetingChip(meeting) : []),
            make('span', ended ? 'Enter: leave' : meeting ? 'Keys 1–4 choose' : campaign && sequenced() && !canControl() ? 'Waiting: keys 1–0 plan your next turn' : sequenced() ? (marked && !turn.action ? `Space: ${swingReady ? 'attack, then end turn' : 'end turn (out of reach: no attack yet)'} · Esc: stop` : 'Space: End Turn') : marked ? `Space: ${swingReady ? 'attack again' : tired.blocked ? 'rest' : 'pass (attack follows in range)'} · Esc: stop` : 'Space: pass the round'),
        ].filter(Boolean));
        showResult(ended);
        const error = states.find(a => a.id === 'attack')?.reason ?? '';
        if (sequenced() && !ended && !meeting) guidance(aiTurn() ? `${p.name} is acting (AI). ${paused?'AI paused. Resume or step.':''}` : !canControl() ? `${p.name} is acting. Select the acting unit to continue.` : turn.action ? `${p.name}: ${state.order.first==='simultaneous'?'Action declared; resolves when all turns finish.':'Action resolved.'} Space ends the turn.` : marked ? `Auto-attack on ${marked.name}: Space ${swingReady ? 'attacks and ends the turn' : 'ends the turn; the attack follows once in range'}. Escape stops it.` : !t ? `${p.name}: click an opponent to target it, then attack (1) or use a power. Space ends the turn.` : `${p.name}: attack (1) or use a power; it repeats each turn you press Space. Space alone ends the turn.`);
        else guidance(!canControl() && !ended ? 'Inspecting another combatant. Select the survivor to move, attack or pass.' : meeting ? (meeting.result?.programmed ? 'It keeps to its programming and waits. It acts only if you turn to violence: attack or back away.' : meeting.result ? `They are ${meeting.result.label} (reaction ${meeting.result.score}). ${meeting.gift ? `Make an offer worth ${GIFT} domars to roll again at +1, attack, or back away.` : 'Attack or back away.'}` : `You have the first move and they have not attacked. Talk (2d6 reaction roll with your Charisma), offer a gift worth ${GIFT} domars for +1, attack, or back away.`)
            : ended ? `Encounter ${state.status}. ${state.pendingRulings.join('; ')}`
            : p.dying && !turn.action ? 'Dying stroke: select your attacker and attack at close range, or press Space.'
            : tired.blocked ? `Fatigue: after ${p.fightRounds} rounds of fighting you are too tired to attack with the ${gw.getWeapon(p.equipment.weaponId).name}. Press Space without moving to rest (${tired.restNeeded} round${tired.restNeeded === 1 ? '' : 's'}), or Withdraw.`
            : !t ? 'Click an opponent (or hover and press T) to target it. ' + 'Drag your token (green: normal move, yellow: extra movement) or use the movement keys; Shift goes past the normal move. Space passes the round.'
            : auto ? (error ? `${error}. Move into range and the attack follows.` : 'Auto-attack is on: Space or a step in range swings again. Escape stops it.')
            : error ? `${error}. Move into range or choose another action.` : 'Press 1 to attack. After that the attack repeats each round you pass with Space.');
        while (printed < state.log.length) { const card = state.cards?.find(c => c.at === printed && c.end > c.at); if (card) { addCard(card); printed = card.end; } else addEvent(state.log[printed++]); }
        keepAim(); if (!mounting) onChange?.(state, selection.id, targetId);
        carryOutPlan();
        scheduleAI();
    }
    function onClick(e) {
        const cell=e.target.closest?.('.cell'); if(!state||!cell||cell.dataset.x==null)return;
        unfocus();
        const id=cell.dataset.actor;
        if(id) {
            const now=Date.now(), twice=lastTokenClick?.id===id && now-lastTokenClick.time<450;
            lastTokenClick=twice?null:{id,time:now};
            // An opponent is targeted, as in an MMO; the acting unit stays selected. One's own side is selected.
            if(foeOf(id)){closeMenu();if(id!==targetId){select(id);render();}}
            else if(selection.id!==id)chooseUnit(id);else closeMenu();
            if(twice)doubleToken(e);
        } else {lastTokenClick=null;if(campaign)closeMenu();else chooseUnit(null);}
    }
    const canvas=mountCanvasControls($('viewport'),{board:$('board'),actorAt:cell=>cell?.dataset.actor,select:id=>{if(selection.id!==id&&!foeOf(id))chooseUnit(id);},preview:previewMove,commit:(id,p)=>{if(selection.id===id)moveTo(p.x,p.y);},clear:()=>clearMovePreview($('board')),onContext:contextUnit});
    function blankCanvas(e) {if(!campaign&&!e.target.closest?.('.cell') && e.target===$('viewport'))chooseUnit(null);}
    function key(e) {
        if (!state) return false;
        const k = e.key.toLowerCase(), focus = e.target?.closest?.('button,a');
        const done = () => { e.preventDefault?.(); return true; };
        if (onInspect && k === 'k') { const a=selected(); if(a && (openStats() || a.side==='left')) {onInspect(a.id);return done();} return done(); }
        if (k === 'escape' && canvas.cancel()) return done();
        if (k === 'escape' && $('tokenMenu') && !$('tokenMenu').hidden) { closeMenu(); return done(); }
        if (staged) { if (k === 't' || k === 'tab' && !focus) { cycleTarget(k === 't'); return done(); } if (k === 'escape') { chooseUnit(null); return done(); } if(isMovementKey(e)){step(e,true);return done();} return false; }
        if (state.status !== 'active') { if (k === 'enter' && !focus) { leave(); return done(); } return false; }
        if (isMovementKey(e)) { step(e,!!e.shiftKey); return done(); }
        const slotKey = slotForEvent(e);
        if (slotKey) { const b = barButtons().find(b => b.dataset.key === slotKey); if (b && !b.disabled && b.getAttribute?.('aria-disabled') !== 'true') b.onclick(); return done(); }
        if (k === ' ') { if (focus && !focus.closest?.('#board')) return false; pass(); return done(); }
        if (k === 'escape') { if (menuSlot || moreOpen) { menuSlot = null; moreOpen = false; } else if (planned) planned = null; else if (auto) auto=null; else selection.select(null); render(); return done(); }
        if (k === 't' || k === 'tab' && !focus) {
            cycleTarget(k === 't');
            return done();
        }
        return false;
    }
    function hover(e) { hoveredId = e.target.closest?.('.cell')?.dataset.target ?? null; }
    function clearHover() { hoveredId = null; }
    function dispose() {
        clearInterval(watchTimer);
        canvas.dispose(); $('viewport').removeEventListener?.('click',blankCanvas);
        cancelAI();
        const board = $('board');
        board.removeEventListener?.('click', onClick);
        board.removeEventListener?.('contextmenu', inspectToken); closeMenu();
        board.removeEventListener?.('pointerover', hover); board.removeEventListener?.('pointerleave', clearHover);
        board.classList?.remove('combat', ...GROUNDS.map(g => `g-${g}`));
        $('viewport')?.parentElement?.querySelector?.('.result-banner')?.remove();
        barObserver?.disconnect();
        $('combatBar').replaceChildren();
        if ($('turnChip')?.style) $('turnChip').style.bottom='';
        $('foeFrame').hidden = true;
        $('turnChip').hidden = true;
        if ($('combatTracker')) { $('combatTracker').hidden = true; $('combatTracker').replaceChildren(); }
    }
    if (campaign) base = campaignCharacter();
    barObserver?.observe($('combatBar'));
    $('board').addEventListener('click', onClick); $('viewport').addEventListener('click',blankCanvas);
    $('board').addEventListener('contextmenu', inspectToken);
    $('board').addEventListener('pointerover', hover); $('board').addEventListener('pointerleave', clearHover);
    try { start(); }
    catch (err) { dispose(); throw err; }
    mounting = false;
    return { centerActive, moveSelected:moveTo, selectUnit:chooseUnit, targetUnit:id=>{select(id);render();}, selectedId:()=>selection.id, targetId:()=>targetId, get scene() { return scene; }, render, key, pass, dispose, editActor, getState: () => state, isStaged: () => staged, isExploring:()=>exploring, startExploring, beginStaged, position: () => ({ x: player().x, y: player().y }), restart(options) { start(options); onChange?.(state, selection.id, targetId); } };
}
