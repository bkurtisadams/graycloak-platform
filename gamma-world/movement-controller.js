// Pointer and keyboard movement share the same requested pace. The engine retains fastest pace already used.
export const PACE_LABELS = {normal:'Normal',trot:'Trot',charge:'Charge',maximum:'Maximum'};
export const requestedPace = (event, selected='normal') => event?.ctrlKey ? 'charge' : event?.shiftKey ? 'trot' : selected;
export function clearMovePreview(board) {
    board.classList?.remove('dragging');
    for (const cell of [...board.children]) {if(cell.classList?.contains?.('drag-ruler')){cell.remove();continue;}cell.classList.remove('drag-path','drag-ok','drag-invalid','drag-extra','drag-extra-path');for(const ghost of cell.querySelectorAll?.('.drag-ghost')??[])ghost.remove();}
}
// The ruler (v0.6.85): a line along the route from the token, green within the normal move, yellow into extra
// movement, red where the token cannot go.
function drawRuler(board, cellAt, actor, path, bands) {
    if (!globalThis.document?.createElementNS || !actor || !path?.length || !board.getBoundingClientRect) return;
    const box = board.getBoundingClientRect(), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    const centre = p => { const c = cellAt(p); if (!c) return null; const r = c.getBoundingClientRect(); return `${r.left - box.left + r.width / 2},${r.top - box.top + r.height / 2}`; };
    const kinds = Array.isArray(bands) ? bands : path.map(() => bands), split = kinds.indexOf('extra');
    const parts = split < 0 ? [['normal', [actor, ...path]]] : [['normal', [actor, ...path.slice(0, split)]], ['extra', [split ? path[split - 1] : actor, ...path.slice(split)]]];
    svg.setAttribute('class', 'drag-ruler'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('width', String(box.width)); svg.setAttribute('height', String(box.height));
    for (const [kind, pts] of parts) { if (pts.length < 2) continue; const line = document.createElementNS(ns, 'polyline'); line.setAttribute('class', kind === 'normal' && !Array.isArray(bands) && bands === 'ok' ? 'ok' : kind); line.setAttribute('points', pts.map(centre).filter(Boolean).join(' ')); svg.append(line); }
    board.append(svg);
}
export function showMovePreview(board, point, path, label, actor, band = path ? 'ok' : 'invalid') {
    clearMovePreview(board);
    if(!point)return;
    board.classList?.add('dragging');
    const index=new Map([...board.children].filter(c=>c.dataset.x!=null).map(c=>[`${c.dataset.x},${c.dataset.y}`,c]));
    const cellAt = p => index.get(`${p.x},${p.y}`);
    for(const p of path??[])cellAt(p)?.classList.add('drag-path');
    const cell=cellAt(point);if(!cell)return;
    cell.classList.add(path?'drag-ok':'drag-invalid');
    if(path&&(Array.isArray(band)?band.at(-1):band)==='extra')cell.classList.add('drag-extra');
    for(const [i,p] of (path??[]).entries())if((Array.isArray(band)?band[i]:band)==='extra')cellAt(p)?.classList.add('drag-extra-path');
    drawRuler(board,cellAt,actor,path,band);
    const ghost=document.createElement('span');ghost.className='drag-ghost';ghost.textContent=(actor?.name??'P')[0];ghost.title=label;cell.append(ghost);
    const tip=document.createElement('span');tip.className='drag-ghost drag-cost';tip.textContent=label;cell.append(tip);
}
