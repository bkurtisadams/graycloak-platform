// Character knowledge is independent of published map geometry. A view never changes ADNDWhere.pc.
window.GHKnowledge=(()=>{
  'use strict';
  const F=GCCFog,D=GCCSubhexData, campaign=ADNDWhere.camp(), pc=ADNDWhere.pc;
  const profiles={custom:['Custom',0],foreign:['Foreign traveler',0],local:['Local resident',1],regional:['Regional traveler',3],veteran:['Veteran adventurer',8]};
  const levels=['Unknown','Charted','Explored','Surveyed'];
  const key=c=>c.Q+','+c.R;
  const blank=()=>({finds:{},cells:{},regions:{},profile:'custom',center:null,rev:0});
  const records=new Map(), field=new Map();
  let view=null,active=null, panel=null, brush='',auth=null;
  const db=new Promise(resolve=>{
    try{
      const req=indexedDB.open(globalThis.GCCRecovery?.databaseName('gcc-character-maps')||'gcc-character-maps',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('books');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=req.onblocked=()=>resolve(null);
    }catch{resolve(null);}
  });
  function localKey(id){return JSON.stringify([campaign,id]);}
  function storageError(r){
    if(r.failed)return;
    r.failed=true;
    showToast('Map knowledge could not be cached. Keep this tab open until sync completes.');
    status();
  }
  async function cache(r){
    const d=await db;
    if(!d) return storageError(r);
    try{
      const tx=d.transaction('books','readwrite');
      tx.objectStore('books').put({data:r.data,queue:r.queue,owner:r.owner},localKey(r.id));
      tx.onabort=()=>storageError(r);
      tx.oncomplete=()=>{r.failed=false;};
    }catch{storageError(r);}
  }
  function legacy(id){
    if(id===pc) return F.exportFog().subhexes;
    try{return JSON.parse(localStorage.getItem('gcc-fog-greyhawk-'+(campaign||'none')+'-'+id))?.subhexes||[];}
    catch{return [];}
  }
  function record(id){
    if(records.has(id)) return records.get(id);
    const r={id,data:blank(),queue:[],ready:false,status:'Local',seed:legacy(id)};
    records.set(id,r);
    for(const k of r.seed) r.data.cells[k]=[2];
    r.loaded=db.then(d=>new Promise(resolve=>{
      if(!d)return resolve();
      const req=d.transaction('books').objectStore('books').get(localKey(id));
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>resolve();
    })).catch(()=>{storageError(r);}).then(saved=>{
      if(saved){
        r.owner=saved.owner;
        r.data=saved.data;
        for(const op of r.queue) apply(r.data,op);
        r.queue=saved.queue.concat(r.queue);
      }
      r.ready=true;
      if(saved || r.queue.length) cache(r);
      changed(r);
      return r;
    });
    return r;
  }
  // Cell tuple: level, first sight, first visit, observed names. Legacy dates stay unknown.
  function apply(data,op){
    if(op.type==='find'){
      data.finds ||= {};
      const old=data.finds[op.id] || {};
      data.finds[op.id]={...old,...op.value,rank:Math.max(old.rank||0,op.value.rank)};
    }else if(op.type==='reset'){
      const rev=data.rev;
      Object.assign(data,blank(),{rev});
    }else if(op.type==='profile'){
      data.profile=op.profile;data.center=op.center;
    }else if(op.type==='region'){
      data.regions[op.name]=op.level;
    }else for(const [k,value] of Object.entries(op.cells)){
      const old=data.cells[k];
      if((op.type==='visit' || op.type==='sight') && old){
        data.cells[k]=[Math.max(old[0],value[0]),old[1]||value[1],old[2]||value[2],
          [...new Set([...(old[3]||[]),...(value[3]||[])])]];
      }else if(op.type==='paint' && value[0]>=2 && old){
        data.cells[k]=[value[0],...old.slice(1)];
      }else data.cells[k]=value;
    }
  }
  function edit(r,op){
    if(!r)return;
    apply(r.data,op);
    r.queue.push(op);
    if(r.ready){cache(r);schedule(r);}
    changed(r);
  }
  function changed(r){
    if(r===active){
      field.clear();
      for(const [k,v] of Object.entries(r.data.cells)) if(v[0]>=2)field.set(k,true);
      F.replaceKnown(field.keys());
    }
    if(r===(view||active)){
      status();
      window.dispatchEvent(new Event('gcc-fog-changed'));
    }
  }
  // Replay only pending actions against the latest server revision, so another
  // device's discoveries are not overwritten by an older whole-map snapshot.
  function schedule(r){
    clearTimeout(r.timer);
    if(r.ref && r.queue.length) r.timer=setTimeout(()=>sync(r),450);
  }
  function receive(r,remote){
    if(!remote || remote.rev<r.data.rev)return;
    r.data=remote;
    for(const op of r.queue)apply(r.data,op);
    cache(r);changed(r);
  }
  async function sync(r){
    const ref=r.ref, batch=r.queue.slice();
    if(!ref || r.sending || !batch.length)return;
    r.sending=true;
    try{
      const next=await firebase.firestore().runTransaction(async tx=>{
        const snap=await tx.get(ref);
        const data=snap.exists?JSON.parse(snap.data().book):blank();
        if(!snap.exists)for(const k of r.seed)data.cells[k]=[2];
        for(const op of batch)apply(data,op);
        data.rev++;
        const book=JSON.stringify(data);
        if(new Blob([book]).size>990000)throw Error('Map record full');
        tx.set(ref,{book,version:1});
        return data;
      });
      if(r.ref!==ref)return;
      r.queue.splice(0,batch.length);
      r.status='Synced';
      receive(r,next);
      schedule(r);
    }catch(e){
      r.status=e.message==='Map record full'?'Local · map record full':'Local · sync pending';
      console.warn('Character map sync:',e.message);
      if(r.ref===ref && e.message!=='Map record full')r.timer=setTimeout(()=>sync(r),30000);
    }finally{r.sending=false;status();}
  }
  let suspended=false;
  function disconnect(){
    suspended=true;
    for(const r of records.values()){
      clearTimeout(r.timer);
      r.ref=null;
      r.stop?.();r.stop=null;
    }
  }
  window.addEventListener('pagehide',disconnect);
  window.addEventListener('pageshow',e=>{if(e.persisted){suspended=false;signIn()}});
  async function connect(r,owner){
    await r.loaded;
    if(suspended || !owner || !campaign || !auth || r.ref || !window.firebase?.firestore || (owner!==auth && !gm()))return;
    if(r.owner && r.owner!==owner){r.status='Owner mismatch · local only';status();return;}
    r.owner=owner;
    const ref=firebase.firestore().collection('campaigns').doc(campaign).collection('mapKnowledge').doc(owner).collection('books').doc(r.id);
    if(!ref.onSnapshot)return;
    r.ref=ref;
    r.status='Connecting';
    r.stop=ref.onSnapshot(snap=>{
      if(r.ref!==ref || snap.metadata?.hasPendingWrites)return;
      try{
        if(snap.exists)receive(r,JSON.parse(snap.data().book));
        else if(!r.queue.length && r.seed.length && !snap.metadata?.fromCache) r.queue.push({type:'init',cells:{}});
        r.status=snap.metadata?.fromCache?'Offline':'Synced';
        schedule(r);status();
      }catch{r.status='Cannot read cloud map';status();}
    },()=>{if(r.ref===ref){r.ref=null;r.status='Local · cloud unavailable';status();}});
  }
  async function signIn(){
    const uid=ADNDParty.me();
    if(uid!==auth){
      for(const r of records.values()){r.stop?.();r.ref=null;clearTimeout(r.timer);r.status='Local';}
      close();auth=uid;
    }
    if(auth && active && campaign && await ADNDParty.ready() && uid===auth)connect(active,uid);
  }
  const parentCache=new Map();
  function level(Q,R,r=view||active){
    if(!r)return F.isSubhexRevealed(Q,R)?2:0;
    const data=r.data, explicit=data.cells[Q+','+R]?.[0];
    if(explicit===0 || explicit===3)return explicit;
    const o=D.ownerOf(Q,R);
    if(!o)return explicit||0;
    const k=o.col+','+o.row;
    let region=0;
    if(Object.keys(data.regions).length){
      if(!parentCache.has(k))parentCache.set(k,getRegion(o.col,o.row));
      const local=D.peekOverride(Q,R)?.regionId;
      region=data.regions[parentCache.get(k)] || (local && data.regions['local:'+local]) || 0;
    }
    const radius=profiles[data.profile]?.[1];
    const charted=radius && data.center && hexDistance(o.col,o.row,...data.center)<=radius;
    // Local residents know their home hex in detail. Foreign travelers
    // begin with the world chart only. Custom allows manual grants.
    const home=data.profile==='local' && data.center && data.center[0]===o.col && data.center[1]===o.row;
    return Math.max(explicit||0,region,home?2:charted?1:0);
  }
  function observe(list,date){
    if(!active)return;
    GHDiscoveries.arrive(list,date);
    const cells={}, stamp=date?ghDateLabel(date):'';
    for(const c of list){
      const k=key(c), old=active.data.cells[k];
      const names=GCCSubhexPaths.pathsAtCell(c.Q,c.R).map(p=>p.name||p.kind);
      const f=D.getCellFeature(c.Q,c.R), site=siteAtCell(c.Q,c.R);
      if(f || site) names.push(site?.name||f.name||f.kind);
      const o=D.ownerOf(c.Q,c.R);
      if(o){
        const base=defaultPartySub(o.col,o.row);
        if(base && key(base)===k){
          const lm=GCCLandmarks.getByHex(o.col,o.row);
          if(lm)names.push(lm.name);
        }
      }
      if(!old?.[2] || old[0]<2 || names.some(n=>!old[3]?.includes(n)))
        cells[k]=[2,stamp,stamp||'Visited',[...new Set(names.filter(Boolean))]];
    }
    if(Object.keys(cells).length)edit(active,{type:'visit',cells});
  }
  function fogSaved(keys){
    if(!active)return;
    const cells={};
    const clock=pcClockAbs(), date=state.journey?.currentDate || (clock!=null && ghDateFromAbs(clock).date);
    const stamp=date?ghDateLabel(date):'';
    for(const k of keys)if(!field.has(k))cells[k]=[2,stamp];
    for(const k of field.keys())if(!keys.has(k))cells[k]=[0];
    if(Object.keys(cells).length)edit(active,{type:'paint',cells});
  }
  function facts(c){
    if(!c || !active || view)return '';
    const v=active.data.cells[key(c)], n=level(c.Q,c.R);
    if(!n)return '';
    return '<div class="rc-sub">'+levels[n]+(v?.[1]?' · First seen '+rcEsc(v[1]):'')+
      (v?.[2] && v[2]!=='Visited'?' · First visit '+rcEsc(v[2]):'')+
      (v?.[3]?.length?'<br>'+v[3].map(rcEsc).join(' · '):'')+'</div>';
  }
  const el=id=>panel.querySelector('#mk-'+id);
  const gm=()=>document.body.classList.contains('gh-gm');
  function status(){
    if(!panel || !view)return;
    const v=Object.values(view.data.cells);
    el('status').textContent=(view.failed?'Cache failed':view.status)+(view.queue.length?' · pending':'')+
      ' · '+v.filter(x=>x[2]).length+' visited · '+v.filter(x=>x[0]>=2).length+' recorded';
    el('current').textContent=profiles[view.data.profile]?.[0]+(view.data.center?' · '+hexIdStr(...view.data.center):'');
    el('changes').disabled=!view.ready;
  }
  function redraw(){
    document.body.classList.toggle('mk-preview',!!view);
    clearSubhexDest();
    scheduleSubhexLayer();
    drawPartyReach();
  }
  function close(){
    if(!panel)return;
    panel.remove();panel=null;view=null;brush='';redraw();
  }
  function select(){
    const opt=el('who').selectedOptions[0];
    if(!opt)return;
    view=record(opt.value);
    brush='';
    el('pick').value='';
    el('hint').textContent='Previewing knowledge only. Pan and zoom to inspect.';
    const target=view;
    target.loaded.then(()=>{
      if(view!==target || !panel)return;
      el('profile').value=target.data.profile;
      el('center').value=target.data.center?hexIdStr(...target.data.center):hexIdStr(state.partyCol,state.partyRow);
    });
    status();redraw();
    if(auth && opt.dataset.owner)connect(view,opt.dataset.owner);
  }
  function open(){
    if(!gm())return;
    if(panel)return;
    if(journeyBusy())return showToast('Finish the journey before previewing knowledge.');
    if(document.body.classList.contains('he-editing'))GCCHexEdit.exit();
    panel=document.createElement('aside');
    panel.id='mk-panel';
    panel.innerHTML=`<header>Map Knowledge<button type="button" aria-label="Close preview" id="mk-close">×</button></header>
      <label>View map as<select id="mk-who"></select></label>
      <small id="mk-status">Choose a character</small>
      <fieldset id="mk-changes" disabled>
        <label>Action on map click<select id="mk-pick">
        <option value="">Inspect knowledge</option><option value="center">Set profile center</option>
        <option value="1">Chart</option><option value="2">Reveal</option><option value="3">Survey</option><option value="0">Conceal</option></select></label>
        <p id="mk-hint">Select a character to begin.</p>
        <small>World clicks affect a whole 30-mile hex. Zoom in for individual 3-mile cells.</small>
        <details><summary>Starting knowledge</summary>
        <small id="mk-current"></small><select aria-label="Starting knowledge" id="mk-profile"></select>
        <label>Center hex<input id="mk-center" maxlength="10"></label>
        <small>Local includes the home hex in detail. Regional and veteran chart surrounding ground. Foreign starts with the world chart. Visits and individual edits are kept. Custom uses manual edits.</small>
        <button id="mk-apply">Apply profile</button></details>
        <details><summary>Discoveries</summary><select id="mk-find" aria-label="Discovery"></select><button id="mk-rumor">Give rumor or clue</button><button id="mk-show">Reveal discovery</button></details>
        <details><summary>Reveal a region</summary>
        <select id="mk-region" aria-label="Region"></select><button id="mk-reveal">Reveal region</button>
        <small>Reveals detailed terrain and sites. Individually concealed cells stay hidden.</small></details>
        <button id="mk-reset">Reset exploration…</button>
      </fieldset>`;
    document.body.append(panel);
    el('close').onclick=close;
    el('who').onchange=select;
    el('center').value=hexIdStr(state.partyCol,state.partyRow);
    for(const [id,[name,radius]] of Object.entries(profiles))
      el('profile').add(new Option(name+(radius?' · '+radius*30+' mi':''),id));
    parentCache.clear();
    for(const reg of GCCRegions.all().filter(x=>x.hexes?.length || x.vertices?.length>=3).sort((a,b)=>a.name.localeCompare(b.name)))
      el('region').add(new Option(reg.name+' · 30 mi',reg.name));
    for(const reg of D.listRegions())if(D.regionMembers(reg.id).length)
      el('region').add(new Option(reg.name+' · 3 mi','local:'+reg.id));
    if(!el('region').options.length){
      el('region').add(new Option('No mapped regions',''));
      el('reveal').disabled=true;
    }
    el('pick').onchange=()=>{
      brush=el('pick').value;
      el('hint').textContent=brush?'Click a hex to apply. Select Inspect to stop.':'Click a hex to inspect.';
    };
    el('apply').onclick=()=>{
      const profile=el('profile').value;
      const h=darleneToInternal(el('center').value.trim().toUpperCase());
      if(profiles[profile][1] && !h)return showToast('Choose a valid center hex.');
      edit(view,{type:'profile',profile,center:profiles[profile][1]?[h.col,h.row]:null});
      el('hint').textContent='Applied '+profiles[profile][0]+'.';
    };
    el('reveal').onclick=()=>{
      const name=el('region').value;
      if(name && confirm('Reveal '+el('region').selectedOptions[0].text+' to '+el('who').selectedOptions[0].text+'?')){
        edit(view,{type:'region',name,level:2});
        el('hint').textContent='Revealed '+el('region').selectedOptions[0].text+'.';
      }
    };
    for(const x of GHDiscoveries.all()) el('find').add(new Option(x.name+' · '+key(x),x.id));
    for(const [action,rank] of [['rumor',1],['show',2]]) el(action).onclick=()=>{
      const x=GHDiscoveries.all().find(x=>x.id===el('find').value);
      if(!view || !x)return;
      edit(view,{type:'find',id:x.id,value:{rank}});
      el('hint').textContent=(rank===1?'Rumor given · ':'Revealed · ')+x.name;
      redraw();
    };
    el('reset').onclick=()=>{
      if(confirm('Erase visits, discovery dates, profile and reveals for '+el('who').selectedOptions[0].text+' in this campaign?')){
        edit(view,{type:'reset'});el('hint').textContent='Reset to the charted world map.';
      }
    };
    const box=el('who');
    function add(id,name,owner){
      if(!id || [...box.options].some(o=>o.value===id))return;
      const opt=new Option(name||id,id);
      opt.dataset.owner=owner||'';
      box.add(opt);
    }
    if(pc)add(pc,GHMapHost.activePC()?.characterName,auth);
    if(pc)select();
    if(auth && campaign)ADNDParty.roster(campaign).then(rows=>{
      if(!panel || box!==el('who'))return;
      for(const x of rows)add(x.charId,x.name,x.uid);
      if(!view && box.options.length)select();
    }).catch(()=>showToast('Campaign roster unavailable.'));
  }
  document.getElementById('map-wrap').addEventListener('click',e=>{
    if(!view || !gm())return;
    e.stopImmediatePropagation();e.preventDefault();
    if(state.didDrag || !view.ready)return;
    const m=screenToMap(e.clientX,e.clientY), c=D.svgToAxial(m.x,m.y);
    const h=subhexShown?D.ownerOf(c.Q,c.R):mapToHex(m.x,m.y);
    if(!h)return;
    const name=hexIdStr(h.col,h.row);
    if(brush==='center'){
      el('center').value=name;el('hint').textContent='Center set to '+name+'. Apply a profile below.';
      el('pick').value=brush='';return;
    }
    const cells=subhexShown?[c]:D.ownedByParent(h.col,h.row);
    if(brush!=='')edit(view,{type:'paint',cells:Object.fromEntries(cells.map(x=>[key(x),[Number(brush)]]))});
    const counts=[0,0,0,0];
    for(const x of cells)counts[level(x.Q,x.R)]++;
    const first=subhexShown && view.data.cells[key(c)]?.[1];
    el('hint').textContent=name+(first?' · Seen '+first:'')+' · '+counts.map((n,i)=>n?n+' '+levels[i].toLowerCase():'').filter(Boolean).join(' · ');
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && panel)close();});
  if(pc){active=record(pc);for(const k of active.seed)field.set(k,true);}
  if(typeof GCCAuth!=='undefined')GCCAuth.onAuthChange?.(signIn);
  window.addEventListener('online',()=>{signIn();for(const r of records.values())schedule(r);});
  window.addEventListener('gcc-sync-ready',signIn);
  window.addEventListener('gcc-map-undo',()=>parentCache.clear());
  signIn();
  return {disconnect,finds:()=> (view||active)?.data.finds || {},
    found(id,value){
      if(!active || view)return;
      const old=active.data.finds?.[id];
      if(!old || old.rank<value.rank || (value.date && old.date!==value.date))
        edit(active,{type:'find',id,value});
    },
    open,close,level,observe,fogSaved,facts,get preview(){return !!view;},
    get ready(){return active?.loaded.then(()=>true) || Promise.resolve(true);}};
})();
