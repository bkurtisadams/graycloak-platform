// The map owns movement. The shared sidebar owns sheets.
(function(){
  const mounts=()=>ADNDRiding.mounts(window.GCC_ACTIVE_PC);
  function current(){
    const id=ADNDRiding.read(ADNDWhere.pc);
    return id?mounts().find(m=>m.id===id&&!m.taken):null;
  }
  function card(){
    const c=window.GCC_ACTIVE_PC;
    if(!c)return null;
    const ret=JSON.parse(localStorage.getItem('gcc-retinue-'+c._id)||'{}');
    const followers=[...(c._travelFollowers||[])],flight=ADNDRiding.flight(c,ret);
    const ids=ADNDWhere.company(c._id);
    if(ids.length){
      const sheets=GCC.load(GCC.KEYS.add1eChars)||[];
      for(const id of ids){
        const member=sheets.find(pc=>String(pc._id)===id);
        if(!member||member.personalHommlet?.carried)continue;
        const equipment=JSON.parse(localStorage.getItem('gcc-retinue-'+id)||'{}');
        const ride=ADNDRiding.selected(member,equipment,'',member._load);
        followers.push({name:member.characterName,move:ride?.move??member._footPace??(parseInt(member.moveBase,10)||12),hp:member.hpCurrent});
        flight.push(...ADNDRiding.flight(member,equipment));
      }
    }
    return {name:c.characterName,flight,move:current()?.move??c._footPace,followers};
  }
  function pace(){
    const local=card();
    if(!local)return null;
    return window.GHPartyHUD?.travelLimit(local.move,local)||ADNDRiding.pace(local);
  }
  function refreshLoad(){
    GHBadge();
    if(onFoot()&&!journeyBusy())refreshPace();
  }
  function choose(id,member='',load){
    GHBadge();
    if(['active','paused'].includes(state.journey?.status)){showToast('Finish or stop the journey before changing mounts.');return false;}
    const choices=member?ADNDRiding.mounts(window.GCC_ACTIVE_PC,null,member,load):mounts();
    if(id&&!choices.some(m=>m.id===id&&!m.taken&&m.move>0))return false;
    if(!ADNDRiding.write(ADNDWhere.pc,id,member)){showToast('Could not save travel mount.');return false;}
    GHBadge();
    if(!onFoot()){
      state.travelProfile={...state.travelProfile,mode:'foot'};
      saveTravelProfile(state.travelProfile);
    }
    window.dispatchEvent(new Event('gcc-ride'));
    refreshPace();
    return true;
  }
  function refreshPace(){
    window.GHPartyHUD?.publishRide(card());
    if(subhexDest?.rt&&!subhexDest.travelling){
      if(subhexDest.flight){drawSubhexDest();renderTravelPrompt();return}
      const sd=subhexDest,rt=walkingRoute(partySub(),sd,sd.via,partyMoveRate(),sd.preferRoads);
      if(rt){sd.rt=rt;drawSubhexDest();shareWalk(sd);}else clearSubhexDest();
    }
    drawPartyReach();
  }
  function controls(holder,departure){
    const pc=window.GCC_ACTIVE_PC;
    const title=holder.querySelector('b'),group=pace();
    if(!title||!group)return;
    const row=document.createElement('div');
    row.dataset.partyPace='';
    row.style.cssText='color:#f3cb7a;line-height:1.4;overflow-wrap:anywhere';
    const names=[...new Set(group.who.filter(Boolean))].join(', ');
    row.textContent=group.move?'Party pace · '+group.move+'″'+(names&&(group.move<card().move||card().followers.some(f=>f.move===group.move))?' · Set by '+names:''):'Overloaded · '+names;
    const flying=!!subhexDest.flight;
    const tabs=document.createElement('div');
    tabs.style.cssText='display:flex;gap:5px';
    for(const [mode,label] of [[false,'Ground'],[true,'Fly']]){
      const btn=document.createElement('button');
      btn.type='button';btn.textContent=label;btn.dataset.travelMode=mode?'fly':'ground';
      btn.setAttribute('aria-pressed',String(mode===flying));
      btn.style.cssText='flex:1;padding:6px;'+(mode===flying?'background:#e0b557;color:#211a12':'');
      btn.disabled=!mode&&!!subhexDest.airOnly;
      btn.onclick=()=>{subhexDest.flight=mode;drawSubhexDest();shareWalk(subhexDest);renderTravelPrompt()};
      tabs.append(btn);
    }
    title.after(tabs);tabs.after(row);
    if(!flying){
      const info=holder.querySelector('[data-ground-time]'),local=card();
      if(info){
        const people=document.createElement('div');
        people.style.color='#f3cb7a';
        people.textContent=[local,...local.followers].filter(f=>Number.isFinite(f.move)&&!(Number.isFinite(f.hp)&&f.hp<=0))
          .map(f=>f.name+' '+f.move+'″').join(' · ');
        info.querySelector('summary').after(people);
        if(group.move===0){
          holder.querySelector('.rc-go').disabled=true;
          info.hidden=true;
          holder.querySelector('.rc-facts').textContent='Lighten the load or change mounts to travel.';
        }
      }
    }
    if(flying){
      const plan=flightPlan(subhexDest,departure),rows=plan.rows;
      row.textContent=plan.error?'Unable to fly':'Party flight · '+plan.speed+'″ · '+Number((plan.speed/3).toFixed(2))+' mph';
      const summary=document.createElement('div');
      summary.style.cssText='display:grid;gap:7px;overflow-wrap:anywhere';
      const line=(s,tag='div')=>{const el=document.createElement(tag);el.textContent=s;summary.append(el)};
      for(const r of rows)line(r.name+' · '+(r.fly?r.fly+'″':r.reason)+(!plan.error&&r.fly===plan.speed?' · Sets pace':''),'small');
      if(!plan.error){
        const days=Math.floor(plan.arrival/1440)-Math.floor(departure/1440);
        line(plan.miles+' mi · '+spanText(plan.arrival-departure)+' · '+(days?'Day '+(days+1):'Today')+' '+GHTime.format(plan.arrival),'strong');
        line(spanText(plan.minutes)+' flying · '+spanText(plan.rest)+' resting · '+plan.nights+' nights');
        const stop=plan.stops[0];
        if(stop)line('First landing · '+(stop.overnight?'camp':'rest')+' at '+GHTime.format(stop.start)+' · resume '+GHTime.format(stop.end),'small');
        line('Up to 3 hours per leg · 9 hours daily · land by 8 PM','small');
      }
      if(plan.error)line(plan.error,'small');
      if(subhexDest.via?.length){
        const back=document.createElement('button');back.textContent='Back one stop';back.onclick=undoStop;summary.append(back);
      }
      const go=document.createElement('button'),team=window.GHPartyHUD?.cardInfo();
      go.dataset.takeoff=plan.error?'':plan.miles+' mi · Flying · '+GHTime.format(plan.arrival);
      go.disabled=!!plan.error||!!team&&(!team.leader||!!team.journey);
      go.className='rc-go';go.textContent=team&&!team.leader?'Waiting for party leader':'Take Off';
      go.onclick=launchFlight;summary.append(go);
      row.after(summary);
    }

    const riders=pc._travelRiders||[{name:pc.characterName,member:''}];
    const ret=JSON.parse(localStorage.getItem('gcc-retinue-'+pc._id)||'{}');
    const labels={};
    for(const m of ret.mounts||[])labels[m.name]=(labels[m.name]||0)+1;
    let anchor=row;
    for(const {name,member,load} of riders){
      const choices=ADNDRiding.mounts(pc,ret,member,load);
      if(!choices.length)continue;
      const label=document.createElement('label'),sel=document.createElement('select');
      label.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:center;gap:6px;overflow-wrap:anywhere';
      label.append(name||'Rider',sel);
      sel.setAttribute('aria-label',member?'Travel mount for '+name:'Travel mount');
      sel.dataset.riderId=member;
      sel.style.cssText='font:inherit;color:#f2ddb1;background:#211a12;border:1px solid #826739;width:100%;padding:6px';
      sel.add(new Option('On foot',''));
      for(const m of choices){
        const beast=ret.mounts.find(b=>String(b.id)===m.id);
        const title=m.name+(labels[m.name]>1?' #'+(ret.mounts.indexOf(beast)+1):'');
        const opt=new Option(title+' · '+(m.taken?'Ridden by '+m.taken:m.move?(flying?(m.fly?m.fly+'″ flying':'Ground only'):m.move+'″'):'Overloaded'),m.id);
        opt.title=ADNDRiding.owner(pc,ret,beast)+' · '+(Math.round(m.total*10)/10)+'/'+m.limit+' lb';
        opt.disabled=!!m.taken||!m.move;sel.add(opt);
      }
      const selected=ADNDRiding.selected(pc,ret,member,load)?.id||'';
      sel.value=selected;
      sel.onchange=()=>{if(!choose(sel.value,member,load))sel.value=selected;};
      anchor.after(label);anchor=label;
    }
    if(anchor===row&&riders.length>1){
      const hint=document.createElement('small');hint.textContent='No available travel mounts. Check the Mounts tab on each sheet.';row.after(hint);
    }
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
  window.GHTravel={pace,card,refreshLoad,mounts,current,choose,controls,sheet,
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
