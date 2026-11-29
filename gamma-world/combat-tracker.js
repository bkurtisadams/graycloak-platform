// A view of the actual side-based round, not an independent initiative system.
export function trackerRows(state, { staged = false, open = false } = {}) {
    const first = staged ? 'left' : state.order.first;
    const queue = state.sequence?.queue ?? [];
    const rank=id=>queue.includes(id)?queue.indexOf(id):999;
    return [...state.actors].sort((a,b) => queue.length ? rank(a.id)-rank(b.id) : Number(b.side === first) - Number(a.side === first)).map(a => ({
        id: a.id, name: a.name, side: a.side, dx: open || a.side === 'left' ? a.attributes.DX : null,
        hp: open || a.side === 'left' ? `${Math.max(0,a.hp)}/${a.maxHp} HP` : a.hp <= 0 ? 'Down' : a.hp === a.maxHp ? 'Uninjured' : a.hp/a.maxHp <= .25 ? 'Near death' : 'Wounded',
        status: a.fled ? 'Fled' : a.hp <= 0 ? a.dying ? (state.sequence?.activeId===a.id?'Acting now · dying stroke':'Dying stroke') : 'Down' : staged ? 'Ready' : state.status !== 'active' ? 'Finished' : state.sequence ? (a.id===state.sequence.activeId ? state.turn?.action?'Action chosen':'Acting now' : state.sequence.completed.includes(a.id)?'Turn complete':'Awaiting turn') : a.acted ? 'Acted' : state.meeting?.open ? 'Meeting' : a.id === 'player' ? 'Your action' : 'Pending',
        targetable: a.side === 'right' && a.hp > 0 && !a.fled,
        conditions: [a.bleeding && 'Bleeding', a.poisoned && 'Poisoned'].filter(Boolean)
    }));
}
export function renderTracker(host, state, { staged, open, targetId, placementId, selectedId, laboratory, select, place, pass, canPass = true, inspect } = {}) {
    if (!host) return;
    const make = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
    host.hidden = false;
    const heading = make('strong', staged ? 'SCENE SETUP' : `COMBAT TRACKER · ROUND ${state.round}`);
    const note = make('small', staged ? 'Select a token, then click an empty square to place it. Use Target separately.' : state.meeting?.open ? 'Encounter reaction pending' : state.status !== 'active' ? 'Encounter finished' : state.order.first === 'left' ? 'Your side first' : state.order.first === 'right' ? 'Creatures first' : 'Simultaneous round');
    const rows = trackerRows(state,{staged,open}).map(a => {
        const row = make('div', '', `tracker-row ${a.side}${a.id === targetId ? ' targeted' : ''}${state.status==='active' && a.id===state.sequence?.activeId?' acting':''}${a.id === (laboratory ? selectedId : placementId) && (laboratory || staged) ? ' placing' : ''}`);
        const b = make('button', `${a.name} · ${a.status}`, 'tracker-select'); b.type='button'; b.disabled = laboratory || staged ? false : !a.targetable;
        b.onclick = () => laboratory || staged ? place(a.id) : select(a.id);
        if (state.status==='active' && a.id===state.sequence?.activeId) b.setAttribute('aria-current','step');
        row.append(b, make('small', `${a.hp}${a.dx === null ? '' : ` · DX ${a.dx}`}${(open || a.side === 'left') && a.conditions.length ? ' · '+a.conditions.join(', ') : ''}`));
        if ((laboratory && state.actors.some(x=>x.id===a.id&&x.hp>0&&!x.fled) || staged && a.targetable)) { const t = make('button','Target','tracker-target'); t.type='button'; t.onclick=()=>select(a.id); row.append(t); }
        if (inspect && (!laboratory || open || a.side === 'left')) { const b = make('button',laboratory?'▤':'Sheet','tracker-inspect'); b.type='button'; b.title='Character sheet'; b.setAttribute('aria-label',`Character sheet for ${a.name}`); b.onclick=()=>inspect(a.id); row.append(b); }
        return row;
    });
    const controls = [];
    if (!staged && state.status === 'active' && pass) { const b = make('button', state.sequence?'End Turn (Space)':'Pass round (Space)', 'tracker-pass'); b.type='button'; b.disabled=!canPass || !!state.meeting?.open; b.onclick=pass; controls.push(b); }
    const previous=host.dataset.activeId;
    host.replaceChildren(heading,note,...rows,...controls);
    const id=state.status==='active' ? state.sequence?.activeId??'' : '';
    host.dataset.activeId=id;
    if(id && previous!==id) { const current=rows.find(r=>r.className.includes(' acting')); if(current && typeof host.getBoundingClientRect==='function') { const r=current.getBoundingClientRect(), h=host.getBoundingClientRect(); if(r.bottom>h.bottom) host.scrollTop+=r.bottom-h.bottom; else if(r.top<h.top) host.scrollTop+=r.top-h.top; } }
}
