// Pointer and keyboard movement share the same requested pace. The engine retains fastest pace already used.
export const PACE_LABELS = {normal:'Normal',trot:'Trot',charge:'Charge',maximum:'Maximum'};
export const requestedPace = (event, selected='normal') => event?.ctrlKey ? 'charge' : event?.shiftKey ? 'trot' : selected;
export function clearMovePreview(board) {
    for (const cell of board.children) {cell.classList.remove('drag-path','drag-ok','drag-invalid');for(const ghost of cell.querySelectorAll?.('.drag-ghost')??[])ghost.remove();}
}
export function showMovePreview(board, point, path, label, actor) {
    clearMovePreview(board);
    if(!point)return;
    const index=new Map([...board.children].filter(c=>c.dataset.x!=null).map(c=>[`${c.dataset.x},${c.dataset.y}`,c]));
    const cellAt = p => index.get(`${p.x},${p.y}`);
    for(const p of path??[])cellAt(p)?.classList.add('drag-path');
    const cell=cellAt(point);if(!cell)return;
    cell.classList.add(path?'drag-ok':'drag-invalid');
    const ghost=document.createElement('span');ghost.className='drag-ghost';ghost.textContent=(actor?.name??'P')[0];ghost.title=label;cell.append(ghost);
    const tip=document.createElement('span');tip.className='drag-ghost drag-cost';tip.textContent=label;cell.append(tip);
}
