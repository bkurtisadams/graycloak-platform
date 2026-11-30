import * as gw from '../packages/gamma-world-rules/index.js';
import { wizardPreview, wizardDiscard } from './app.js';

const $ = id => document.getElementById(id);
const TYPES = { psh: 'Pure Strain Human', humanoid: 'Humanoid', animal: 'Mutated Animal', plant: 'Intelligent Plant', robot: 'Robot' };
const ATTR = { MS: 'Mental Strength', IN: 'Intelligence', DX: 'Dexterity', CH: 'Charisma', CN: 'Constitution', PS: 'Physical Strength' };
const STEPS = ['Type', 'Attributes', 'Mutations', 'Equipment', 'Name'];
const NO_MUTATIONS = ['psh', 'robot'];
const ALL_MUTATIONS = [...gw.PHYSICAL, ...gw.MENTAL, ...gw.PLANT];

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
const radios = () => [...document.querySelectorAll('#typeCards input[type=radio]')];
const currentStep = () => (Number(/Step (\d)/.exec($('wizardProgress').textContent)?.[1]) || 1) - 1;

function buildSteps() {
    $('creatorSteps').replaceChildren(...STEPS.map((label, i) => {
        const li = el('li', '');
        li.append(el('span', 'gw-steps__dot', String(i + 1)), el('span', 'gw-steps__label', label));
        return li;
    }));
}

function renderSteps(step, skipMutations) {
    [...$('creatorSteps').children].forEach((li, i) => {
        const skipped = i === 2 && skipMutations;
        li.classList.toggle('is-current', i === step);
        li.classList.toggle('is-done', i < step && !skipped);
        li.classList.toggle('is-skipped', skipped);
        if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
        li.querySelector('.gw-steps__dot').textContent = i < step && !skipped ? '✓' : skipped ? '–' : String(i + 1);
    });
}

function syncCards() {
    const species = $('species').value, locked = $('species').disabled;
    for (const r of radios()) {
        r.checked = r.value === species;
        r.disabled = locked;
        r.closest('.type-card').classList.toggle('is-locked', locked && !r.checked);
    }
    $('typeLock').hidden = !locked;
}

function stat(label, value, title) {
    const s = el('div', 'gw-stat'), small = el('small', '', label), strong = el('strong', '', value);
    if (title) s.title = title;
    s.append(small, strong);
    return s;
}

function section(title) { const s = el('section', 'cp-block'); s.append(el('h3', '', title)); return s; }

function renderPreview(step) {
    const species = $('species').value, p = wizardPreview(), c = p?.current;
    const stock = species === 'animal' ? $('stock').value.trim() : '';
    const name = $('name').value.trim();
    const root = $('creatorPreview');
    const head = el('div', 'cp-head');
    const avatar = el('span', 'gw-avatar', (name || TYPES[species])[0].toUpperCase());
    const who = el('div', 'cp-who');
    who.append(el('strong', '', name || 'Unnamed survivor'), el('span', '', TYPES[species] + (stock ? ' · ' + stock : '')));
    head.append(avatar, who);

    const attrs = section('Attributes');
    const grid = el('div', 'cp-stats');
    for (const k of gw.ATTRIBUTES) grid.append(stat(k, c?.attributes ? String(c.attributes[k]) : '—', ATTR[k]));
    attrs.append(grid);
    if (!c?.attributes) attrs.append(el('p', 'cp-hint', 'Roll attributes in step 2.'));

    const vitals = section('Vitals');
    if (c?.maxHp) {
        const pct = Math.max(0, Math.min(100, Math.round(100 * c.hp / c.maxHp)));
        const bar = el('div', 'gw-bar'), fill = el('i'), label = el('span', '', `HP ${c.hp}/${c.maxHp}`);
        fill.style.setProperty('--v', pct + '%');
        bar.append(fill, label);
        const row = el('div', 'cp-vitals');
        row.append(bar, stat('AC', String(c.armorClass), 'Armor class'));
        vitals.append(row);
    } else vitals.append(el('p', 'cp-hint', 'Hit points come from your Constitution.'));

    const muts = section('Mutations');
    if (NO_MUTATIONS.includes(species)) muts.append(el('p', 'cp-hint', 'None for this character type.'));
    else if (!p) muts.append(el('p', 'cp-hint', 'Rolled with your attributes, chosen in step 3.'));
    else {
        const ids = c.mutations ?? [];
        muts.append(el('p', 'cp-count', `${p.chosen} of ${p.slots} chosen`));
        if (ids.length) {
            const list = el('ul', 'cp-list');
            for (const id of ids) {
                const e = ALL_MUTATIONS.find(x => x.id === id);
                const li = el('li', e?.defect ? 'is-defect' : '', e?.name ?? id);
                if (e?.defect) li.append(el('em', '', ' defect'));
                list.append(li);
            }
            muts.append(list);
        }
    }

    const gear = section('Equipment');
    if (p && step >= 3) {
        const w = gw.getWeapon($('weapon').value), a = gw.getArmor($('armor').value);
        const rows = el('dl', 'cp-gear');
        rows.append(el('dt', '', 'Weapon'), el('dd', '', w.name), el('dt', '', 'Armor'), el('dd', '', a.name), el('dt', '', 'Body mass'), el('dd', '', `${$('weight').value} kg`));
        gear.append(rows);
    } else gear.append(el('p', 'cp-hint', 'Chosen in step 4.'));

    const parts = [head, attrs, vitals, muts, gear];
    if (p && c?.reviewRequired?.length) {
        const note = el('p', 'cp-review');
        note.append(el('b', '', 'Referee review: '), document.createTextNode(c.reviewRequired.join('; ')));
        parts.push(note);
    }
    root.replaceChildren(...parts);
}

function render() {
    const step = currentStep();
    syncCards();
    renderSteps(step, NO_MUTATIONS.includes($('species').value) && step > 2);
    renderPreview(step);
}

const later = () => setTimeout(render, 0);

function init() {
    buildSteps();
    const lock = el('p', 'creator-note', 'Type is locked once attributes are rolled. Discard the character to pick another type.');
    lock.id = 'typeLock';
    lock.hidden = true;
    $('typeCards').after(lock);
    for (const r of radios()) r.addEventListener('change', () => {
        if (!r.checked) return;
        $('species').value = r.value;
        $('species').dispatchEvent(new Event('change'));
        render();
    });
    $('wizardDiscard').addEventListener('click', () => $('discardDialog').showModal());
    $('discardDialog').addEventListener('close', () => {
        if ($('discardDialog').returnValue !== 'discard') return;
        try { wizardDiscard(); location.href = 'create.html'; } catch (e) { $('wizardError').textContent = e.message; }
    });
    $('species').addEventListener('change', later);
    const main = document.querySelector('main.creator');
    for (const type of ['click', 'input', 'change']) main.addEventListener(type, later);
    render();
}

init();
