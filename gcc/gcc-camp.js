// Camp intervals are [start,end). Watches repeat at local campaign time.
window.GHCamp=(()=>{
  const periods=[1200,0,240].map(m=>GHTime.format(m)+' – '+GHTime.format(m+240));
  const slot=t=>Math.floor(((t+240)%1440)/240);
  const time=GHTime.format;
  const runtime=()=>GCCSheetRuntime(null,null,{});
  function company(){
    const id=activePcId(),key=GCC.KEYS.add1eChars,list=GCC.load(key)||[];
    const pc=list.find(c=>String(c._id)===String(id));
    const rk='gcc-retinue-'+id,ret=JSON.parse(localStorage.getItem(rk)||'{}');
    const people=[];
    function include(who,name,c,hp){
      if(hp!=null&&hp!==''&&+hp<=0)return;
      people.push({who,name:name||'Companion',c});
    }
    if(pc)include('pc',pc.characterName,pc,pc.hpCurrent);
    for(const m of ret.members||[]){
      if(!ADNDMembership.withPC(m,id)||!m.id||m.dead||m.fallen||m.carried||m.away||m.leftBehind)continue;
      include(String(m.id),m.ch?.characterName||m.name,m.ch,m.ch?.hpCurrent??m.hp);
    }
    return {people,pc,list,key,rk,ret};
  }
  // A character who missed three consecutive nights must stand down on the fourth.
  const night=t=>Math.floor((t+240)/1440);
  function mustSleep(who,t){
    const last=GHWild.read().sleepless?.[who];
    return last?.count>=3&&last.night===night(t)-1;
  }
  function order(people,t){
    const b=GHWild.read();
    return periods.map((_,i)=>{
      const guard=b.watchIds?people.find(p=>p.who===b.watchIds[i]):people.find(p=>p.name===b.watches?.[i]);
      return guard&&!mustSleep(guard.who,t)?guard.who:'';
    });
  }
  function watcher(t){
    const {people}=company(),ids=order(people,t);
    return people.find(p=>p.who===ids[slot(t)])?.name||'';
  }
  function plan(from,to,people,ids){
    const api=runtime();
    return people.map(p=>{
      const copy=p.c&&structuredClone(p.c), study=copy?api.spellsRested(copy):0;
      let rest=0,best=0,free=0,ready=false,remaining=study;
      for(let t=from;t<to;){
        const next=Math.min(to,t+240-t%240);
        if(ids[slot(t)]===p.who)rest=0;
        else{
          const n=next-t;free+=n;
          const quiet=Math.min(n,Math.max(0,api.REST_MIN-rest));
          rest+=n;best=Math.max(best,rest);
          if(best>=api.REST_MIN){ready=true;remaining=Math.max(0,remaining-(n-quiet));}
        }
        t=next;
      }
      return {...p,copy,study,sleep:free-study+remaining,ready:ready&&!remaining};
    });
  }
  function record(text,j){
    const b=GHWild.read();b.campReport=text;GHWild.save(b);
    if(j)j.log.push({day:j.currentDay,date:{...j.currentDate},type:'road-encounter',message:text});
    const key='gcc-feed-'+activePcId();
    try{
      const feed=JSON.parse(localStorage.getItem(key)||'{}');
      feed.log=[...(feed.log||[]),GCCChat.mark('<div>'+rcEsc(text)+'</div>','activity')].slice(-200);
      localStorage.setItem(key,JSON.stringify(feed));
    }catch{}
  }
  function finish(from,to,j=null){
    const group=company(),rows=plan(from,to,group.people,order(group.people,from));
    if(!rows.length)return;
    const book=GHWild.read(),missed=book.sleepless||{};
    for(const r of rows){
      const prev=missed[r.who],n=night(from);
      if(r.sleep>0)delete missed[r.who];
      else if(to-from>=240&&prev?.night!==n)missed[r.who]={night:n,count:1+(prev?.night===n-1?prev.count:0)};
    }
    book.sleepless=missed;GHWild.save(book);
    const changes=[];
    for(const r of rows){
      if(!r.c||!r.ready)continue;
      Object.assign(r.c,{spells:r.copy.spells,canPrepare:true,_memBase:r.copy._memBase,_saved:Date.now()});
      changes.push(r);
    }
    if(changes.length){
      if(changes.some(r=>r.who!=='pc'))localStorage.setItem(group.rk,JSON.stringify(group.ret));
      if(changes.some(r=>r.who==='pc'))GCC.save(group.key,group.list);
      // UI notifications must never interrupt a completed camp checkpoint.
      try{window.GCCSidebar?.campUpdate?.(changes)}catch(e){console.warn('Camp sidebar refresh',e)}
      try{window.GHBadge?.()}catch(e){console.warn('Camp badge refresh',e)}
    }
    record('Camp · '+rows.map(r=>r.name+' slept '+spanText(r.sleep)+(r.ready?(r.study?' · spells restored ('+r.study+' min)':''):' · insufficient rest or study')).join(' / '),j);
  }
  function interrupt(t,j){
    const name=watcher(t);
    record('Camp interrupted at '+time(t)+' · '+(name?name+' on watch':'No watch assigned')+' · no spell recovery',j);
    return name;
  }
  function open(){
    if(journeyBusy()||document.querySelector('#gh-field[open]'))return;
    const shared=window.GHPartyHUD?.inParty?.(),team=window.GHPartyHUD?.cardInfo();
    if(shared&&(!team?.leader||team.journey))return showToast('Only the leader can camp while the party is stopped.');
    const now=()=>shared?GHPartyHUD.departureAbs():pcClockAbs();
    const from=now();
    if(!Number.isFinite(from))return showToast('Set a travel date before camping.');
    const {people}=company(),ids=order(people,from),book=GHWild.read();
    const d=document.createElement('dialog');d.id='gh-field';d.dataset.camp='1';
    d.innerHTML='<form><strong>Make camp</strong><small>From '+time(from)+' · '+(shared?'Party rest · 24 hours':'Wilderness checks continue')+'</small>'+
      (shared?'':'<label>Break camp <select name="until"><option value="dawn">Next 8:00 AM</option><option value="480">In 8 hours</option><option value="720">In 12 hours</option></select></label>')+
      '<h4>Night watches</h4>'+periods.map((label,i)=>'<label>'+label+'<select data-watch="'+i+'"><option value="">Unguarded</option></select></label>').join('')+
      '<small>Saved for future nights on the road. Each player manages their own company.</small>'+
      people.filter(p=>mustSleep(p.who,from)).map(p=>'<small>'+rcEsc(p.name)+' must sleep after three sleepless nights.</small>').join('')+
      '<h4>Sleep and study</h4><div data-forecast></div><small>Spells require 4 uninterrupted hours of rest, then 15 minutes per spent spell level. An encounter interrupts recovery.</small>'+
      (book.track?'<small>Supplies · '+Number(book.food||0)+' food / '+Number(book.water||0)+' water</small>':'')+
      '<div class="pair"><button type="button">Cancel</button><button>Make Camp</button></div></form>';
    document.body.append(d);
    const form=d.querySelector('form'),selects=[...d.querySelectorAll('[data-watch]')];
    selects.forEach((s,i)=>{people.filter(p=>!mustSleep(p.who,from)).forEach(p=>s.add(new Option(p.name,p.who)));s.value=ids[i]});
    function preview(){
      selects.forEach((s,i)=>ids[i]=s.value);
      const until=shared?from+1440:form.elements.until.value==='dawn'?from+1440-(from+960)%1440:from+Number(form.elements.until.value);
      const rows=plan(from,until,people,ids);
      d.querySelector('[data-forecast]').innerHTML='<b>'+time(until)+' · '+spanText(until-from)+'</b>'+rows.map(r=>'<div style="padding:5px 0;border-bottom:1px solid #524333">'+rcEsc(r.name)+' · '+spanText(r.sleep)+' sleep'+(r.ready?(r.study?' · '+r.study+' min study':''):' · No recovery')+'</div>').join('');
      return until;
    }
    form.onchange=preview;preview();
    d.onclose=()=>d.remove();form.querySelector('button').onclick=()=>{d.close();d.remove()};
    form.onsubmit=e=>{
      e.preventDefault();
      if(now()!==from||journeyBusy()){d.close();return showToast('Travel time changed. Reopen camp.')}
      const until=preview(),b=GHWild.read();
      b.watchIds=ids;b.watches=selects.map(s=>s.value?s.selectedOptions[0].text:'');
      if(!GHWild.save(b))return;
      d.close();d.remove();
      if(shared)return GHPartyHUD.act('camp','confirmed');
      const hit=campChecks(from,until),end=hit?.abs??until;
      const key=ADNDWhere.clockKey(activePcId()),day=Math.floor(end/1440);
      try{
        const k=JSON.parse((globalThis.GHSave||localStorage).getItem(key)||'{}');
        (globalThis.GHSave||localStorage).setItem(key,JSON.stringify({...k,year:Math.floor(day/364),doy:day%364,min:end%1440}));
      }catch{return showToast('Could not save camp time. Check browser storage.')}
      if(hit){hit.result.watch=interrupt(end);return GHMapHost.stageCamp(hit)}
      finish(from,end);
      showToast('Camp complete · '+ghDateLabel(ghDateFromAbs(end).date)+' · '+time(end));
      refreshPartyTag();renderTravelPrompt();
    };
    d.showModal();
  }
  return {open,finish,interrupt,plan,watcher};
})();
