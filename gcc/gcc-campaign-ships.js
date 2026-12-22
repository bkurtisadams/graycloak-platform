// Voyage V3. One durable identity per campaign and Finance ship ID.
// The public registry and the GM-only checkpoint always advance together.
(function(root){
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  const validId = id => typeof id === 'string' && !!id && !id.includes('/') && id !== '.' && id !== '..';
  function repository(db, campaign, uid, stamp, current){
    if (!validId(campaign) || !uid) throw Error('Select a campaign and sign in.');
    const ships = db.collection('campaigns').doc(campaign).collection('ships');
    function check(){ if (!current()) throw Error('Campaign or account changed. Reopen the map.'); }
    function refs(id){
      if (!validId(id)) throw Error('Choose a ship.');
      const ship = ships.doc(id);
      return [ship,ship.collection('private').doc('current')];
    }
    async function list(){
      check();
      const snap=await ships.get({source:'server'});
      check();
      return snap.docs.map(d=>d.data()).sort((a,b)=>a.name.localeCompare(b.name));
    }
    async function read(id){
      const [ship,saved]=refs(id);
      check();
      const data=await db.runTransaction(async tx=>{
        const a=await tx.get(ship), b=await tx.get(saved);
        check();
        if (!a.exists || !b.exists || a.data().revision !== b.data().revision) throw Error('Incomplete ship record.');
        const info=a.data(), body=JSON.parse(b.data().payload);
        if (info.version!==1 || info.shipId!==id || info.campaignId!==campaign || body.asset?.id!==id ||
            body.asset.type!=='ship' || (body.voyage && body.voyage.assetId!==id)) throw Error('Ship identity mismatch.');
        return { ...body, revision:info.revision, ownerIds:info.ownerIds };
      });
      check();
      return data;
    }
    async function write(snapshot){
      const { ownerIds, revision, ...body }=snapshot;
      const {id,name,type}=body.asset;
      if (type!=='ship' || !name?.trim() || name.length>120 || (body.voyage && body.voyage.assetId!==id))
        throw Error('Invalid ship or voyage identity.');
      if (!Number.isSafeInteger(revision) || revision<0 || !Array.isArray(ownerIds) ||
          ownerIds.length>50 || !ownerIds.every(validId)) throw Error('Invalid revision or owners.');
      const [ship,saved]=refs(id), next=revision+1, payload=JSON.stringify(body);
      if (new TextEncoder().encode(payload).length>900000) throw Error('Ship checkpoint too large. Local recovery copy retained.');
      check();
      await db.runTransaction(async tx=>{
        const prior=await tx.get(ship);
        check();
        if (revision===0 ? prior.exists : !prior.exists || prior.data().revision!==revision)
          throw Object.assign(Error(revision ? 'Another session saved this ship. Reload the server copy.' : 'Already registered. Load the existing ship.'),{code:'ship-conflict'});
        tx.set(ship,{version:1,campaignId:campaign,shipId:id,name,ownerIds:[...new Set(ownerIds)],revision:next,updatedAt:stamp()});
        tx.set(saved,{revision:next,savedBy:uid,payload});
      });
      check();
      return next;
    }
    return {list,read,write};
  }

  // Coalesce synchronous changes (e.g. several repair estimates) but never
  // automatically rebase a stale browser onto another GM's changes.
  function writer(repo, initial, notify){
    let revision=initial, queued, job, error;
    async function drain(){
      while (queued && !error){
        const data=queued;
        queued=null;
        try { revision=await repo.write({...data,revision}); }
        catch(e){ error=e; queued=queued||data; }
      }
      job=null;
      notify({revision,error,pending:!!queued});
      return !error;
    }
    function flush(){
      if (error) return Promise.resolve(false);
      if (!job && queued) job=Promise.resolve().then(drain);
      return job||Promise.resolve(true);
    }
    return {
      push(data){ queued=clone(data); notify({revision,error,pending:true}); return flush(); },
      flush,
      retry(){ if (error?.code!=='ship-conflict') error=null; return flush(); },
      get conflict(){ return error?.code==='ship-conflict'; },
      get failed(){ return !!error; },
      get pending(){ return !!queued || !!job; }
    };
  }

  const fields=['capt','ship','speed','hull','complement','crew','quality','nav','sail','windexp','smuggle','sday','smonth','syear'];
  const panel=()=>root.GCCVoyage.state.panelEl;
  const el=id=>panel()?.querySelector('#'+id);
  const campaign=()=>root.GCCSession?.campaign?.()||'';
  const user=()=>typeof ADNDParty!=='undefined' && ADNDParty.me();
  const identity=()=>JSON.stringify([campaign(),user()]);
  const status=text=>{const node=el('vs-status'); if(node) node.textContent=text;};
  const storage=(key,value)=>{try{if(value==null) sessionStorage.removeItem(key);else sessionStorage.setItem(key,value);}catch{}};
  let key,repo,ships=[],roster=[],active,queue,busy=false,attached=false,admin=false,seq=0;
  const sessionKey=()=> 'gcc.ship.selection:'+key;
  const scope=()=>active ? ':'+key : '';
  const recovery=()=> 'gcc.ship.recovery:'+key+':'+active.asset.id;
  function inputs(){
    return Object.fromEntries(fields.map(k=>[k,el('ve-'+k)?.value||'']));
  }
  function fill(values){
    for (const k of fields) if (el('ve-'+k) && values?.[k]!=null) el('ve-'+k).value=values[k];
  }
  function html(){
    return `<div style="padding:9px;border:1px solid #826540;margin:6px 0">
      <b>Campaign ships</b><div id="vs-camp" style="overflow-wrap:anywhere"></div>
      <select aria-label="Campaign ship" class="ve-select" id="vs-ship"></select>
      <div id="vs-gm" hidden>
        <label id="vs-start">Starting port<select class="ve-select" id="vs-port"></select></label>
        <details><summary>PC owners</summary><div id="vs-owners" style="max-height:115px;overflow:auto"></div></details>
        <button class="ve-btn" id="vs-open">Load ship</button>
        <button class="ve-btn" id="vs-register">Register local ship</button>
        <button class="ve-btn" id="vs-save">Save setup & owners</button>
        <button class="ve-btn" id="vs-local">Return to local</button>
        <button class="ve-btn" id="vs-retry" hidden>Retry save</button>
      </div>
      <button class="ve-btn" id="vs-refresh">Refresh ships</button>
      <div style="font-size:12px;margin-top:5px">Cargo and accounts stay on this device.</div></div>`;
  }
  function controls(){
    if (!el('vs-gm')) return;
    el('vs-gm').hidden=!admin;
    el('vs-register').hidden=!!active;
    el('vs-start').hidden=!!active || !!root.GCCVoyage.state.voyage;
    el('vs-save').hidden=el('vs-local').hidden=!active;
    el('vs-retry').hidden=!queue?.failed || queue.conflict;
    el('vs-save').disabled=busy || !!queue?.failed;
    el('vs-open').disabled=!ships.length || busy;
    el('vs-open').textContent=active && el('vs-ship').value===active.asset.id?'Reload ship':'Load ship';
    for (const name of ['register','refresh','local','retry']) el('vs-'+name).disabled=busy;
    const lock=busy || queue?.failed;
    for (const id of ['ve-pane-route','ve-pane-voyage','ve-helm-footer']){
      if (el(id)) el(id).inert=!!lock;
    }
  }
  function render(){
    if (!el('vs-ship')) return;
    el('vs-camp').textContent=campaign() ? 'Campaign '+campaign() : 'Open the map from a campaign to register a ship.';
    const menu=el('vs-ship');
    menu.replaceChildren(...ships.map(s=>new Option(s.name+' · r'+s.revision,s.shipId)));
    if (!ships.length) menu.add(new Option('No registered ships',''));
    if (active) menu.value=active.asset.id;
    const port=el('vs-port');
    const previous=port.value;
    port.replaceChildren(new Option('Use Finance location',''),...root.GCCVoyage.availablePortNames().map(n=>new Option(n,n)));
    if (previous) port.value=previous;
    const owners=el('vs-owners');
    owners.replaceChildren();
    const rows=roster.slice();
    for (const id of active?.ownerIds||[]) if (!rows.some(x=>x.charId===id)) rows.push({charId:id,name:'Unavailable PC '+id});
    if (!rows.length) owners.textContent='No PCs selected. The campaign owns this ship.';
    for (const pc of rows){
      const label=document.createElement('label'), box=document.createElement('input');
      box.type='checkbox'; box.value=pc.charId; box.checked=!!active?.ownerIds.includes(pc.charId);
      label.style.display='block'; label.append(box,' '+pc.name); owners.append(label);
    }
    controls();
  }
  function owners(){return [...el('vs-owners').querySelectorAll('input:checked')].map(n=>n.value);}
  function message(e){
    return e.code==='permission-denied' ? 'Ship access denied. Check campaign permissions and deployed Firestore rules.' : e.message;
  }
  function localShip(){
    const link=root.GCCVoyageFinance.departureLink();
    const asset=root.GCCFinance.getState().assets.find(a=>a.id===link.assetId);
    if (!asset || asset.type!=='ship') throw Error('Select a ship in Finance Link.');
    const state=root.GCCVoyage.state;
    if(state.voyage && state.voyage.assetId!==asset.id) throw Error('The active voyage belongs to another vessel.');
    const setup=inputs();
    if (!setup.capt || setup.capt==='Captain') setup.capt=asset.captain||'Captain';
    const voyage=state.voyage;
    if (!voyage){
      asset.location=el('vs-port').value || asset.location;
      if (!root.GCCVoyage.availablePortNames().includes(asset.location)) throw Error('Choose a mapped starting port.');
    }
    if (voyage) Object.assign(setup,{capt:voyage.captain,ship:voyage.shipId,hull:voyage.hullMax,speed:voyage.dailySail,
      complement:voyage.crewRequired||'',crew:voyage.crewQuality,quality:voyage.quality,nav:voyage.navSkill,sail:voyage.sailSkill,
      windexp:voyage.windExposure,smuggle:voyage.smuggleSkill});
    asset.captain=setup.capt;
    return clone({asset,setup,ownerIds:owners(),revision:0,voyage,routeLegs:state.routeLegs});
  }
  function bind(data,importing=false){
    const api=root.GCCVoyage;
    active=data;
    queue=data && writer(repo,data.revision,({revision,error,pending})=>{
      if (active!==data || identity()!==key) return;
      data.revision=revision;
      const entry=ships.find(s=>s.shipId===data.asset.id);
      const option=Array.from(el('vs-ship')?.options||[]).find(o=>o.value===data.asset.id);
      if (entry && revision>=entry.revision){
        Object.assign(entry,{revision,name:data.asset.name,ownerIds:data.ownerIds});
        if (option) option.textContent=entry.name+' · r'+revision;
      }
      if (!pending) storage(recovery(),null);
      else storage(recovery(),JSON.stringify(data));
      const label=error ? 'Unsaved · '+message(error) : pending ? 'Saving…' : 'Saved · r'+revision;
      status(data.asset.name+' · '+label);
      controls();
    });
    root.GCCFinance.shipScope(scope(),data?.asset,importing);
    root.GCCVoyageFinance.shipScope(scope(),data?.asset);
    root.GCCVoyageCargo.shipScope(scope(),importing);
    storage(sessionKey(),data?.asset.id);
    api.restoreShip(data);
    if (data){
      fill(data.setup);
      status(data.asset.name+' · Saved · r'+data.revision);
    }else status('Local simulator');
    render();
  }
  function save(){
    if (!active) return;
    if (identity()!==key || !queue) return;
    const {voyage,routeLegs}=root.GCCVoyage.state;
    if (voyage && voyage.assetId!==active.asset.id) throw Error('Wrong campaign ship.');
    active.asset=root.GCCFinance.findAsset(active.asset.id);
    active.voyage=voyage;
    active.routeLegs=routeLegs;
    if (voyage){
      const {day,month,year}=voyage.calendar;
      Object.assign(active.setup,{sday:day,smonth:month,syear:year});
      fill({sday:day,smonth:month,syear:year});
      active.asset.captain=voyage.captain;
    }else active.asset.captain=active.setup.capt;
    queue.push(active);
  }
  async function action(fn){
    if (busy) return;
    if (root.GCCVoyage.advancing && admin){
      status('Wait until the day finishes before changing ships.');
      return;
    }
    const token=++seq;
    busy=true; controls();
    try { await fn(()=>seq===token && identity()===key); }
    catch(e){ if (seq===token) status('Ships · '+message(e)); }
    finally{ if (seq===token){busy=false;controls();} }
  }
  async function refresh(valid,restore=false){
    key=identity();
    const pinned=key,c=campaign(),uid=user();
    if (!c || !uid){ status('Local simulator · sign in and select a campaign for shared ships.'); render(); return; }
    if (!await ADNDParty.ready() || !valid()) throw Error('Firestore unavailable.');
    const db=firebase.firestore();
    const manager=await ADNDParty.isCampaignGM(c);
    if (!valid()) return;
    const store=repository(db,c,uid,()=>firebase.firestore.FieldValue.serverTimestamp(),()=>identity()===pinned);
    const list=await store.list();
    const pcs=manager ? await ADNDParty.roster(c) : [];
    if (!valid()) return;
    repo=store; ships=list; roster=pcs; admin=manager; render();
    if (!active) status(manager ? 'Local simulator · choose a campaign ship or register one.' : 'Campaign ship list · read only');
    if (restore && manager){
      let id;
      try {id=sessionStorage.getItem(sessionKey());}catch{}
      if (id && list.some(s=>s.shipId===id)) await open(id,valid,true);
    }
  }
  async function open(id,valid,restore=false){
    if (!id || !admin) return;
    if (queue?.pending && !queue.failed) await queue.flush();
    if (!valid()) return;
    if (queue?.failed && !root.confirm('Discard unsaved ship changes and load the server copy?')) return;
    const data=await repo.read(id);
    if (!valid()) return;
    const recoveryKey='gcc.ship.recovery:'+key+':'+id;
    if (restore){
      let pending;
      try{pending=JSON.parse(sessionStorage.getItem(recoveryKey));}catch{}
      if (pending?.asset?.id===id && pending.revision===data.revision &&
          root.confirm('Restore unsaved changes for '+data.asset.name+' and retry saving?')){
        bind(pending); save(); return;
      }
    }
    storage(recoveryKey,null);
    bind(data);
  }
  function mount(){
    if (!el('vs-ship')) return;
    el('vs-ship').onchange=controls;
    document.addEventListener('gcc:voyage:changed',controls);
    el('vs-refresh').onclick=()=>action(refresh);
    el('vs-open').onclick=()=>action(valid=>open(el('vs-ship').value,valid));
    el('vs-register').onclick=()=>action(async valid=>{
      const data=localShip();
      if (!root.confirm('Register '+data.asset.name+' in campaign '+campaign()+'? The GM checkpoint includes the route, voyage log and settlement. The original local copy stays separate.')) return;
      data.revision=await repo.write(data);
      if (!valid()) return;
      ships.push({shipId:data.asset.id,name:data.asset.name,revision:1});
      bind(data,true);
    });
    el('vs-local').onclick=()=>action(async valid=>{
      if ((!queue || await queue.flush() || root.confirm('Leave this unsaved ship and return to local mode?')) && valid()) bind(null);
    });
    el('vs-save').onclick=()=>action(async valid=>{
      if (!valid() || queue?.failed) return;
      active.ownerIds=owners();
      active.setup=inputs();
      save(); await queue.flush();
    });
    el('vs-retry').onclick=()=>action(()=>queue.retry());
    render();
    if (attached){
      if (active) fill(active.setup);
      return;
    }
    attached=true;
    const reset=()=>{
      if (key && key===identity()) return;
      seq++; busy=false; admin=false; roster=[];ships=[];repo=null;
      if (active) bind(null);
      action(valid=>refresh(valid,true));
    };
    if (typeof GCCAuth!=='undefined') GCCAuth.onAuthChange(reset);
    reset();
  }
  root.GCCFleet={captureSetup:()=>{ if(active) active.setup=inputs(); },repository,writer,html,mount,save,scope,
    get active(){return active;},
    blocked:()=>busy || !!(active && (queue?.failed || identity()!==key)),
    flush:()=>queue?.flush()||Promise.resolve(true)};
})(globalThis);
