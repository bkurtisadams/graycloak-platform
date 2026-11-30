import { readCampaign } from './campaign.js';
const $ = id => document.getElementById(id);

// Menu
const menuBtn = $('menuBtn'), menuList = $('menuList');
function setMenu(open) {
    menuList.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
}
menuBtn.addEventListener('click', e => { e.stopPropagation(); setMenu(menuList.hidden); });
menuList.addEventListener('click', e => { if (e.target.closest('button, a')) setMenu(false); });
document.addEventListener('click', e => { if (!menuList.hidden && !e.target.closest('.topmenu')) setMenu(false); });

// Esc closes the menu first, then the Journal/Map window (the character sheet handles its own Esc)
window.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!menuList.hidden) { e.stopImmediatePropagation(); setMenu(false); menuBtn.focus(); return; }
    if (document.querySelector('.sheet-window:not([hidden])') || document.querySelector('dialog[open]')) return;
    if (!$('utilityPanel').hidden) { e.stopImmediatePropagation(); $('closeUtility').click(); }
}, true);

// Drag the window by its title bar, kept inside the stage
const panel = $('utilityPanel'), bar = $('utilityBar');
let drag = null;
bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    const area = panel.offsetParent.getBoundingClientRect(), box = panel.getBoundingClientRect();
    drag = { dx: e.clientX - box.left, dy: e.clientY - box.top, area };
    panel.classList.add('is-dragging');
    bar.setPointerCapture(e.pointerId);
});
bar.addEventListener('pointermove', e => {
    if (!drag) return;
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const left = Math.min(Math.max(e.clientX - drag.dx - drag.area.left, 0), Math.max(0, drag.area.width - w));
    const top = Math.min(Math.max(e.clientY - drag.dy - drag.area.top, 0), Math.max(0, drag.area.height - h));
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
});
const endDrag = () => { drag = null; panel.classList.remove('is-dragging'); };
bar.addEventListener('pointerup', endDrag);
bar.addEventListener('pointercancel', endDrag);

// Long names keep a tooltip
const nameEl = $('name');
const tip = () => { nameEl.title = nameEl.textContent; };
new MutationObserver(tip).observe(nameEl, { childList: true, characterData: true, subtree: true });
tip();

// Empty state when no survivor is loaded
const empty = document.createElement('div');
empty.className = 'play-empty';
empty.setAttribute('role', 'status');
empty.hidden = true;
const h = document.createElement('h2'), p = document.createElement('p');
h.textContent = 'No survivor ready to play';
p.textContent = 'Choose a survivor, or create one. A draft must be finished before you can play it.';
const pick = document.createElement('a'), make = document.createElement('a');
pick.className = 'gw-btn gw-btn--primary';
pick.href = 'index.html';
pick.textContent = 'Character Select';
make.className = 'gw-btn';
make.href = 'create.html';
make.textContent = 'Create survivor';
empty.append(h, p, pick, make);
$('worldArea').append(empty);
const data = readCampaign(), current = data.characters?.[data.active];
empty.hidden = !!current && !current.wizardDraft;
