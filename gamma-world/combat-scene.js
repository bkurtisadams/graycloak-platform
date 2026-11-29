// Combat as a scene of the play screen: the fight is drawn on the shared board, with the shared frames and action bar.
// Sequenced encounters activate one combatant at a time; legacy saves retain half-round controls.
import { readCampaign, updateEntry, applyProgress, applyAdvancement, settleExperience, storeCombat } from './campaign.js';
import * as gw from '../packages/gamma-world-rules/index.js';
import { partyFor } from './party.js';
import { seededRandom, moveStagedActor } from './tactical-setup.js';
import { renderTracker } from './combat-tracker.js';
import { editPracticeActor } from './practice-inspector.js';
import { createUnitSelection } from './unit-selection.js';
import { renderTokenMenu } from './token-menu.js';
import { applyArtwork } from './assets.js';

const GIFT = 10;
const RESULT = { victory: 'Victory', defeat: 'Defeat', withdrawn: 'You withdrew', peaceful: 'Parted in peace' };
const ICON = { attack: 'attack', throw: 'throw', bind: 'bleed', flee: 'flee', parley: 'talk', gift: 'gift' };
const WEAPON = ['attack', 'throw'];
const STEP = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] };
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
const GROUNDS = ['open', 'forest', 'ruins', 'rough', 'marsh', 'interior'];
const SEEN = { natural: 'natural attack', radiate: 'radiation', poison: 'poison', laser: 'laser fire' };

export function mountCombat({ root = globalThis.document, characterId = null, practice = null, initialPrinted = 0, onExit = null, onChange = null, openStats = () => false, field = null, onInspect = null, activationMode = null } = {}) {
    const $ = id => root.querySelector('#' + id);
    const make = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
    const campaign = !!characterId;
    const selection = createUnitSelection();
    let lastTokenClick = null;
    const selected = () => state?.actors.find(a => a.id === selection.id);
    const sequenced = () => !!state?.sequence;
    const acting = () => gw.activeCombatant(state) ?? player();
    const mode = () => campaign ? activationMode ?? 'assisted' : setup?.activationMode ?? 'manual';
    const aiTurn = () => sequenced() && state.status === 'active' && !!state.sequence.activeId && !state.meeting?.open && (mode() === 'automatic' || mode() === 'assisted' && acting()?.side === 'right');
    const canControl = () => sequenced() ? selection.id === state.sequence.activeId && !aiTurn() : campaign || selection.id === 'player';
    let aiTimer = null, paused = false;
    function cancelAI() { if (aiTimer !== null) clearTimeout(aiTimer); aiTimer=null; }
    function focusActive() { if (!sequenced() || !state.sequence.activeId || state.status !== 'active') return; selection.select(state.sequence.activeId); picked=null; auto=null; if (target()?.side === acting()?.side) targetId=null; }
    function centerActive() { if (!sequenced()) return; const a=acting(), vp=$('viewport'), board=$('board'); if (!a || !vp?.scrollTo || !board?.offsetWidth) return; vp.scrollTo(Math.max(0,(board.offsetLeft||0)+(a.x+.5)*board.offsetWidth/state.width-vp.clientWidth/2), Math.max(0,(board.offsetTop||0)+(a.y+.5)*board.offsetHeight/state.height-vp.clientHeight/2)); }
    function aiStep() { if (!aiTurn()) return; if (command({type:state.turn.action?'end':'ai'})) render(); else { paused=true; const msg=$('guidance').textContent; render(); guidance('AI paused: '+msg); } }
    function scheduleAI() { cancelAI(); if (!aiTurn() || paused || staged) return; const delay=campaign?650:Math.max(100,Math.min(2000,Number(setup.aiDelay)||650)); aiTimer=setTimeout(()=>{ aiTimer=null; if (!campaign && ($('practiceInspector')?.open || $('tokenMenu')?.hidden === false && $('tokenMenu')?.children.length)) { scheduleAI(); return; } aiStep(); }, delay); }
    function chooseUnit(id) { selection.select(id); placementId = id; picked = null; auto = null; render(); }
    function fitTurnChip() { const bar=$('combatBar'), chip=$('turnChip'); if (bar?.offsetHeight && chip?.style) chip.style.bottom=`${bar.offsetHeight+20}px`; }
    const barObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(fitTurnChip) : null;
    function closeMenu() { const menu = $('tokenMenu'); if (menu) menu.hidden = true; }
    let entry = null, base = null, state = null, targetId = null, auto = null, picked = null, printed = 0, scene = null, mounting = true, setup = practice, staged = false, placementId = null, hoveredId = null, rng = Math.random;
    const addEvent = msg => { const feed = $('events'); feed.append(make('p', msg)); if (feed.children.length > 300) feed.children[0].remove?.(); };
    const guidance = msg => { $('guidance').textContent = msg; };
    const player = () => state?.actors.find(a => a.id === 'player');
    const target = () => state?.actors.find(a => a.id === targetId);
    const alive = a => !!a && a.hp > 0 && !a.fled;
    const foes = () => state.actors.filter(a => a.side !== (sequenced() ? acting().side : 'left') && alive(a));
    const unfocus = () => globalThis.document?.activeElement?.blur?.();

    function campaignCharacter() {
        entry = readCampaign().characters[characterId];
        if (!entry) throw Error('Select a saved character in the world first');
        const r = entry.record;
        const ch = applyAdvancement(applyProgress(gw.deriveCharacter(r.base, r.generation, r.choices, { ...r.equipment, weightKg: r.weightKg, acquired: entry.acquired ?? [] }), entry.progress), entry);
        ch.antidotes = entry.inventory.filter(i => i.antidote).map(i => i.antidote);
        ch.exhausted = gw.restState(entry.awake ?? 0).exhausted;
        ch.artifact = entry.inventory.find(i => i.id === 'outpost-device')?.artifact;
        if (ch.hp <= 0 && !entry.encounter) throw Error('Character is dead');
        return ch;
    }
    // The encounter and anything it costs are saved in one update, so a refused command spends nothing.
    function commit(next, previous, cost = 0) {
        if (campaign)
            entry = updateEntry(characterId, e0 => {
                const e = cost ? { ...e0, domars: (e0.domars ?? 100) - cost } : e0;
                const saved = e.encounter;
                if (previous ? (!saved || saved.round !== previous.round || saved.seconds !== previous.seconds || (saved.revision ?? 0) !== (previous.revision ?? 0)) : !!saved)
                    throw Error('Encounter changed in another tab. Reload to resume.');
                const me = next.actors.find(a => a.id === 'player'), here = next.field?.sceneId && (e.scene ?? null) === next.field.sceneId;
                // A fight on the survivor's own map leaves them where they ended it.
                const stored = { ...storeCombat(e, next), ...(here ? { position: { x: me.x, y: me.y } } : {}) };
                return next.status === 'active' ? stored : settleExperience(stored, e.progress?.experience ?? 0, next.actors.find(a => a.id === 'player').attributes);
            });
        state = next;
    }
    function start(options = setup) {
        cancelAI(); paused=false;
        setup = options;
        rng = !campaign && setup.seed !== undefined && setup.seed !== null && setup.seed !== "" ? seededRandom(setup.seed + ":combat") : Math.random;
        staged = !campaign && !!setup.manualSetup; placementId = null; hoveredId = null;
        const old = campaign ? entry.encounter : null, pending = campaign ? entry.pendingEncounter : null;
        if (!campaign) base = { ...setup.character, antidotes: [...(setup.antidotes ?? [])] };
        const allies = campaign ? partyFor(entry, base) : Array.from({ length: setup.allies ?? 0 }, (_, i) => { const made = gw.generateCompanion({ species: 'animal', stock: PRACTICE_STOCK[i % 4], name: PRACTICE_NAMES[i % 4], rng }); return { ...made, equipment: setup.allyWeapon ? { ...made.equipment, weaponId: setup.allyWeapon } : made.equipment, moraleAdjust: gw.leadership(base, 'animal').morale }; });
        const fresh = old ?? gw.createEncounter(base, {
            unwary: !!pending?.unwary, allies, rng,
            definition: pending?.definition ?? setup?.definition ?? null,
            creature: pending?.creature ?? setup?.creature ?? 'badder',
            count: pending?.count ?? setup?.count ?? 1,
            surprisePossible: campaign || setup.surprise !== false,
            meeting: campaign || !setup.hostile,
            intelligentMorale: true,
            clock: campaign ? ((entry.days ?? 0) * 1440 + (entry.minutes ?? 360)) * 60 : 0,
            // The ground: the map the survivor stands on when it is at 3 m squares, otherwise a field made for the terrain.
            field: campaign ? field?.() ?? gw.generateField('clear') : gw.generateField(setup.ground ?? 'clear', { rng }),
        });
        if (pending?.site) fresh.site = pending.site;
        state = null;
        commit(staged ? fresh : !old && (campaign ? activationMode : setup.activationMode) ? gw.beginSequenced(fresh,{rng}) : gw.beginInteractive(fresh, { rng }), old);
        targetId = null;
        selection.select('player'); placementId = 'player'; lastTokenClick = null; closeMenu(); focusActive();
        auto = null;
        picked = null;
        printed = old ? Math.min(initialPrinted, state.log.length) : 0;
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
    function command(c, cost = 0) {
        const before = state.revision, oldActive=state.sequence?.activeId, oldRound=state.round;
        try { commit(gw.interactiveCommand(state, { ...c, expectedRevision: state.revision }, { rng }), state, cost); }
        catch (e) { guidance(e.message); return false; }
        picked = null;
        if (!alive(target())) targetId = null;
        if (auto && !alive(state.actors.find(a => a.id === auto.targetId))) auto = null;
        if (sequenced() && (state.sequence.activeId !== oldActive || state.round !== oldRound)) { focusActive(); centerActive(); }
        return state.revision !== before;
    }
    // The round closes itself once the survivor's action is spent; movement alone leaves it open.
    function settle() { if (!sequenced() && state.status === 'active' && state.turn?.action) command({ type: 'end' }); }
    function swing() {
        if (!auto || state.status !== 'active' || state.turn?.action) return false;
        const a = actionsFor(auto.targetId).find(a => a.id === auto.id);
        if (!a?.visible || !a.enabled) return false;
        if (!command(a.command)) return false;
        settle();
        return true;
    }
    function invoke(id) {
        if (staged || !state || state.status !== 'active' || !canControl()) return;
        if (id === 'antidote') id = gw.combatBar(actionsFor(targetId)).find(s => s.key === '4').id;
        const a = actionsFor(targetId).find(a => a.id === id);
        if (!a?.visible) { guidance(gw.combatBar(actionsFor(targetId)).find(s => s.id === id)?.reason ?? 'Action unavailable'); return; }
        if (!sequenced() && WEAPON.includes(id) && alive(target()) && target().side==='right' && !gw.meetingOptions(state)) auto = { id, targetId };
        if (!a.enabled) { render(); guidance(auto?.id === id ? `${a.reason}. Auto-attack is set on ${target().name}: it swings when the attack is legal.` : a.reason || 'Action unavailable'); return; }
        const gift = a.command.type === 'meet' && a.command.choice === 'gift' && campaign;
        if (gift && (entry.domars ?? 100) < GIFT) { guidance(`A gift costs ${GIFT} domars.`); return; }
        if (!command(a.command, gift ? GIFT : 0)) return;
        settle();
        render();
    }
    function pass() {
        if (staged || !state || state.status !== 'active' || !canControl()) return;
        if (gw.meetingOptions(state)) { guidance('Decide how to meet them first: talk, attack or back away.'); return; }
        if (sequenced() || !swing()) command({ type: 'end' });
        render();
    }
    function moveTo(x, y, pace) {
        if (!canControl() || !gw.interactivePath(state, x, y, pace)?.length) return false;
        if (command({ type: 'move', x, y, pace }) && !sequenced()) swing();
        render();
        return true;
    }
    function step([dx, dy], pace) {
        if (staged || !state || state.status !== 'active' || !canControl()) return;
        const p = acting(), x = p.x + dx, y = p.y + dy, there = state.actors.find(a => a.x === x && a.y === y && alive(a));
        if (there && there.side !== p.side) { if(campaign) {select(there.id);render();} else chooseUnit(there.id); guidance(campaign?'Opponent targeted. Choose an attack explicitly.':'Opponent selected. Press T over it to target, then select the acting combatant.'); return; }
        if (moveTo(x, y, pace)) return;
        const turn = state.turn ?? {};
        guidance(gw.meetingOptions(state) ? 'Decide how to meet them first: talk, attack or back away.' : there ? `${there.name} is in the way.` : gw.movementLimit(p, pace) - (turn.moved ?? 0) < 3 ? sequenced()?'No movement left this turn. Press Space to end the turn.':'No movement left this round. Press Space to pass the round.' : 'You cannot go that way.');
    }
    function select(id) { if (id !== targetId) auto = null; targetId = id; }
    function cycleTarget(useHover = true) { const list = foes(); const hovered = useHover && state.actors.find(a => a.id === hoveredId && alive(a) && (!campaign || a.side === 'right')); if (hovered) select(hovered.id); else if (list.length) select(list[(list.findIndex(a => a.id === targetId) + 1) % list.length].id); render(); }
    const injury = a => a.hp <= 0 ? 'Down' : a.hp === a.maxHp ? 'Uninjured' : a.hp / a.maxHp > .75 ? 'Lightly wounded' : a.hp / a.maxHp > .5 ? 'Wounded' : a.hp / a.maxHp > .25 ? 'Badly wounded' : 'Near death';
    const leave = () => onExit?.(state);
    function showResult(ended) {
        const host = $('viewport')?.parentElement;
        if (!host?.querySelector) return;
        host.querySelector('.result-banner')?.remove();
        if (!ended) return;
        const box = make('div', null, 'result-banner'), p = player(), fallen = state.status === 'victory' && p.hp <= 0;
        box.append(make('h2', fallen ? 'Fallen' : RESULT[state.status] ?? state.status), make('p', fallen ? `${p.name || 'Your survivor'} has fallen, but the companions held the field.` : state.status === 'victory' ? `${state.xpAwarded} experience gained. ${p.hp} / ${p.maxHp} HP left after ${state.round} round${state.round === 1 ? '' : 's'}.` : state.status === 'defeat' ? `${p.name || 'Your survivor'} has fallen.` : `The encounter is over. ${p.hp} / ${p.maxHp} HP.`));
        const b = make('button', campaign ? (state.status === 'defeat' ? 'Leave the field' : 'Return to exploration') : 'New encounter', 'primary');
        b.type = 'button';
        b.title = 'Enter';
        b.onclick = leave;
        box.append(b);
        host.append(box);
    }
    function drawBoard(ended) {
        const reachable = new Set(), cells = [], p = acting(), span = Math.ceil(gw.movementLimit(p, 'charge') / 3) + 1;
        const cover = new Map((state.cover ?? []).map(c => [`${c.x},${c.y}`, c.kind])), labels = new Map((state.field?.labels ?? []).map(l => [`${l.x},${l.y}`, l.name]));
        const feature = gw.GROUND_FEATURES[state.field?.ground] ?? gw.GROUND_FEATURES.open, interior = state.field?.ground === 'interior';
        if (!ended && !staged && canControl())
            for (let y = Math.max(0, p.y - span); y <= Math.min(state.height - 1, p.y + span); y++)
                for (let x = Math.max(0, p.x - span); x <= Math.min(state.width - 1, p.x + span); x++)
                    if (gw.interactivePath(state, x, y)?.length) reachable.add(`${x},${y}`);
        for (let y = 0; y < state.height; y++)
            for (let x = 0; x < state.width; x++) {
                const k = `${x},${y}`, a = state.actors.find(a => !a.fled && a.x === x && a.y === y && a.hp > 0) ?? state.actors.find(a => !a.fled && a.x === x && a.y === y);
                const wall = gw.blockedCell(state, x, y), kind = cover.get(k), label = labels.get(k);
                const cell = make('button', '', ['cell', wall ? 'wall' : '', kind ? `cover cover-${kind}` : '', label ? 'site' : '', reachable.has(k) ? 'reachable' : '', a ? 'actor' : '', a && (campaign ? a.id === targetId : a.id === selection.id) ? 'selected' : '', !campaign && a?.id === targetId && a ? 'targeted-unit' : '', a?.id === 'player' ? 'pc' : '', sequenced() && !ended && a?.id === state.sequence.activeId ? 'active-unit' : ''].filter(Boolean).join(' '));
                cell.type = 'button';
                cell.dataset.x = x;
                cell.dataset.y = y;
                const what = wall ? (interior ? 'Wall' : feature.blocker) : kind ? `${interior ? gw.COVER[kind].label[0].toUpperCase() + gw.COVER[kind].label.slice(1) : feature[kind]} (${gw.COVER[kind].label}: AC +${gw.COVER[kind].ac} against attacks from a distance, ${gw.COVER[kind].hit} to hit for whoever stands here)` : label ?? '';
                if (what) { cell.title = what; cell.dataset.what = what; }
                cell.setAttribute('aria-label', a ? `${a.name}, ${a.side === 'left' ? a.hp + ' HP' : injury(a)}, column ${x + 1}, row ${y + 1}${kind ? `, in ${gw.COVER[kind].label}` : ''}` : `${what ? what + ', ' : ''}column ${x + 1}, row ${y + 1}`);
                if (label && !a) cell.append(make('span', label, 'site-label'));
                if (a) {
                    cell.dataset.actor = a.id;
                    cell.append(make('span', (a.name || 'P')[0].toUpperCase() + (a.side === 'right' ? a.name.match(/\d+$/)?.[0] ?? '' : ''), `token ${a.side === 'right' ? 'npc' : a.ally ? 'ally' : ''} ${a.hp <= 0 || a.fled ? 'dead' : ''}${auto?.targetId === a.id ? ' marked' : ''}`));
                    applyArtwork(cell.children[0], 'tokens', a.creatureKey ?? a.companionId ?? a.id);
                    if (a.side === 'right') cell.append(make('small', injury(a), 'token-caption'));
                    if (a.ally) cell.append(make('small', `${a.name} ${a.hp}/${a.maxHp}`, 'token-caption'));
                    if (alive(a) && (a.side === 'right' || !campaign)) cell.dataset.target = a.id;
                }
                cells.push(cell);
            }
        // The square picked as a destination shows its path until it is confirmed or dropped.
        const way = picked && !ended ? gw.interactivePath(state, picked.x, picked.y, picked.pace) : null;
        if (way?.length) { for (const q of way) cells[q.y * state.width + q.x].className += ' path'; cells[picked.y * state.width + picked.x].className += ' picked'; }
        else picked = null;
        $('board').replaceChildren(...cells);
    }
    function drawFoe() {
        const t = target(), frame = $('foeFrame'), p = (!campaign && selected()) || acting();
        frame.hidden = !t;
        if (!t) return;
        const mood = state.meeting?.result?.label;
        $('foePortrait').textContent = t.name[0].toUpperCase();
        applyArtwork($('foePortrait'), 'portraits', t.creatureKey ?? t.id);
        $('foeName').textContent = t.name;
        const open = !!openStats() || (!campaign && t.side === 'left'), weapon = t.equipment?.weaponId ? gw.getWeapon(t.equipment.weaponId).name : '';
        $('foeAc').textContent = open ? `AC ${t.armorClass}` : '';
        // Creatures are reported by condition, not by number: four bands from uninjured down to near death.
        const left = t.hp <= 0 ? 0 : Math.max(1, Math.ceil(4 * t.hp / t.maxHp));
        [...$('foeBands').children].forEach((b, i) => { b.className = i < left ? 'on' : ''; });
        const shelter = gw.coverOf(state, t);
        $('foeState').textContent = `${mood ? mood[0].toUpperCase() + mood.slice(1) : staged ? 'Staged' : t.side === 'left' ? 'Friendly' : 'Hostile'} · ${open && !campaign ? `${t.hp}/${t.maxHp} HP` : injury(t).toLowerCase()} · ${gw.distance(p, t).toFixed(0)} m${shelter ? ` · in ${shelter.label}` : ''}`;
        // Discovery: only what can be seen (a weapon in hand) and what it has been seen to do. Open statistics: the printed numbers.
        const seen = [weapon && `carries ${weapon.toLowerCase()}`, ...(t.seen ?? []).filter(k => SEEN[k]).map(k => SEEN[k])].filter(Boolean);
        $('foeAttack').textContent = open
            ? [t.natural ? (t.natural[0] ? `Attack ${t.natural[0]}d${t.natural[1]}` : 'Touch attack') : weapon, t.poison ? `${t.poison.paralytic ? 'paralytic ' : ''}poison ${t.poison.intensity}` : '', t.radiate ? `radiation ${t.radiate.intensity}, ${t.radiate.range} m` : ''].filter(Boolean).join(', ')
            : seen.length ? `Seen: ${seen.join(', ')}` : 'Nothing seen of its attacks yet';
    }
    function drawBar(states, ended, tired) {
        const meeting = gw.meetingOptions(state), broke = meeting && campaign && (entry.domars ?? 100) < GIFT;
        const slots = ended || campaign && aiTurn() ? [] : gw.combatBar(states, { preferred: preferences(), meeting: !!meeting });
        const buttons = slots.map(s => {
            const weapon = WEAPON.includes(s.id) && !meeting, settable = !sequenced() && weapon && !!s.action && alive(target());
            const b = make('button', s.id === 'attack' && !meeting && tired.blocked && !state.turn?.action && !acting().natural ? 'Too tired' : s.label);
            b.type = 'button';
            b.dataset.icon = ICON[s.id] ?? (s.id.startsWith('antidote') ? 'poison' : 'power');
            if (s.key) b.dataset.key = s.key;
            b.dataset.action = s.id;
            const blocked = s.id === 'gift' && broke ? `A gift costs ${GIFT} domars` : '';
            b.disabled = !canControl() || !!blocked || !s.enabled && !settable;
            b.title = blocked || (s.enabled ? s.action.label : `${s.action?.label ?? s.label}: ${s.reason}`);
            if (auto?.id === s.id) { b.setAttribute('aria-pressed', 'true'); b.title += ' · auto-attack on'; }
            if (!s.enabled) b.className = 'dim';
            b.onclick = () => { unfocus(); invoke(s.id); };
            return b;
        });
        if (sequenced() && !ended && !meeting && !(campaign && aiTurn())) { const a=states.find(s=>s.id==='rest'), b=make('button','Rest / wait'); b.type='button'; b.dataset.action='rest'; b.dataset.icon='rest'; b.disabled=!canControl()||!a?.enabled; b.title=a?.reason||'Rest this combatant'; b.onclick=()=>invoke('rest'); buttons.push(b); }
        if (campaign) {
            const b = make('button', ended ? 'Return' : 'Leave');
            b.type = 'button';
            b.dataset.icon = 'back';
            b.dataset.action = 'leave';
            b.title = ended ? 'Return to exploration (Enter)' : 'Leave the fight paused and return to the map';
            b.onclick = leave;
            buttons.push(b);
        }
        const bar = $('combatBar');
        bar.className = `action-bar combat-controls${buttons.length > 8 ? ' compact' : ''}`;
        bar.replaceChildren(...buttons);
        if (!campaign) appendLabControls(bar, ended);
        else if (sequenced() && !ended) appendSequenceControls(bar);
    }
    function beginStaged() {
        if (!staged) return;
        try { commit(setup.activationMode ? gw.beginSequenced(state,{rng}) : gw.beginInteractive(state, { rng }), null); } catch (err) { guidance(err.message); return; }
        staged = false; placementId = null; focusActive();
        if (!alive(target())) targetId = null;
        render(); centerActive();
    }
    function editActor(id, patch) {
        if (campaign) throw Error('Combatant overrides are laboratory only.');
        state = editPracticeActor(state, id, patch);
        auto = null; picked = null; render();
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
        const b=make('button',sequenced()?'End Turn':'Pass round','lab-pass'); b.type='button'; b.dataset.action='endTurn'; b.dataset.icon='end'; b.disabled=!canControl() || !!gw.meetingOptions(state); b.onclick=pass; bar.append(b);
        if (sequenced() && mode() !== 'manual') {
            const pause=make('button',paused?'Resume AI':'Pause AI','lab-pass'); pause.type='button'; pause.dataset.action='pauseAI'; pause.dataset.icon=paused?'resume':'stop'; pause.onclick=()=>{paused=!paused;render();}; bar.append(pause);
            if(aiTurn() && paused) { const step=make('button',state.turn?.action?'Next actor':'AI action','lab-pass'); step.type='button'; step.dataset.action='aiStep'; step.dataset.icon='end'; step.onclick=aiStep; bar.append(step); }
        }
        if (sequenced() && selection.id !== state.sequence.activeId) { const focus=make('button','Acting unit','lab-pass'); focus.type='button'; focus.onclick=()=>{focusActive();render();centerActive();};bar.append(focus); }
    }
    function inspectToken(e) {
        const id = e.target.closest?.('.cell')?.dataset.actor;
        if (!campaign && onInspect && id) { e.preventDefault(); const a=state.actors.find(x=>x.id===id); renderTokenMenu($('tokenMenu'), a, e, {select:()=>chooseUnit(id), target:()=>{select(id);render();}, inspect:()=>onInspect(id), canInspect:openStats() || a.side==='left', canTarget:alive(a)}); }
    }
    function doubleToken(e) { const a=state?.actors.find(x=>x.id===e.target.closest?.('.cell')?.dataset.actor); if(a && (openStats() || a.side==='left')) onInspect?.(a.id); }
    function tracker() {
        renderTracker($('combatTracker'), state, { staged, open: openStats(), targetId, placementId, selectedId:campaign?null:selection.id, laboratory:!campaign, inspect: !campaign ? onInspect : null,
            select: id => { select(id); render(); }, place: chooseUnit, pass, canPass:canControl() });
    }
    function render() {
        if (!state) return;
        closeMenu();
        tracker();
        if (staged) {
            showResult(false);
            drawBoard(false); drawFoe();
            const b = make('button', 'Begin Combat', 'primary'); b.type = 'button'; b.onclick = beginStaged;
            $('combatBar').replaceChildren(b); appendLabControls($('combatBar'));
            $('turnChip').hidden = false; $('turnChip').textContent = 'SCENE SETUP · No time passes'; fitTurnChip();
            guidance(placementId ? 'Click an empty square to place the selected token. Hover + T targets independently. Begin Combat when ready.' : 'Select a token to place it, or hover and press T to target it.');
            if (!mounting) onChange?.(state, selection.id, targetId);
            return;
        }
        const p = acting(), t = target(), ended = state.status !== 'active', turn = state.turn ?? { moved: 0, action: null }, tired = gw.combatFatigue(p), meeting = gw.meetingOptions(state), states = actionsFor(targetId);
        drawBoard(ended);
        drawFoe();
        drawBar(states, ended, tired); fitTurnChip();
        const showActingStats = !campaign || p.side==='left' || openStats();
        const chip = $('turnChip'), left = turn.action || p.hp <= 0 ? 0 : +Math.max(0, gw.movementLimit(p, turn.pace ?? 'normal') - turn.moved).toFixed(1), marked = !ended && auto && state.actors.find(a => a.id === auto.targetId);
        chip.hidden = false;
        const weaponName = p.equipment?.weaponId ? gw.getWeapon(p.equipment.weaponId).name : 'Attack', swingReady = marked && !turn.action && actionsFor(auto.targetId).find(x => x.id === auto.id)?.enabled;
        const pill = marked ? make('span', null, 'auto') : null;
        if (pill) {
            const stop = make('button', 'Stop');
            stop.type = 'button';
            stop.title = 'Stop auto-attack (Esc)';
            stop.onclick = () => { unfocus(); auto = null; render(); };
            pill.append(make('b', 'Auto-attack'), make('i', `${auto.id === 'throw' ? `Throw ${weaponName.toLowerCase()}` : weaponName} → ${marked.name}`), stop);
        }
        chip.replaceChildren(...[
            make('span', ended ? `${RESULT[state.status] ?? state.status} · ${state.seconds} seconds` : sequenced() ? `Round ${state.round} · ${p.name} · ${aiTurn()?'AI turn':turn.action?'Action chosen':'Acting'}${state.order.first==='simultaneous'?' · Simultaneous':''}` : `Round ${state.round} · ${state.order.first === 'left' ? 'You act first' : state.order.first === 'right' ? 'Creatures acted first' : 'Simultaneous'}`),
            ended || !showActingStats ? null : make('span', `${left} m left`),
            !ended && showActingStats && tired.factor ? make('span', `Fatigue −${tired.factor}: ${tired.blocked ? 'too tired to attack' : `weapon class ${tired.wc} → ${tired.wc - tired.factor}`}`) : null,
            !ended && gw.coverOf(state, p) ? make('span', `In ${gw.coverOf(state, p).label}: AC +${gw.coverOf(state, p).ac} from a distance, ${gw.coverOf(state, p).hit} to hit`, 'cover-note') : null,
            pill,
            make('span', ended ? 'Enter: leave' : sequenced() ? 'Space: End Turn' : marked ? `Space: ${swingReady ? 'attack again' : tired.blocked ? 'rest' : 'pass (attack follows in range)'} · Esc: stop` : 'Space: pass the round'),
        ].filter(Boolean));
        showResult(ended);
        const error = states.find(a => a.id === 'attack')?.reason ?? '';
        if (sequenced() && !ended && !meeting) guidance(aiTurn() ? `${p.name} is acting (AI). ${paused?'AI paused. Resume or step.':''}` : !canControl() ? `${p.name} is acting. Select the acting unit to continue.` : turn.action ? `${p.name}: ${state.order.first==='simultaneous'?'Action declared; resolves when all turns finish.':'Action resolved.'} End Turn to continue.` : `${p.name}: move, target an opponent, attack, use a mutation or rest. End Turn when finished.`);
        else guidance(!canControl() && !ended ? 'Inspecting another combatant. Select the survivor to move, attack or pass.' : meeting ? (meeting.result ? `They are ${meeting.result.label} (reaction ${meeting.result.score}). ${meeting.gift ? `Make an offer worth ${GIFT} domars to roll again at +1, attack, or back away.` : 'Attack or back away.'}` : `You have the first move and they have not attacked. Talk (2d6 reaction roll with your Charisma), offer a gift worth ${GIFT} domars for +1, attack, or back away.`)
            : ended ? `Encounter ${state.status}. ${state.pendingRulings.join('; ')}`
            : p.dying && !turn.action ? 'Dying stroke: select your attacker and attack at close range, or press Space.'
            : tired.blocked ? `Fatigue: after ${p.fightRounds} rounds of fighting you are too tired to attack with the ${gw.getWeapon(p.equipment.weaponId).name}. Press Space without moving to rest (${tired.restNeeded} round${tired.restNeeded === 1 ? '' : 's'}), or Withdraw.`
            : !t ? (campaign?'Click an opponent or press T to target one. ':'Hover an opponent and press T to target one. ') + 'Move with W A S D or the arrows, or click a square to see the way and click it again to go; Shift trots. Space passes the round.'
            : auto ? (error ? `${error}. Move into range and the attack follows.` : 'Auto-attack is on: Space or a step in range swings again. Escape stops it.')
            : error ? `${error}. Move into range or choose another action.` : 'Press 1 to attack. After that the attack repeats each round you pass with Space.');
        while (printed < state.log.length) addEvent(state.log[printed++]);
        if (!mounting) onChange?.(state, selection.id, targetId);
        scheduleAI();
    }
    const paceOf = e => e.ctrlKey ? 'charge' : e.shiftKey ? 'trot' : 'normal';
    // Pointing at the field does nothing. One click picks a square and shows the way; a second click on it (a
    // double-click does both) or Enter makes the move. Clicking an opponent selects it and never moves anyone.
    function onClick(e) {
        const cell = e.target.closest?.('.cell');
        if (!cell || !state || cell.dataset.x == null) return;
        if (!campaign && cell.dataset.actor) {
            unfocus();
            const id=cell.dataset.actor, now=Date.now(), twice=lastTokenClick?.id===id && now-lastTokenClick.time<450;
            lastTokenClick=twice?null:{id,time:now};
            if(selection.id!==id) chooseUnit(id);
            else closeMenu();
            if(twice) doubleToken(e);
            return;
        }
        lastTokenClick=null;
        if (state.status !== 'active') return;
        unfocus();
        if (staged) {
            if (cell.dataset.actor) { placementId = cell.dataset.actor; if (cell.dataset.target) select(cell.dataset.target); render(); return; }
            try { state = moveStagedActor(state, placementId, +cell.dataset.x, +cell.dataset.y); render(); } catch (err) { guidance(err.message); }
            return;
        }
        if (campaign && cell.dataset.target) { picked=null; select(cell.dataset.target); render(); return; }
        if (!canControl()) { guidance(sequenced()?'Select the acting combatant to move or act.':'Select the survivor to move or act. Other units are inspection only during combat.'); return; }
        if (cell.dataset.target) { picked = null; select(cell.dataset.target); render(); return; }
        const x = +cell.dataset.x, y = +cell.dataset.y, pace = paceOf(e);
        if (x === acting().x && y === acting().y) { picked = null; render(); return; }
        if (picked && picked.x === x && picked.y === y) { moveTo(x, y, picked.pace); return; }
        const path = gw.interactivePath(state, x, y, pace);
        if (!path?.length) { picked = null; render(); guidance(gw.meetingOptions(state) ? 'Decide how to meet them first: talk, attack or back away.' : 'Out of reach this round. Highlighted squares can be reached; Shift-click trots, Ctrl-click charges.'); return; }
        picked = { x, y, pace };
        render();
        guidance(`Move ${gw.pathDistance(acting(), path).toFixed(1)} m${pace === 'normal' ? '' : ` at a ${pace}`}: click the square again or press Enter. Escape drops it.`);
    }
    function key(e) {
        if (!state) return false;
        const k = e.key.toLowerCase(), focus = e.target?.closest?.('button,a');
        const done = () => { e.preventDefault?.(); return true; };
        if (!campaign && k === 'c') { const a=selected(); if(a && (openStats() || a.side==='left')) onInspect?.(a.id); return done(); }
        if (!campaign && k === 'escape' && $('tokenMenu') && !$('tokenMenu').hidden) { closeMenu(); return done(); }
        if (staged) { if (k === 't' || k === 'tab' && !focus) { cycleTarget(k === 't'); return done(); } if (k === 'escape') { placementId = null; selection.select(null); targetId = null; render(); return done(); } return false; }
        if (state.status !== 'active') { if (k === 'enter' && !focus) { leave(); return done(); } return false; }
        if (/^[0-9]$/.test(k)) { const b = [...$('combatBar').children].find(b => b.dataset.key === k); if (b && !b.disabled) b.onclick(); return done(); }
        if (STEP[k]) { step(STEP[k], e.shiftKey ? 'trot' : 'normal'); return done(); }
        if (k === ' ') { if (focus && !focus.closest?.('#board')) return false; pass(); return done(); }
        if (k === 'enter' && picked && !focus) { moveTo(picked.x, picked.y, picked.pace); return done(); }
        if (k === 'escape') { if (picked) picked = null; else if (auto || targetId) { auto = null; targetId = null; } else if (!campaign) selection.select(null); render(); return done(); }
        if (k === 't' || k === 'tab' && !focus) {
            cycleTarget(k === 't');
            return done();
        }
        return false;
    }
    function hover(e) { hoveredId = e.target.closest?.('.cell')?.dataset.target ?? null; }
    function clearHover() { hoveredId = null; }
    function dispose() {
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
    $('board').addEventListener('click', onClick);
    if (!campaign && onInspect) { $('board').addEventListener('contextmenu', inspectToken); }
    $('board').addEventListener('pointerover', hover); $('board').addEventListener('pointerleave', clearHover);
    try { start(); }
    catch (err) { dispose(); throw err; }
    mounting = false;
    return { centerActive, selectUnit:chooseUnit, targetUnit:id=>{select(id);render();}, selectedId:()=>selection.id, targetId:()=>targetId, get scene() { return scene; }, render, key, pass, dispose, editActor, getState: () => state, isStaged: () => staged, beginStaged, position: () => ({ x: player().x, y: player().y }), restart(options) { start(options); onChange?.(state, selection.id, targetId); } };
}
