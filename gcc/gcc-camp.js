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
    function include(who,name,c,hp,pcId=null){
      if(hp!=null&&hp!==''&&+hp<=0)return;
      people.push({who,name:name||'Companion',c,pcId});
    }
    // Only the travel manifest identifies personal PCs present on this trip.
    for(const member of new Set([String(id),...ADNDWhere.company(id).map(String)])){
      const c=list.find(ch=>String(ch._id)===member),st=c?.personalHommlet;
      if(!c||c.dead||st?.carried||st?.fallen||st?.ko||st?.leftBehind)continue;
      include(member===String(id)?'pc':'pc:'+member,c.characterName,c,c.hpCurrent,member);
    }
    for(const m of ret.members||[]){
      if(m.personalPC||!ADNDMembership.withPC(m,id)||!m.id||m.dead||m.fallen||m.carried||m.away||m.leftBehind)continue;
      include(String(m.id),m.ch?.characterName||m.name,m.ch,m.ch?.hpCurrent??m.hp);
    }
    return {people,pc,list,key,rk,ret};
  }
  // A character who missed three consecutive nights must stand down on the fourth.
  const night=t=>Math.floor((t+240)/1440);
  // A PC's own field book follows them through a change of party leader.
  const bookKey=p=>ADNDWhere.scoped('gh-field-book',p.pcId||activePcId());
  const actorKey=p=>p.pcId?'pc':p.who;
  function mustSleep(p,t){
    const last=GHWild.read(bookKey(p)).sleepless?.[actorKey(p)];
    return last?.count>=3&&last.night===night(t)-1;
  }
  function order(people,t){
    const b=GHWild.read();
    return periods.map((_,i)=>{
      const matches=people.filter(p=>b.watchIds?p.who===b.watchIds[i]:p.name===b.watches?.[i]);
      const guard=matches.length===1?matches[0]:null;
      return guard&&!globalThis.GHEligibility?.reason(guard.c||guard,t)&&!mustSleep(guard,t)?guard.who:'';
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
      const blocks=[];
      let rest=0,best=0,free=0,ready=false,remaining=study;
      for(let t=from;t<to;){
        const next=Math.min(to,t+240-t%240);
        if(ids[slot(t)]===p.who&&!globalThis.GHEligibility?.reason(p.c||p,t)){
          rest=0;GHRestEffects.block(blocks,'watch',t,next);
        }
        else{
          const n=next-t;free+=n;
          const quiet=Math.min(n,Math.max(0,api.REST_MIN-rest));
          rest+=n;best=Math.max(best,rest);
          // An effect may wear off partway through a watch period.
          let start=t+quiet;
          const eligible=()=>!globalThis.GHEligibility?.reason(p.c||p,start);
          if(best>=api.REST_MIN)while(start<next&&!eligible())start++;
          const canStudy=best>=api.REST_MIN&&eligible();
          const used=canStudy?Math.min(remaining,next-start):0;
          if(canStudy){ready=true;remaining-=used;}
          GHRestEffects.block(blocks,'rest',t,start);
          GHRestEffects.block(blocks,'study',start,start+used);
          GHRestEffects.block(blocks,'rest',start+used,next);
        }
        t=next;
      }
      // Off-duty minutes include meals and quiet activities. Only study and
      // watch have measured durations, so do not claim the rest was sleep.
      const studied=study-remaining;
      return {...p,copy,study,studied,blocks,watch:to-from-free,rest:free-studied,ready:ready&&!remaining};
    });
  }
  function record(text,j,at){
    const b=GHWild.read();b.campReport=text;GHWild.save(b);
    if(j)j.log.push({day:j.currentDay,date:{...j.currentDate},type:'road-encounter',message:text});
    const key='gcc-feed-'+activePcId();
    try{
      const feed=JSON.parse(localStorage.getItem(key)||'{}');
      feed.log=[...(feed.log||[]),GCCChat.mark('<div>'+rcEsc(text)+'</div>','activity',at)].slice(-200);
      localStorage.setItem(key,JSON.stringify(feed));
    }catch{}
  }
  function describe(r){
    return r.name+' rested '+spanText(r.rest)+' · watch '+spanText(r.watch)+
      (r.studied?' · study '+spanText(r.studied):'');
  }
  function account(from,to,rows,interrupted){
    const books=new Map();
    for(const r of rows){
      const key=bookKey(r),id=actorKey(r);
      if(!books.has(key))books.set(key,GHWild.read(key));
      const book=books.get(key),missed=book.sleepless??={};
      const prev=missed[id],n=night(from);
      // An interruption records elapsed time only. It does not complete a night.
      if(!interrupted){
        if(r.rest>0)delete missed[id];
        else if(to-from>=240&&prev?.night!==n)missed[id]={night:n,count:1+(prev?.night===n-1?prev.count:0)};
      }
      (book.lastRest??={})[id]={from,to,rest:r.rest,watch:r.watch,study:r.studied,
        interrupted,ready:!interrupted&&r.ready};
    }
    for(const [key,b] of books)if(!GHWild.save(b,key))throw Error('Camp record could not be saved.');
    // Keep the two sides of a broken camp separate. The summary in the
    // field book includes earlier blocks, but not time spent in combat.
    const synced=new Set();
    for(const r of rows){
      const owner=String(r.pcId||activePcId());
      GHRestEffects.history(owner,r.pcId||r.who,'Wilderness camp',r.blocks,interrupted);
      if(!synced.has(owner)){
        GHRestEffects.sync(owner,books.get(bookKey(r)),to);
        synced.add(owner);
      }
    }
  }
  function finish(from,to,j=null){
    if(!(to>from))return;
    const group=company(),rows=plan(from,to,group.people,order(group.people,from));
    if(!rows.length)return;
    account(from,to,rows,false);
    GHMarch.rest(from,to,undefined,rows.filter(r=>r.pcId&&r.rest>0).map(r=>r.pcId));
    const changes=[];
    for(const r of rows){
      if(!r.c||!r.ready)continue;
      Object.assign(r.c,{spells:r.copy.spells,canPrepare:true,_memBase:r.copy._memBase,_saved:Date.now()});
      changes.push(r);
    }
    if(changes.length){
      if(changes.some(r=>!r.pcId))localStorage.setItem(group.rk,JSON.stringify(group.ret));
      if(changes.some(r=>r.pcId))GCC.save(group.key,group.list);
      // UI notifications must never interrupt a completed camp checkpoint.
      try{window.GCCSidebar?.campUpdate?.(changes)}catch(e){console.warn('Camp sidebar refresh',e)}
      try{window.GHBadge?.()}catch(e){console.warn('Camp badge refresh',e)}
    }
    record('Camp · '+rows.map(r=>describe(r)+(r.ready?(r.study?' · spells restored ('+r.study+' min)':''):' · insufficient rest or study')).join(' / '),j,to);
  }
  // Persist elapsed blocks with the journey so a reload can finish a broken
  // night without treating time spent resolving an encounter as sleep.
  function brokenRest(from,to,j){
    if(!(from<to))return [];
    const {people}=company(),rows=plan(from,to,people,order(people,from));
    const prior=j?.campTotals;
    if(prior&&prior.dawn===j.brokenDawn){
      for(const r of rows){
        const prev=prior.rows.find(x=>x.who===r.who);
        if(prev){
          // PT9.8.3 stored all off-duty minutes under "sleep".
          r.rest+=prev.rest??prev.sleep??0;
          r.watch+=prev.watch;
          r.studied+=prev.studied;
        }
      }
      from=prior.from;
    }
    if(j)j.campTotals={from,dawn:j.brokenDawn,rows:rows.map(({who,rest,watch,studied})=>({who,rest,watch,studied}))};
    account(from,to,rows,true);
    return rows;
  }
  function resumeRest(j,dawn){
    const rows=brokenRest(j.campResumeAt,dawn,j);
    if(rows.length)record('Interrupted night · '+rows.map(describe).join(' / ')+' · no spell recovery',j,dawn);
    delete j.campTotals;delete j.campResumeAt;
  }
  function interrupt(t,j,from){
    const name=watcher(t),rows=brokenRest(from,t,j);
    record('Camp interrupted at '+time(t)+' · '+(name?name+' on watch':'No watch assigned')+' · no spell recovery'+
      (rows.length?' · '+rows.map(describe).join(' / '):''),j,t);
    return name;
  }
  function open(){
    if(journeyBusy()||document.querySelector('#gh-field[open]'))return;
    const shared=window.GHPartyHUD?.inParty?.(),team=window.GHPartyHUD?.cardInfo();
    if(shared&&(!team?.leader||team.journey))return showToast('Only the leader can camp while the party is stopped.');
    const now=()=>shared?GHPartyHUD.departureAbs():pcClockAbs();
    const from=now();
    if(!Number.isFinite(from))return showToast('Set a travel date before camping.');
    GHMarch.close(from);
    const {people}=company(),ids=order(people,from),book=GHWild.read();
    const d=document.createElement('dialog');d.id='gh-field';d.dataset.camp='1';
    d.innerHTML='<form><strong>Make camp</strong><small>From '+time(from)+' · '+(shared?'Party rest · 24 hours':'Wilderness checks continue')+'</small>'+
      '<small>'+rcEsc(GHMarch.status())+'</small>'+
      (shared?'':'<label>Break camp <select name="until"><option value="dawn">Next 8:00 AM</option><option value="480">In 8 hours</option><option value="720">In 12 hours</option><option value="1440">In 24 hours</option></select></label>')+
      '<h4>Night watches</h4>'+periods.map((label,i)=>'<label>'+label+'<select data-watch="'+i+'"><option value="">Unguarded</option></select></label>').join('')+
      '<small>Saved for future nights on the road. Each player manages their own company.</small>'+
      people.filter(p=>mustSleep(p,from)).map(p=>'<small>'+rcEsc(p.name)+' must sleep after three sleepless nights.</small>').join('')+
      '<h4>Rest, watch and study</h4><div data-forecast></div><small>Rest includes sleep and other time off duty. Actual sleep is not tracked. Spells require 4 uninterrupted hours of rest, then 15 minutes per spent spell level. An encounter interrupts recovery.</small>'+
      (book.track?'<small>Supplies · '+Number(book.food||0)+' food / '+Number(book.water||0)+' water</small>':'')+
      '<div class="pair"><button type="button">Cancel</button><button>Make Camp</button></div></form>';
    document.body.append(d);
    const form=d.querySelector('form'),selects=[...d.querySelectorAll('[data-watch]')];
    selects.forEach((s,i)=>{people.filter(p=>!mustSleep(p,from)&&!globalThis.GHEligibility?.reason(p.c||p,from)).forEach(p=>s.add(new Option(p.name,p.who)));s.value=ids[i]});
    function preview(){
      selects.forEach((s,i)=>ids[i]=s.value);
      const until=shared?from+1440:form.elements.until.value==='dawn'?from+1440-(from+960)%1440:from+Number(form.elements.until.value);
      const rows=plan(from,until,people,ids);
      d.querySelector('[data-forecast]').innerHTML='<b>'+time(until)+' · '+spanText(until-from)+'</b>'+rows.map(r=>'<div style="padding:5px 0;border-bottom:1px solid #524333">'+rcEsc(r.name)+' · '+spanText(r.rest)+' rest · '+spanText(r.watch)+' watch'+(r.studied?' · '+r.studied+' min study':'')+(r.ready?'':' · No recovery')+'</div>').join('');
      return until;
    }
    if(!shared&&GHMarch.exhausted())form.elements.until.value='1440';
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
      try{
        const id=activePcId();
        GHTime.sync([id,...ADNDWhere.company(id)],end);
      }catch{return showToast('Could not save camp time. Check browser storage.')}
      if(hit){hit.result.watch=interrupt(end,null,from);return GHMapHost.stageCamp(hit)}
      finish(from,end);
      showToast('Camp complete · '+ghDateLabel(ghDateFromAbs(end).date)+' · '+time(end));
      refreshPartyTag();renderTravelPrompt();
    };
    d.showModal();
  }
  function watches(t){
    const {people}=company();
    return order(people,t).map(id=>people.find(p=>p.who===id)?.name||'');
  }
  return {open,finish,interrupt,resumeRest,plan,watcher,watches};
})();
