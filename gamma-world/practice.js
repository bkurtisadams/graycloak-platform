import * as gw from '../packages/gamma-world-rules/index.js';
import { readCampaign } from './campaign.js';
import { survivorStatus } from './roster.js';
import { loadRegion } from './world.js';
import { characterFor } from './settlement.js';
import { seededRandom } from './tactical-setup.js';
import { loadArtwork, applyArtwork } from './assets.js';
import { mountPracticeInspector } from './practice-inspector.js';
import { mountCombat, fatigueTrack } from './combat-scene.js';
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
for (const [id, c] of Object.entries(gw.CREATURES)) option('creature', id, c.name);
// Every creature on the encounter tables that can be played, straight from the campaign bestiary.
const bestiary = new Map();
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
    return { seed, manualSetup: $('manualSetup').checked, character: character(seed), creature: picked?.key ?? $('creature').value, definition: weapon && listed?.weapon ? { ...listed, weapon } : picked?.definition ?? null, allyWeapon: $('allyWeapon').value, count: Number($('count').value), ground: $('ground').value, allies: Number($('allies').value), surprise: $('surprise').checked, hostile: $('hostile').checked, antidotes: ($('antidotes').value.match(/\d+/g) ?? []).map(Number).filter(n => n >= 3 && n <= 18) };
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
function frames(state) {
    const me = state.actors.find(a => a.id === 'player'), cond = (icon, title) => { const i = el('i', '', `ico-${icon} bad`); i.title = title; return i; };
    $('name').textContent = me.name || 'Unnamed survivor';
    $('unitAc').textContent = `AC ${me.armorClass}`;
    $('pcPortrait').textContent = (me.name || '?')[0].toUpperCase();
    applyArtwork($('pcPortrait'), 'portraits', me.species);
    $('worldHpFill').style.width = `${100 * Math.max(0, me.hp) / me.maxHp}%`;
    $('pcHp').className = 'hp-track ' + (me.hp / me.maxHp > .6 ? '' : me.hp / me.maxHp > .3 ? 'warn' : 'low');
    $('pcHpText').textContent = `${me.hp} / ${me.maxHp} HP`;
    $('pcFatigue').replaceChildren(...[fatigueTrack(me)].filter(Boolean));
    $('stats').textContent = `${TYPE[me.species] ?? me.species} · MS ${me.attributes.MS} · DX ${me.attributes.DX}`;
    $('pcConds').replaceChildren(...[me.poisoned && cond('poison', `Poisoned: ${Math.max(0, me.poisoned.deadline - state.round)} more rounds to take an antidote`), me.bleeding && cond('bleed', 'Bleeding: bind the wound')].filter(Boolean));
    const allies = state.actors.filter(a => a.ally);
    $('partyLabel').hidden = !allies.length;
    $('partyFrames').replaceChildren(...allies.map(a => {
        const box = el('div', '', `frame unit-frame member${a.hp <= 0 || a.fled ? ' down' : ''}`), body = el('div', '', 'body'), line = el('div', '', 'line'), track = el('div', '', 'hp-track'), bar = el('div');
        line.append(el('strong', a.name), el('span', `AC ${a.armorClass}`));
        bar.style.width = `${100 * Math.max(0, a.hp) / a.maxHp}%`;
        track.append(bar);
        const tire = a.hp > 0 && !a.fled ? fatigueTrack(a, { text: false }) : null;
        body.append(line, track, ...(tire ? [tire] : []), el('small', `${Math.max(0, a.hp)} / ${a.maxHp}${a.fled ? ' · Fled' : ''}`));
        box.append(el('div', a.name[0], 'portrait'), body);
        return box;
    }));
    const isStaged = !state.turn && state.status === 'active';
    if (wasStaged && state.turn && state.status === 'active') $('scenarioSettings').open = false;
    wasStaged = isStaged;
    $('dayLabel').textContent = !state.turn && state.status === 'active' ? 'Scene setup' : state.status === 'active' ? `Round ${state.round}` : 'Fight over';
}
const inspector = mountPracticeInspector($('practiceInspector'), () => combat);
$('inspectPlayer').onclick = () => inspector.open('player');
function begin() {
    try {
        const config = options();
        wasStaged = true;
        $('scenarioSettings').open = true;
        $('messages').replaceChildren(); $('events').replaceChildren();
        if (combat) combat.restart(config);
        else { combat = mountCombat({ openStats: () => $('openStats').checked, practice: config, onChange: frames, onExit: begin, onInspect: inspector.open }); frames(combat.getState()); }
        fit();
    }
    catch (err) { $('guidance').textContent = err.message; }
}
$('setup').addEventListener('submit', e => { e.preventDefault(); document.activeElement?.blur?.(); begin(); });
$('openStats').onchange = () => combat?.render();
$('worldZoomIn').onclick = () => setZoom(zoom + 6);
$('worldZoomOut').onclick = () => setZoom(zoom - 6);
$('worldFit').onclick = fit;
addEventListener('resize', fit);
{ const vp = $('viewport'); let drag = null;
  vp.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom + (e.deltaY < 0 ? 4 : -4)); }, { passive: false });
  vp.addEventListener('contextmenu', e => e.preventDefault());
  vp.addEventListener('mousedown', e => { if (e.button === 0 || e.target.closest?.('.cell')?.dataset.actor) return; e.preventDefault(); drag = { x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop }; });
  addEventListener('mousemove', e => { if (drag) { vp.scrollLeft = drag.l - (e.clientX - drag.x); vp.scrollTop = drag.t - (e.clientY - drag.y); } });
  addEventListener('mouseup', () => { drag = null; }); }
document.addEventListener('keydown', e => {
    if ($('practiceInspector').open || e.repeat || e.ctrlKey || e.metaKey || e.altKey || gw.isTextEntry(e.target)) return;
    if (e.key.toLowerCase() === 'f') { fit(); return; }
    combat?.key(e);
});
begin();
