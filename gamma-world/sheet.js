// The character sheet: one movable window with four tabs (Sheet, Mutations, Gear, Company). It is not modal and it never
// stops travel; it only reads the game, except for the few buttons that act (equip, use, dismiss), which go through the
// play screen. In a fight every number is the survivor's own as it stands in the fight. The opponent is never shown here.
import * as gw from '../packages/gamma-world-rules/index.js';
import { fatigueTrack, stunTrack } from './combat-scene.js';
import { applyArtwork } from './assets.js';
import { normalList } from './items.js';

const TYPE = { psh: 'Pure Strain Human', humanoid: 'Humanoid', animal: 'Mutated animal', plant: 'Mutated plant', robot: 'Robot' };
const MISSILE = ['arrow', 'crossbow', 'sling-stone', 'sling-bullet'];
const ICONS = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>', sword: '<path d="M5 19l3-3M7 13l4 4M9 15L19 5V3h-2L7 13"/>', armor: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>',
    bow: '<path d="M6 3c8 3 8 15 0 18M6 3v18M9 12h11M17 9l3 3-3 3"/>', device: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    flask: '<path d="M10 3h4M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>', pack: '<rect x="6" y="8" width="12" height="12" rx="2"/><path d="M9 8V6a3 3 0 0 1 6 0v2M9 13h6"/>',
    heat: '<path d="M12 3s5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>', mind: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
    heal: '<path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/><path d="M12 9v5M9.5 11.5h5"/>', body: '<circle cx="12" cy="6" r="3"/><path d="M6 21v-5a6 6 0 0 1 12 0v5"/>',
    grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
};
const LEVEL = { play: ['In play', 'ok'], partial: ['Partly in play', 'warn'], engine: ['Not in play yet', 'off'], creation: ['Applied at creation', 'ok'], abstracted: ['Assumed, no separate effect', 'off'], reference: ['Reference only', 'off'] };
const USE = { attack: 'Attack', utility: 'Use on yourself', passive: 'Passive', defect: 'Defect' };
const TABS = [['sheet', 'Sheet', 'K'], ['mutations', 'Mutations', 'P'], ['gear', 'Gear', 'I'], ['company', 'Company', '']];
const STORE = 'graycloak.gw.sheetWindow';
const signed = n => (n >= 0 ? '+' : '−') + Math.abs(n);
const diceText = d => d ? `${d[0]}d${d[1]}${d[2] ? signed(d[2]) : ''}` : 'None';
const damageText = d => `${d.count}d${d.sides}${d.extra ? ` + ${d.extra}d6` : ''}${d.flat ? ` ${signed(d.flat)}` : ''}`;
const lower = s => s[0].toLowerCase() + s.slice(1);
const NATURAL_ARMOUR = ['physical-13', 'physical-32', 'physical-45'];
// Where the armour class comes from: the armour worn, or natural armour from mutations when that is better. Nothing worn, nothing said.
export function acSource(character) {
    const natural = character.naturalArmorClass ?? 10, armor = gw.getArmor(character.equipment.armorId), worn = armor.ac < 10 ? armor : null;
    const names = character.mutations.filter(id => NATURAL_ARMOUR.includes(id)).map(id => gw.PHYSICAL.find(m => m.id === id)?.name).filter(Boolean).join(' and ');
    if (natural < 10 && names && (!worn || natural <= worn.ac)) return `Natural armour ${natural} from ${names}${worn ? `, better than the ${lower(worn.name)}` : ''}`;
    return worn ? worn.name : '';
}
const kgText = kg => kg == null ? 'Unknown weight' : `${Math.round(kg * 1000) / 1000} kg`;
export function gearWeightLabel(r) {
    if (r.kind === 'armor' && r.equipped && r.loadKg !== r.weightKg) return `${kgText(r.weightKg)} · ${kgText(r.loadKg)} counted`;
    if (r.count > 1) return `${kgText(r.weightKg)} each · ${kgText(r.loadKg)} total`;
    return kgText(r.weightKg);
}
const kgShort = kg => kg == null ? '?' : `${Math.round(kg * 100) / 100} kg`;
// Why a Gear row cannot be dropped, or '' when it can. Equipped gear must be put away first.
export function dropBlock(r, locked = false, lockNote = 'Not during a fight.') {
    if (locked) return lockNote;
    if (r.equipped) return r.kind === 'weapon' ? 'Equip another weapon before dropping this one.' : 'Take the armour off before dropping it.';
    return '';
}
const catalog = () => [...gw.PHYSICAL, ...gw.MENTAL, ...gw.PLANT];

function h(tag, cls = '', ...kids) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const k of kids.flat(Infinity)) if (k != null && k !== false) n.append(k);
    return n;
}
function icon(name, size = 18, artworkId = null) {
    const s = h('span', 'ico');
    s.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ICONS.pack}</svg>`;
    if (artworkId) applyArtwork(s, 'icons', artworkId);
    return s;
}
const head = t => h('div', 'sh-head', t);
const line = (a, b, sub = '') => h('div', 'sh-row', h('span', '', a), h('span', 'val', h('strong', '', String(b)), sub && h('small', '', sub)));
const keycap = k => h('kbd', '', k);
function button(label, fn, { disabled = false, title = '', cls = '' } = {}) {
    const b = h('button', cls, label);
    b.type = 'button';
    b.disabled = !!disabled;
    if (title) b.title = title;
    b.onclick = e => { e.stopPropagation(); fn(); };
    return b;
}
function hpBar(hp, max, cls = '') {
    const fill = h('div');
    fill.style.width = `${100 * Math.max(0, hp) / max}%`;
    return h('div', `hp-track ${hp / max > .6 ? '' : hp / max > .3 ? 'warn' : 'low'} ${cls}`, fill, h('span', '', `${Math.max(0, hp)} / ${max} HP`));
}

// What the Gear tab lists: owned weapons and armour, then carried items (alike items counted together, each device on its own).
export function gearRows(entry, owned) {
    const rows = [], eq = entry.record.equipment;
    for (const id of new Set([...(owned.weapon??[]),eq.weaponId].filter(Boolean))) { const w = gw.getWeapon(id); rows.push({ key: `weapon:${id}`, kind: 'weapon', id, name: w.name, icon: MISSILE.includes(id) ? 'bow' : 'sword', detail: [`Weapon class ${w.wc}`, diceText(w.small), w.range ? (MISSILE.includes(id) ? `${w.range} m` : `thrown ${w.range} m`) : ''].filter(Boolean).join(' · '), equipped: eq.weaponId === id, def: w }); }
    for (const id of new Set([...(owned.armor??[]),eq.armorId].filter(Boolean))) { const a = gw.getArmor(id); rows.push({ key: `armor:${id}`, kind: 'armor', id, name: a.name, icon: 'armor', detail: `Armour class ${a.ac}`, equipped: eq.armorId === id, def: a }); }
    normalList(entry.inventory ?? []).forEach((item, index) => {
        if (item.artifact) { const a = item.artifact; rows.push({ key: `artifact:${item.uid ?? index}`, kind: 'artifact', id: item.id, item, name: a.identified ? a.definition.name : 'Unidentified Ancient device', icon: 'device', detail: a.identified ? `${a.charges ?? 0} shots remaining${a.conditionKnown && a.functioning === false ? ' · Nonfunctional' : ''}` : 'Purpose unknown' }); return; }
        const count = gw.itemQty(item);
        rows.push({ key: `item:${item.uid ?? index}`, kind: 'item', id: item.id, item, name: item.name ?? gw.catalogItem(item)?.name ?? item.id, icon: item.antidote ? 'flask' : 'pack', count, detail: `${count} carried` });
    });
    for (const r of rows) {
        if (r.kind === 'weapon' || r.kind === 'armor') Object.assign(r,gw.equipmentLoad(r.kind,r.id,r.equipped));
        else { r.weightKg = gw.itemWeight(r.item); r.loadKg = r.weightKg == null ? null : r.weightKg * (r.count ?? 1); }
    }
    return rows;
}
// The survivor's own mutations for the Mutations tab, read from the game's mutation definitions.
export function mutationRows(character) {
    const all = catalog();
    return character.mutations.map(id => {
        const m = all.find(x => x.id === id), r = gw.mutationRule(id), cover = gw.mutationCoverage(id), a = r?.action ?? null;
        const type = a?.type ?? '', ico = type === 'mental' ? 'mind' : type === 'healing' ? 'heal' : a ? 'heat' : m?.kind === 'mental' ? 'mind' : 'body';
        return { id, name: m?.name ?? id, kind: m?.kind ?? 'physical', defect: !!m?.defect, use: m?.defect ? 'defect' : cover.use ?? 'passive', level: cover.level, summary: [gw.rolledText(id, character.effects), cover.level === 'reference' ? '' : cover.detail].filter(Boolean).join(' '), text: gw.mutationText(id), gaps: cover.gaps ?? [], ruling: cover.ruling ?? '', basis: cover.basis, action: a, icon: ico };
    });
}

export function mountSheet(ctx) {
    let state = { x: null, y: null, tab: 'sheet' }, open = false, editKey = null, dropKey = null, dropQty = 1, selMut = null, filter = 'all';
    try { state = { ...state, ...JSON.parse(localStorage.getItem(STORE) || '{}') }; } catch { /* first visit */ }
    const win = h('section', 'sheet-window'), bar = h('div', 'sh-bar'), ident = h('div', 'sh-ident'), tabs = h('div', 'sh-tabs'), body = h('div', 'sh-body');
    win.hidden = true;
    win.setAttribute('role', 'dialog');
    win.setAttribute('aria-label', 'Character sheet');
    tabs.setAttribute('role', 'tablist');
    const closeBtn = button('', () => close(), { title: 'Close (Esc)', cls: 'sh-close' });
    closeBtn.setAttribute('aria-label', 'Close the character sheet');
    closeBtn.append(icon('close', 14));
    bar.append(icon('grip', 14), h('strong', '', 'Character'), keycap('K'), h('span', 'gap'), closeBtn);
    win.append(bar, ident, tabs, body);
    document.body.append(win);
    // Clicks and wheel inside the window never reach the map underneath.
    for (const type of ['click', 'pointerdown', 'wheel', 'contextmenu']) win.addEventListener(type, e => e.stopPropagation());
    const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage full or off */ } };
    function place() {
        const w = win.offsetWidth, ht = win.offsetHeight;
        if (state.x == null) { state.x = Math.max(8, Math.round((innerWidth - w) / 2 - 120)); state.y = 64; }
        state.x = Math.max(8 - w + 120, Math.min(innerWidth - 120, state.x));
        state.y = Math.max(0, Math.min(innerHeight - 44, state.y));
        win.style.left = state.x + 'px';
        win.style.top = state.y + 'px';
        // The window never runs off the bottom of a short screen (v0.6.91): its body scrolls instead.
        win.style.maxHeight = Math.max(220, innerHeight - Math.max(0, state.y) - 8) + 'px';
        void ht;
    }
    let drag = null;
    bar.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; drag = { dx: e.clientX - state.x, dy: e.clientY - state.y }; bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointermove', e => { if (!drag) return; state.x = e.clientX - drag.dx; state.y = e.clientY - drag.dy; place(); });
    const drop = () => { if (drag) { drag = null; save(); } };
    bar.addEventListener('pointerup', drop);
    bar.addEventListener('pointercancel', drop);
    addEventListener('resize', () => { if (open) place(); });

    const fightActor = () => ctx.fight()?.actors.find(a => a.id === 'player') ?? null;
    function drawIdent(c, entry, me) {
        const hp = me ? me.hp : c.hp, weary = gw.restState(entry.awake ?? 0);
        let tire = me ? fatigueTrack(me) : null;
        if (!tire) { const fill = h('div'); fill.style.width = weary.exhausted && !me ? '100%' : '0'; tire = h('div', `fatigue-track${weary.exhausted ? ' tired' : ''}`, fill, h('span', '', me ? 'Fatigue · does not tire' : weary.exhausted ? 'No rest: combat fatigue doubled' : 'Fatigue · fresh')); tire.title = 'Fatigue builds each round of fighting; a round spent resting takes one off.'; }
        const kind = `${TYPE[c.species] ?? c.species}${c.animalStock ? `, ${c.animalStock} stock` : ''}${c.weightKg ? ` · ${c.weightKg} kg` : ''}`;
        ident.replaceChildren(h('div', 'sh-portrait', (c.name || '?')[0].toUpperCase()), h('div', 'sh-name', h('strong', '', c.name || 'Survivor'), h('span', '', kind)),
            h('div', 'sh-bars', ...[hpBar(hp, me?.maxHp ?? c.maxHp), tire, me && stunTrack(me)].filter(Boolean)), h('div', 'sh-purse', h('small', '', 'Purse'), h('strong', '', `${ctx.purse()} domars`)));
        ident.querySelector('.sh-portrait').title = 'Portrait slot';
        applyArtwork(ident.querySelector('.sh-portrait'), 'portraits', entry.id, c.species);
    }
    function drawTabs() {
        tabs.replaceChildren(...TABS.map(([id, label, k]) => { const b = button('', () => show(id)); b.append(label, ...(k ? [keycap(k)] : [])); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(state.tab === id)); b.dataset.tab = id; return b; }));
    }
    // ---- Sheet ----
    function sheetTab(c, entry, me) {
        const live = me ?? c, A = live.attributes, fx = live.effects, ch = gw.charisma(A.CH), dx = gw.dexterityHitModifier(A.DX), ps = gw.strengthDamageModifier(A.PS), art = gw.artifactModifier({ IN: A.IN, mutations: live.mutations, scientificGenius: fx.scientificGenius });
        const attrs = [['MS', 'Mental Strength', `Mental resistance ${fx.mentalResistance}`], ['IN', 'Intelligence', art ? `Figuring out artifacts ${signed(art)} on the die` : 'Figuring out artifacts'], ['DX', 'Dexterity', `To hit ${signed(dx)}`],
            ['CH', 'Charisma', `Reaction ${signed(ch.reaction)} · up to ${ch.followers} same-type follower${ch.followers === 1 ? '' : 's'}`], ['CN', 'Constitution', `Poison resistance ${fx.poisonResistance} · radiation ${fx.radiationResistance}`], ['PS', 'Physical Strength', `Damage ${signed(ps)}`]];
        const left = h('div', '', head('Attributes'), attrs.map(([k, n, e]) => h('div', 'sh-attr', h('strong', 'abbr', k), h('div', '', h('div', '', n), h('small', '', e)), h('strong', 'score', String(A[k])))));
        const weapon = gw.getWeapon((me ?? c).equipment.weaponId), fight = ctx.fight(), cover = me && fight ? gw.coverOf(fight, me) : null;
        const hit = dx + (fx.hitModifier ?? 0) + (fx.weaponHitModifier ?? 0) + (cover?.hit ?? 0), hitWhy = [`Dexterity ${A.DX}`, (fx.hitModifier ?? 0) + (fx.weaponHitModifier ?? 0) ? `mutations ${signed((fx.hitModifier ?? 0) + (fx.weaponHitModifier ?? 0))}` : '', cover ? `${cover.label} ${signed(cover.hit)}` : ''].filter(Boolean).join(' · ');
        const damage = gw.weaponDamageProfile(live, weapon.id), largeDamage = gw.weaponDamageProfile(live, weapon.id, true), move = me ? gw.movementLimit(me, 'normal') : gw.characterMovement(live, gw.movement().meters);
        const combat = h('div', '', head('Combat'),
            line('Armour class', live.armorClass, cover ? `${acSource(c) ? acSource(c) + ' · ' : ''}${Math.max(1, live.armorClass - cover.ac)} against distant attackers, in ${cover.label}` : acSource(c)),
            line('To hit', signed(hit), hitWhy), line('Damage', damageText(damage), `Larger: ${damageText(largeDamage)} · PS ${signed(ps)}${damage.extra ? ` · mutations +${damage.extra}d6` : ''}${damage.perDie ? ` · +${damage.perDie} per die` : ''}`),
            line('Movement', `${move} m a round`, 'In a fight: drag your token, or Shift with the movement keys to go past a normal move'),
            line('In hand', weapon.name, `Weapon class ${weapon.wc} · ${diceText(weapon.small)}, ${diceText(weapon.large)} against larger${weapon.range ? ` · ${weapon.range} m` : ''}`));
        const resist = h('div', '', head('Resistance'), line('Mental', fx.mentalResistance), line('Poison', fx.poisonResistance), line('Radiation', fx.radiationResistance));
        const chips = [], chip = (t, bad = false) => chips.push(h('span', `sh-chip${bad ? ' bad' : ''}`, t));
        const weary = gw.restState(entry.awake ?? 0), bleeding = me ? me.bleeding : c.bleeding;
        if ((me ? me.hp : c.hp) <= 0) chip('Dead', true);
        chip(weary.exhausted ? 'No rest: half travel rate, fatigue doubled' : 'Rested', weary.exhausted);
        chip(bleeding ? 'Bleeding: bind the wound' : 'No wounds bleeding', bleeding);
        if (gw.poisonOf(me)) chip(gw.conditionText(gw.conditionOf(me, 'poisoned') ?? { kind: 'poisoned', ends: { round: gw.poisonOf(me).deadline } }, fight), true); else chip('Not poisoned');
        if (cover) chip(`In ${cover.label}`);
        for (const r of (entry.radiation ?? []).filter(r => !r.done)) chip(`Radiation: a ${r.kind === 'defect' ? 'defect' : 'mutation'} appears in ${Math.max(0, r.due - (entry.days ?? 0))} day${r.due - (entry.days ?? 0) === 1 ? '' : 's'}`, true);
        const xpNow = me?.experience ?? c.experience, next = gw.EXPERIENCE_THRESHOLDS.find(t => t > xpNow) ?? (Math.floor(xpNow / 1000000) + 1) * 1000000, bonuses = entry.advancement?.bonuses ?? [];
        const xp = h('div', '', head('Experience'), line('Experience', `${xpNow.toLocaleString('en-US')} XP`, `Next bonus roll at ${next.toLocaleString('en-US')}`),
            bonuses.length ? bonuses.map(b => line(`${b.threshold.toLocaleString('en-US')} XP`, b.text)) : line('Bonuses earned', 'None yet'));
        // LANGUAGES (rules text supplied by the referee): "nearly everyone will know this common tongue". Tribal languages are not tracked.
        const lang = h('div', '', head('Languages'), line('Common tongue', 'Speaks', 'Trade, commerce and diplomacy'));
        return h('div', 'sh-sheet', h('div', 'sh-cols', h('div', 'sh-stack', left, lang), h('div', 'sh-stack', combat, resist)), h('div', 'sh-cols', h('div', '', head('Condition'), h('div', 'sh-chips', chips)), xp),
            h('div', 'sh-foot', me ? 'These are your own numbers as they stand in this fight: hit points, fatigue, conditions, and armour class in cover. The opponent is never shown here.' : 'In a fight these are your own numbers as they stand in the fight: hit points, fatigue, conditions, and armour class in cover. The opponent is never shown here.'));
    }
    // ---- Mutations ----
    function mutationsTab(c) {
        const rows = mutationRows(c);
        if (!rows.length) return h('div', 'sh-empty', `${c.name || 'This survivor'} has no mutations.`);
        if (!rows.some(r => r.id === selMut)) selMut = rows[0].id;
        const item = r => { const [label, tone] = LEVEL[r.level] ?? LEVEL.reference, slot = ctx.slot(r.id), sub = h('small', '', `${USE[r.use] ?? 'Passive'} · `, h('span', tone, label));
            const row = h('div', `sh-item${r.id === selMut ? ' on' : ''}`, h('span', 'slot', icon(r.icon, 18, r.id)), h('div', 'text', h('div', 'name', r.name), sub), slot?.key ? keycap(slot.key) : h('span'));
            row.tabIndex = 0; row.onclick = () => { selMut = r.id; render(); }; row.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); row.onclick(); } }; return row; };
        const groups = [['physical', 'Physical'], ['mental', 'Mental'], ['plant', 'Plant']].map(([k, t]) => [t, rows.filter(r => r.kind === k)]).filter(g => g[1].length);
        const list = h('div', 'sh-list', groups.map(([t, rs]) => [head(t), rs.map(item)]), h('div', 'sh-legend', [['ok', 'In play'], ['warn', 'Partly in play'], ['off', 'Not in play']].map(([c2, t]) => h('span', '', h('i', c2), t))));
        const r = rows.find(x => x.id === selMut), a = r.action, slot = ctx.slot(r.id), [label, tone] = LEVEL[r.level] ?? LEVEL.reference;
        const stat = (k, v) => h('div', 'sh-stat', h('small', '', k), h('strong', '', v));
        const stats = a ? h('div', 'sh-stats',
            stat(a.type === 'radiation' ? 'Intensity' : ['healing', 'will'].includes(a.type) ? 'Effect' : 'Damage', a.diceText ?? (a.dice ? `${a.dice}d6 ${a.type}` : a.type === 'healing' ? 'All hit points' : a.type === 'will' ? '+1 to hit, or mutations doubled' : 'See below')),
            stat('Range', a.rangeText ? a.rangeText : a.self ? 'Yourself' : a.contact ? 'Touch' : a.area ? `All within ${a.range} m` : `${a.range} m`),
            stat('Recovery', a.recovery ? a.recovery : a.type === 'will' ? 'Once a day, 1d4 minutes' : !a.interval ? 'See below' : a.interval === 1 ? 'Every round' : a.interval === 2 ? 'Every other round' : `Every ${a.interval}${a.interval === 3 ? 'rd' : 'th'} round`),
            stat('Rolls against', !a.roll || a.roll === 'none' ? 'No roll' : a.roll[0].toUpperCase() + a.roll.slice(1)),
            stat('Cover', a.roll === 'armour class' ? 'Applies' : 'Does not apply'), stat('Key', slot?.key || (r.use === 'attack' ? 'In a fight' : 'None'))) : null;
        const ready = slot ? h('span', `sh-ready ${slot.enabled ? 'ok' : 'off'}`, slot.enabled ? 'Ready' : 'Not ready') : null;
        if (ready && !slot.enabled && slot.reason) ready.title = slot.reason;
        const use = slot && r.use !== 'passive' ? button(`Use ${r.name.toLowerCase()}`, slot.click, { disabled: !slot.enabled, title: slot.enabled ? '' : slot.reason, cls: 'sh-primary' }) : null;
        const why = use && !slot.enabled && slot.reason ? h('div', 'muted', slot.reason) : null;
        const detail = h('div', 'sh-detail', h('div', 'sh-title', h('span', 'slot big gold', icon(r.icon, 28, r.id)), h('div', 'text', h('strong', '', r.name), h('small', '', `${r.kind[0].toUpperCase() + r.kind.slice(1)} ${r.defect ? 'defect' : 'mutation'} · ${lower(USE[r.use] ?? 'Passive')}`)), ready),
            r.text ? h('p', '', r.text) : null, stats,
            h('div', '', head('In this game'), h('div', '', h('span', `lvl ${tone}`, `${label}. `), r.summary ? `${r.summary} ` : '', r.ruling || (r.basis === 'raw' ? 'As printed.' : r.basis === 'unverified' ? '' : ''))),
            h('div', '', head('Not modelled'), r.gaps.length ? h('ul', '', r.gaps.map(g => h('li', '', g))) : h('div', 'muted', r.level === 'play' || r.level === 'creation' ? 'Nothing: every effect of this mutation reaches play.' : 'This mutation has no effect in the game yet.')),
            use, why, r.use === 'attack' ? h('div', 'sh-foot', slot?.key ? `In a fight, press ${slot.key} or use the slot on the action bar.` : 'Attack mutations take a key on the action bar when a fight begins.') : null);
        return h('div', 'sh-split mut', list, detail);
    }
    // ---- Gear ----
    // One grid, one row per thing carried: Name · Weight · Qty · Edit · Delete. Edit opens the row's own panel underneath
    // (equip, wear, use, examine, compare); Delete drops the item on the ground here, after a confirmation in the row.
    const FILTERS = [['all', 'All'], ['weapon', 'Weapons'], ['armor', 'Armour'], ['artifact', 'Artifacts'], ['item', 'Supplies']];
    function gearDetail(r, c, locked, lockNote) {
        const cmp = (label, a, b) => h('div', 'sh-cmp', h('span', '', label), h('strong', '', String(a)), h('span', 'other', String(b)));
        let detail;
        if (r.kind === 'weapon') { const w = r.def, o = gw.getWeapon(c.equipment.weaponId);
            detail = h('div', 'sh-detail', h('small', '', r.detail), h('div', 'sh-cmp headrow', h('span'), h('span', '', r.equipped ? 'In hand' : r.name), h('span', 'other', r.equipped ? '' : 'In hand')),
                cmp('Weapon class', w.wc, r.equipped ? '' : o.wc), cmp('Damage, man-sized or smaller', diceText(w.small), r.equipped ? '' : diceText(o.small)), cmp('Damage, larger', diceText(w.large), r.equipped ? '' : diceText(o.large)), cmp('Range', w.range ? `${w.range} m` : 'None', r.equipped ? '' : o.range ? `${o.range} m` : 'None'),
                r.equipped ? h('div', 'muted', 'This is the weapon in hand.') : button(`Equip the ${lower(r.name)}`, () => ctx.equip('weapon', r.id), { disabled: locked, title: locked ? lockNote : '', cls: 'sh-primary' })); }
        else if (r.kind === 'armor') { const o = gw.getArmor(c.equipment.armorId);
            detail = h('div', 'sh-detail', h('div', 'sh-cmp headrow', h('span'), h('span', '', r.equipped ? 'Worn' : 'This'), h('span', 'other', r.equipped ? '' : 'Worn')), cmp('Armour class', r.def.ac, r.equipped ? '' : o.ac),
                r.equipped ? button('Take off the armour', () => ctx.equip('armor', 'none'), { disabled: locked, title: locked ? lockNote : '', cls: 'sh-primary' }) : button(`Wear the ${lower(r.name)}`, () => ctx.equip('armor', r.id), { disabled: locked, title: locked ? lockNote : '', cls: 'sh-primary' })); }
        else if (r.kind === 'artifact') { const a = r.item.artifact, info = ctx.artifact(r.item);
            detail = h('div', 'sh-detail', h('p', '', a.identified ? `${a.charges ?? 0} shots remaining${a.conditionKnown && a.functioning === false ? ' · Nonfunctional' : ''}` : 'Its purpose is unknown.'), info.notes.map(n => h('p', 'muted', n)), h('div', 'sh-actions', info.buttons.map(([label, fn, disabled]) => button(label, fn, { disabled })))); }
        else { const s = r.item.antidote ? ctx.slot(`antidote-${r.item.antidote}`) : null;
            detail = h('div', 'sh-detail', r.item.antidote ? h('p', 'muted', `Counters poison of intensity ${r.item.antidote}. Taken in a fight when poisoned: key 4, or Use here.`) : h('p', 'muted', 'Supplies.'),
                s ? button('Use', () => s.click(), { disabled: !s.enabled, title: s.enabled ? '' : s.reason || 'Taken in a fight, when poisoned (key 4)', cls: 'sh-primary' }) : null); }
        detail.append(h('div', 'sh-weights', line('Item weight', r.count > 1 ? `${kgText(r.weightKg)} each` : kgText(r.weightKg)), line('Counts toward load', kgText(r.loadKg))));
        if ((r.kind === 'weapon' || r.kind === 'armor') && locked) detail.append(h('div', 'sh-foot', lockNote));
        return detail;
    }
    function gearTab(c, entry) {
        const rows = gearRows(entry, ctx.owned()).filter(r => !(r.kind === 'armor' && r.id === 'none')), locked = ctx.locked(), lockNote = c.hp <= 0 ? 'The dead change nothing.' : 'Weapons and armour cannot be changed during a fight.';
        if (!rows.some(r => r.key === editKey)) editKey = null;
        if (!rows.some(r => r.key === dropKey)) dropKey = null;
        const inHand = rows.find(r => r.kind === 'weapon' && r.equipped), worn = rows.find(r => r.kind === 'armor' && r.equipped);
        const used = (label, ico, text) => h('div', 'sh-used', h('span', 'slot gold', icon(ico, 20)), h('div', '', h('small', '', label), h('strong', '', text)));
        const inuse = h('div', 'sh-inuse', used('Weapon in hand', inHand?.icon ?? 'sword', inHand?.name ?? gw.getWeapon(c.equipment.weaponId).name), used(`Armour · AC ${c.armorClass}`, 'armor', worn?.name ?? 'None worn'));
        const load = c.encumbrance ? h('p', 'sh-load', `${c.encumbrance.kg} kg carried · ${c.encumbrance.label} · ${gw.characterMovement(c, gw.baseMovement(c)).toFixed(1)} m/round${c.encumbrance.unknown.length ? ' · Unknown: ' + c.encumbrance.unknown.join(', ') : ''}`) : null;
        const chips = h('div', 'sh-filters', FILTERS.map(([id, label]) => { const b = button(label, () => { filter = id; render(); }, { cls: 'sh-filter' }); b.setAttribute('aria-pressed', String(filter === id)); return b; }));
        const shown = rows.filter(r => filter === 'all' || r.kind === filter);
        const cell = (cls, ...kids) => h('td', cls, ...kids), th = (t, cls = '') => { const n = h('th', cls, t); n.scope = 'col'; return n; };
        const iconBtn = (name, label, fn, opts = {}) => { const b = button('', fn, { ...opts, title: opts.title || label }); b.setAttribute('aria-label', label); b.append(icon(name, 15)); return b; };
        const tbody = h('tbody');
        for (const r of shown) {
            const qty = r.count ?? 1, block = dropBlock(r, locked, lockNote), editing = r.key === editKey, dropping = r.key === dropKey;
            const tag = r.equipped ? h('span', 'sh-tag', r.kind === 'weapon' ? 'In hand' : 'Worn') : null;
            // A device's next step (Experiment, Install cell) right on its row, not only behind Edit (v0.6.65).
            const next = r.kind === 'artifact' ? ctx.artifact(r.item).buttons.find(([label, , off]) => !off && ['Experiment', 'Install cell'].includes(label)) : null;
            const quick = next ? button(next[0], next[1], { cls: 'sh-quick', title: `${next[0]}: ${r.name}` }) : null;
            // The column is what counts toward load, so it adds up to the total row; worn armour also shows its own weight.
            const weight = h('span', '', kgShort(r.loadKg), r.kind === 'armor' && r.equipped && r.loadKg !== r.weightKg ? h('small', 'sub', `${kgShort(r.weightKg)} worn`) : null);
            const tr = h('tr', `sh-gridrow${editing ? ' editing' : ''}${dropping ? ' dropping' : ''}`,
                cell('name', h('div', 'namecell', h('span', 'slot sm', icon(r.icon, 15, r.id)), h('span', 'nm', r.name), tag, quick)),
                cell('num', weight),
                cell('num', String(qty)),
                cell('act', iconBtn('edit', editing ? `Close ${r.name}` : `Edit ${r.name}`, () => { editKey = editing ? null : r.key; dropKey = null; render(); }, { cls: `sh-icon${editing ? ' on' : ''}` })),
                cell('act', iconBtn('trash', `Drop ${r.name}`, () => { dropKey = dropping ? null : r.key; editKey = null; dropQty = 1; render(); }, { disabled: !!block, title: block || `Drop ${r.name} here`, cls: 'sh-icon danger' })));
            tr.title = `${r.detail ?? ''}${r.detail ? ' · ' : ''}${gearWeightLabel(r)}`;
            tr.ondblclick = () => { editKey = editing ? null : r.key; dropKey = null; render(); };
            tr.setAttribute('aria-expanded', String(editing));
            tbody.append(tr);
            if (editing) { const td = h('td', 'sh-editcell', gearDetail(r, c, locked, lockNote)); td.colSpan = 5; tbody.append(h('tr', 'sh-editrow', td)); }
            if (dropping) {
                const max = qty, input = max > 1 ? h('input') : null;
                if (input) { Object.assign(input, { type: 'number', min: 1, max, value: Math.min(dropQty, max) }); input.oninput = () => { dropQty = Math.max(1, Math.min(max, Math.floor(+input.value || 1))); }; input.setAttribute('aria-label', 'How many to drop'); input.onkeydown = e => e.stopPropagation(); }
                const confirm = button('Drop', () => { const n = input ? Math.max(1, Math.min(max, Math.floor(+input.value || 1))) : 1; dropKey = null; ctx.drop(r, n); }, { cls: 'sh-danger' });
                const td = h('td', 'sh-confirm', h('span', '', max > 1 ? 'Drop ' : `Drop the ${lower(r.name)} here? `), input, max > 1 ? h('span', '', ` of ${max} here? `) : null,
                    h('small', '', 'It stays on the ground at this spot; pick it up again from the Bag tab while you stand here.'), h('span', 'sh-actions', confirm, button('Cancel', () => { dropKey = null; render(); })));
                td.colSpan = 5;
                tbody.append(h('tr', 'sh-droprow', td));
            }
        }
        if (!shown.length) { const td = h('td', 'muted', 'Nothing of this kind is carried.'); td.colSpan = 5; tbody.append(h('tr', '', td)); }
        const total = shown.reduce((n, r) => n + (r.count ?? 1), 0), kg = shown.reduce((n, r) => n + (r.loadKg ?? 0), 0);
        const totalName = h('td', 'name', filter === 'all' ? 'Total counted toward load' : 'Total shown'), spacer = h('td');
        spacer.colSpan = 2;
        const table = h('table', 'sh-grid', h('thead', '', h('tr', '', th('Name'), th('Weight', 'num'), th('Qty', 'num'), th('Edit', 'act'), th('Delete', 'act'))), tbody,
            h('tfoot', '', h('tr', '', totalName, h('td', 'num', kgShort(kg)), h('td', 'num', String(total)), spacer)));
        return h('div', 'sh-gear', h('div', 'sh-geartop', inuse, load), chips, h('div', 'sh-gridwrap', table));
    }
    // ---- Company ----
    function companyTab(c, entry) {
        const list = ctx.party(), fight = ctx.fight(), lead = gw.leadership(c, 'animal'), nf = list.filter(m => m.role === 'follower').length, wages = list.reduce((n, m) => n + (m.wage ?? 0), 0), busy = !!(entry.encounter || entry.pendingEncounter);
        const stat = (k, v) => h('div', 'sh-stat', h('small', '', k), h('strong', '', v));
        const all = catalog(), names = ids => ids.map(id => all.find(x => x.id === id)?.name ?? id).join(', ');
        const cards = list.map(m => { const a = fight?.actors.find(x => x.companionId === m.id), ch = m.character, now = a ? a.hp : ch.maxHp - (m.damage ?? 0), follower = m.role === 'follower';
            const stock = m.stock ? `${TYPE[m.species] ?? m.species}, ${m.stock} stock` : TYPE[m.species] ?? m.species;
            return h('div', `sh-member${a && (a.hp <= 0 || a.fled) ? ' down' : ''}`, h('div', `sh-portrait small ${follower ? 'follower' : 'hireling'}`, m.name[0]),
                h('div', 'text', h('div', 'who', h('strong', '', m.name), h('span', `role ${follower ? 'ok' : 'warn'}`, follower ? 'Follower' : 'Hireling'), a?.fled ? h('span', 'role off', 'Fled') : null), h('div', 'kind', `${stock} · ${follower ? 'serves out of loyalty' : `${m.wage} domars a week · ${m.daysPaid ?? 7} day${(m.daysPaid ?? 7) === 1 ? '' : 's'} paid`}`), h('small', '', `Mutations: ${ch.mutations.length ? names(ch.mutations) : 'None'}`)),
                h('div', 'vitals', hpBar(now, ch.maxHp), h('small', '', `AC ${ch.armorClass} · ${gw.getWeapon(ch.equipment.weaponId).name}`)),
                button('Dismiss', () => ctx.dismiss(m), { disabled: busy, title: busy ? 'Finish the encounter first' : `${m.name} leaves the party` })); });
        return h('div', 'sh-company', h('div', 'sh-stats', stat('Followers', `${nf} of ${lead.followers}`), stat('Hirelings', String(list.length - nf)), stat('Wages each week', `${wages} domars`)), head('With you'),
            cards.length ? cards : h('div', 'sh-empty', 'You travel alone. Ask at the trading post for companions.'),
            h('div', 'sh-foot', `Followers are limited by Charisma (${lead.followers} of the valley's mutated animals); hirelings are not. In a fight their hit points here follow the fight. Orders are not in this version.`));
    }
    function render() {
        if (!open) return;
        const c = ctx.character(), entry = ctx.entry();
        if (!c || !entry) { ident.replaceChildren(); tabs.replaceChildren(); body.replaceChildren(h('div', 'sh-empty', 'No survivor selected.')); return; }
        const me = fightActor(), keep = [...body.querySelectorAll('.sh-list,.sh-gridwrap,.sh-detail')].map(n => n.scrollTop), top = body.scrollTop;
        const focus = document.activeElement && body.contains(document.activeElement) ? document.activeElement.textContent : null;
        drawIdent(c, entry, me);
        drawTabs();
        body.replaceChildren(state.tab === 'mutations' ? mutationsTab(c) : state.tab === 'gear' ? gearTab(c, entry) : state.tab === 'company' ? companyTab(c, entry) : sheetTab(c, entry, me));
        body.dataset.tab = state.tab;
        body.scrollTop = top;
        [...body.querySelectorAll('.sh-list,.sh-gridwrap,.sh-detail')].forEach((n, i) => { n.scrollTop = keep[i] ?? 0; });
        if (focus) [...body.querySelectorAll('button,.sh-item')].find(n => n.textContent === focus)?.focus({ preventScroll: true });
    }
    function show(tab = state.tab, gearKey = null) { if (gearKey) { editKey = gearKey; dropKey = null; filter = 'all'; } state.tab = TABS.some(t => t[0] === tab) ? tab : 'sheet'; open = true; win.hidden = false; render(); place(); save(); }
    function close() { if (!open) return; open = false; win.hidden = true; if (win.contains(document.activeElement)) document.activeElement.blur(); }
    // The same key that opened a tab closes the window; a different key switches tabs.
    function toggle(tab) { if (open && state.tab === tab) close(); else show(tab); }
    return { show, close, toggle, render, isOpen: () => open, tab: () => state.tab };
}
