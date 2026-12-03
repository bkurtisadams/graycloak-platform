import * as gw from '../packages/gamma-world-rules/index.js';
import { robotDefinition } from '../packages/gamma-world-rules/content/index.js';
import { readCampaign } from './campaign.js';
import { survivorStatus } from './roster.js';
import { loadRegion } from './world.js';
import { characterFor } from './settlement.js';
import { seededRandom } from './tactical-setup.js';
import { loadArtwork } from './assets.js';
import { mountPracticeInspector } from './practice-inspector.js';
import { mountCombat } from './combat-scene.js';
import { renderCombatFrames } from './unit-frames.js';
import { mountKeyboardSettings } from './keyboard-settings.js';
import { isMovementKey } from './grid-adapter.js';
await loadArtwork();

const $ = id => document.getElementById(id), el = (tag, text = '', cls = '') => { const n = document.createElement(tag); n.textContent = text; if (cls) n.className = cls; return n; };
const TYPE = { psh: 'Pure Strain Human', humanoid: 'Humanoid', animal: 'Mutated animal', plant: 'Mutated plant', robot: 'Robot' };
const derive = r => gw.deriveCharacter(r.base, r.generation, r.choices, { ...r.equipment, weightKg: r.weightKg });
let combat = null, zoom = 42, workshop = null, wasStaged = true;

try {
    const data = JSON.parse(sessionStorage.getItem('graycloak.gw.sandbox.character') || 'null');
    sessionStorage.removeItem('graycloak.gw.sandbox.character');
    if (data?.format === 'graycloak-gw-workshop' && data.version === 2) workshop = derive(data);
}
catch { workshop = null; }
const option = (select, value, text) => { const o = el('option', text); o.value = value; $(select).append(o); return o; };
if (workshop) { option('practiceRoster', 'workshop', `${workshop.name || 'Workshop character'} (from the workshop)`); $('practiceRoster').value = 'workshop'; }
for (const e of Object.values(readCampaign().characters)) if (survivorStatus(e).ready) option('practiceRoster', e.id, e.record.base.name || 'Unnamed survivor');
for (const m of [...gw.PHYSICAL,...gw.MENTAL]) option('testMutationPicker', m.id, `${m.name}${m.defect ? ' (defect)' : ''} · ${gw.mutationCoverage(m.id).level}`);
$('testMutationPicker').onchange = () => { const picker=$('testMutationPicker'), input=$('testMutations'); if (picker.value) input.value=[...new Set([...input.value.split(',').map(s=>s.trim()).filter(Boolean),picker.value])].join(', '); picker.value=''; };
for (const w of gw.WEAPONS) option('testWeapon', w.id, w.name);
for (const a of gw.ARMOR.filter(a => !a.advanced)) option('testArmor', a.id, a.name);
const bestiary = new Map();
for (const [id, c] of Object.entries(gw.CREATURES)) option('creature', id, c.name);
// Robotic units that are played (content/robot-foes.js), wild: they attack on sight rather than wait (v0.6.73).
for (const id of ['security-robotoid']) { const d = robotDefinition(id, 'wild'); if (!d) continue; bestiary.set(`robot:${id}`, { key: id, definition: d }); option('creature', `robot:${id}`, `${d.name} — robotic unit`); }
// Every creature on the encounter tables that can be played, straight from the campaign bestiary.
loadRegion().then(sc => {
    for (const name of [...new Set(Object.values(sc.encounters.ENCOUNTER_TABLES).flat().map(r => r.creature))].sort()) {
        const found = gw.playableCreature(sc.bestiary, name);
        if (!found || gw.CREATURES[found.key]) continue;
        bestiary.set(`bestiary:${found.key}`, found);
        option('creature', `bestiary:${found.key}`, `${name} — ${found.definition.notes.split('.')[0]}`);
    }
}).catch(err => { post(`Regional bestiary unavailable: ${err.message}. Built-in opponents remain available.`); });

function character(seed) {
    const id = $('practiceRoster').value, saved = readCampaign().characters[id], rng = seed ? seededRandom(seed + ':character') : Math.random;
    const weaponId = $('testWeapon').value, armorId = $('testArmor').value;
    let ch;
    if (id === 'workshop' && workshop) ch = structuredClone(workshop);
    else if (saved) ch = characterFor(saved);
    else {
        const b = gw.generateCharacter({ species: 'psh', name: 'Test survivor', rng });
        for (const a of gw.ATTRIBUTES) if ($('test'+a).value !== '') b.attributes[a] = gw.integer(Number($('test'+a).value),3,18,a);
        b.hp = b.maxHp = gw.dice(b.attributes.CN,6,rng);
        const acquired = [...new Set($('testMutations').value.split(',').map(s=>s.trim()).filter(Boolean))];
        for (const m of acquired) if (![...gw.PHYSICAL,...gw.MENTAL,...gw.PLANT].some(x=>x.id===m)) throw Error('Unknown mutation: '+m);
        if (acquired.some(m=>m.startsWith('plant-'))) throw Error('Plant mutation overrides require a plant Workshop character');
        ch = gw.deriveCharacter(b, gw.mutationDraft(b,'selected',rng), [], { armorId: armorId || 'hide', weaponId: weaponId || 'long-sword', acquired });
    }
    if (id) {
        if ($('testMutations').value.trim() || gw.ATTRIBUTES.some(a=>$('test'+a).value!=='')) throw Error('Attribute and mutation overrides require Generated test survivor');
        if (weaponId) ch = {...ch,equipment:{...ch.equipment,weaponId}};
        if (armorId) ch = {...ch,equipment:{...ch.equipment,armorId},armorClass:Math.min(ch.naturalArmorClass,gw.getArmor(armorId).ac)};
    }
    if ($('testHp').value !== '') ch.hp = gw.integer(Number($('testHp').value),1,ch.maxHp,'Starting HP');
    if (ch.hp <= 0) throw Error('Choose a living survivor or override starting HP');
    return ch;
}
function options() {
    const picked = bestiary.get($('creature').value), listed = picked?.definition ?? gw.CREATURES[$('creature').value], weapon = $('foeWeapon').value;
    const seed = $('seed').value.trim();
    return { seed, activationMode: $('activationMode').value, aiDelay: Number($('aiDelay').value), manualSetup: $('manualSetup').checked, character: character(seed), creature: picked?.key ?? $('creature').value, definition: weapon && listed?.weapon ? { ...listed, weapon } : picked?.definition ?? null, allyWeapon: $('allyWeapon').value, count: Number($('count').value), ground: $('ground').value, allies: Number($('allies').value), surprise: $('surprise').checked, hostile: $('hostile').checked, antidotes: ($('antidotes').value.match(/\d+/g) ?? []).map(Number).filter(n => n >= 3 && n <= 18) };
}
function post(text) {
    const feed = $('messages'), line = el('div', '', `msg event ${/\bd\d+\b|\d+d\d+/.test(text) ? 'roll' : 'combat'} g-combat`), body = el('div', text, 'text');
    line.append(body);
    feed.append(line);
    while (feed.children.length > 300) feed.firstChild.remove();
    feed.scrollTop = feed.scrollHeight;
}
new MutationObserver(list => { for (const m of list) for (const n of m.addedNodes) if (n.textContent) post(n.textContent); }).observe($('events'), { childList: true });

function setZoom(n) { zoom = Math.max(18, Math.min(96, n)); $('board').style.setProperty('--cell', zoom + 'px'); $('worldScale').style.width = zoom * 2 + 'px'; }
function fit() { const vp = $('viewport'), sc = combat?.scene; if (!sc || !vp.clientWidth) return; setZoom(Math.floor(Math.min(vp.clientWidth / sc.cols, vp.clientHeight / sc.rows))); vp.scrollTo(0, 0); }
function frames(state, selectedId = combat?.selectedId(), targetId = combat?.targetId()) {
    renderCombatFrames(state,{selectedId,targetId,open:$('openStats').checked,onSelect:id=>combat?.selectUnit(id)});
    const isStaged = !state.turn && state.status === 'active';
    if (wasStaged && (state.turn||combat?.isExploring()) && state.status === 'active') $('scenarioSettings').open = false;
    wasStaged = isStaged;
    $('dayLabel').textContent = !state.turn && state.status === 'active' ? (combat?.isExploring()?'Exploration':'Scene setup') : state.status === 'active' ? `Round ${state.round}` : 'Fight over';
}
const keyboardSettings=mountKeyboardSettings($('controlsBtn'));
const inspector = mountPracticeInspector($('practiceInspector'), () => combat);
$('inspectPlayer').onclick = $('pcPortrait').onclick = () => inspector.open(combat?.selectedId());
$('foePortrait').onclick = () => inspector.open(combat?.targetId());
document.addEventListener('click',e=>{if(!e.target.closest?.('#tokenMenu')) $('tokenMenu').hidden=true;});
function begin() {
    try {
        const config = options();
        wasStaged = true;
        $('scenarioSettings').open = true;
        $('messages').replaceChildren(); $('events').replaceChildren();
        if (combat) combat.restart(config);
        else { combat = mountCombat({ openStats: () => $('openStats').checked, practice: config, onChange: frames, onExit: begin, onInspect: inspector.open }); frames(combat.getState()); }
        fit(); combat?.centerActive();
    }
    catch (err) { $('guidance').textContent = err.message; }
}
$('setup').addEventListener('submit', e => { e.preventDefault(); document.activeElement?.blur?.(); begin(); });
$('openStats').onchange = () => combat?.render();
$('worldZoomIn').onclick = () => setZoom(zoom + 6);
$('worldZoomOut').onclick = () => setZoom(zoom - 6);
$('worldFit').onclick = fit;
addEventListener('resize', fit);
// Zoom toward the cursor; shared canvas controller owns panning and token gestures.
$('viewport').addEventListener('wheel', e => {
    e.preventDefault(); const vp=$('viewport'), b=$('board'), r=b.getBoundingClientRect(), v=vp.getBoundingClientRect();
    const fx=(e.clientX-r.left)/r.width, fy=(e.clientY-r.top)/r.height;
    setZoom(zoom+(e.deltaY<0?4:-4));
    vp.scrollLeft=b.offsetLeft+fx*b.offsetWidth-(e.clientX-v.left);vp.scrollTop=b.offsetTop+fy*b.offsetHeight-(e.clientY-v.top);
},{passive:false});
document.addEventListener('keydown', e => {
    if (keyboardSettings.isOpen() || $('practiceInspector').open || e.repeat || e.ctrlKey && !isMovementKey(e) || e.metaKey || e.altKey || gw.isTextEntry(e.target)) return;
    if (e.key.toLowerCase() === 'f') { fit(); return; }
    combat?.key(e);
});
begin();
