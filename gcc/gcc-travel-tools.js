// The map owns movement. The shared sidebar owns sheets.
(function(){
  const key=()=>ADNDWhere.scoped('gcc-ride');
  const beasts={war_horse_heavy:'horse-heavy',war_horse_medium:'horse-medium',war_horse_light:'horse-light',draft_horse:'horse-draft',palfrey:'horse-light',rouncey:'horse-light',nag:'horse-wild',pony:'horse-pony',mule:'mule',hippogriff:'hippogriff'};
  function mounts(){
    const pc=window.GCC_ACTIVE_PC;
    if(!pc)return [];
    const ret=JSON.parse(localStorage.getItem('gcc-retinue-'+pc._id)||'{}');
    const items=pc.items||[];
    function weight(r,seen=new Set()){
      if(seen.has(r))return 0;
      seen.add(r);
      if(+r.cap>0&&r.fixW!=null&&r.fixW!=='')return +r.fixW;
      return ((+r.weight||0)*(+r.qty||1)+Object.values(r.coins||{}).reduce((a,b)=>a+Number(b),0))/10+
        (r._id?items.filter(x=>x.in===r._id&&!x.away&&!x._nocarry).reduce((a,x)=>a+weight(x,seen),0):0);
    }
    const rider=parseFloat(pc.weight)||150;
    const gear=pc._load!=null?pc._load/10:items.filter(r=>!r.in&&!r.away&&!r._nocarry).reduce((a,r)=>a+weight(r),0)+
      ['CP','SP','EP','GP','PP'].reduce((a,k)=>a+(+pc['wealth'+k]||0),0)/10;
    return (ret.mounts||[]).filter(m=>beasts[m.type]&&!m.dead&&+m.hp>0).map(m=>{
      const d=ADNDEquipment.SUPPLIES[m.type==='hippogriff'?'war_horse_heavy':m.type];
      const cargo=items.filter(r=>r.away?.hold===String(m.id)).reduce((a,r)=>a+weight(r),0);
      const total=rider+gear+cargo,base=Number(ADNDBestiary.get(beasts[m.type])?.move)/10;
      const move=total>d.maxLoad?0:Math.floor(base*(total>d.carry ? .5 : 1));
      return {id:String(m.id),name:m.name||d.name,move,total,limit:d.maxLoad,rider,gear,cargo,estimated:!parseFloat(pc.weight)};
    });
  }
  function current(){
    const id=localStorage.getItem(key());
    return id?mounts().find(m=>m.id===id):null;
  }
  function choose(id){
    if(['active','paused'].includes(state.journey?.status)){showToast('Finish or stop the journey before changing mounts.');return false;}
    if(id&&!mounts().some(m=>m.id===id&&m.move>0))return false;
    localStorage.setItem(key(),id);
    window.GHPartyHUD?.publishRide(current()?.move);
    if(subhexDest?.rt&&!subhexDest.travelling){
      const sd=subhexDest,rt=walkingRoute(partySub(),sd,sd.via,partyMoveRate(),sd.preferRoads);
      if(rt){sd.rt=rt;drawSubhexDest();shareWalk(sd);}else clearSubhexDest();
    }
    drawPartyReach();
    return true;
  }
  function controls(holder){
    const choices=mounts();
    if(!choices.length)return;
    const sel=document.createElement('select');
    sel.setAttribute('aria-label','Travel mount');
    sel.style.cssText='font:inherit;color:#f2ddb1;background:#211a12;border:1px solid #826739;width:100%;padding:6px';
    sel.add(new Option('On foot',''));
    for(const m of choices){
      const opt=new Option(m.name+' · '+(m.move?m.move+'″':'Overloaded')+' · '+Math.ceil(m.total)+'/'+m.limit+' lb',m.id);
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
      if(subhexDest?.rt&&!subhexDest.travelling)choose(current()?.id||'');
    }
  }
  window.GHTravel={mounts,current,choose,controls,sheet,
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
