// One gesture recognizer for exploration and combat. A click never commits movement.
// Capture only after crossing the drag threshold, leaving ordinary clicks/double-clicks intact.
export function mountCanvasControls(viewport, { board, enabled=()=>true, actorAt, select, preview, commit, clear, onContext, hitTest = e => globalThis.document?.elementFromPoint?.(e.clientX,e.clientY) } = {}) {
    let gesture=null, suppressClick=false, suppressContext=false;
    const cellAt = e => { const cell = hitTest(e)?.closest?.('.cell'); return cell && (!board.contains || board.contains(cell)) ? cell : null; };
    const pos = cell => cell && cell.dataset.x!=null ? {x:Number(cell.dataset.x),y:Number(cell.dataset.y)} : null;
    function down(e) {
        if (gesture || ![0,1,2].includes(e.button)) return;
        suppressClick=false; suppressContext=false;if(!enabled())return;
        const cell=e.target.closest?.('.cell'), id=actorAt?.(cell);
        if (e.button===0 && !id) return;
        gesture={id,button:e.button,pointer:e.pointerId,x:e.clientX,y:e.clientY,left:viewport.scrollLeft,top:viewport.scrollTop,drag:false,point:null};
    }
    function move(e) {
        const g=gesture; if (!g || g.pointer!==e.pointerId) return;
        if(!enabled()){finish(e,true);return;}
        const dx=e.clientX-g.x,dy=e.clientY-g.y;
        if (!g.drag && Math.hypot(dx,dy)<5) return;
        if (!g.drag) {g.drag=true;viewport.setPointerCapture?.(e.pointerId);if(g.button===0)select?.(g.id);}
        e.preventDefault?.();
        if (g.button!==0) {viewport.scrollLeft=g.left-dx;viewport.scrollTop=g.top-dy;return;}
        const point=pos(cellAt(e));const changed=!g.point||!point||g.point.x!==point.x||g.point.y!==point.y||g.ctrl!==e.ctrlKey||g.shift!==e.shiftKey;g.point=point;g.ctrl=e.ctrlKey;g.shift=e.shiftKey;if(changed)preview?.(g.id,point,e);
    }
    function finish(e, cancelled=false) {
        const g=gesture; if (!g || g.pointer!==e.pointerId) return;
        gesture=null;
        if (g.drag) {
            if(g.button===0) {suppressClick=true;const point=cancelled?null:pos(cellAt(e));clear?.();if(point)commit?.(g.id,point,e);}
            else suppressContext=true;
            e.preventDefault?.();
        } else if (!cancelled && g.button===2 && onContext) {suppressContext=true;if(g.id)onContext(g.id,e);}
        if(viewport.hasPointerCapture?.(e.pointerId))viewport.releasePointerCapture(e.pointerId);
    }
    const up=e=>finish(e,!enabled()), cancel=e=>finish(e,true), leave=e=>{if(gesture&&!gesture.drag)finish(e,true);};
    const click=e=>{if(suppressClick){suppressClick=false;e.preventDefault?.();e.stopImmediatePropagation?.();}};
    const context=e=>{if(!enabled())return;e.preventDefault?.();if(suppressContext||gesture?.drag||onContext&&gesture?.button===2){suppressContext=false;e.stopImmediatePropagation?.();}};
    const listeners=[['pointerdown',down],['pointermove',move],['pointerup',up],['pointercancel',cancel],['pointerleave',leave],['lostpointercapture',cancel],['click',click,true],['contextmenu',context,true]];
    for(const [type,fn,capture] of listeners)viewport.addEventListener(type,fn,capture);
    return {cancel(){if(!gesture?.drag)return false;finish({pointerId:gesture.pointer,preventDefault(){}},true);return true;},dispose(){if(gesture)finish({pointerId:gesture.pointer},true);for(const [type,fn,capture] of listeners)viewport.removeEventListener?.(type,fn,capture);}};
}
