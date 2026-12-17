import {transferLoad,groundCargo,dropCargo,recoverCargo,dropItems,dropItem,dropGear} from './load-inventory.js';
import { quest, findItem, mapItem, artifactItems, consume, countOf } from './items.js';
import { specialEncounter, allianceEncounter } from '../packages/gamma-world-rules/content/specials.js';
import { ALLIANCES } from '../packages/gamma-world-rules/content/alliances.js';
import { allianceDailyCheck } from '../packages/gamma-world-rules/content/territory.js';
import { keyLabel, loadCombatKeys } from './combat-keys.js';
import {sightCells,rememberSight,discoveryState,isRevealed,senseHints,discoveryJournal,knownCells as knownExplorationCells,hazardStep,radiationAt} from './discovery.js';
import { createGameFeed, classify } from './game-log.js';
import { assignFixedSlots } from './action-slots.js';
import { loadArtwork, applyArtwork } from './assets.js';
import * as gw from '../packages/gamma-world-rules/index.js';
import { STOCK, purse, owned, characterFor, buy, sell, equip, rest, repair, awardExperience, saleOffer, sellItem } from './settlement.js';
import { manifestRadiation, readCampaign, selectRecord, updateEntry, applyProgress } from './campaign.js';
import { SCENES, sceneOf, getScene, hasScene, registerScene, siteAt, scenePath, stepToward, sitePosition, startOf, ancestry, exitTo, clockOf, addMinutes, describeDistance, describeTime, FIRST_SCENE } from './scenes.js';
import { loadRegion } from './world.js';
import { mountCombat, fatigueTrack, stunTrack } from './combat-scene.js';
import { fightField } from './fight-rules.js';
import * as travel from './travel-rules.js';
import { runAction } from './actions.js';
import { NPCS, offers, activeQuests, doneQuests, readyToHandIn, currentStep, stepCount, questDef } from './quests.js';
import { mountSheet } from './sheet.js';
import { renderCombatFrames, renderEmptySelected, renderSelectedUnit } from './unit-frames.js';
import { mountCanvasControls } from './canvas-controller.js';
import { mountKeyboardSettings } from './keyboard-settings.js';
import { gridStep, isMovementKey } from './grid-adapter.js';
import { showMovePreview, clearMovePreview } from './movement-controller.js';
import { renderTokenMenu } from './token-menu.js';
import { enterFacility, leaveFacility, markCleared } from './facility.js';
import { connectOnline, anyLinked, autoPush, linkedHere } from './online-play.js';
import { initializeLiving, sceneActors, activeSceneActors, advanceLiving, explorationPath, livingField, requestLivingEncounter, detects, living, localDisposition, localDialogue } from './living-encounters.js';
import { localGeometry, localObjects, availableObjects } from './local-interactions.js';
import { followLocalParty, localPartyActors } from './local-party.js';
import {moveLocal,actLocal,searchLocal} from './local-movement.js';
import { party, followers, seekCompanion, approach, takeOn, dismiss, payWages, describe, WAGE, OFFER } from './party.js';
// The country outside the valley is read from the campaign map before the first draw. Without it the valley still plays.
await loadArtwork();
let worldError = null;
try { registerScene(await loadRegion()); } catch (e) { worldError = e; }
const HEX_H = 2 / Math.sqrt(3), unit = sc => sc.layout === 'hex' ? 'hex' : 'square';
const worldArea = document.getElementById('worldArea');
const $ = id => id === 'worldArea' ? worldArea : worldArea.querySelector('#' + id) ?? document.getElementById(id), el = (tag, text = '') => { const n = document.createElement(tag); n.textContent = text; return n; };
let entry = null, c = null, path = [], timer = null, combat = null, opening = false, worldZoom = 36;
// The connection to the server (online play), set up further down; declared here because a character opened while
// the page loads already waits for it.
let online = null, onlineReady = null;
// The character sheet is mounted before the first draw; what it calls is declared further down.
const sheet = mountSheet({
    entry: () => entry, character: () => c, fight: () => combat?.getState?.() ?? null, purse: () => purse(entry), owned: () => owned(entry), party: () => party(entry),
    locked: () => !!(entry.encounter || entry.pendingEncounter) || c.hp <= 0, slot: barSlot,
    equip: (kind, id) => act('equip', { kind, id }),
    artifact: item => artifactActions(item, c, !!(entry.encounter || entry.pendingEncounter) || c.hp <= 0, () => { showBag(); sheet.render(); }),
    drop: (r, n = 1) => act('drop', { kind: r.kind, uid: r.item?.uid, id: r.id, n }, () => { log(`Dropped ${n > 1 ? `${n} × ${r.name}` : r.name} here.`); if (!$('bagPane').hidden) showBag(); }),
    dismiss: m => act('dismiss', { member: m.id }, () => { log(`${describe(m)} leaves the party.`); showParty(); })
});
const keyboardSettings=mountKeyboardSettings($('controlsBtn'));
const cellOf = e => { const b = e.target.closest?.('.cell'); return b && b.dataset.x != null ? { x: Number(b.dataset.x), y: Number(b.dataset.y), el: b } : null; };
// walkingOnline: a route is with the server (v0.6.60), and nothing else starts until it answers.
let walkingOnline = false;
// serverOnly: a character kept on the server, with nobody signed in here: it is shown but cannot be played.
let serverOnly = false;
const idle = () => !opening && !combat && !walkingOnline && !serverOnly && c && c.hp > 0 && !(entry.encounter || entry.pendingEncounter);
const centre = (sc, p) => sc.layout === 'hex' ? { x: p.x * worldZoom + worldZoom * 2 / 3, y: (p.y + (p.x & 1) / 2 + .5) * worldZoom * HEX_H } : { x: (p.x + .5) * worldZoom, y: (p.y + .5) * worldZoom };
let selected = null, hovered = null, worldSelected = false, lastWorldClick = 0;
let worldUnit = null, worldTarget = null, worldHovered = null, lastLocalClick=null;
const knownStats=()=>localStorage.getItem('graycloak.gw.creatureStats')==='open';
const localActors=()=>[...sceneActors(entry,homeScene()).filter(a=>!a.fled),...localPartyActors(entry,homeScene())];
const visibleActors=()=>{if(!entry)return [];const sc=homeScene(),visible=sightCells(entry,sc,c);return localActors().filter(a=>living(a)&&(a.ally||(visible?visible.has(`${a.x},${a.y}`):detects(sc,a,entry.position,30))));};
const localActor=id=>visibleActors().find(a=>a.id===id);
function selectLocal(id) {worldUnit=id==='player'||localActor(id)?id:null;worldSelected=worldUnit==='player';drawFrames();drawLocalTokens();$('engageLocal').disabled=!idle()||!worldSelected;}
function targetLocal(id) {worldTarget=localActor(id)&&!localActor(id).ally&&living(localActor(id))?id:null;selected=null;render();}
function engageLocal(id) {if(!idle()||!localActor(id)||localActor(id).ally||!living(localActor(id)))return;act('engage',{target:id},r=>{for(const n of r.news??[])log(n);if(entry.pendingEncounter)beginCombat();});}
function clearLocalTokens() {
    for(const old of $('board').querySelectorAll('.local-actor')) {old.classList.remove('local-actor','actor','selected','targeted-unit','local-hostile','local-neutral','local-friendly','local-companion');if(old.dataset.actor!=='player')delete old.dataset.actor;delete old.dataset.target;for(const token of old.querySelectorAll('.token,.token-caption'))token.remove();}
}
function drawLocalObjects(sc) {
    const board=$('board');
    for(const marker of board.querySelectorAll('.local-object-marker'))marker.remove();
    for(const cell of board.querySelectorAll('.local-object')){cell.classList.remove('local-object','local-door','local-container','local-corpse','local-open','local-searched');if(cell.dataset.localTitle!==undefined){cell.title=cell.dataset.localTitle;delete cell.dataset.localTitle;}}
    if(!entry||!sc.interior||combat)return;
    const visible=sightCells(entry,sc,c);
    for(const o of localObjects(entry,sc)){
        if(visible&&!visible.has(`${o.x},${o.y}`)&&o.kind!=='door')continue;
        const cell=board.children[o.y*sc.cols+o.x];if(!cell)continue;
        if(cell.dataset.localTitle===undefined)cell.dataset.localTitle=cell.title;
        cell.classList.add('local-object',`local-${o.kind}`);cell.classList.toggle('local-open',!!o.open);cell.classList.toggle('local-searched',!!o.searched);
        if(o.kind==='door'){cell.classList.toggle('wall',!o.open);cell.disabled=!o.open;}
        const marker=el('span',o.kind==='door'?(o.open?'▯':'▣'):o.kind==='corpse'?'†':o.searched?'□':'▣');marker.className='local-object-marker';marker.title=o.name+(o.kind==='door'?(o.open?' (open)':' (closed)'):o.searched?' (searched)':'');cell.title=marker.title;cell.append(marker);
    }
}
const canTalk=a=>!!entry&&!!a&&!a.ally&&living(a)&&['friendly','neutral'].includes(localDisposition(entry,homeScene(),a))&&Math.max(Math.abs(a.x-entry.position.x),Math.abs(a.y-entry.position.y))<=1;
function nearbyInteractions(){return !entry?[]:[...availableObjects(entry,baseScene()),...visibleActors().filter(canTalk).map(a=>({...a,kind:'npc'}))];}
function talkLocal(a){if(!idle()||!canTalk(a))return;closeWindow();showTab('chat');post('npc',localDialogue(homeScene(),a),a.name);}
// What the Interact button (key 1) does where there is no place: the one thing within reach, or the list of them.
const usableNearby=()=>nearbyInteractions().filter(o=>!o.searched);
function interactNearby(){const near=usableNearby();if(near.length===1){const o=near[0];if(o.kind==='npc')talkLocal(localActor(o.id));else doLocalInteraction(o.id,false);}else if(near.length)showLocalInteractions();}
function nearbyVerb(o){return o.kind==='npc'?'Talk':o.kind==='door'?(o.open?'Close':o.security&&!o.authorized?'Present ID':'Open'):'Search';}
function showLocalInteractions(){
    if(!idle())return;
    const items=nearbyInteractions();
    dialog('Nearby interactions',items.length?items.map(o=>o.kind==='npc'?row(o.name,[['Talk',()=>talkLocal(localActor(o.id))]]):row(`${o.name}${o.kind==='door'?(o.open?' · Open':o.security&&!o.authorized?' · Clearance required':' · Closed'):o.searched?' · Searched':''}` ,[[o.kind==='door'?(o.open?'Close':o.security&&!o.authorized?'Present ID':'Open'):o.searched?'Empty':'Search / take contents',()=>doLocalInteraction(o.id),!!o.searched]])):[el('p','Move next to an object or nonhostile NPC.')]);
}
function doLocalInteraction(id,list=true){
    if(!idle())return;stop();const sc=baseScene(),o=availableObjects(entry,sc).find(o=>o.id===id);if(!o)return;
    act('useObject',{id},r=>{
        for(const msg of r.news??[])log(msg);
        log(o.kind==='door'?`${o.open?'Closed':'Opened'} ${o.name}.`:`Searched ${o.name}. ${(o.items??[]).map(i=>i.name).join(', ')||'Nothing useful found.'}`);
        render();if(r.stop==='encounter'){closeWindow();log(`Alert! ${r.detected} detects the party.`);beginCombat();}else if(list)showLocalInteractions();
    });
}
function drawDiscovery(sc){
    const visible=sightCells(entry,sc,c), d=discoveryState(entry,sc), seen=new Set([...(d.seen??[]),...(visible??[])]);
    for(const cell of $('board').querySelectorAll('.cell')){
        const k=`${cell.dataset.x},${cell.dataset.y}`, unknown=!!visible&&!seen.has(k), dim=!!visible&&!visible.has(k)&&!unknown;
        cell.classList.toggle('unexplored',unknown);cell.classList.toggle('remembered',dim);
        cell.classList.remove('known-hazard');
        if(unknown){if(cell.dataset.fogTitle===undefined)cell.dataset.fogTitle=cell.title;cell.title='Unexplored';cell.setAttribute('aria-label','Unexplored');}else{if(cell.dataset.fogTitle!==undefined){cell.title=cell.dataset.fogTitle;delete cell.dataset.fogTitle;}cell.removeAttribute('aria-label');}
    }
    if(!visible)return;
    for(const h of sc.exploration.hazards??[])if(isRevealed(entry,sc,h))for(const p of h.cells??[h]){
        const cell=$('board').children[p.y*sc.cols+p.x];if(cell&&seen.has(`${p.x},${p.y}`)){cell.classList.add('known-hazard');cell.title=h.name;}
    }
}
function doSearch(){
    if(!idle())return;stop();
    act('search',{},r=>{for(const msg of r.news??[])log(msg);render();if(r.stop==='encounter')beginCombat();});
}
function drawLocalTokens() {
    const sc=homeScene(),board=$('board');
    clearLocalTokens();
    for(const cell of board.querySelectorAll('.player'))cell.classList.toggle('selected-token',worldSelected);
    if(!entry||!sc.interior||combat)return;
    for(const a of visibleActors()) {
        if(!living(a))continue;
        const cell=board.children[a.y*sc.cols+a.x];if(!cell||cell.dataset.actor==='player')continue;
        cell.classList.add('local-actor','actor',a.ally?'local-companion':`local-${localDisposition(entry,sc,a)==='wary'?'hostile':localDisposition(entry,sc,a)}`);cell.classList.toggle('selected',worldUnit===a.id);cell.classList.toggle('targeted-unit',worldTarget===a.id);cell.dataset.actor=a.id;if(!a.ally)cell.dataset.target=a.id;
        const token=el('span',a.name[0]+(a.name.match(/\d+$/)?.[0]??''));token.className=`token ${a.ally?'ally':'npc'}`;applyArtwork(token,'tokens',a.creatureKey??a.id);const name=el('small',a.name);name.className='token-caption';cell.append(token,name);
    }
}
function drawLocalTarget() {
    const a=localActor(worldTarget);if(!a||!living(a)){worldTarget=null;$('foeFrame').hidden=true;return false;}
    $('foeFrame').hidden=false;$('targetFrame').hidden=true;$('foePortrait').disabled=!knownStats();$('foePortrait').textContent=a.name[0];applyArtwork($('foePortrait'),'portraits',a.creatureKey??a.id);
    $('foeName').textContent=a.name;$('foeAc').textContent=knownStats()?`AC ${a.armorClass}`:'';$('foeFrame').dataset.disposition=localDisposition(entry,homeScene(),a);
    const bands=Math.ceil(4*a.hp/a.maxHp);[...$('foeBands').children].forEach((b,i)=>b.className=i<bands?'on':'');
    $('foeState').textContent=`${Math.round(Math.hypot(entry.position.x-a.x,entry.position.y-a.y)*homeScene().cellMeters)} m · ${a.hp===a.maxHp?'Uninjured':'Wounded'}`;
    $('foeAttack').textContent=`${localDisposition(entry,homeScene(),a)} · Right-click to initiate an encounter`;return true;
}
const thing = p => { const sc = scene(),known=knownExplorationCells(entry,sc,c);if(known&&!known.has(`${p.x},${p.y}`))return null; return sc.sites.find(s => s.x === p.x && s.y === p.y) ?? (sc.places ?? []).find(s => s.x === p.x && s.y === p.y) ?? (sc.secrets ?? []).find(s => s.x === p.x && s.y === p.y && (entry?.found ?? []).includes(s.id)) ?? null; };
const KIND = { ground: '', exit: 'Way out', town: 'Settlement', encounter: 'Unexplored', ruin: 'Ruin', place: 'Landmark', fortification: 'Fortress', village: 'Village', 'robot-farm': 'Robot farm' };
const TERRAIN_FILL = {"plains": "#9c9a6c", "grassland": "#a3a06a", "clear": "#a09d70", "coast": "#aaa67c", "hills": "#928657", "forested-hill": "#69744a", "mountains": "#857b68", "snow-mountains": "#b9b7ae", "forested-mountains": "#5f6851", "forest": "#48613c", "woods": "#526a44", "heavy-forest": "#2b4638", "marsh": "#4d6a5c", "swamp": "#45604f", "desert": "#a48a5e", "badlands": "#96805a", "wasteland": "#96805a", "water": "#476d7c", "sea": "#3f6474", "lake": "#4b7383", "river": "#4b7383", "ruins": "#7d6657", "city": "#74605a", "radioactive": "#7c7a45", "unknown": "#3f4a3d"};
const hpClass = (hp, max) => hp / max > .6 ? '' : hp / max > .3 ? 'warn' : 'low';
const TYPE = { psh: 'Pure Strain Human', humanoid: 'Humanoid', animal: 'Mutated animal', plant: 'Mutated plant', robot: 'Robot' };
const printedByCharacter = new Map();
// The device the world-bar Experiment and Install buttons act on: the first not yet identified, or the first identified one.
const device = () => artifactItems(entry).find(i => !i.artifact.identified) ?? null;
const identifiedDevice = () => artifactItems(entry).find(i => i.artifact.identified) ?? null;
const { post, postCard, choices, resetStamp, toBottom, restore: restoreFeed } = createGameFeed({ currentEntry: () => entry, $, el });
function showTab(name) {
    for (const [tab, pane] of [['chatTab', 'chat'], ['eventsTab', 'events'], ['partyTab', 'partyPane'], ['bagTab', 'bagPane']]) {
        const on = tab === name + 'Tab';
        $(pane).hidden = !on;
        $(tab).setAttribute('aria-pressed', String(on));
    }
    $('chatForm').hidden = name !== 'chat';
    if (name === 'chat') toBottom();
    $('feedFilters').hidden = name !== 'chat';
    if (name === 'bag') showBag();
    if (name === 'party') showParty();
}
// `at`: the game time the line is about, when that is earlier than now (total minutes).
function log(msg, at = null) { post('event', msg, null, null, at); }
function say(msg) { $('guidance').textContent = msg; }
// Combat writes its log to the hidden Events sink; each new line is copied into the feed.
new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) { if (n.dataset?.card) { try { postCard(JSON.parse(n.dataset.card)); continue; } catch { /* fall back to the text */ } } if (n.textContent) post('event', n.textContent, null, classify(n.textContent, true)); } }).observe(document.getElementById('events'), { childList: true });
function stop() { clearInterval(timer); timer = null; path = []; }
// Experience for a find is awarded once it is correctly identified (printed p.42).
function withArtifact(e, uid, artifact) {
    const old = findItem(e, uid)?.artifact, next = mapItem(e, uid, i => ({ ...i, artifact }));
    const points = artifact.identified && !old?.identified ? gw.ARTIFACT_EXPERIENCE[artifact.definition.name] ?? 0 : 0;
    if (!points) return next;
    const out = awardExperience(next, points);
    out.advancement = { bonuses: out.advancement?.bonuses ?? [], news: [`Identified the ${artifact.definition.name}: ${points.toLocaleString('en-US')} experience.`, ...(out.advancement?.news ?? [])] };
    return out;
}
// Radiation that has come due and what was gained: told once (actions.js 'news', on the server when online).
let newsBusy = false;
function flushNews() {
    if (newsBusy || serverOnly || !entry || !(entry.radiation?.some(r => !r.done && (entry.days ?? 0) >= r.due) || entry.advancement?.news?.length)) return;
    newsBusy = true;
    act('news', {}, r => { for (const line of r.news ?? []) log(line); }, { quiet: true }).finally(() => { newsBusy = false; });
}
function atSite() { return entry && siteAt(entry); }
const baseScene = () => sceneOf(entry && hasScene(entry.scene ?? 'legacy') ? entry : { scene: FIRST_SCENE });
const homeScene = () => localGeometry(entry,baseScene());
// While a fight is on, the scene is the combat field: zoom, fit, pan and the minimap work on it unchanged.
const scene = () => combat?.scene ?? homeScene();
let drawn = null;
// The grid is rebuilt only when the scene changes; a step just moves the token.
function drawScene() {
    const sc = scene(), board = $('board');
    drawn = sc.id;
    worldUnit=worldSelected?'player':null;worldTarget=null;worldHovered=null;
    const hex = sc.layout === 'hex';
    board.classList.toggle('hex', hex);
    board.style.setProperty('--cols', sc.cols);
    board.style.setProperty('--rows', sc.rows);
    board.style.gridTemplateColumns = `repeat(${sc.cols},var(--cell))`;
    board.style.gridTemplateRows = `repeat(${sc.rows},var(--cell))`;
    board.classList.toggle('has-image', !!sc.image);
    board.classList.toggle('living-map',!!sc.interior);
    board.style.backgroundImage = sc.image ? `url("${sc.image.src}")` : '';
    board.style.backgroundSize = sc.image ? `calc(var(--cell) * ${sc.image.width / sc.pixelsPerCell}) calc(var(--cell) * ${sc.image.height / sc.pixelsPerCell})` : '';
    const cells = [];
    for (let y = 0; y < sc.rows; y++)
        for (let x = 0; x < sc.cols; x++) {
            const site = sc.sites.find(t => t.x === x && t.y === y), wall = sc.blocked.has(`${x},${y}`), b = el('button');
            if (site && !hex) { const tag = el('span', site.name); tag.className = 'site-label'; b.append(tag); }
            if (hex) { b.style.setProperty('--x', x); b.style.setProperty('--y', y + (x & 1) / 2); if (sc.terrain) { const t = sc.terrain[y * sc.cols + x]; b.title = sc.terrainNames[t] ?? t; } }
            const shelter = !hex && sc.cover?.find(c => c.x === x && c.y === y);
            b.className = `cell ${wall ? 'wall' : ''} ${site ? 'site' : ''} ${shelter ? `cover cover-${shelter.kind}` : ''} ${site?.kind === 'exit' ? 'exit' : ''}${hex && sc.terrain ? ` t-${TERRAIN_FILL[sc.terrain[y * sc.cols + x]] ? sc.terrain[y * sc.cols + x] : 'unknown'}` : ''}`;
            b.dataset.x = x;
            b.dataset.y = y;
            if (shelter) b.title = `${gw.COVER[shelter.kind].label[0].toUpperCase()}${gw.COVER[shelter.kind].label.slice(1)}: ${gw.COVER[shelter.kind].effect}`;
            if (site) b.title = site.name;
            b.disabled = wall;
            cells.push(b);
        }
    // Hexes are clipped to shape, so rivers, roads and names sit in layers above them. Cells stay first: render() indexes them.
    const extras = [];
    if (hex && sc.strokes) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', `${sc.view.x} ${sc.view.y} ${sc.view.width} ${sc.view.height}`);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.classList.add('strokes');
        for (const s of sc.strokes) { const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); line.setAttribute('points', s.pts.map(p => p.join(',')).join(' ')); line.setAttribute('class', s.kind); svg.append(line); }
        extras.push(svg);
    }
    if (hex) {
        const tag = (p, cls) => { const t = el('span', p.name); t.className = `hex-label ${cls} k-${p.kind ?? ''}`; t.style.setProperty('--x', p.x); t.style.setProperty('--y', p.y + (p.x & 1) / 2); t.addEventListener('click', ev => { ev.stopPropagation(); $('board').querySelector(`.cell[data-x="${p.x}"][data-y="${p.y}"]`)?.click(); }); return t; };
        extras.push(...[...(sc.places ?? []), ...secretsOf(sc)].filter(p => !sc.sites.some(s => s.x === p.x && s.y === p.y)).map(p => tag(p, 'place')), ...sc.sites.map(s => tag(s, 'site')));
    }
    const route = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    route.id = 'route';
    route.append(document.createElementNS('http://www.w3.org/2000/svg', 'polyline'));
    const tip = el('div');
    tip.id = 'routeTip';
    tip.hidden = true;
    board.replaceChildren(...cells, ...extras, route, tip);
    board.classList.toggle('no-grid', localStorage.getItem('graycloak.gw.grid') === 'off');
    selected = null;
    const mm = $('minimap');
    mm.style.aspectRatio = `${sc.cols} / ${sc.rows}`;
    let chart = '';
    if (hex && sc.terrain) { const cv = document.createElement('canvas'); cv.width = sc.cols * 3; cv.height = sc.rows * 6 + 3; const g = cv.getContext('2d'); sc.terrain.forEach((t, i) => { const x = i % sc.cols, y = Math.floor(i / sc.cols); g.fillStyle = TERRAIN_FILL[t] ?? TERRAIN_FILL.unknown; g.fillRect(x * 3, y * 6 + (x & 1) * 3, 3, 6); }); chart = `url("${cv.toDataURL()}")`; }
    mm.style.backgroundImage = sc.image ? `url("${sc.image.src}")` : chart;
    mm.style.backgroundSize = hex && !sc.image ? '100% 100%' : sc.image ? `${100 * sc.image.width / sc.pixelsPerCell / (sc.cols + (hex ? 1 / 3 : 0))}% ${100 * sc.image.height / sc.pixelsPerCell / (hex ? (sc.rows + 0.5) * HEX_H : sc.rows)}%` : '';
    $('minimapName').textContent = sc.name;
    $('minimapScale').textContent = `${describeDistance(sc, 1)} per ${unit(sc)}`;
    $('worldScaleLabel').textContent = sc.scale.label;
    const chain = ancestry(sc);
    const beyond = el('button', 'Continent');
    beyond.type = 'button';
    beyond.disabled = true;
    beyond.title = 'The continent map is not built yet';
    // The trail shows the three nearest levels so it never runs under the minimap.
    $('sceneTrail').replaceChildren(...[...(chain[0].parent ? [] : [beyond]), ...chain.map((node, i) => {
        const here = node.id === sc.id, b = el('button', node.name);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(here));
        b.disabled = here;
        if (!here) { b.title = `Walk to the way out toward ${node.name}`; b.onclick = () => headFor(exitTo(sc, sc.parent)); }
        return b;
    })].slice(-3));
    fitWorld();
}
const mapDot = (sc, cls, x, y) => { const i = el('i'), pct = (n, of) => `${100 * n / of}%`; i.className = cls; Object.assign(i.style, { left: pct(x, sc.cols), top: pct(y, sc.rows), width: pct(1, sc.cols), height: pct(1, sc.rows) }); return i; };
function render() {
    // Talk choices stay while the survivor stands where someone can be talked to (the trading post, a leader, the fire).
    if (!(inTown() || idle() && (atSite()?.npc || atSite()?.villageAction)) || timer || walkingOnline) clearTownChoices();
    if (combat) { combat.render(); return; }
    const sc = scene(), board = $('board');
    if (drawn !== sc.id) drawScene();
    clearLocalTokens();
    for (const old of board.querySelectorAll('.player')) { old.classList.remove('player', 'party','selected-token'); delete old.dataset.actor; if (old.firstChild?.nodeType === 3) old.firstChild.remove(); }
    if (entry) { const cell = board.children[entry.position.y * sc.cols + entry.position.x]; if (cell) { cell.classList.add('player'); cell.dataset.actor='player'; cell.classList.toggle('selected-token',worldSelected); cell.classList.toggle('party', party(entry).length > 0); cell.classList.toggle('fallen', !!c && c.hp <= 0); cell.dataset.initial = (c?.name || 'P')[0].toUpperCase(); cell.prepend('PC'); } }
    $('worldScale').style.width = worldZoom * sc.scale.cells + 'px';
    if(worldUnit&&worldUnit!=='player'&&!localActor(worldUnit))worldUnit=null;
    drawLocalObjects(sc);drawLocalTokens();drawDiscovery(sc);drawFrames();
    $('dayLabel').textContent = entry ? clockOf(entry).text : '';
    const dot = (cls, x, y) => mapDot(sc, cls, x, y);
    const knownCells=sc.exploration?new Set([...(discoveryState(entry,sc).seen??[]),...(sightCells(entry,sc,c)??[])]):null;
    const known=(x,y)=>!knownCells||knownCells.has(`${x},${y}`);
    const north = el('i', 'N ↑'), view = el('i');
    north.className = 'north';
    view.className = 'view';
    $('minimap').replaceChildren(...(sc.image || sc.layout === 'hex' ? [] : [...sc.blocked].filter(k=>!knownCells||knownCells.has(k)).map(k => dot('w', ...k.split(',').map(Number)))), ...sc.sites.filter(p=>known(p.x,p.y)).map(p => dot('s', p.x, p.y)), ...(entry ? [dot('p', entry.position.x, entry.position.y)] : []), ...visibleActors().filter(living).map(a=>dot(a.ally?'p':localDisposition(entry,sc,a)==='hostile'?'e':'s',a.x,a.y)), view, north);
    drawView();
    const s = atSite();
    $('site').textContent = s?.name || (sc.terrain && entry ? sc.terrainNames[sc.terrain[entry.position.y * sc.cols + entry.position.x]] : sc.parent ? sc.name : 'Wilderness');
    for (const action of gw.worldActions({ entry, character: c, site: s, moving: !!timer })) {
        const b = $(action.id);
        b.hidden = !action.visible;
        b.disabled = !action.enabled;
        b.title = action.reason;
        b.textContent = action.id === 'interact' ? ({ exit: s?.to === sc.parent ? 'Leave' : 'Enter', town: 'Talk', encounter: 'Investigate', ruin: 'Search' })[s?.kind] ?? 'Interact' : action.id === 'resume' ? 'Resume' : action.label;
        if (action.id === 'interact') { b.dataset.icon = ({ exit: s?.to === sc.parent ? 'leave' : 'enter', town: 'talk', encounter: 'search', ruin: 'search' })[s?.kind] ?? 'talk'; b.title = action.reason || (s ? action.label : 'Nothing to interact with here'); b.hidden = false; b.disabled = !action.visible || !action.enabled; }
    }
    if (!s && sc.interior && entry) {
        const near = usableNearby(), one = near.length === 1 ? near[0] : null, b = $('interact');
        if (near.length) { b.textContent = one ? nearbyVerb(one) : 'Interact'; b.dataset.icon = one?.kind === 'door' ? 'enter' : one && one.kind !== 'npc' ? 'search' : 'talk'; b.title = one ? `${nearbyVerb(one)}: ${one.name}` : 'Choose what to interact with'; b.disabled = !idle() || !!timer; }
    }
    if (s?.npc && s.kind === 'place' && !s.villageAction) {
        const interact = $('interact');
        interact.textContent = 'Talk'; interact.dataset.icon = 'talk'; interact.title = s.talkLabel ?? 'Talk'; interact.hidden = false; interact.disabled = !idle() || !!timer;
    }
    if (s?.villageAction) {
        const interact = $('interact'), store = s.villageAction === 'store';
        interact.textContent = store ? 'Shop' : 'Talk';
        interact.dataset.icon = store ? 'trade' : 'talk';
        interact.title = interact.textContent;
        interact.disabled = !idle() || !!timer;
    }
    // Artifact interactions belong in inventory, not the exploration toolbar.
    $('experiment').hidden = true;
    $('install').hidden = true;
    const busy = !c || c.hp <= 0 || !!(entry.encounter || entry.pendingEncounter), town = s?.kind === 'town';
    for (const id of ['tradeBtn', 'restBtn']) { $(id).hidden = false; $(id).disabled = busy || !town; $(id).title = town ? '' : 'Only at the trading post'; }
    $('restBtn').textContent = c?.species === 'robot' ? 'Repair' : 'Rest';
    $('stop').hidden = !timer;
    $('sleepBtn').disabled = busy || !!timer;
    $('sleepBtn').title = 'Sleep for two route turns (8 hours). Six route turns make a day and two of them must be rest.';
    { const w = waitChoice(); $('waitBtn').disabled = busy || !!timer; $('waitBtn').textContent = w == null ? 'Wait' : `Wait ${waitLabel(w)}`; $('waitBtn').title = w == null ? 'Let time pass where you stand: choose how long.' : `Wait ${waitLabel(w)}. Right-click to choose another length.`; }
    // Powers that work outside a fight sit after the divider. Total Healing is the first.
    const heal = c?.effects?.totalHealing ? healState() : null;
    $('powerDivider').hidden = !heal;
    $('worldPowers').replaceChildren(...(heal ? [heal.button] : []));
    $('searchLocal').hidden=!sc.exploration;$('searchLocal').disabled=!idle();
    $('senseHints').textContent=entry?senseHints(entry,sc,c,localActors()).join(' '):'';
    showPace(); $('marchBtn').hidden=!!sc.interior;
    $('localInteract').hidden=!entry||!sc.interior;
    $('localInteract').disabled=!idle()||!nearbyInteractions().length;
    $('localInteract').title=$('localInteract').disabled?'Move next to a door, container, remains or nonhostile NPC':'Interact with nearby objects or NPCs';
    $('engageLocal').hidden=!localActor(worldTarget);$('engageLocal').disabled=!idle()||!worldSelected;
    assignFixedSlots(worldArea.querySelectorAll('.world-controls button'));
    $('placeTitle').textContent = $('site').textContent;
    drawTarget();
    sheet.render();
    if(entry&&c&&!$('bagPane').hidden)showBag();
    if (!combat && !opening) flushNews();
}
function load(id) { stop(); clearTownChoices(); resetStamp(); entry = null; c = null; serverOnly = false; worldSelected = true; worldUnit='player';worldTarget=null;worldHovered=null; try {
    entry = selectRecord(id);
    if (entry.wizardDraft) throw Error('Finish this draft from Character Select before playing.');
    c = characterFor(entry);
    // A character kept on the server is opened there (actions.js 'prepare'); played offline, it is opened here.
    // (After the page script has finished loading: the connection is set up at its end.)
    if (linkedHere(id)) { serverOnly = true; opened(); queueMicrotask(() => prepareOnline(id)); return; }
    let r;
    entry = updateEntry(id, e => (r = runAction(e, 'prepare')).entry);
    c = characterFor(entry);
    for (const n of r.news) log(n);
    opened();
}
catch (e) {
    say(e.message + ' — open Character Select to continue.');
} render(); }
function opened() {
    say(entry.encounter ? 'A fight is waiting where you left it. Press Resume (2) to go on; Withdraw (6) in the fight leaves it.' : entry.pendingEncounter ? 'An encounter is in progress. Resume it before exploring.' : c.hp <= 0 ? 'This character is dead. Choose another survivor from Character Select.' : 'Click a place or a square to plan a route, then Go (or press Enter). Step with W A S D or the arrow keys (Q E Z C for diagonals; on hexes Q W E / Z S C). Click a creature to target it; right-click it for more.');
}
// Once the connection is up: signed in as the character's player, the server opens it and play goes on; otherwise it
// waits for a sign-in (play here would not be kept).
async function prepareOnline(id) {
    if (onlineReady) await onlineReady;
    if (entry?.id !== id) return;
    if (!onlineHere()) { render(); say('This character is kept on the server. Sign in on Character Select (as the player it belongs to) to play it.'); post('system', 'Kept on the server: sign in to play.'); return; }
    serverOnly = false;
    const r = await act('prepare', {}, r => { for (const n of r.news ?? []) log(n); }, { quiet: true });
    if (entry?.id !== id) return;
    opened(); render();
    if (r && (entry.encounter || entry.pendingEncounter)) beginCombat();
}
function refresh() { const d = readCampaign(); const placeholder = el('option', 'Select character'); placeholder.value = ''; $('roster').replaceChildren(placeholder, ...Object.values(d.characters).map(e => { const o = el('option', e.record.base.name || 'Unnamed survivor'); o.value = e.id; return o; })); $('roster').value = d.active || ''; if (d.active)
    load(d.active);
else {
    say('Choose or create a survivor from Character Select.');
    render();
} }
$('roster').addEventListener('change', () => load($('roster').value));
$('stop').onclick = () => { stop(); render(); };
// The map: hover shows the route and its cost, a click walks, a click on a site selects it and a double-click goes there.
// Time for a run of steps, counting the slower pace once the party is short of rest.
function routeLength(sc, from, steps) {let total=0;for(const p of steps){total+=sc.layout==='hex'?1:Math.hypot(p.x-from.x,p.y-from.y);from=p;}return total;}
function routeMinutes(sc, steps) { let awake = entry.awake ?? 0, total = 0, at = entry.position; for (const p of steps) { const plan = stepPlan(sc, p, awake, at); total += plan.total; awake = plan.awake; at = p; } return total; }
function routeTo(target) {
    const sc = scene(), steps = wayTo(sc, target);
    if (!steps) return null;
    const minutes = routeMinutes(sc, steps), from = clockTotal(entry), to = from + minutes;
    const arrive = (() => { const d = Math.floor(to / 1440), m = to % 1440, hm = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; return d === Math.floor(from / 1440) ? hm : `Day ${d + 1}, ${hm}`; })();
    // Encounter checks are made once each day and each night of travel: count the periods this route enters.
    const checks = sc.encounters && steps.length ? gw.travelPeriod(to).index - gw.travelPeriod(from).index + (entry.wandering?.period === gw.travelPeriod(from).index ? 0 : 1) : 0;
    return { steps, distance: describeDistance(sc, routeLength(sc, entry.position, steps)), time: minutes ? describeTime(minutes) : '', arrive, checks };
}
function drawRoute(target, name) {
    const board = $('board'), line = board.querySelector('#route polyline'), tip = board.querySelector('#routeTip'), sc = scene();
    if (!line) return;
    const r = target && entry && idle() ? routeTo(target) : null;
    if (!r || !r.steps.length) { line.setAttribute('points', ''); tip.hidden = true; return null; }
    line.setAttribute('points', [entry.position, ...r.steps].map(p => { const q = centre(sc, p); return `${q.x},${q.y}`; }).join(' '));
    const end = centre(sc, target);
    tip.textContent = `${name ? name + ' · ' : ''}${r.distance}${r.time ? ' · ' + r.time : ''}`;
    Object.assign(tip.style, { left: end.x + 'px', top: end.y + 'px' });
    tip.hidden = false;
    return r;
}
function drawTarget() {
    if(combat)return;
    const frame = $('targetFrame'), sc = scene();
    for (const old of $('board').querySelectorAll('.cell.selected:not(.local-actor)')) old.classList.remove('selected');
    if(drawLocalTarget()){drawRoute(null);return;}
    if (!selected || !entry) { frame.hidden = !entry; $('targetTitle').textContent='No destination selected'; $('targetKind').textContent='';$('targetRoute').textContent='Click a place or a hex to plan travel';$('targetNote').textContent='';$('targetNote').hidden=true;$('targetGo').hidden=true;drawRoute(null); return; }
    $('board').children[selected.y * sc.cols + selected.x]?.classList.add('selected');
    const here = selected.x === entry.position.x && selected.y === entry.position.y, r = here ? null : drawRoute(selected, selected.kind === 'ground' ? '' : selected.name);
    $('targetTitle').textContent = selected.name;
    $('targetKind').textContent = selected.kind === 'exit' && selected.to !== sc.parent ? 'Way in' : KIND[selected.kind] ?? selected.kind ?? '';
    $('targetRoute').textContent = here ? 'You are here.' : r ? `${r.distance}${r.time ? ` · ${r.time} · arrive ${r.arrive}` : ''}` : 'No way there from here.';
    const exit = selected.kind === 'exit' && hasScene(selected.to) ? `Leads to ${getScene(selected.to).name}. ` : '';
    $('targetNote').textContent = here ? '' : `${exit}${r?.checks ? `${r.checks} encounter check${r.checks === 1 ? '' : 's'} on the way. ` : ''}`;
    $('targetNote').hidden = !$('targetNote').textContent;
    $('targetGo').hidden = here || !r || !idle();
    frame.hidden = false;
}
// The map is safe to point at and click: hovering does nothing, one click selects a place and shows the way to it,
// and only a second click on the same place (a double-click does both), Enter, or the Go button sets off.
const groundAt = p => { const sc = scene(); return { x: p.x, y: p.y, name: sc.terrain ? sc.terrainNames?.[sc.terrain[p.y * sc.cols + p.x]] ?? 'Open ground' : 'Open ground', kind: 'ground' }; };
const sameSpot = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;
function goToSelected() { if (!selected || !idle() || sameSpot(selected, entry.position)) return false; const to = { x: selected.x, y: selected.y }; walkTo(to); return true; }
function selectWorld(on) {selectLocal(on?'player':null);}
$('board').addEventListener('click', e => {
    const p=cellOf(e);if(!p||combat||!entry)return;document.activeElement?.blur?.();
    if(p.el.dataset.actor==='player'){const now=Date.now();selectWorld(true);if(now-lastWorldClick<450){lastWorldClick=0;sheet.show('sheet');}else lastWorldClick=now;return;}
    lastWorldClick=0;
    if(p.el.dataset.actor&&p.el.dataset.actor!=='player'){const id=p.el.dataset.actor,now=Date.now(),twice=lastLocalClick?.id===id&&now-lastLocalClick.time<450;lastLocalClick=twice?null:{id,time:now};stop();if(localActor(id)&&!localActor(id).ally){selectWorld(true);targetLocal(id);}else selectLocal(id);if(twice)inspectCombatUnit(id);return;}
    lastLocalClick=null;
    // A place, or any hex or square, becomes the destination; choosing one keeps the survivor selected (the keys go on working).
    const site=thing(p)??(knownExplorationCells(entry,scene(),c)?.has?.(`${p.x},${p.y}`)===false?null:groundAt(p));
    if(site&&idle()){worldTarget=null;$('engageLocal').hidden=true;selectWorld(true);if(sameSpot(selected,p)){goToSelected();return;}selected=site;drawTarget();return;}
    selectWorld(false);selected=null;drawTarget();
});
$('engageLocal').onclick=()=>engageLocal(worldTarget);
$('localInteract').onclick=showLocalInteractions;$('searchLocal').onclick=doSearch;
$('targetGo').onclick = () => { document.activeElement?.blur?.(); goToSelected(); };
const clockTotal = e => (e.days ?? 0) * 1440 + (e.minutes ?? 360);
const hhmm = total => { const m = ((total % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
function headFor(site) { if (site && !opening && !combat && c && c.hp > 0 && !(entry.encounter || entry.pendingEncounter)) walkTo({ x: site.x, y: site.y }); }
// Every move is a run of single steps: a movement key takes one, a click queues the steps of the shortest way.
// Returns true when the step was interrupted by an encounter.
// Time to walk into a cell. On route maps it is the terrain's rate (1 km a turn in mountains or swamp to 8 km in the open).
// The party camps when four route turns have passed without rest, unless it is on a forced march; then it keeps going,
// at half rate once exhausted.
const forcedMarch = () => localStorage.getItem('graycloak.gw.forced') === 'on';
// Travelling (5 km an hour in the open) is the normal pace; searching is the printed careful rate, 2.5 times slower.
const pace = () => localStorage.getItem('graycloak.gw.pace') === 'search' ? 'search' : 'travel';
// Walking minutes and the march plan for a step (travel-rules.js, which the server runs too).
const travelOptions = () => ({ pace: pace(), forced: forcedMarch() });
function walkMinutes(sc, from, p, halved = false) { return travel.walkMinutes(entry, sc, from, p, { pace: pace(), halved }); }
function stepPlan(sc, p, awake = entry.awake ?? 0, from = entry.position) { return travel.stepPlan(entry, sc, p, travelOptions(), awake, from); }
// Clicking walks the way that takes least time, which on the region means keeping to roads and easier ground.
const wayTo = (sc, target) => {
    const known=knownExplorationCells(entry,sc,c), cost=sc.route?(a,b)=>walkMinutes(sc,a,b):sc.layout==='hex'?null:(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    if(!known)return explorationPath(sc,activeSceneActors(entry,sc),entry.position,target,cost);
    // Route previews cannot traverse unseen corridors. One adjacent unknown square may be attempted.
    if(Math.max(Math.abs(target.x-entry.position.x),Math.abs(target.y-entry.position.y))<=1)return explorationPath(sc,activeSceneActors(entry,sc),entry.position,target,cost);
    const blocked=new Set(sc.blocked);for(let y=0;y<sc.rows;y++)for(let x=0;x<sc.cols;x++)if(!known.has(`${x},${y}`))blocked.add(`${x},${y}`);
    return explorationPath({...sc,blocked},visibleActors().filter(a=>!a.ally),entry.position,target,cost);
};
// What a travel result says happened (travel-rules.js): its lines go to the log, and a fight opens or the walk stops.
function travelled(r) {
    for (const line of r.logs ?? []) log(line.text, line.at ?? null);
    c = characterFor(entry);
    if ((r.logs ?? []).some(l => /you find/.test(l.text))) drawn = null;
    if (r.stop === 'encounter') { stop(); render(); beginCombat(); return true; }
    if (r.stop) { stop(); render(); if (r.say) say(r.say); return true; }
    return false;
}
function takeStep(p) {
    const sc = scene();
    if (!sc.interior) {
        // Open maps: travel-rules.js, as the server walks them for a character kept online.
        const r = travel.travelStep(entry, sc, p, travelOptions());
        if (r.stop !== 'blocked') entry = updateEntry(entry.id, () => r.entry);
        return travelled(r);
    }
    // Inside a facility: searching, sneaking and the creatures that live there (actions.js 'localStep').
    let r;
    try { entry = updateEntry(entry.id, e => (r = runAction(e, 'localStep', { x: p.x, y: p.y, pace: pace() })).entry); }
    catch (err) {
        // A creature has stepped into the way since the route was planned: plan again from here (v0.6.71).
        if (/blocked by an actor/.test(err.message)) { const again = wayTo(sc, path?.length ? path[path.length - 1] : p); if (again?.length) { path = again; return false; } }
        stop(); render(); say(/blocked by an actor/.test(err.message) ? 'Something is in the way.' : err.message); return true;
    }
    return inside(r);
}
// What a step inside a facility says happened: its lines, and a fight or a reason to stop.
function inside(r) {
    c = characterFor(entry);
    for (const msg of r.news ?? []) log(msg);
    if (r.stop === 'encounter') { stop(); render(); beginCombat(); return true; }
    if (r.stop) { stop(); render(); if (r.say) say(r.say); return true; }
    return false;
}
// Online, inside a facility: each square is a step the server takes (it is where the creatures notice the party).
async function walkInside(route) {
    stop(); walkingOnline = true; render();
    let stopped = false;
    try {
        for (const p of route) {
            const r = await online.sync.act(entry.id, 'localStep', { x: p.x, y: p.y, pace: pace() });
            entry = readCampaign().characters[entry.id] ?? entry; c = characterFor(entry);
            if (!r.ok) { say(r.error); stopped = true; break; }
            walkingOnline = false;
            if (inside(r)) { stopped = true; break; }
            walkingOnline = true; render();
        }
    } catch (err) { say(err.message); stopped = true; }
    walkingOnline = false;
    if (!stopped) { selected = null; render(); arrived(); } else render();
}
// Searching finds what travelling walks past: a lair, vault or other unmarked feature in the hex entered.
const secretsOf = sc => (sc.secrets ?? []).filter(x => (entry?.found ?? []).includes(x.id));
// The day's rest: two route turns of sleep (travel-rules.js camp). Returns true when something interrupted it.
function sleep(forced = false) {
    const r = travel.camp(entry, scene(), travelOptions(), Math.random, { forced });
    if (r.stop === 'blocked') { say(r.say); return true; }
    entry = updateEntry(entry.id, () => r.entry);
    if (travelled({ ...r, stop: r.stop === 'collapse' ? null : r.stop })) return true;
    render();
    return false;
}
const arrived = () => { const s = atSite(), act = $('interact'); say(s ? `Arrived at ${s.name}. ${clockOf(entry).text}.${(s.kind !== 'place' || s.villageAction || s.npc) && !act.disabled ? ` Use ${act.textContent} on the action bar (key 1) to ${s.kind === 'encounter' ? 'look around' : s.kind === 'ruin' ? 'search the ruin' : s.kind === 'exit' ? `${act.textContent.toLowerCase()} here` : s.villageAction === 'store' ? 'buy travel supplies' : 'talk'}.` : ''}` : `${clockOf(entry).text}.`); };
// Online, on the open maps, the server walks the route with its own dice (travel-rules.js) and the token then follows
// the steps it took; the walk is the server's, so it cannot be stopped partway once sent.
async function walkOnline(route) {
    stop(); walkingOnline = true; render();
    let r;
    try { r = await online.sync.travel(entry.id, route, travelOptions()); }
    catch (err) { walkingOnline = false; render(); say(err.message); return; }
    const after = readCampaign().characters[entry.id] ?? entry;
    if (!r.ok) { walkingOnline = false; entry = after; c = characterFor(entry); render(); say(r.error); if (r.code === 'stale') post('system', r.error); return; }
    await new Promise(done => { let i = 0; const shown = setInterval(() => { if (i < r.walked.length - 1) { entry = { ...after, position: r.walked[i++] }; render(); return; } clearInterval(shown); done(); }, 120); });
    walkingOnline = false; entry = after; c = characterFor(entry);
    if (travelled(r)) return;
    selected = null; render(); arrived();
}
async function campOnline() {
    stop(); walkingOnline = true; render();
    let r;
    try { r = await online.sync.camp(entry.id, travelOptions()); }
    catch (err) { r = { ok: false, error: err.message }; }
    walkingOnline = false;
    entry = readCampaign().characters[entry.id] ?? entry; c = characterFor(entry);
    if (!r.ok) { render(); say(r.error); return; }
    if (!travelled({ ...r, stop: r.stop === 'collapse' ? null : r.stop })) { render(); say(`Rested. ${clockOf(entry).text}.`); }
}
const travelOnline = () => onlineHere() && !scene().interior;
function walkTo(target) { stop(); const sc = scene(); path = wayTo(sc, target); if (!path) {
    say('You cannot get there from here.');
    return;
} if (!path.length)
    return; { const total = routeMinutes(sc, path); say(`Walking ${describeDistance(sc, routeLength(sc,entry.position,path))}${total ? `, about ${describeTime(total)}` : ''}.${onlineHere() ? '' : ' Press a movement key, Escape or Stop to change course.'}`); }
    if (travelOnline()) { const route = path; path = []; walkOnline(route); return; }
    if (onlineHere()) { const route = path; path = []; walkInside(route); return; } timer = setInterval(() => { try {
    const p = path.shift();
    if (p && takeStep(p)) return;
    render();
    if (!path.length) {
        stop();
        selected = null;
        render();
        arrived();
    }
}
catch (err) {
    stop();
    say(err.message);
} }, 180); render(); }
// Keyboard and token dragging both request legal travel; each actual step still processes time and encounters.
function keyStep(key) {
    if(!isMovementKey(key,scene().layout))return false;
    // The movement keys always move the survivor (unless another unit is selected): nothing has to be selected first.
    if(!idle()||worldUnit&&worldUnit!=='player')return true;
    if(!worldSelected)selectWorld(true);
    const sc=scene(),from=entry.position,to=gridStep(sc.layout,from,key);
    if(!to)return false;
    stop();selected=null;hovered=null;
    const route=wayTo(sc,to);
    if(!route||route.length!==1){const who=sc.interior?visibleActors().find(a=>a.x===to.x&&a.y===to.y):null;render();say(who?`${who.name} is in the way.`:'You cannot go that way.');return true;}
    if(travelOnline()){walkOnline([to]);return true;}
    if(onlineHere()){walkInside([to]);return true;}
    try{if(takeStep(to))return true;render();arrived();}catch(err){say(err.message);}
    return true;
}
$('interact').onclick = () => { stop(); const s = atSite(); if (idle() && !s && baseScene().interior) { interactNearby(); return; } if (!idle() || !s)
    return;
    if (s.kind === 'exit' && !hasScene(s.to)) { say(`The country beyond is not available: ${worldError?.message ?? 'the campaign map did not load'}. It is read from the gcc folder beside gamma-world.`); return; }
    if (s.kind === 'town') { talkMara(); render(); return; }
    if (s.villageAction) { visitApeVillageSite(s.villageAction); return; }
    if (s.npc && s.kind === 'place') { talkTo(s.npc); return; }
    // The place itself (actions.js 'interact'): a way to another map, the clearing, the ruin.
    act('interact', {}, r => {
        for (const n of r.news ?? []) log(n);
        if (r.say) say(r.say);
        if (r.kind === 'exit') {
            const to = getScene(r.to);
            worldUnit='player';worldSelected=true;worldTarget=null;
            render();
            if (to.id === 'ape-village') {
                say('Ape Village. The lookout is just down the trail from the gate.');
                return;
            }
            say(to.route ? `You are now on the ${to.name} map. One ${unit(to)} is ${describeDistance(to, 1)}: ${pace() === 'travel' ? 'travelling' : 'searching'}, about ${describeTime(gw.travelMinutes(to.cellMeters / 1000, gw.routeRate('clear', pace())))} in the open, ${describeTime(gw.travelMinutes(to.cellMeters / 1000, gw.routeRate('forest', pace())))} in forest or hills, ${describeTime(gw.travelMinutes(to.cellMeters / 1000, gw.routeRate('mountains', pace())))} in mountains or swamp.` : `You are now on the ${to.name} map. One ${unit(to)} is ${describeDistance(to, 1)}${to.minutesPerCell ? ` and takes about ${describeTime(to.minutesPerCell)} to cross` : ''}.`);
        }
        else if (r.kind === 'encounter') beginCombat();
    });
};
$('resume').onclick = () => { stop(); beginCombat(); };
$('experiment').onclick = () => experimentOn(device()?.uid);
function experimentOn(uid) {
    const item = findItem(entry, uid);
    if (!c || c.hp <= 0 || (entry.encounter || entry.pendingEncounter) || !item?.artifact || item.artifact.identified) return;
    act('experiment', { uid }, r => { for (const n of r.news ?? []) log(n); });
}
$('install').onclick = () => installOn(identifiedDevice()?.uid);
function installOn(uid) {
    const item = findItem(entry, uid);
    if (!c || c.hp <= 0 || (entry.encounter || entry.pendingEncounter) || !countOf(entry, 'hydrogen-cell') || !item?.artifact?.identified) return;
    act('install', { uid }, r => { for (const n of r.news ?? []) log(n); });
}
$('chatTab').onclick = () => showTab('chat');

$('bagTab').onclick = () => showTab('bag');
$('partyTab').onclick = () => { showTab('party'); refreshParty(); };
$('chatForm').onsubmit = e => { e.preventDefault(); const msg = $('chatText').value.trim(); if (msg) {
    const line = `${c?.name || 'You'}: ${msg}`;
    const data = JSON.parse(localStorage.getItem('graycloak.gw.chat.local') || '[]');
    data.push(line);
    localStorage.setItem('graycloak.gw.chat.local', JSON.stringify(data.slice(-100)));
    post('me', msg, c?.name || 'You');
} $('chatText').value = ''; };
try {
    // The character's own feed comes back from this browser (v0.6.71); without one, the old local chat lines.
    // (After refresh(), which loads the active character.)
    refresh();
    const kept = entry ? restoreFeed(entry.id) : 0;
    for (const n of [...$('messages').querySelectorAll('.msg.system')]) if (/^Welcome (back|to Eden Valley)|has fallen\. Choose another survivor/.test(n.querySelector('.text')?.textContent ?? '')) n.remove();
    if (!kept) for (const line of JSON.parse(localStorage.getItem('graycloak.gw.chat.local') || '[]')) {
        const at = line.indexOf(': ');
        if (at > 0) post('me', line.slice(at + 2), line.slice(0, at)); else post('me', line);
    }
    // A survivor who has never moved is new: point them at Whisker.
    // A fallen survivor is told so, and pointed back to Character Select (v0.6.71).
    if (c && c.hp <= 0) { post('system', `${c.name || 'This survivor'} has fallen. Choose another survivor, or make a new one, at Character Select.`); }
    else if (c) post('system', entry.steps || kept ? `Welcome back, ${c.name || 'survivor'}. Day ${(entry.days ?? 0) + 1}, ${homeScene()?.name ?? 'Eden Valley'}.` : `Welcome to Eden Valley, ${c.name || 'survivor'}. Whisker, the Rats' quartermaster, keeps the trading post here: press Talk (1) to ask him where to begin. The tribal leaders have work too: see your Journal (J).`);
    if (!serverOnly && c && (entry?.encounter || entry?.pendingEncounter)) queueMicrotask(()=>beginCombat());
}
catch (e) {
    say(e.message);
}
// Combat is a scene: the fight is drawn on the same board, under the same frames, minimap and action bar.
function combatChrome(on) {
    worldArea.querySelector('.world-controls').hidden = on;
    $('combatBar').hidden = !on;
    document.body.classList.toggle('in-combat', on);
    if (on) $('targetFrame').hidden = true;
}
function combatChanged(state) {
    if (!combat) return;
    entry = readCampaign().characters[entry.id] ?? entry;
    drawFrames();
    const sc = combat.scene, north = el('i', 'N ↑'), view = el('i');
    north.className = 'north';
    view.className = 'view';
    $('minimap').replaceChildren(...[...sc.blocked].map(k => mapDot(sc, 'w', ...k.split(',').map(Number))), ...state.actors.filter(a => a.hp > 0 && !a.fled).map(a => mapDot(sc, a.id === 'player' ? 'p' : a.side === 'right' ? 'e' : 'a', a.x, a.y)), view, north);
    drawView();
    $('site').textContent = 'Combat';
    $('dayLabel').textContent = state.status === 'active' ? `Round ${state.round}` : 'Fight over';
    $('placeTitle').textContent = `Combat · ${homeScene().name}`;
    $('worldScale').style.width = worldZoom * sc.scale.cells + 'px';
    sheet.render();
}
// The ground for a new fight: the survivor's own map when it is drawn at 3 m squares, otherwise a field made for the terrain underfoot.
// (fight-rules.js: the server makes it the same way for a character kept online.)
function combatField() { return fightField(entry); }
function enterCombat() {
    const sc = combat.scene, home = homeScene(), same = sc.home === home.id, mm = $('minimap');
    selected = null;
    hovered = null;
    worldTarget=null;worldUnit=null;
    drawn = null;
    combatChrome(true);
    mm.style.aspectRatio = `${sc.cols} / ${sc.rows}`;
    mm.style.backgroundImage = '';
    $('minimapName').textContent = same ? home.name : sc.name;
    $('minimapScale').textContent = '3 m per square';
    $('worldScaleLabel').textContent = sc.scale.label;
    // A fight on the survivor's own map is not a new place: the trail keeps the map's name and the view stays where it was.
    $('sceneTrail').replaceChildren(...[...ancestry(home).map(n => n.name), ...(same ? [] : [sc.name])].map((name, i, all) => {
        const here = i === all.length - 1, b = el('button', here && same ? `${name} · fight` : name);
        b.type = 'button';
        b.disabled = true;
        b.setAttribute('aria-pressed', String(here));
        if (!here) b.title = 'Finish or leave the fight first';
        return b;
    }).slice(-3));
    combatChanged(combat.getState());
    if (same) zoomWorld(worldZoom);
    else fitWorld();
    combat.centerActive();
}
function endCombat(last) {
    const id = entry.id, vp = $('viewport'), keep = last?.field?.sceneId && last.field.sceneId === homeScene().id ? { zoom: worldZoom, left: vp.scrollLeft, top: vp.scrollTop } : null;
    if (last?.status === 'active') printedByCharacter.set(id, last.log.length);
    else printedByCharacter.delete(id);
    combat?.dispose();
    combat = null;
    combatChrome(false);
    closeWindow();
    drawn = null;
    load(id);
    if (keep) { zoomWorld(keep.zoom); vp.scrollLeft = keep.left; vp.scrollTop = keep.top; drawView(); }
    showTab('chat');
    if (last?.status !== 'active') log('Returned to exploration.');
}
async function beginCombat() {
    if (serverOnly || opening || combat || !entry || !c || c.hp <= 0 && !entry.encounter)
        return;
    stop();
    opening = true;
    const id = entry.id;
    try {
        // A character kept on the server has its fight begun there: the server places the foes and rolls surprise and
        // initiative (v0.6.59). The fight then opens as a fight in progress.
        if (onlineReady) await onlineReady;
        if (onlineHere() && entry.pendingEncounter && !entry.encounter) {
            const r = await online.sync.fightBegin(id);
            entry = readCampaign().characters[id] ?? entry;
            if (!r.ok && !entry.encounter) throw Error(`The fight could not begin on the server: ${r.error}`);
            // Over the moment it began (they left, or wanted no fight): the server keeps no fight, so none is opened
            // here. Opening one anyway made a fight of this browser's own that the server then refused (found by
            // the two-player test, 16 Dec 2026).
            if (r.ok && !entry.encounter) {
                const said = { victory: 'They are beaten before a blow is struck.', peaceful: 'They want no fight, and go their way.', withdrawn: 'You back away.', defeat: 'You are overcome.', subdued: 'You are subdued.' }[r.state?.status ?? r.status] ?? 'The encounter is over.';
                for (const line of (r.state?.log ?? []).slice(-4)) log(line);
                c = characterFor(entry); drawn = null; render();
                say(said); post('system', said);
                return;
            }
        }
        closeWindow();
        showTab('chat');
        combat = mountCombat({ activationMode:'assisted', initialTarget:worldTarget, field: combatField, openStats: () => localStorage.getItem('graycloak.gw.creatureStats') === 'open', characterId: id, initialPrinted: entry.encounter ? printedByCharacter.get(id) ?? 0 : 0, onChange: combatChanged, onExit: endCombat, onInspect: inspectCombatUnit,
            // A character kept on the server fights there: the server rolls the dice (v0.6.56).
            remote: () => onlineHere() ? online.sync : null });
        enterCombat();
    }
    catch (e) {
        combat?.dispose();
        combat = null;
        combatChrome(false);
        drawn = null;
        render();
        say(e.message);
    }
    finally {
        opening = false;
    }
}
let activeUtility = null;
function dialog(title, body) { stop(); if (!combat && !opening)
    render();
    $('utilityTitle').textContent = title; $('utilityBody').replaceChildren(...body); $('utilityPanel').hidden = false; }
$('closeDialog').onclick = () => $('gameDialog').close();
function closeWindow() { $('utilityPanel').hidden = true; activeUtility = null; }
$('closeUtility').onclick = closeWindow;
function utility(fn) { return () => { if (activeUtility === fn && !$('utilityPanel').hidden) { closeWindow(); return; } activeUtility = fn; fn(); }; }
$('mapExpand').onclick = () => { const expanded = document.body.classList.toggle('expanded-map'); $('mapExpand').textContent = expanded ? 'Show panel' : 'Hide panel'; fitWorld(); };
function current() { if (!entry)
    throw Error('Select a saved character'); entry = readCampaign().characters[entry.id]; c = characterFor(entry); return c; }
function row(text, buttons = []) { const r = el('div'); r.className = 'item-row'; r.append(el('span', text)); for (const [label, fn, disabled] of buttons) {
    const b = el('button', label);
    b.disabled = !!disabled;
    b.onclick = fn;
    r.append(b);
} return r; }
function run(fn, next) { try {
    stop();
    entry = updateEntry(entry.id, fn);
    c = characterFor(entry);
    render();
    next();
}
catch (e) {
    say(e.message);
    post('system', e.message);
} }
// What can be done with an Ancient device, for the Bag tab and the Gear tab of the character sheet.
function artifactActions(item, ch, locked, after = () => {}) {
    const a = item.artifact, notes = [], buttons = [];
    if (!a.identified) {
        const stuck = !gw.canIdentify(a, { IN: ch.attributes.IN, mutations: ch.mutations, scientificGenius: ch.effects.scientificGenius });
        if (stuck) notes.push(a.node === 'S' ? 'This device is beyond this survivor’s understanding. Ask Whisker in Eden Valley to lead the research.' : 'This line of experiment is a dead end. Restart identification, or ask Whisker in Eden Valley to lead the research.');
        buttons.push(['Experiment', () => { experimentOn(item.uid); after(); }, locked || stuck], ['Restart identification', () => act('restartIdentification', { uid: item.uid }, after), locked]);
        if (atSite()?.kind === 'town')
            buttons.push(['Ask Whisker to lead research', () => act('maraResearch', { uid: item.uid }, after), locked]);
    }
    if (a.identified && a.definition.name === 'Laser pistol')
        notes.push(a.charges > 0 && a.functioning !== false
            ? `Fire it in a fight from its own action slot, "Laser pistol", beside Withdraw (default key 7). Select a target first. ${a.charges} shots remain.`
            : 'It cannot fire. It needs a charged hydrogen cell. Use Install cell.');
    if (a.identified && entry.inventory.some(i => i.id === 'hydrogen-cell'))
        buttons.push(['Install cell', () => { installOn(item.uid); after(); }, locked]);
    return { notes, buttons };
}
const qtyName = item => gw.itemQty(item) > 1 ? `${item.name} × ${gw.itemQty(item)}` : item.name;
const kgOf = item => { const w = gw.itemWeight(item); return w == null ? 'Unknown kg' : `${Math.round(w * gw.itemQty(item) * 1000) / 1000} kg`; };
function showBag() { try {
    const ch = current(), o = owned(entry), locked = !!(entry.encounter || entry.pendingEncounter) || ch.hp <= 0;
    const load=ch.encumbrance; const body = [el('p', `${purse(entry)} domars · ${load.kg} kg · ${load.label}${load.unknown.length?' · Unknown weights: '+load.unknown.join(', '):''}`), el('h3', 'Owned equipment')];
    for (const kind of ['weapon', 'armor'])
        for (const id of o[kind]) {
            const name = (kind === 'weapon' ? gw.getWeapon(id) : gw.getArmor(id)).name;
            const equipped = entry.record.equipment[kind + 'Id'] === id;
            body.push(row(name + ` · ${(kind==='weapon'?gw.WEAPON_KG:gw.ARMOR_KG)[id]??'Unknown'} kg` + (equipped ? ' · Equipped' : ''), [['Equip', () => act('equip', { kind, id }, showBag), locked || equipped]]));
        }
    body.push(el('h3', 'Recovered items'));
    for (const [index,item] of entry.inventory.entries()) {
        const a = item.artifact, buttons = [];
        buttons.push(['Drop',()=>act('dropFromBag',{index},showBag),locked]);
        for(const m of party(entry)) buttons.push([`Give to ${m.name}`,()=>act('give',{member:m.id,index},showBag),locked]);
        if (a) { const info = artifactActions(item, ch, locked, showBag); for (const n of info.notes) body.push(el('p', n)); buttons.push(['Examine', () => sheet.show('gear', `artifact:${item.uid}`)], ...info.buttons); }
        body.push(row(a?.identified ? `${a.definition.name} · ${a.charges} shots${a.conditionKnown && a.functioning === false ? ' · Nonfunctional' : ''}` : `${qtyName(item)} · ${kgOf(item)}`, buttons));
    }
    if (!entry.inventory.length)
        body.push(el('p', 'No recovered items.'));
    for(const m of party(entry)){body.push(el('h3',`${m.name} · ${gw.withLoad(m.character,m.owned,m.inventory).encumbrance.kg} kg`));for(const [index,item] of (m.inventory??[]).entries())body.push(row(`${qtyName(item)} · ${kgOf(item)}`,[['Take back',()=>act('takeBack',{member:m.id,index},showBag),locked]]));}
    body.push(el('h3','Dropped cargo here'));
    for(const cargo of groundCargo(entry))body.push(row(`${qtyName(cargo.item)} · ${kgOf(cargo.item)}`,[['Recover',()=>act('recover',{cargo:cargo.id},showBag),locked]]));
    if(!groundCargo(entry).length)body.push(el('p','No dropped cargo at this location.'));
    $('bagPane').replaceChildren(...body);
}
catch (e) {
    say(e.message);
} }
const MARA = 'Whisker';
function inTown() { return atSite()?.kind === 'town' && c && c.hp > 0 && !(entry.encounter || entry.pendingEncounter); }
function maraTopics() {
    if (!inTown() || timer || walkingOnline) return;
    choices([
        ...questTopics('whisker', maraTopics),
        ['Ask about the forest', () => ask('What is out in the forest?', 'Badders have been seen at Forest clearing, on the regional map beyond the Valley gate. Keep your weapon ready, but talk first if they allow it.')],
        ['Ask about the ruins', () => discussAnnex(false)],
        ['Report the Ancient salvage', () => discussAnnex(true), !quest(entry, 'outpostSearched') || quest(entry, 'maraAnnexReported')],
        ['Trade', () => { if (leftTown()) return; showTrade(); }],
        ['Look for companions', () => seek()],
        ['Rest one day', () => restAt(false), c?.species === 'robot'],
        ['Rest until healed', () => confirmRest(), c?.species === 'robot'],
        ['Repair', () => restAt(false), c?.species !== 'robot'],
    ]);
}
// Resting until healed can pass many days on the survivor's own clock: say how many first (v0.6.71). The count is the
// one settlement.js rest() uses.
function confirmRest() {
    if (leftTown()) return;
    const daily = (c.effects.photosynthesis ? 4 : 1) + (c.effects.regenerationPerDay ?? 0), worst = (entry.party ?? []).reduce((n, m) => Math.max(n, m.damage ?? 0), 0);
    const days = Math.max(Math.ceil((c.maxHp - c.hp) / daily), worst);
    if (days <= 1) { restAt(true); return; }
    const wages = (entry.party ?? []).some(m => m.wage) ? ' Hirelings are paid for every day.' : '';
    post('system', `Resting until healed takes ${days} days, to Day ${(entry.days ?? 0) + days + 1}.${wages}`);
    choices([[`Rest ${days} days`, () => restAt(true)], ['Rest one day instead', () => restAt(false)], ['Cancel', () => maraTopics()]]);
}
function clearTownChoices() { $('messages').querySelector('.choices')?.remove(); }
function leftTown() {
    if (inTown() && !timer && !walkingOnline) return false;
    clearTownChoices();
    return true;
}
const annexLead = 'Look for Complex entrance on the Eden Valley map. Enter the Ancient annex and search the Ancient equipment cache beyond the central hall. Bring back word of what you find. Your Journal can plot the route.';
function discussAnnex(report) {
    if (leftTown()) return;
    act('maraExpedition', { report }, result => {
        post('me', report ? 'I found Ancient salvage in the annex.' : 'Anything worth salvaging in the ruins?', c.name || 'You');
        post('npc', report ? result.reply : annexLead, MARA);
        maraTopics();
    });
}
function ask(question, answer) { if (leftTown()) return; post('me', question, c.name || 'You'); post('npc', answer, MARA); maraTopics(); }
// Followers and hirelings. The CHARISMA rules give the limit, the reaction roll and the adjustments; the rest is the automated referee.
function leaderLine() { const l = gw.leadership(c, 'animal'); return `With the valley's mutated animals your Charisma ${c.attributes.CH} allows ${l.followers} follower${l.followers === 1 ? '' : 's'} (you have ${followers(entry).length}), reaction ${l.reaction >= 0 ? '+' : ''}${l.reaction}, morale ${l.morale >= 0 ? '+' : ''}${l.morale}. Hirelings are not limited.`; }
function showParty() {
    const pane = $('partyPane'), list = entry ? party(entry) : [];
    if (!entry || !c) { pane.replaceChildren(el('p', 'No survivor selected.')); return; }
    const rows = list.map(m => { const ch = gw.withLoad(m.character,m.owned,m.inventory), hp = ch.maxHp - (m.damage ?? 0), row = document.createElement('div'); row.className = 'party-member';
        const out = el('button', 'Dismiss'); out.onclick = () => act('dismiss', { member: m.id }, () => { log(`${describe(m)} leaves the party.`); showParty(); });
        row.append(el('strong', m.name), el('span', `${m.stock || m.species} · ${m.role}${m.wage ? ` · ${m.wage} domars a week` : ''}`), el('span', `HP ${hp}/${ch.maxHp} · AC ${ch.armorClass} · ${gw.getWeapon(ch.equipment.weaponId).name} · ${ch.encumbrance.kg} kg · ${ch.encumbrance.label}`), el('small', ch.mutations.length ? `Mutations: ${ch.mutations.map(id => [...gw.PHYSICAL, ...gw.MENTAL].find(x => x.id === id)?.name ?? id).join(', ')} (not used in fights yet)` : 'No mutations'), out); return row; });
    pane.replaceChildren(...playersSection(), el('h3', 'Companions'), el('p', leaderLine()), ...(rows.length ? rows : [el('p', 'You travel alone. Ask at the trading post for companions.')]));
}
// ── Parties of player characters (v0.6.63): the Players part of the Party tab, kept fresh from the server. ──
let partyInfo = null, partyBusy = false;
function playersSection() {
    if (!onlineHere()) return linkedHere(entry.id) ? [] : [el('h3', 'Players'), el('p', 'Put this character on the server (Character Select, Online) to travel and fight with other players.')];
    const out = [el('h3', 'Players')], info = partyInfo, button = (label, fn, disabled = false) => { const b = el('button', label); b.type = 'button'; b.disabled = disabled || partyBusy || !!(entry.encounter || entry.pendingEncounter); b.onclick = fn; return b; };
    if (!info) { out.push(el('p', 'Asking the server…')); return out; }
    const line = (m, ...buttons) => { const r = document.createElement('div'); r.className = 'party-member'; r.append(el('strong', m.name), el('span', `${m.species ?? ''}${m.hp != null ? ` · HP ${m.hp}/${m.maxHp}` : ''}`), ...buttons); return r; };
    if (info.members.length) {
        out.push(el('p', 'Your party travels together, on one clock: whoever moves, everyone goes.'), ...info.members.map(m => line(m)));
        out.push(button('Leave the party', () => partyDo({ do: 'leave' }, 'You left the party.')));
    } else out.push(el('p', 'You are not in a party.'));
    if (info.invites.length) { out.push(el('h4', 'Invitations')); for (const i of info.invites) { const r = document.createElement('div'); r.className = 'party-member'; r.append(el('strong', i.name), button('Accept', () => partyDo({ do: 'accept', from: i.from }, `You joined ${i.name}'s party.`)), button('Decline', () => partyDo({ do: 'decline', from: i.from }, `You declined ${i.name}.`))); out.push(r); } }
    out.push(el('h4', 'Here with you'));
    out.push(...(info.nearby.length ? info.nearby.map(m => line(m, button('Invite', () => partyDo({ do: 'invite', target: m.id }, `Invited ${m.name}.`), !!m.partyId))) : [el('p', 'No other player characters are here.')]));
    return out;
}
async function partyDo(args, said) {
    if (!onlineHere() || partyBusy) return;
    partyBusy = true; showParty();
    try {
        const r = await online.sync.party(entry.id, args);
        if (!r.ok) { say(r.error); post('system', r.error); }
        else { post('system', said); if (args.do === 'accept' || args.do === 'leave') { await online.sync.pull(entry.id, online.user.uid); load(entry.id); } }
    } catch (err) { say(err.message); }
    partyBusy = false;
    await refreshParty();
}
// Every 10 seconds (and when the Party tab opens): who is here, the party, invitations; and whether another member
// has moved the party or begun a fight (then this character's copy is taken again).
async function refreshParty() {
    if (!onlineHere() || serverOnly || combat || opening || walkingOnline || acting) return;
    const id = entry.id;
    try {
        const info = await online.sync.party(id, { do: 'info' });
        if (!info.ok || entry?.id !== id) return;
        const wasIn = !!partyInfo?.partyId, invites = partyInfo?.invites?.length ?? 0;
        partyInfo = info;
        if (online.sync.behind(id, info) && !combat && !opening && !walkingOnline && !acting) {
            await online.sync.pull(id, online.user.uid);
            if (entry?.id !== id) return;
            log(info.partyId ? 'Your party moved on: you are with them.' : 'Your character was changed on the server: it has been brought up to date.');
            load(id);
        }
        if (info.invites.length > invites) post('system', `${info.invites.at(-1).name} invites you to join their party (Party tab).`);
        if (wasIn && !info.partyId) post('system', 'Your party has broken up.');
        if (!$('partyPane').hidden) showParty();
    } catch { /* the next check will try again */ }
}
setInterval(refreshParty, 10000);
function dayTick(before) {
    const days = (entry.days ?? 0) - before;
    if (days <= 0 || !party(entry).some(m => m.role === 'hireling')) return;
    const paid = payWages(entry, days);
    entry = updateEntry(entry.id, e => ({ ...e, domars: paid.entry.domars, party: paid.entry.party }));
    for (const line of paid.news) log(line);
}
function seek() {
    if (leftTown()) return;
    // Someone found earlier today is still there after a reload or a walk (v0.6.71): pick the talk up again.
    const r0 = entry.recruit;
    if (r0?.candidate && r0.day === (entry.days ?? 0) && ['open', 'uncertain', 'follower', 'hireling'].includes(r0.state)) {
        post('system', `${describe(r0.candidate)} is still waiting to hear from you.`);
        if (r0.state === 'open') recruitChoices(); else answer();
        return;
    }
    act('seek', {}, () => {
        const r = entry.recruit;
        if (!r.candidate) { post('system', `You ask around where the valley folk gather (d6 ${r.roll}, someone comes forward on 4 or more). No one is interested today.`); maraTopics(); return; }
        post('system', `You ask around where the valley folk gather (d6 ${r.roll}). ${describe(r.candidate)} will hear you out. ${leaderLine()}`);
        recruitChoices();
    }).then(r => { if (!r) maraTopics(); });
}
function recruitChoices() {
    if (leftTown()) return;
    const r = entry.recruit, who = r.candidate, first = r.state === 'open';
    const speak = offer => act('speak', { offer }, () => answer()).then(r => { if (!r) recruitChoices(); });
    choices([['Make your case', () => speak(false), !first], [`Make an offer (${OFFER} domars, +1)`, () => speak(true)], ['Leave it', () => { post('system', `You part from ${who.name}.`); maraTopics(); }]]);
}
function answer() {
    if (leftTown()) return;
    const r = entry.recruit, who = r.candidate, x = r.reaction;
    post('system', `Reaction: 2d6 ${x.rolled}${x.modifier ? ` ${x.modifier > 0 ? '+' : '−'} ${Math.abs(x.modifier)}` : ''} = ${x.score}, ${x.label}.`);
    const join = () => act('join', {}, () => { log(`${describe(who)} joins as a ${r.state}.`); post('npc', r.state === 'follower' ? 'I am with you.' : 'Paid by the week, and I am yours.', who.name); }).then(() => maraTopics());
    if (r.state === 'follower') { post('npc', 'I will follow you, and ask nothing for it.', who.name); choices([['Welcome them as a follower', join], ['Decline', () => maraTopics()]]); }
    else if (r.state === 'hireling') { post('npc', r.capped ? `I would follow you, but you lead as many as you can. I will come for pay: ${WAGE} domars a week.` : `I will come for pay: ${WAGE} domars a week.`, who.name); if (purse(entry) < WAGE) post('system', `You have ${purse(entry)} domars: not enough for the first week's pay.`); choices([[purse(entry) < WAGE ? `Hire (${WAGE} domars: you have ${purse(entry)})` : `Hire (${WAGE} domars now, then each week)`, () => { if (purse(entry) < WAGE) { post('system', `The first week's pay is ${WAGE} domars; you have ${purse(entry)}.`); answer(); return; } join(); }], ['Decline', () => maraTopics()]]); }
    else if (r.state === 'uncertain') { post('npc', 'I am not sure of you.', who.name); recruitChoices(); }
    else { post('system', `${who.name} wants nothing to do with you. No further attempt can be made.`); maraTopics(); }
}
// ── Quests (quests.js, v0.6.82): what a leader offers and what can be handed in to them. Talk goes in the chat pane. ──
const atNpc = npc => !!entry && atSite()?.npc === npc && idle() && !timer;
const rewardText = r => [r?.xp ? `${r.xp} XP` : '', r?.domars ? `${r.domars} domars` : '', ...(r?.items ?? []).map(i => i[2] ?? i[0]), r?.choice?.length ? `a choice of ${r.choice.map(i => i[2] ?? i[0]).join(' or ')}` : ''].filter(Boolean).join(', ');
function questTopics(npc, back) {
    if (!entry || !c || c.hp <= 0) return [];
    const out = [], name = NPCS[npc]?.name ?? npc;
    for (const q of activeQuests(entry).filter(q => q.def.giver === npc)) {
        if (readyToHandIn(entry, q.id)) out.push([`Report: ${q.def.title}`, () => reportQuest(npc, q.id, back)]);
        else out.push([`About “${q.def.title}”`, () => {
            if (!atNpc(npc)) return;
            const st = currentStep(entry, q.id), n = st ? stepCount(entry, st, q.state) : null;
            post('me', `About ${q.def.title}…`, c.name || 'You');
            post('npc', st ? `${st.text}${n ? ` (${n} so far.)` : ''}` : 'Come back with it.', name);
            back();
        }]);
    }
    for (const q of offers(entry, npc)) out.push([`Ask about work: ${q.title}`, () => offerQuest(npc, q, back)]);
    return out;
}
function offerQuest(npc, q, back) {
    if (!atNpc(npc)) return;
    const name = NPCS[npc].name, pay = rewardText(q.reward);
    post('me', 'Is there work?', c.name || 'You');
    post('npc', q.offer, name);
    if (pay) post('system', `${q.title}. Reward: ${pay}.`);
    choices([[`Accept “${q.title}”`, () => act('questAccept', { id: q.id, npc }, r => {
        post('system', `Quest taken: ${q.title}. ${q.steps[0].text} It is in your Journal (J).`);
        for (const n of r.news ?? []) log(n);
        back();
    })], ['Not now', () => back()]]);
}
function reportQuest(npc, id, back) {
    if (!atNpc(npc)) return;
    const d = questDef(entry, id), name = NPCS[npc].name;
    const finish = choice => act('questHandIn', { id, npc, ...(choice ? { choice } : {}) }, r => { post('npc', r.reply, name); for (const n of r.news ?? []) log(n); sheet.render(); back(); });
    post('me', `${d.title}: it is done.`, c.name || 'You');
    if (d.reward?.choice?.length) { post('npc', 'Take your pick.', name); choices([...d.reward.choice.map(([item, , label]) => [`Take ${label ?? item}`, () => finish(item)]), ['Later', () => back()]]); }
    else finish(null);
}
function talkTo(npc) {
    const who = NPCS[npc];
    if (!who || !atNpc(npc)) return;
    showTab('chat');
    post('npc', who.greet, who.name);
    const topics = () => { if (!atNpc(npc)) { choices([]); return; } choices([...questTopics(npc, topics), ['Leave', () => choices([])]]); };
    topics();
}
// Where a quest step can be plotted to from here: the site, the way into its map, or a place on the campaign map.
function questLeg(step) {
    if (!step || !entry) return null;
    const sc = hasScene(step.scene) ? getScene(step.scene) : null;
    if (step.kind === 'go' && sc) {
        const target = step.site ? sc.sites.find(x => x.id === step.site) : sc.sites.find(x => x.name === step.place) ?? sc.places?.find(x => x.name === step.place) ?? sc.secrets?.find(x => x.name === step.place);
        if (!target) return null;
        return homeScene().id === sc.id ? target : expeditionLeg(sc.id, sc.start);
    }
    if (step.kind === 'clear' && homeScene().id === step.scene) return null;
    if (step.kind === 'clear') for (const other of Object.values(SCENES)) { const way = other.sites.find(x => x.kind === 'exit' && x.to === step.scene); if (way) return expeditionLeg(other.id, way.id); }
    return null;
}
function plotLeg(leg) {
    if (!leg || sameSpot(leg, entry.position)) return [];
    return [[`Plot route to ${leg.name}`, () => { if (!idle() || timer) return; closeWindow(); worldTarget = null; selected = leg; drawTarget(); }, !idle() || !!timer]];
}
function talkMara() { showTab('chat'); post('npc', NPCS.whisker.greet, MARA); maraTopics(); }
// Total Healing outside a fight, on the campaign clock: once in 24 hours, four times in any seven days.
function healState() {
    const now = clockTotal(entry) * 60, b = el('button', 'Total Healing');
    let reason = c.hp <= 0 ? 'Too late' : c.hp >= c.maxHp ? 'Already at full health' : entry.encounter || entry.pendingEncounter ? 'Use it in the fight' : '';
    if (!reason) try { gw.totalHealing(c, now); } catch (e) { reason = e.message; }
    b.type = 'button';
    b.dataset.icon = 'power';
    b.dataset.action = 'mental-47';
    b.disabled = !!reason;
    b.title = reason || `Restore all hit points (${c.hp} / ${c.maxHp})`;
    b.onclick = () => {
        act('totalHealing', {}, r => { for (const n of r.news ?? []) log(n); });
    };
    return { button: b };
}
async function restAt(untilHealed) {
    if (leftTown()) return;
    try {
        stop();
        const before = entry.days ?? 0, robot = c.species === 'robot';
        if (onlineHere()) { const r = await online.sync.trade(entry.id, robot ? 'repair' : 'rest', { untilHealed }); if (!r.ok) throw Error(r.error); entry = readCampaign().characters[entry.id]; c = characterFor(entry); for (const n of r.news ?? []) log(n); }
        else { entry = updateEntry(entry.id, e => robot ? repair(e) : rest(e, untilHealed)); c = characterFor(entry); dayTick(before); }
        render();
        const days = (entry.days ?? 0) - before;
        const summary = robot ? `Repairs made. ${c.hp} / ${c.maxHp} HP.` : `Rested ${days} day${days === 1 ? '' : 's'}. ${c.hp} / ${c.maxHp} HP.`;
        log(summary);
        say(`${summary} ${clockOf(entry).text}.`);
    } catch (e) { say(e.message); post('system', e.message); }
}
// ── Online play: a character kept on the server trades and rests there (online-sync.js); play is sent after saves. ──
const onlineHere = () => !!(online?.user && entry && online.sync.isLinked(entry.id, online.user.uid));
// An action in the world (actions.js): played here for a character played offline, by the server for one kept there.
// `then(result)` runs once it is done ({ news, ...what the action tells }); a refusal is said and nothing changes.
let acting = false;
async function act(name, args = {}, then = () => {}, { quiet = false } = {}) {
    if (!entry) return null;
    if (!quiet) { if (acting) return null; stop(); }
    const id = entry.id;
    let r;
    try {
        if (onlineHere()) {
            acting = true;
            try { r = await online.sync.act(id, name, args); } finally { acting = false; }
            if (entry?.id !== id) return null;
            entry = readCampaign().characters[id] ?? entry; c = characterFor(entry);
            if (!r.ok) { render(); say(r.error); if (!quiet) post('system', r.error); return null; }
        } else {
            let out;
            entry = updateEntry(id, e => (out = runAction(e, name, args)).entry);
            c = characterFor(entry);
            const { entry: _, ...told } = out;
            r = { ok: true, ...told };
        }
        then(r);
        render();
        return r;
    } catch (err) { say(err.message); if (!quiet) post('system', err.message); render(); return null; }
}
async function settle(action, args, local, next) {
    if (!onlineHere()) return run(local, next);
    stop();
    try {
        const r = await online.sync.trade(entry.id, action, args);
        if (!r.ok) { say(r.error); post('system', r.error); if (r.code !== 'stale') return; }
        entry = readCampaign().characters[entry.id];
        c = characterFor(entry);
        render();
        next();
    } catch (e) { say(e.message); post('system', e.message); }
}
function onlineState(state, r) {
    if (state === 'reloaded') { load(entry.id); say('This character was changed on another device; it has been reloaded from the server.'); post('system', 'Reloaded from the server.'); }
    else if (state === 'discarded') { load(entry.id); post('system', 'A change made in this browser was not kept: this character is played on the server. The server\'s copy is back.'); }
    else if (state === 'error') post('system', `Online: not saved to the server yet (${r?.error ?? 'no answer'}). It will be sent with the next save.`);
}
// The connection is awaited by anything that must go to the server once it is up (a fight waiting at page load).
onlineReady = anyLinked() ? connectOnline().then(s => { online = s; autoPush(s, onlineState); if (onlineHere()) s.sync.push(entry.id).then(r => r.code === 'stale' && onlineState('reloaded')); }).catch(e => post('system', e.message)) : null;
function showTrade() { try {
    current();
    // Buying and selling are separate lists (v0.6.67): Whisker's stock, then what the survivor can sell him. Every trade is
    // written to the chat with the purse after it.
    const o = owned(entry), body = [el('p', `Purse: ${purse(entry)} domars · Whisker buys back at half price.`), el('h3', 'Whisker sells')];
    const trade = (action, args, local, note) => settle(action, args, local, () => { log(`${note} Purse: ${purse(entry)} domars.`); showTrade(); });
    const nameOf = id => STOCK.find(x => x.id === id)?.name ?? (gw.WEAPONS.find(w => w.id === id) ?? gw.ARMOR.find(a => a.id === id))?.name ?? id;
    const doses = STOCK.filter(x => x.antidote);
    for (const item of STOCK.filter(x => !x.antidote)) {
        if (item.id === 'spare-part' && c.species !== 'robot') continue;
        const name = item.name ?? nameOf(item.id), has = item.kind !== 'item' && o[item.kind].includes(item.id);
        body.push(row(`${name} · ${item.price} domars${has ? ' · Owned' : ''}`, [['Buy', () => trade('buy', { item: item.id }, e => buy(e, item.id), `Bought ${name} for ${item.price} domars.`), purse(entry) < item.price || has]]));
    }
    // The antidotes: one row, the intensity chosen from a list.
    if (doses.length) {
        const r = el('div'), pick = document.createElement('select'), b = el('button', 'Buy');
        r.className = 'item-row';
        for (const d of doses) { const opt = el('option', `Intensity ${d.antidote}`); opt.value = d.id; pick.append(opt); }
        pick.setAttribute('aria-label', 'Antidote intensity');
        const price = doses[0].price;
        b.disabled = purse(entry) < price;
        b.onclick = () => { const d = doses.find(x => x.id === pick.value); trade('buy', { item: d.id }, e => buy(e, d.id), `Bought ${d.name} for ${d.price} domars.`); };
        r.append(el('span', `Antidote · ${price} domars`), pick, b);
        body.push(r, el('p', 'An antidote works only against poison of its own intensity. Each is used once.'));
    }
    // Selling: weapons and armour Whisker stocks (not the ones in use), then the pack, one at a time at his offer.
    body.push(el('h3', 'Sell to Whisker'));
    const gear = ['weapon', 'armor'].flatMap(kind => o[kind].filter(id => STOCK.some(x => x.id === id && x.kind === kind)).map(id => ({ kind, id })));
    for (const { kind, id } of gear) {
        const inUse = entry.record.equipment[kind + 'Id'] === id, price = Math.floor(STOCK.find(x => x.id === id).price / 2), name = nameOf(id);
        body.push(row(`${name} · ${inUse ? (kind === 'weapon' ? 'in hand: ready another weapon first' : 'worn: change armour first') : `${price} domars`}`, [['Sell', () => trade('sell', { item: id }, e => sell(e, id), `Sold ${name} for ${price} domars.`), inUse]]));
    }
    const pack = entry.inventory;
    for (const item of pack) {
        const offer = saleOffer(item), name = item.artifact?.identified ? item.artifact.definition.name : item.name;
        body.push(row(`${gw.itemQty(item) > 1 ? `${name} × ${gw.itemQty(item)}` : name} · ${offer.refuse ? offer.refuse : `${offer.domars} domars${gw.itemQty(item) > 1 ? ' each' : ''} (${offer.why[0].toLowerCase() + offer.why.slice(1)})`}`,
            [['Sell', () => trade('sellItem', { uid: item.uid }, e => sellItem(e, item.uid), `Sold ${name} for ${offer.domars} domars.`), !!offer.refuse]]));
    }
    if (!gear.length && !pack.length) body.push(el('p', 'Nothing to sell. Whisker buys the weapons and armour he stocks, and what you carry in your pack.'));
    if (pack.some(i => i.artifact)) body.push(el('p', 'Ancient devices draw attention: word of a sale gets around.'));
    body.push(row('Done trading', [['Close', closeWindow]]));
    dialog('Whisker · Trading post', body);
}
catch (e) {
    say(e.message);
} }
// The character sheet: one movable window, four tabs. C, P and I open it at a tab; the same key closes it. It never stops travel.
function barSlot(id) {
    const b = combat ? $('combatBar').querySelector(`[data-action="${id}"]`) : [...$('worldPowers').children].find(x => x.dataset.action === id);
    return b ? { key: combat && b.dataset.key ? keyLabel(loadCombatKeys()[b.dataset.key]) : b.dataset.key ?? '', enabled: !b.disabled && b.getAttribute('aria-disabled') !== 'true', reason: b.disabled || b.getAttribute('aria-disabled') === 'true' ? b.title : '', click: () => b.click() } : null;
}
$('sheetBtn').onclick = () => sheet.toggle('sheet');
$('mutBtn').onclick = () => sheet.toggle('mutations');
$('bagBtn').onclick = () => sheet.toggle('gear');
$('tradeBtn').onclick = () => { if (inTown()) { activeUtility = showTrade; showTrade(); } };
$('restBtn').onclick = () => restAt(true);
// Plot only the next leg. The ordinary Go and Interact controls handle travel and scene transitions.
function expeditionLeg(destinationScene, siteId) {
    if (!entry) return null;
    const here = homeScene();
    if (here.id === destinationScene) return here.sites.find(site => site.id === siteId) ?? null;
    const from = ancestry(here), to = ancestry(getScene(destinationScene));
    const shared = from.findLastIndex(level => to.some(other => other.id === level.id));
    if (shared < 0) return null;
    return exitTo(here, from.length > shared + 1 ? here.parent : to[shared + 1].id);
}
function visitApeVillageSite(site) {
    if (!idle() || atSite()?.villageAction !== site) return;
    // NPC talk goes in the chat pane, not a pop-up (ruling 27 Nov 2026; Ape Village moved over in v0.6.71).
    if (site === 'watch') {
        showTab('chat'); post('npc', 'Follow the path to the communal fire. Kondo speaks for the village. If you need supplies, the storehouse is just off the trail.', 'Ape sentry');
    } else if (site === 'fire') {
        const heard = quest(entry, 'apeVillageDitroytLead');
        const annex = quest(entry, 'outpostSearched') || quest(entry, 'maraAnnexLead');
        showTab('chat');
        post('npc', heard ? 'The road report is in your Journal. Take supplies if you’re crossing the mountains.'
            : annex ? 'Whisker sent you about the old world? A Restorationist party stopped here recently.'
                : 'Welcome to our fire, traveler. We’ve had other visitors asking about the old world.', 'Kondo');
        const fireTopics = () => choices([...questTopics('kondo', fireTopics), ['Ask about the Restorationists', () => act('apeVillageLead', {}, () => {
            post('me', 'Where did the travelers go?', c.name || 'You');
            post('npc', 'They were looking for lost records near Ditroyt. The mountain road is slow, so stock up before you go. Your Journal can plot the route.', 'Kondo');
            fireTopics();
        }), quest(entry, 'apeVillageDitroytLead')], ['Leave the fire', () => choices([])]]);
        fireTopics();
    } else {
        const supply = STOCK.find(item => item.id === 'supplies');
        dialog('Ape Village · Storehouse', [
            el('p', `Purse: ${purse(entry)} domars · Travel supplies carried: ${countOf(entry, supply.id)}`),
            row(`${supply.name} · ${supply.price} domars`, [['Buy', () => {
                if (!idle() || atSite()?.villageAction !== 'store') return;
                settle('buy', { item: supply.id }, e => buy(e, supply.id), () => visitApeVillageSite('store'));
            }, purse(entry) < supply.price]]),
        ]);
    }
}
function journalRoute(destinationScene, siteId) {
    if (!hasScene(destinationScene)) return [];
    const leg = expeditionLeg(destinationScene, siteId);
    if (!leg || sameSpot(leg, entry.position)) return [];
    return [[`Plot route to ${leg.name}`, () => {
        if (!idle() || timer) return;
        closeWindow();
        worldTarget = null;
        selected = leg;
        drawTarget();
    }, !idle() || !!timer]];
}
function showJournal() {
    const found = quest(entry, 'outpostSearched'), reported = quest(entry, 'maraAnnexReported');
    const body = [el('h3', 'Quests')], mine = activeQuests(entry);
    if (!mine.length) body.push(el('p', 'No quests taken. The tribal leaders have work: Whisker at the trading post, Kondo at the Ape Village fire, Bramble by the Bears, and Digger, Lynara, Prince, Longear and Varn in their tribes’ homes.'));
    for (const q of mine) {
        const st = currentStep(entry, q.id), n = st ? stepCount(entry, st, q.state) : null, ready = readyToHandIn(entry, q.id);
        const text = ready ? `Done: return to ${NPCS[q.def.giver]?.name ?? 'the one who sent you'}.` : `${st?.text ?? ''}${n ? ` (${n})` : ''}`;
        body.push(el('h4', `${q.def.title} · ${NPCS[q.def.giver]?.name ?? ''}`), row(text, [...plotLeg(ready ? questLeg({ kind: 'go', scene: NPCS[q.def.giver]?.scene, site: NPCS[q.def.giver]?.site }) : questLeg(st)),
            ['Abandon', () => act('questAbandon', { id: q.id }, r => { for (const m of r.news ?? []) log(m); showJournal(); })]]));
    }
    const finished = doneQuests(entry).filter(q => !q.id.startsWith('task:'));
    const tasks = doneQuests(entry).length - finished.length;
    if (finished.length || tasks) body.push(el('p', `Completed: ${[...finished.map(q => q.title), ...(tasks ? [`${tasks} task${tasks === 1 ? '' : 's'} for the tribes`] : [])].join(', ')}.`));
    body.push(el('h3', 'Expeditions'));
    if (found || quest(entry, 'maraAnnexLead')) {
        const leg = found ? expeditionLeg(FIRST_SCENE, 'trading-post') : expeditionLeg('ancient-annex', 'cache');
        const here = leg && sameSpot(leg, entry.position);
        const actions = reported ? [] : found ? journalRoute(FIRST_SCENE, 'trading-post') : journalRoute('ancient-annex', 'cache');
        body.push(el('h4', 'Whisker’s Ancient annex lead'), row(
            reported ? 'Reported to Whisker. He suggested speaking to Kondo at Ape Village’s communal fire.'
                : found ? 'Cache recovered. Report the salvage to Whisker at the trading post.'
                : 'Enter the Ancient annex through Complex entrance and search the equipment cache beyond the central hall.',
            actions
        ));
        if (!reported && here) body.push(el('p', `You are at ${leg.name}. Use the local action to continue.`));
    } else body.push(el('p', 'Talk to Whisker at the Eden Valley trading post and ask about the ruins.'));
    if (quest(entry, 'apeVillageDitroytLead')) {
        body.push(el('h4', 'The road to Ditroyt'), row('Kondo said a Restorationist party was headed toward the ruins to look for lost records.', journalRoute('eden-region', 'outpost')));
    } else if (reported) {
        body.push(el('h4', 'Visit Ape Village'), row('Ask Kondo at the communal fire about the Restorationists.', journalRoute('ape-village', 'fire')));
    }
    body.push(el('p', 'Forest clearing is on the regional map beyond the Valley gate. Travel there and choose Investigate.'));
    if (entry) body.push(...discoveryJournal(entry, getScene('ancient-annex')).map(name => el('p', `Ancient annex discovery: ${name}`)));
    dialog('Journal', body);
}
$('journalBtn').onclick = utility(showJournal);
// Game-only terrain colours (the campaign map keeps its own). hud.css draws the matching symbols.
function cond(icon, title, cls = '') { const i = el('i'); i.className = `ico-${icon} ${cls}`; i.title = title; return i; }
// Survivor and party frames, shared by the world and by combat (live from the fight when one is on).
function inspectCombatUnit(id) {
    if (!combat && id==='player') { sheet.show('sheet'); return; }
    const a=combat?combat.getState().actors.find(a=>a.id===id):localActor(id);
    if (!a) return;
    if (a.id==='player') { sheet.show('sheet'); return; }
    if (a.side==='left') { sheet.show('company'); return; }
    if (localStorage.getItem('graycloak.gw.creatureStats')!=='open') return;
    dialog(a.name,[el('p',`HP ${Math.max(0,a.hp)} / ${a.maxHp} · AC ${a.armorClass}`),el('p',Object.entries(a.attributes??{}).map(([k,v])=>`${k} ${v}`).join(' · ')),el('p',a.equipment?.weaponId?gw.getWeapon(a.equipment.weaponId).name:'Natural / unarmed')]);
}
$('pcPortrait').onclick=$('inspectPlayer').onclick=()=>inspectCombatUnit(combat?combat.selectedId():worldUnit);
$('foePortrait').onclick=()=>inspectCombatUnit(combat?combat.targetId():worldTarget);
document.addEventListener('click',e=>{if(!e.target.closest?.('#tokenMenu'))$('tokenMenu').hidden=true;});
function drawFrames() {
    const current=combat?.getState?.();
    if(current) { renderCombatFrames(current,{selectedId:combat.selectedId(),targetId:combat.targetId(),open:localStorage.getItem('graycloak.gw.creatureStats')==='open',onSelect:id=>combat.selectUnit(id)}); return; }
    $('pcFrame').hidden=false; $('pcFrame').classList.remove('foe','empty-unit'); $('pcPortrait').disabled=false; $('inspectPlayer').disabled=false;
    const fight = combat?.getState?.(), live = id => fight?.actors.find(a => id === 'player' ? a.id === 'player' : a.companionId === id);
    const me = live('player'), hp = me ? me.hp : c?.hp ?? 0, max = me?.maxHp ?? c?.maxHp ?? 1;
    $('pcFrame').classList.toggle('acting', fight?.status==='active' && fight?.sequence?.activeId==='player');
    $('name').textContent = c?.name || 'No active character';
    $('unitAc').textContent = c ? `AC ${me?.armorClass ?? c.armorClass}` : '';
    $('pcPortrait').textContent = (c?.name || '?')[0].toUpperCase();
    applyArtwork($('pcPortrait'), 'portraits', entry?.id, c?.species);
    $('worldHpFill').style.width = c ? `${100 * hp / max}%` : '0';
    $('pcHp').className = 'hp-track ' + hpClass(hp, max);
    $('pcHpText').textContent = c ? `${hp} / ${max} HP` : '';
    $('stats').textContent = c ? `${(me?.experience ?? c.experience).toLocaleString('en-US')} XP · ${TYPE[c.species] ?? c.species}` : '';
    $('pcFatigue').replaceChildren(...[me && c ? fatigueTrack(me) : null, me && c ? stunTrack(me) : null].filter(Boolean));
    const due = (entry?.radiation ?? []).filter(r => !r.done), marks = [];
    // Timed effects on the survivor in a fight (conditions, v0.6.75): poison, Will Force, helpless.
    for (const k of me ? gw.conditionsOf(me) : []) marks.push(cond(gw.conditionIcon(k), gw.conditionText(k, fight), k.kind === 'willForce' ? 'good' : 'bad'));
    if (me ? me.bleeding : c?.bleeding) marks.push(cond('bleed', 'Bleeding: bind the wound', 'bad'));
    const weary = gw.restState(entry?.awake ?? 0);
    if (me && c) { const f = gw.combatFatigue(me).factor; if (f) marks.push(cond('tired', `Fatigued: weapon class −${f}${me.exhausted ? ' (doubled: no rest)' : ''}`)); }
    else if (weary.exhausted) marks.push(cond('tired', `No rest for ${describeTime(weary.awake)}: travel at half rate, combat fatigue doubled. Sleep to recover.`, 'bad'));
    for (const r of due) marks.push(cond('rad', `Radiation: a ${r.kind === 'defect' ? 'defect' : 'mutation'} appears in ${Math.max(0, r.due - (entry.days ?? 0))} day${r.due - (entry.days ?? 0) === 1 ? '' : 's'}`, 'good'));
    $('pcConds').replaceChildren(...marks);
    if(!worldSelected||!entry) {const a=localActor(worldUnit);if(a)renderSelectedUnit({actors:[a],round:0,status:'exploration'},{selectedId:a.id,open:a.ally||knownStats()});else renderEmptySelected($);}
    const members = entry ? party(entry) : [];
    $('partyLabel').hidden = !members.length;
    $('partyFrames').replaceChildren(...members.map(m => {
        const a = live(m.id), ch = m.character, now = a ? a.hp : ch.maxHp - (m.damage ?? 0), box = el('div'), body = el('div'), line = el('div'), track = el('div'), bar = el('div'), port = el('div', m.name[0]);
        box.className = `frame unit-frame member${a && (a.hp <= 0 || a.fled || gw.helplessOf(a)) ? ' down' : ''}${a && fight?.sequence?.activeId===a.id && fight.status==='active'?' acting':''}`;
        box.title = 'Open the Company tab of the character sheet';
        box.onclick = () => sheet.show('company');
        port.className = 'portrait';
        body.className = 'body';
        line.className = 'line';
        line.append(el('strong', m.name), el('span', `AC ${ch.armorClass}`));
        track.className = 'hp-track ' + hpClass(now, ch.maxHp);
        bar.style.width = `${100 * Math.max(0, now) / ch.maxHp}%`;
        track.append(bar);
        const tire = a && a.hp > 0 && !a.fled ? fatigueTrack(a, { text: false }) : null;
        body.append(line, track, ...[tire, a && stunTrack(a, { text: false })].filter(Boolean), el('small', `${Math.max(0, now)} / ${ch.maxHp}${a?.stun && a.hp > 0 ? ` · Stun ${a.stun}/${Math.ceil(a.maxHp / 2)}` : ''} · ${a?.fled ? 'Fled' : m.role === 'follower' ? 'Follower' : 'Hireling'} · ${m.stock || m.species}${m.wage ? ` · ${m.wage} domars a week` : ''}`));
        box.append(port, body);
        return box;
    }));
}
// The part of the map on screen, outlined on the minimap.
function drawView() {
    const vp = $('viewport'), b = $('board'), v = $('minimap').querySelector('.view');
    if (!v || !b.offsetWidth) return;
    const l = Math.max(0, (vp.scrollLeft - b.offsetLeft) / b.offsetWidth), t = Math.max(0, (vp.scrollTop - b.offsetTop) / b.offsetHeight), r = Math.min(1, (vp.scrollLeft + vp.clientWidth - b.offsetLeft) / b.offsetWidth), d = Math.min(1, (vp.scrollTop + vp.clientHeight - b.offsetTop) / b.offsetHeight);
    Object.assign(v.style, { left: l * 100 + '%', top: t * 100 + '%', width: Math.max(0, r - l) * 100 + '%', height: Math.max(0, d - t) * 100 + '%' });
    v.hidden = r - l >= .999 && d - t >= .999;
}
function centreOn(fx, fy) { const vp = $('viewport'), b = $('board'); vp.scrollLeft = b.offsetLeft + fx * b.offsetWidth - vp.clientWidth / 2; vp.scrollTop = b.offsetTop + fy * b.offsetHeight - vp.clientHeight / 2; drawView(); }
const centreOnSurvivor = () => { if (entry) { const sc = scene(), p = centre(sc, combat ? combat.position() : entry.position), b = $('board'); centreOn(p.x / b.offsetWidth, p.y / b.offsetHeight); } };
$('viewport').addEventListener('scroll', drawView);
$('minimap').onclick = e => { const r = $('minimap').getBoundingClientRect(); centreOn((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
$('mmCentre').onclick = centreOnSurvivor;
$('mmCollapse').onclick = () => { const on = $('minimap').parentElement.classList.toggle('collapsed'); $('mmCollapse').textContent = on ? '+' : '–'; $('mmCollapse').title = on ? 'Show the minimap' : 'Collapse the minimap'; };
// Mouse wheel zooms toward the cursor; the right or middle button drags the map.
$('viewport').addEventListener('wheel', e => { e.preventDefault(); const vp = $('viewport'), b = $('board'), r = b.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height, v = vp.getBoundingClientRect(); zoomWorld(worldZoom + (e.deltaY < 0 ? 4 : -4)); vp.scrollLeft = b.offsetLeft + fx * b.offsetWidth - (e.clientX - v.left); vp.scrollTop = b.offsetTop + fy * b.offsetHeight - (e.clientY - v.top); drawView(); }, { passive: false });
// The same gesture controller as combat; disabled while combat owns the viewport.
const worldCanvas=mountCanvasControls($('viewport'),{board:$('board'),enabled:()=>!combat&&!opening,actorAt:cell=>cell?.dataset.actor,
    select:id=>{stop();if(id==='player'||!localActor(id)||localActor(id).ally)selectLocal(id);},
    preview:(id,p)=>{if(id!=='player'||!p||!idle()||!worldSelected){clearMovePreview($('board'));return;}const r=routeTo(p);showMovePreview($('board'),p,r?.steps??null,r?`${r.distance}${r.time?' · '+r.time:''}`:'No way there',c);},
    commit:(id,p)=>{if(id==='player'&&worldSelected&&idle()){selected=null;drawTarget();walkTo(p);}},clear:()=>clearMovePreview($('board')),
    onContext:(id,e)=>{const a=id==='player'?c:localActor(id);if(!a)return;renderTokenMenu($('tokenMenu'),a,e,{select:()=>selectLocal(id),target:()=>targetLocal(worldTarget===id?null:id),inspect:()=>inspectCombatUnit(id),canInspect:id==='player'||a.ally||knownStats(),canTarget:id!=='player'&&!a.ally&&living(a),laboratory:false,...(id!=='player'&&!a.ally?{engage:()=>engageLocal(id),canEngage:idle()&&living(a),...(canTalk(a)?{talk:()=>talkLocal(a),canTalk:idle()}: {})}:{})});}
});
$('viewport').addEventListener('click',e=>{if(!combat&&e.target===$('viewport'))selectWorld(false);});
$('board').addEventListener('pointerover',e=>{if(!combat)worldHovered=e.target.closest?.('.cell')?.dataset.target??null;});
$('board').addEventListener('pointerleave',()=>{worldHovered=null;});
$('gridBtn').onclick = () => { const off = $('board').classList.toggle('no-grid'); localStorage.setItem('graycloak.gw.grid', off ? 'off' : 'on'); $('gridBtn').setAttribute('aria-pressed', String(!off)); };
$('gridBtn').setAttribute('aria-pressed', String(localStorage.getItem('graycloak.gw.grid') !== 'off'));
$('stop').onclick = () => { stop(); render(); say('You stop.'); };
function showMarch() { const on = forcedMarch(); $('marchBtn').setAttribute('aria-pressed', String(on)); $('marchBtn').textContent = on ? 'Forced march: On' : 'Forced march: Off'; $('marchBtn').title = on ? 'No stops for sleep. After four route turns without rest: half travel rate and double combat fatigue; after two days you collapse.' : 'The party makes camp for two route turns whenever four have passed without rest.'; }
$('marchBtn').onclick = () => { localStorage.setItem('graycloak.gw.forced', forcedMarch() ? 'off' : 'on'); showMarch(); hovered = null; };
showMarch();
function showPace() { const slow = pace() === 'search'; $('paceBtn').setAttribute('aria-pressed', String(slow)); $('paceBtn').textContent = slow ? 'Pace: Searching' : 'Pace: Travelling'; $('paceBtn').dataset.icon = slow ? 'search' : 'end'; const indoors = !!entry && !!baseScene()?.interior; $('paceBtn').title = indoors ? (slow ? 'Searching: 1 m per 10 seconds, about 30 seconds a square (slower under load). Hidden things within 3 m are found as you go.' : 'Travelling: normal walking, 12 m per 10 seconds. You walk past hidden things unless you Search area.') : slow ? 'Searching: the printed careful rate (8 km a route turn in the open, 1 in mountains). You find hidden lairs and vaults in the hexes you enter.' : 'Travelling: 5 km an hour in the open, slower in rough country. You walk past hidden things, and in a random encounter you are surprised on 1-3.'; }
$('paceBtn').onclick = () => { localStorage.setItem('graycloak.gw.pace', pace() === 'search' ? 'travel' : 'search'); showPace(); hovered = null; };
showPace();
// Wait (v0.6.73): time passes where the survivor stands, the length chosen once and remembered in this browser.
const WAIT_KEY = 'graycloak.gw.wait';
function waitChoice() { try { const v = localStorage.getItem(WAIT_KEY); const hit = travel.WAIT_CHOICES.find(([k]) => String(k) === v); return hit ? hit[0] : null; } catch { return null; } }
const waitLabel = v => travel.WAIT_CHOICES.find(([k]) => String(k) === String(v))?.[1] ?? '';
function chooseWait(e) {
    const host = $('tokenMenu'), head = el('strong', 'Wait how long?');
    host.replaceChildren(head, ...travel.WAIT_CHOICES.map(([k, label]) => { const b = el('button', label[0].toUpperCase() + label.slice(1)); b.type = 'button'; if (String(k) === String(waitChoice())) b.classList.add('current'); b.onclick = () => { host.hidden = true; try { localStorage.setItem(WAIT_KEY, String(k)); } catch { /* storage unavailable */ } doWait(k); }; return b; }));
    host.hidden = false;
    const r = e?.currentTarget?.getBoundingClientRect?.() ?? $('waitBtn').getBoundingClientRect();
    host.style.left = `${Math.max(0, Math.min(r.left, innerWidth - (host.offsetWidth || 220)))}px`;
    host.style.top = `${Math.max(0, r.top - (host.offsetHeight || 180) - 6)}px`;
}
function doWait(k) {
    if (!idle()) return; stop(); render();
    if (onlineHere()) { waitOnline(k); return; }
    try {
        const r = travel.wait(entry, scene(), k, travelOptions(), Math.random);
        if (r.stop === 'blocked') { say(r.say); return; }
        entry = updateEntry(entry.id, () => r.entry);
        if (!travelled({ ...r, stop: r.stop === 'collapse' ? null : r.stop })) { render(); say(`Waited. ${clockOf(entry).text}.`); }
    } catch (err) { say(err.message); }
}
async function waitOnline(k) {
    walkingOnline = true; render();
    let r;
    try { r = await online.sync.camp(entry.id, { ...travelOptions(), wait: k }); }
    catch (err) { r = { ok: false, error: err.message }; }
    walkingOnline = false;
    entry = readCampaign().characters[entry.id] ?? entry; c = characterFor(entry);
    if (!r.ok) { render(); say(r.error); return; }
    if (!travelled({ ...r, stop: r.stop === 'collapse' ? null : r.stop })) { render(); say(`Waited. ${clockOf(entry).text}.`); }
}
$('waitBtn').onclick = e => { e.stopPropagation(); const w = waitChoice(); if (w == null) chooseWait(e); else doWait(w); };
$('waitBtn').oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); chooseWait(e); };
$('sleepBtn').onclick = () => { if (!idle()) return; stop(); if (onlineHere()) { campOnline(); return; } try { if (!sleep()) say(`Rested. ${clockOf(entry).text}.`); } catch (err) { say(err.message); } };
// Feed filters and the sidebar width are remembered.
for (const b of $('feedFilters').querySelectorAll('[data-filter]')) b.onclick = () => { $('messages').dataset.filter = b.dataset.filter; for (const o of $('feedFilters').querySelectorAll('[data-filter]')) o.setAttribute('aria-pressed', String(o === b)); toBottom(); };
function showRolls(on) { $('messages').classList.toggle('no-rolls', !on); toBottom(); $('rollsBtn').setAttribute('aria-pressed', String(on)); $('rollsBtn').textContent = on ? 'Dice rolls: shown' : 'Dice rolls: hidden'; localStorage.setItem('graycloak.gw.rolls', on ? 'on' : 'off'); }
$('rollsBtn').onclick = () => showRolls($('messages').classList.contains('no-rolls'));
showRolls(localStorage.getItem('graycloak.gw.rolls') !== 'off');
// Creature information: discovery (what has been seen) by default; open statistics is the referee's view.
function showStats(open) { $('statsBtn').setAttribute('aria-pressed', String(open)); $('statsBtn').textContent = open ? 'Creature stats: open' : 'Creature stats: discovery'; localStorage.setItem('graycloak.gw.creatureStats', open ? 'open' : 'discovery'); if (combat) combat.render(); else if(entry)render(); }
$('statsBtn').onclick = () => showStats($('statsBtn').getAttribute('aria-pressed') !== 'true');
showStats(localStorage.getItem('graycloak.gw.creatureStats') === 'open');
{ const shell = $('worldShell'), saved = Number(localStorage.getItem('graycloak.gw.side')); if (saved) shell.style.setProperty('--side', saved + 'px'); let on = false;
  $('sideGrip').addEventListener('mousedown', e => { on = true; e.preventDefault(); });
  addEventListener('mousemove', e => { if (!on) return; const w = Math.max(260, Math.min(640, shell.getBoundingClientRect().right - e.clientX)); shell.style.setProperty('--side', w + 'px'); localStorage.setItem('graycloak.gw.side', String(Math.round(w))); drawView(); });
  addEventListener('mouseup', () => { on = false; }); }
function zoomWorld(n) { worldZoom = Math.max(10, Math.min(90, n)); $('board').style.setProperty('--cell', worldZoom + 'px'); $('worldScale').style.width = worldZoom * scene().scale.cells + 'px'; if (selected) drawTarget(); else drawRoute(null); drawView(); }
$('worldZoomIn').onclick = () => zoomWorld(worldZoom + 6);
$('worldZoomOut').onclick = () => zoomWorld(worldZoom - 6);
function fitWorld() { const vp = $('viewport'), sc = scene(), o = sc.open, hex = sc.layout === 'hex'; if (!vp?.clientWidth || !vp.clientHeight) return; zoomWorld(Math.floor(hex ? Math.min(vp.clientWidth / (o.cols + 1 / 3), vp.clientHeight / ((o.rows + 0.5) * HEX_H)) : Math.min(vp.clientWidth / o.cols, vp.clientHeight / o.rows))); const b = $('board'), w = hex ? (o.cols + 1 / 3) * worldZoom : o.cols * worldZoom, h = hex ? (o.rows + 0.5) * HEX_H * worldZoom : o.rows * worldZoom; vp.scrollLeft = b.offsetLeft + o.x * worldZoom + w / 2 - vp.clientWidth / 2; vp.scrollTop = b.offsetTop + o.y * worldZoom * (hex ? HEX_H : 1) + h / 2 - vp.clientHeight / 2; drawView(); }
$('worldFit').onclick = fitWorld;
fitWorld();
globalThis.addEventListener?.('resize', fitWorld);
// Universal tools stay accessible; shortcuts never fire inside text fields or dialogs.
$('mapBtn').onclick = utility(() => { const sc = scene(); dialog(`Map · ${sc.name}`, [el('p', `One ${unit(sc)} is ${describeDistance(sc, 1)}${sc.minutesPerCell ? `, about ${describeTime(sc.minutesPerCell)} on foot` : ''}.`), ...sc.sites.map(t => row(`${t.name}${t.kind === 'exit' && hasScene(t.to) ? ` (to ${getScene(t.to).name})` : ''}`, [['Walk there', () => { closeWindow(); headFor(t); }, t.x === entry.position.x && t.y === entry.position.y]])), ...(sc.parent ? [] : [el('p', 'This is the widest map so far. The continent map is not built yet.')])]); });
document.addEventListener('keydown', e => { if (e.repeat || e.ctrlKey && (!combat || !isMovementKey(e)) || e.metaKey || e.altKey || gw.isTextEntry(e.target) || $('gameDialog').open || keyboardSettings.isOpen())
    return; if (e.key === 'Escape' && sheet.isOpen()) { sheet.close(); return; } if (e.key === 'Home') { centreOnSurvivor(); return; } if (e.key.toLowerCase() === 'f') { fitWorld(); return; } if (combat) { if (combat.key(e)) return; } else { if(e.key.toLowerCase()==='t'&&worldHovered&&localActor(worldHovered)){e.preventDefault();targetLocal(worldTarget===worldHovered?null:worldHovered);return;} if(e.key.toLowerCase()==='k'&&worldUnit){e.preventDefault();inspectCombatUnit(worldUnit);return;} if(keyStep(e)){e.preventDefault();return;} if (/^[0-9]$/.test(e.key)) { const b = [...worldArea.querySelectorAll('.world-controls button')].find(x => !x.hidden && x.dataset.key === e.key); if (b && !b.disabled) b.click(); return; } if (e.key === 'Escape') { if(worldCanvas.cancel()){e.preventDefault();return;} if (timer) { stop(); render(); } selected = null; selectWorld(false); drawTarget(); drawRoute(null); return; } if (e.key === 'Enter' && selected && !e.target.closest?.('button,a') && goToSelected()) { e.preventDefault(); return; } } const id = { k: 'sheetBtn', p: 'mutBtn', i: 'bagBtn', m: 'mapBtn', j: 'journalBtn' }[e.key.toLowerCase()]; if (id) {
    e.preventDefault();
    $(id).onclick();
}
else if (e.key === 'Enter' && !e.target.closest?.('button,a')) {
    e.preventDefault();
    document.body.classList.remove('expanded-map'); $('mapExpand').textContent='Hide panel'; $('chatTab').onclick();
    $('chatText').focus();
} });
