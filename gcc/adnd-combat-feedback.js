// Presentation only. Both engines report outcomes after rolls, never on intent.
window.CombatFeedback=(()=>{
  const key='gcc-combat-sound-v1',clips=new Map(),pending=new Map();
  let level=45,muted=false,context,bus;
  try{
    const data=JSON.parse(localStorage.getItem(key));
    if(Number.isFinite(data?.level))level=Math.max(0,Math.min(100,data.level));
    muted=data?.muted===true;
  }catch{}
  function load(name){
    if(!clips.has(name))clips.set(name,fetch('sounds/combat/'+name+'.wav?v=1103702')
      .then(r=>r.arrayBuffer()).then(b=>context.decodeAudioData(b)).catch(()=>null));
    return clips.get(name);
  }
  function unlock(){
    if(muted||!level||!window.AudioContext)return;
    try{
      if(!context){
        context=new AudioContext();
        bus=context.createGain();bus.gain.value=level/100;bus.connect(context.destination);
        for(const name of ['miss','hit','hurt'])load(name);
      }
      if(context.state==='suspended')context.resume().catch(()=>{});
      if(context.state==='running')dismissHint();
      else context.onstatechange=()=>{if(context.state==='running')dismissHint()};
    }catch{}
  }
  function dismissHint(){
    document.querySelectorAll('.combat-audio-hint').forEach(el=>el.remove());
  }
  // Browsers require a user gesture before playback.
  for(const event of ['click','keydown'])document.addEventListener(event,()=>{
    if(document.querySelector('#combat-hud,#d2[open]')||document.getElementById('world')?.classList.contains('on'))unlock();
  },true);
  async function play(name){
    if(muted||!level||document.hidden||!context)return;
    const start=performance.now(),clip=await load(name);
    if(!clip||context.state!=='running'||performance.now()-start>500||muted||!level||document.hidden)return;
    const source=context.createBufferSource();
    source.buffer=clip;source.connect(bus);source.start();
  }
  function controls(){
    return '<div class="combat-volume"><button type="button" aria-label="Mute combat sounds" aria-pressed="'+(muted||!level)+'">'+
      (muted||!level?'Sound off':'Sound on')+'</button><input aria-label="Combat volume" type="range" min="0" max="100" step="1" value="'+level+'">'+
      (!muted&&level&&context?.state!=='running'?'<span class="combat-audio-hint">Click to enable audio</span>':'')+'</div>';
  }
  function change(e){
    const box=e.target.closest?.('.combat-volume');if(!box)return;
    if(e.type==='click'&&e.target.tagName==='BUTTON'){
      if(!level){level=45;muted=false}else muted=!muted;
    }else if(e.type==='input'&&e.target.type==='range'){
      level=Number(e.target.value);muted=false;
    }else return;
    unlock();
    if(muted||!level)dismissHint();
    if(bus)bus.gain.value=muted?0:level/100;
    for(const row of document.querySelectorAll('.combat-volume')){
      const b=row.querySelector('button');
      b.textContent=muted||!level?'Sound off':'Sound on';
      b.setAttribute('aria-pressed',String(muted||!level));
      row.querySelector('input').value=level;
    }
    try{localStorage.setItem(key,JSON.stringify({level,muted}))}catch{}
  }
  document.addEventListener('click',change);
  document.addEventListener('input',change);
  function show(root,point,event,valid){
    if(!root||document.hidden||!Number.isFinite(event.n))return;
    const {n,party}=event,kind=n===0?'miss':n<0?'heal':party?'hurt':'hit';
    const label=n===0?'MISS':n<0?'+'+(-n)+' HP':'HIT −'+n;
    const slot=event.x+','+event.y;
    const now=performance.now(),due=Math.min(now+650,Math.max(now,pending.get(slot)||0));
    pending.set(slot,due+165);
    setTimeout(()=>{
      if(pending.get(slot)===due+165)pending.delete(slot);
      if(!root.isConnected||!valid()||document.hidden)return;
      if(kind!=='heal')play(kind).catch(()=>{});
      const tag=document.createElement('div');
      tag.className='combat-impact '+kind;
      tag.textContent=label;
      tag.setAttribute('aria-hidden','true');
      root.appendChild(tag);
      const start=performance.now();
      function position(){
        if(!valid()||!tag.isConnected||performance.now()-start>=1250){tag.remove();return}
        const [x,y]=point();
        tag.style.left=x+'px';tag.style.top=y+'px';
        requestAnimationFrame(position);
      }
      position();
    },due-now);
  }
  function solo(target,n){
    if(!CB||!target||target.gid!=null&&!canSee(target.x,target.y))return;
    const scene=S,actor=CUR,[x,y]=drawPos(target);
    show($('vp'),()=>w2s(x,y),{n,x,y,party:target.gid==null},()=>scene===S&&actor===CUR);
  }
  function shared(c,previous){
    // Initial subscription (including reload) establishes a silent baseline.
    const s=c.state;
    if(!previous||c.paused||c.blocked||previous.floor!==s.floor||
       !previous.heroes.some(h=>h.id===c.id&&h.active))return;
    const d=c.dialog;
    for(const e of s.impacts||[]){
      if(e.seq<=(previous.impactSeq||0)||e.floor!==s.floor)continue;
      show(d,()=>{
        const board=d.querySelector('.d2map').getBoundingClientRect(),box=d.getBoundingClientRect();
        return [board.left-box.left+board.width*e.x/c.map.cols,board.top-box.top+board.height*e.y/c.map.rows];
      },e,()=>d.open&&!c.paused&&c.state.floor===s.floor&&!!d.querySelector('.d2map'));
    }
  }
  return {controls,solo,shared};
})();
