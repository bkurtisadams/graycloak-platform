// One navigation header for every page. Pages hold an empty <nav data-site-nav> (or a fallback list of links) and this
// module fills it, so adding a page means adding one line to PAGES rather than editing ten HTML files.
// data-site-nav="bar"  (default) top-of-page links with a Rules Lab drop-down.
// data-site-nav="menu" a flat "Go to" list, for the play screen's Menu where a second bar would crowd the game controls.
export const PAGES = [
    { href: 'index.html', label: 'Character Select', group: 'game' },
    { href: 'create.html', label: 'Create Survivor', group: 'game' },
    { href: 'play.html', label: 'Play', group: 'game' },
    { href: 'lab.html', label: 'Rules Lab overview', group: 'lab' },
    { href: 'workshop.html', label: 'Rules workshop', group: 'lab', hint: 'Attack rolls, matrices, mutation tests' },
    { href: 'practice.html', label: 'Tactical laboratory', group: 'lab', hint: 'Staged fights and seeded encounters' },
    { href: 'local-world-lab.html', label: 'Local world laboratory', group: 'lab', hint: 'Doors, loot, fog, NPC groups' },
    { href: 'technology.html', label: 'Ancient technology', group: 'lab', hint: 'Identification, power, robots' },
    { href: 'lobby.html', label: 'Networking lobby', group: 'lab', hint: 'Emulator-only test' },
    { href: 'styleguide.html', label: 'Style guide', group: 'lab', hint: 'Shared colours and controls' }
];

export function currentPage(path = typeof location === 'undefined' ? '' : location.pathname) {
    const file = path.split('/').pop() || 'index.html';
    return PAGES.find(p => p.href === file)?.href ?? 'index.html';
}

function link(doc, page, here, withHint = false) {
    const a = doc.createElement('a');
    a.href = page.href;
    a.textContent = page.label;
    if (withHint && page.hint) { const s = doc.createElement('small'); s.textContent = page.hint; a.append(s); }
    if (page.href === here) a.setAttribute('aria-current', 'page');
    return a;
}

export function renderBar(nav, here = currentPage(), doc = document) {
    nav.classList.add('gw-sitenav');
    nav.setAttribute('aria-label', nav.getAttribute('aria-label') || 'Main navigation');
    const keep = [...nav.querySelectorAll('[data-keep]')]; // page-specific buttons such as Controls stay
    const game = PAGES.filter(p => p.group === 'game').map(p => link(doc, p, here));
    const lab = PAGES.filter(p => p.group === 'lab'), inLab = lab.some(p => p.href === here);
    const group = doc.createElement('div'), btn = doc.createElement('button'), menu = doc.createElement('div');
    group.className = 'gw-sitenav__group';
    btn.type = 'button';
    btn.className = 'gw-sitenav__toggle' + (inLab ? ' is-current' : '');
    btn.textContent = 'Rules Lab';
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    menu.className = 'gw-sitenav__menu';
    menu.hidden = true;
    menu.id = `gwSiteNavLab${Math.random().toString(36).slice(2, 7)}`;
    btn.setAttribute('aria-controls', menu.id);
    menu.append(...lab.map(p => link(doc, p, here, true)));
    group.append(btn, menu);
    const set = open => { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
    btn.addEventListener('click', e => { e.stopPropagation(); set(menu.hidden); if (!menu.hidden) menu.querySelector('a')?.focus(); });
    doc.addEventListener('click', e => { if (!menu.hidden && !group.contains(e.target)) set(false); });
    group.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !menu.hidden) { e.stopPropagation(); set(false); btn.focus(); }
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !menu.hidden) {
            const links = [...menu.querySelectorAll('a')], i = links.indexOf(doc.activeElement);
            e.preventDefault();
            links[(i + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus();
        }
    });
    nav.replaceChildren(...keep, ...game, group);
    return nav;
}

export function renderMenu(box, here = currentPage(), doc = document) {
    box.classList.add('gw-sitenav-list');
    const title = doc.createElement('div');
    title.className = 'gw-sitenav-list__title';
    title.textContent = 'Go to';
    box.replaceChildren(title, ...PAGES.filter(p => p.href !== here).map(p => { const a = link(doc, p, here); a.className = 'button'; return a; }));
    return box;
}

if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function')
    for (const node of document.querySelectorAll('[data-site-nav]')) (node.dataset.siteNav === 'menu' ? renderMenu : renderBar)(node);
