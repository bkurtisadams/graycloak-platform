// One floating surface per actor. The scene retains its own live sheet and combat callbacks.
window.ActorWindows=(()=>{
  const frames=new Map();
  let top=1200;
  const tray=document.createElement('div');
  tray.id='actor-tray';document.body.append(tray);
  const style=document.createElement('style');
  style.textContent=`
    #actor-tray{position:fixed;bottom:76px;left:8px;display:flex;gap:4px;flex-wrap:wrap;max-width:90vw;z-index:2100}
    #actor-tray button,.actor-min{cursor:pointer;background:#312418;border:1px solid #89683a;color:#f8dd9c;padding:6px 12px;border-radius:5px;font:14px system-ui}
    .actor-frame{position:fixed!important;left:var(--ax)!important;top:var(--ay)!important;transform:none!important;box-sizing:border-box;resize:both;overflow:hidden;min-width:min(360px,96vw);min-height:min(210px,92dvh);max-height:96dvh!important;max-width:98vw!important;box-shadow:0 10px 36px #0009}
    .actor-frame[hidden]{display:none!important}
    .actor-frame .win-h{touch-action:none}
  `;document.head.append(style);
  let paused=false;
  // Restoring a minimized sheet must not briefly pause a journey.
  let batching=false;
  function batch(fn){
    batching=true;
    try{fn()}finally{batching=false;notify()}
  }
  function notify(){
    if(batching)return;
    const visible=[...frames.values()].some(f=>!f.passive&&!f.el.hidden);
    if(visible===paused)return;
    paused=visible;
    window.GHTravel?.sheet(visible);
  }
  function manage(key,el,w,close,refresh,passive=false,changed=null){
    const storage=ADNDWhere.scoped('gcc-window-'+(key==='live'?CUR._id+'/':key),window.GHTravel?ADNDWhere.pc:CUR?._id);
    let pos={};
    try{pos=JSON.parse(localStorage.getItem(storage))||{}}catch{}
    if(key==='sidebar-combat'&&pos.x==null){
      try{const legacy=JSON.parse(localStorage.getItem('gcc-tracker-layout'));if(legacy)pos={x:legacy.x,y:legacy.y}}catch{}
    }
    const offset=frames.size%6*29;
    let x=pos.x??Math.max(8,(innerWidth-1080)/2+offset),y=pos.y??(48+offset);
    if(key==='sidebar-combat'&&document.getElementById('ct-body')){
      const vp=document.getElementById('vp').getBoundingClientRect();
      pos.width??=286;
      pos.height??=Math.max(210,Math.min(380,Math.floor(vp.height*.43)));
      x=pos.x??Math.max(4,vp.right-pos.width-12);
      y=pos.y??Math.max(4,Math.min(vp.top+195,vp.bottom-pos.height-(vp.width<1140?275:78)));
    }
    el.classList.add('actor-frame');
    el.style.width=(pos.width||Math.min(passive?340:850,innerWidth-24))+'px';
    el.style.height=(pos.height||Math.min(passive?480:660,innerHeight-78))+'px';
    const chip=document.createElement('button');chip.hidden=true;tray.append(chip);
    let disposed=false;
    function fit(){
      if(disposed||el.hidden)return;
      // Clamp the displayed position without losing the preferred desktop layout.
      const left=Math.max(0,Math.min(x,innerWidth-el.offsetWidth));
      const top=Math.max(0,Math.min(y,innerHeight-el.offsetHeight));
      el.style.setProperty('--ax',left+'px');el.style.setProperty('--ay',top+'px');
    }
    function save(){
      if(disposed||el.hidden||!el.offsetWidth)return;
      const width=passive?parseFloat(el.style.width)||el.offsetWidth:el.offsetWidth;
      const height=passive?parseFloat(el.style.height)||el.offsetHeight:el.offsetHeight;
      try{localStorage.setItem(storage,JSON.stringify({x,y,width,height}))}catch{}
    }
    function front(){
      const raised=Number(el.style.zIndex)!==top;
      el.style.zIndex=++top;
      if(raised&&passive)changed?.();
    }
    function restore(){
      const hidden=el.hidden;
      el.hidden=false;chip.hidden=true;front();fit();notify();refresh?.();
      if(hidden)changed?.();
    }
    function minimize(){
      save();el.hidden=true;chip.hidden=false;notify();changed?.();
    }
    chip.onclick=restore;
    function decorate(){
      const header=w.querySelector('.win-h');
      if(!header||header.querySelector('.actor-min')||key.endsWith('/@ground'))return;
      chip.textContent=header.querySelector('b')?.textContent||'Sheet';
      const min=document.createElement('button');min.className='actor-min';min.title='Minimize';min.textContent='−';
      min.onclick=minimize;min.setAttribute('aria-label','Minimize '+chip.textContent);
      header.insertBefore(min,header.querySelector('.win-x,[data-float]'));
    }
    function down(e){
      front();
      if(e.button!==0||!e.composedPath().some(n=>n.classList?.contains('win-h')||n.classList?.contains('ct-head'))||e.composedPath().some(n=>n.tagName==='BUTTON'))return;
      e.preventDefault();
      const rect=el.getBoundingClientRect(),dx=e.clientX-rect.left,dy=e.clientY-rect.top;
      el.setPointerCapture(e.pointerId);
      el.onpointermove=ev=>{x=Math.max(0,Math.min(innerWidth-el.offsetWidth,ev.clientX-dx));y=Math.max(0,Math.min(innerHeight-el.offsetHeight,ev.clientY-dy));fit()};
      el.onlostpointercapture=()=>{el.onpointermove=null;save()};
    }
    const ro=new ResizeObserver(()=>{fit();save()});
    const mo=new MutationObserver(decorate);
    function dispose(){
      if(disposed)return;
      save();disposed=true;
      window.removeEventListener('resize',fit);
      el.onpointermove=el.onlostpointercapture=null;
      w.querySelector('.win-h .actor-min')?.remove();
      mo.disconnect();ro.disconnect();chip.remove();frames.delete(key);
      el.removeEventListener('pointerdown',down,true);el.classList.remove('actor-frame');
      el.hidden=false;el.style.height=el.style.zIndex='';notify();
    }
    window.addEventListener('resize',fit);
    frames.set(key,{el,passive,front,restore,minimize,dispose,close,refresh});
    el.addEventListener('pointerdown',down,true);mo.observe(w,{childList:true});ro.observe(el);
    decorate();el.style.zIndex=++top;fit();notify();
  }
  function open(key,init){
    if(frames.has(key)){frames.get(key).restore();return}
    const el=document.createElement('section'),root=el.attachShadow({mode:'open'});
    el.dataset.actorWindow=key;
    root.innerHTML='<style></style><div id="win" class="win"></div>';
    root.querySelector('style').textContent=GCCSheetStyle+`
      :host{display:block;color:var(--tx);font:15px/1.35 system-ui}
      #win{position:relative!important;inset:auto!important;width:100%!important;height:100%!important;max-height:none!important;max-width:none!important;overflow:auto;transform:none!important}
      .win-h{touch-action:none}.win-tabs{overflow-x:auto;flex-shrink:0}
      .actor-min{font-size:22px;color:var(--gold);cursor:pointer;background:none;border:none;padding:6px 10px}
    `;
    // Keep typing in a sheet out of the map and scene hotkeys.
    for(const type of ['keydown','keyup','keypress'])root.addEventListener(type,e=>e.stopPropagation());
    document.body.append(el);
    const w=root.getElementById('win');
    function close(){frames.get(key)?.dispose();el.remove()}
    try{
      const api=init(root,w,close);
      manage(key,el,w,close,api.refresh);
    }catch(e){close();throw e}
  }
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||document.querySelector('.gcc-dlg-overlay.open,dialog[open]'))return;
    const f=[...frames.values()].filter(f=>!f.el.hidden&&!f.el.classList.contains('live-tracker')).sort((a,b)=>b.el.style.zIndex-a.el.style.zIndex)[0];
    if(f){e.stopImmediatePropagation();f.close()}
  },true);
  return {manage,frames,open,batch};
})();
