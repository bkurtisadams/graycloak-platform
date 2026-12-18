// The map owns movement. The shared sidebar owns sheets.
(function(){
  const mounts=()=>ADNDRiding.mounts(window.GCC_ACTIVE_PC);
  function current(){
    const id=ADNDRiding.read(ADNDWhere.pc);
    return id?mounts().find(m=>m.id===id):null;
  }
  function refreshLoad(){
    const pace=()=>current()?.move??window.GCC_ACTIVE_PC?._footPace;
    const old=pace();
    GHBadge();
    if(old!==pace()&&onFoot()&&!journeyBusy())refreshPace();
  }
  function choose(id){
    GHBadge();
    if(['active','paused'].includes(state.journey?.status)){showToast('Finish or stop the journey before changing mounts.');return false;}
    if(id&&!mounts().some(m=>m.id===id&&m.move>0))return false;
    if(!ADNDRiding.write(ADNDWhere.pc,id)){showToast('Could not save travel mount.');return false;}
    if(!onFoot()){
      state.travelProfile={...state.travelProfile,mode:'foot'};
      saveTravelProfile(state.travelProfile);
    }
    window.dispatchEvent(new Event('gcc-ride'));
    refreshPace();
    return true;
  }
  function refreshPace(){
    window.GHPartyHUD?.publishRide(current()?.move||window.GCC_ACTIVE_PC?._footPace);
    if(subhexDest?.rt&&!subhexDest.travelling){
      const sd=subhexDest,rt=walkingRoute(partySub(),sd,sd.via,partyMoveRate(),sd.preferRoads);
      if(rt){sd.rt=rt;drawSubhexDest();shareWalk(sd);}else clearSubhexDest();
    }
    drawPartyReach();
  }
  function controls(holder){
    const choices=mounts();
    if(!choices.length)return;
    const sel=document.createElement('select');
    sel.setAttribute('aria-label','Travel mount');
    sel.style.cssText='font:inherit;color:#f2ddb1;background:#211a12;border:1px solid #826739;width:100%;padding:6px';
    sel.add(new Option('On foot',''));
    for(const m of choices){
      const opt=new Option(m.name+' · '+(m.move?m.move+'″':'Overloaded')+' · '+(Math.round(m.total*10)/10)+'/'+m.limit+' lb',m.id);
      opt.disabled=!m.move;sel.add(opt);
    }
    sel.value=current()?.id||'';
    sel.onchange=()=>{if(!choose(sel.value))sel.value=current()?.id||'';};
    holder.prepend(sel);
  }
  const style=document.createElement('style');
  style.textContent=`
    #travel-panel{position:fixed;z-index:116;right:8px;top:calc(var(--gcc-bar-h,0px) + 58px);width:min(314px,94vw);height:min(540px,calc(100dvh - var(--gcc-bar-h,0px) - 162px));border:1px solid #846538;box-shadow:0 5px 20px #0006;border-radius:8px;background:#211a13}
    #travel-panel.mini{height:42px}
    body.phud #travel-panel{right:0;width:min(340px,95vw)}
    body:has(#travel-panel:not(.mini)) #phud-logbox,body:has(#travel-panel) #co-box.solo{display:none!important}
    body:has(#travel-panel) #co-card.solo{display:none!important}
    body.he-editing #travel-panel,body.img-aligning #travel-panel{display:none}
  `;
  let frame,paused=null;
  function sheet(on){

    if(on&&state.journey?.status==='active'){
      paused=state.journey;clearTimeout(journeyTimer);paused.status='paused';paused.pauseReason='sheet';saveActiveJourney();
    }
    if(!on){
      GHBadge();
      if(paused===state.journey&&paused?.pauseReason==='sheet')continueJourney();
      paused=null;
      if(onFoot()&&subhexDest?.rt&&!subhexDest.travelling)choose(current()?.id||'');
    }
  }
  window.GHTravel={refreshLoad,mounts,current,choose,controls,sheet,
    openActor(id,member='',tab='sheet'){return !!window.openTravelActor?.(id,member,tab);},
    here(){const p=partySub();return p?p.Q+','+p.R:state.partyCol+':'+state.partyRow;},
    chat:()=>window.GHPartyHUD?.travelChat?.(),log:()=>showJourneyLog()};
  if(!activePcId())return;
  document.head.append(style);
  frame=document.createElement('aside');frame.id='travel-panel';frame.title='Travel chat and character sheets';
  if(innerWidth<1100)frame.className='mini';

  document.body.append(frame);
  function position(){
    const party=document.body.classList.contains('phud');
    const right=document.getElementById('phud-right');
    if(!party||!right){
      frame.style.top='';frame.style.height='';return;
    }
    const sections=right.querySelectorAll('.sec');
    const y=sections[sections.length-1]?.getBoundingClientRect().bottom||right.getBoundingClientRect().top;
    frame.style.top=Math.min(innerHeight-132,y)+'px';
    frame.style.height=(frame.classList.contains('mini')?42:Math.max(42,innerHeight-y-76))+'px';
  }
  const observer=new MutationObserver(position);
  for(const el of [document.body,frame])observer.observe(el,{attributes:true,attributeFilter:['class']});
  const march=document.getElementById('phud-march');
  if(march)new ResizeObserver(position).observe(march);
  window.addEventListener('resize',position);position();
  let scheduled=false;
  function update(){
    if(scheduled)return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;renderTravelPrompt()});
  }
  new MutationObserver(update).observe(document.getElementById('reach-card'),{childList:true,attributes:true,attributeFilter:['class']});
  window.addEventListener('gh-journey',update);
  update();
  setInterval(update,1800);
})();
