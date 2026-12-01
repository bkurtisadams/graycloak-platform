import { applyArtwork } from './assets.js';

// The tracker is a projection of the rules engine's queue, never a second initiative system.
export function trackerRows(state, { staged = false } = {}) {
    const first = staged ? 'left' : state.order.first, queue = state.sequence?.queue ?? [];
    const rank = id => queue.includes(id) ? queue.indexOf(id) : Infinity;
    return [...state.actors].sort((a,b) => queue.length ? (rank(a.id)-rank(b.id) || 0) : Number(b.side===first)-Number(a.side===first)).map(a => {
        const acting = !staged && state.status==='active' && a.id===state.sequence?.activeId;
        const down = a.hp<=0 && !a.dying, complete = state.sequence ? state.sequence.completed.includes(a.id) : !!a.acted;
        const status = a.fled?'Fled':down?'Defeated':a.dying?(acting?'Acting now · dying stroke':'Dying stroke'):staged?'Ready':state.status!=='active'?'Finished':acting?'Acting now':complete?'Turn complete':state.meeting?.open?'Meeting':'Awaiting turn';
        return {id:a.id,name:a.name,side:a.side,portrait:a.creatureKey??a.companionId??a.id,species:a.species,acting,down,fled:!!a.fled,complete,status,targetable:a.hp>0&&!a.fled};
    });
}
export function renderTracker(host,state,{staged=false,targetId,selectedId,select,place,pass,canPass=true,inspect,canInspect=()=>false,canTarget=()=>true,hover,context}={}) {
    if(!host)return;
    const make=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
    const button=(text,cls,label,fn)=>{const b=make('button',text,cls);b.type='button';b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;return b;};
    const previous=host.dataset.activeId, scroll=host.children[1]?.scrollTop??0;
    host.hidden=false;
    const heading=make('div','','tracker-heading');
    heading.append(make('strong',staged?'SCENE SETUP':'COMBAT TRACKER'),make('small',staged?'Place tokens':`Round ${state.round}`));
    const list=make('div','','tracker-list');list.setAttribute('aria-label','Combatants in activation order');
    const rows=trackerRows(state,{staged}).map(a=>{
        const row=make('div','',`tracker-row ${a.side}${a.acting?' acting':''}${a.id===selectedId?' placing':''}${a.id===targetId?' targeted':''}${a.down||a.fled?' defeated':''}${a.complete?' completed':''}`);
        row.dataset.actor=a.id;row.title=a.status;
        const name=button('','tracker-select',`${a.name}, ${a.status}`,()=>place?.(a.id));
        const portrait=make('span',(a.name||'?')[0].toUpperCase(),'tracker-portrait');applyArtwork(portrait,'portraits',a.portrait,a.species);
        name.append(portrait,make('span',a.name,'tracker-name'));
        if(a.acting)name.setAttribute('aria-current','step');
        if(a.complete&&!a.acting&&!a.down&&!a.fled)name.append(make('span','✓','tracker-done'));
        if(inspect&&canInspect(a.id))name.ondblclick=()=>inspect(a.id);
        const t=button('','tracker-target',`${a.id===targetId?'Clear target':'Target'} ${a.name}`,()=>select?.(a.id===targetId?null:a.id));
        t.disabled=!a.targetable||!canTarget(a.id);t.setAttribute('aria-pressed',String(a.id===targetId));
        t.append(make('span','','tracker-crosshair'));
        row.append(name,t);
        row.onpointerenter=()=>hover?.(a.id);row.onpointerleave=()=>hover?.(null);
        if(context)row.oncontextmenu=e=>context(a.id,e);
        return row;
    });
    list.append(...rows);
    const footer=make('div','','tracker-footer');
    const active=rows.find(r=>r.className.includes(' acting'));
    const status=staged?'Select and place tokens':state.status!=='active'?'Encounter finished':state.meeting?.open?(state.meeting.programmed?'Watching':'Reaction pending'):state.order.first==='simultaneous'?'Simultaneous':state.order.first==='left'?'Allies first':'Creatures first';
    footer.append(make('small',status));
    if(!staged&&state.status==='active'&&pass){const b=button(state.sequence?'End Turn':'Pass round','tracker-pass','End turn (Space)',pass);b.disabled=!canPass||!!state.meeting?.open;footer.append(b);}
    hover?.(null);
    host.replaceChildren(heading,list,footer);list.scrollTop=scroll;
    const id=active?.dataset.actor??'';host.dataset.activeId=id;
    if(id&&id!==previous&&active.getBoundingClientRect&&list.getBoundingClientRect){const r=active.getBoundingClientRect(),h=list.getBoundingClientRect();if(r.bottom>h.bottom)list.scrollTop+=r.bottom-h.bottom;else if(r.top<h.top)list.scrollTop+=r.top-h.top;}
}
