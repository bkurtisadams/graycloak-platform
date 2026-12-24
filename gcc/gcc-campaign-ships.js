// Voyage V4. One durable identity per campaign and Finance ship ID.
// The public registry and the restricted checkpoint always advance together.
(function(root){
  'use strict';
  const clone = x => JSON.parse(JSON.stringify(x));
  const validId = id => typeof id === 'string' && !!id && !id.includes('/') && id !== '.' && id !== '..';
  // A player's sheet is projected from an explicit allowlist, never the private log.
  function card({asset,setup={},voyage:v}){
    const c=v||asset.voyageCondition||{};
    const hull=c.hullMax??setup.hull;
    const port=c.shipSank?'Lost at sea':v?.location?.port||(v?'Underway':asset.location);
    const aboard=c.crewAboard??setup.complement;
    return {port:String(port||'Unknown'),captain:String(v?.captain||setup.capt||asset.captain||'Unassigned'),
      vessel:String(v?.shipId||setup.ship||''),speed:String(v?.dailySail||setup.speed||''),
      hull:hull?String(c.hullCurrent??Math.round(hull*(asset.conditionPct??100)/100))+' / '+hull:'Unknown',
      crew:aboard!=='' && aboard!=null?aboard+' / '+(c.crewRequired||setup.complement||'—'):'Untracked',
      status:c.shipSank?'Lost':v?.pendingEncounter?'Encounter':v?.finished?'Arrived':v?'On voyage':'In port'};
  }
  // Property owners may be on reserve or outside the adventuring party.
  function candidates(records,assigned=[]){
    const pcs=new Map(),excluded=new Set();
    for (const record of records||[]){
      if (!record) continue;
      const pc={...record._ref,...record},id=String(pc._id||'');
      if (!validId(id)) continue;
      if (pc.isTeam||pc.henchman||pc.henchmanOf||pc.pendingService||pc.role==='npc'||pc.actorType==='npc'||pc.isMount){
        excluded.add(id); continue;
      }
      pcs.set(id,{charId:id,name:pc.characterName||pc.name||id});
    }
    for (const pc of assigned) if (!excluded.has(pc.charId)&&(!pcs.has(pc.charId)||pc.name!=='Unnamed')) pcs.set(pc.charId,pc);
    return [...pcs.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  async function ownersFor(db,c,manager,includeStats=false){
    const snap=await db.collection('campaigns').doc(c).get();
    const records=[...(snap.data()?.characters||[])];
    if(manager){
      const players=await db.collection('campaigns').doc(c).collection('players').get();
      const known=new Set(records.map(r=>String(r?._id||r?._ref?._id||'')));
      players.forEach(doc=>{
        const {charId,charSnapshot:pc}=doc.data();
        if(charId&&!known.has(String(charId)))records.push({...pc,_id:charId});
      });
    }
    const rows=candidates(records);
    if(manager&&includeStats)for(const row of rows){
      const record=records.find(r=>String(r?._id||r?._ref?._id)===row.charId);
      const pc={...record?._ref,...record};
      row.hp=pc.hpCurrent??pc.hp??pc.hpMax;
      row.ac=pc.ac;
      row.thaco=pc.thac0??pc.thaco;
    }
    return rows;
  }
  // Voyage HP is private to this ship. A lower campaign HP always wins.
  // Healing can be confirmed explicitly in Edit ship or on assignment.
  function recordHealth(ship,heroes){
    if(!ship)return;
    for(const h of heroes||[]){
      if(!validId(h.id)||!Number.isInteger(h.hp)||h.hp<0)continue;
      const rows=ship.deckHealth??=[];
      const prior=rows.findIndex(row=>row.id===h.id);
      const item={id:h.id,name:h.name,hp:h.hp};
      if(prior<0)rows.push(item);else rows[prior]=item;
    }
  }
  function deckProfile(ship,pc){
    const saved=ship?.deckHealth?.find(row=>row.id===pc?.charId);
    if(!saved)return pc;
    const sheet=pc.hp==null||pc.hp===''?NaN:Number(pc.hp);
    return {...pc,sheetHp:pc.hp,voyageHp:saved.hp,
      hp:Number.isFinite(sheet)?Math.max(0,Math.min(saved.hp,sheet)):saved.hp};
  }
  function repository(db, campaign, uid, stamp, current, player=false){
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
    // Read other ships only on market load or when a purchase changes.
    // Every buying ship already exists before trading, so concurrent buyers
    // contend on the same private records in the Firestore transaction.
    const known=new Map();
    async function stock(id,ids,tx){
      const counts={};
      for(const other of ids){
        if(other===id)continue;
        // Public stock totals keep another ship's private ledger out of player reads.
        const ref=refs(other)[player?0:1];
        const doc=await (tx?tx.get(ref):ref.get({source:'server'}));
        check();
        if(!doc.exists)throw Error('Missing ship inventory.');
        const bought=player?doc.data().marketCounts:(JSON.parse(doc.data().payload).economy?.purchases||{});
        if(!bought){
          if(tx)throw Error('Ask the GM to re-save older ships to synchronize market stock.');
          counts.unpublished=true;
          continue;
        }
        for(const [k,n] of Object.entries(bought))counts[k]=(counts[k]||0)+n;
      }
      return counts;
    }
    async function read(id){
      const [ship,saved]=refs(id);
      check();
      // A read-only transaction still commits version preconditions. A live
      // sidebar refresh would then race the next order. Read the pair from
      // the server and accept only matching revisions from the atomic write.
      for(let attempt=0;attempt<3;attempt++){
        const [a,b]=await Promise.all([ship,saved].map(ref=>ref.get({source:'server'})));
        check();
        if (!a.exists || !b.exists || a.data().revision !== b.data().revision) continue;
        const info=a.data(), body=JSON.parse(b.data().payload);
        if (info.version!==1 || info.shipId!==id || info.campaignId!==campaign || body.asset?.id!==id ||
            body.asset.type!=='ship' || (body.voyage && body.voyage.assetId!==id)) throw Error('Ship identity mismatch.');
        root.GCCShipEconomy?.validate(body.asset,body.economy);
        known.set(id,JSON.stringify(body.economy?.purchases||{}));
        delete body.operators;
        delete body.journalReaders;
        delete body.pendingJournal;
        if(info.journalReaders)body.journalReaders=info.journalReaders;
        if(info.operators)body.operators=info.operators;
        return { ...body, revision:info.revision, ownerIds:info.ownerIds };
      }
      throw Error('Incomplete ship record. Reload the ship.');
    }
    async function write(snapshot){
      const { ownerIds, revision, operators, journalReaders, pendingJournal, ...body }=snapshot;
      const {id,name,type}=body.asset;
      if (type!=='ship' || !name?.trim() || name.length>120 || (body.voyage && body.voyage.assetId!==id))
        throw Error('Invalid ship or voyage identity.');
      if (!Number.isSafeInteger(revision) || revision<0 || !Array.isArray(ownerIds) ||
          ownerIds.length>50 || !ownerIds.every(validId)) throw Error('Invalid revision or owners.');
      const grants=Object.fromEntries(Object.entries(operators||{}).filter(([,pc])=>ownerIds.includes(pc)));
      const readers=journalReaders?{...Object.fromEntries(Object.entries(journalReaders).filter(([,pc])=>ownerIds.includes(pc))),...grants}:grants;
      if(pendingJournal && (pendingJournal.id!==body.lastReport?.id || !validId(pendingJournal.id)))
        throw Error('Invalid voyage report.');
      const [ship,saved]=refs(id), next=revision+1, payload=JSON.stringify(body);
      if (new TextEncoder().encode(payload).length>900000) throw Error('Ship checkpoint too large. Local recovery copy retained.');
      check();
      const purchases=body.economy?.purchases||{};
      const buying=Object.keys(purchases).length && known.get(id)!==JSON.stringify(purchases);
      const ids=buying?(await list()).map(s=>s.shipId):[];
      root.GCCShipEconomy?.validate(body.asset,body.economy);
      await db.runTransaction(async tx=>{
        const prior=await tx.get(ship);
        check();
        if (revision===0 ? prior.exists : !prior.exists || prior.data().revision!==revision)
          throw Object.assign(Error(revision ? 'Another session saved this ship. Reload the server copy.' : 'Already registered. Load the existing ship.'),{code:'ship-conflict'});
        const old=(buying||pendingJournal)?await tx.get(saved):null;
        if(buying){
          const before=old.exists?JSON.parse(old.data().payload).economy?.purchases||{}:{};
          root.GCCShipEconomy.checkSupply(before,purchases,await stock(id,ids,tx));
          check();
        }

        if(player && prior.exists && (prior.data().name!==name ||
          JSON.stringify(prior.data().ownerIds)!==JSON.stringify(ownerIds)))throw Error('Only the GM can change ownership.');
        // The report and completed voyage commit together. A second queued
        // save for the same arrival must never overwrite a published report.
        if(pendingJournal && (!old.exists||JSON.parse(old.data().payload).lastReport?.id!==pendingJournal.id)){
          const report=JSON.stringify(pendingJournal);
          if(new TextEncoder().encode(report).length>850000)throw Error('Voyage report exceeds the journal limit.');
          tx.set(ship.collection('reports').doc(pendingJournal.id),{
            revision:next,createdAt:stamp(),recipients:readers,payload:report,
            dividends:pendingJournal.dividends||{}
          });
        }
        tx.set(ship,{...(journalReaders?{journalReaders:readers}:{}),...(operators?{operators:grants}:{}),...(body.setup?.ship||body.economy?{marketCounts:purchases}:{}),version:1,campaignId:campaign,shipId:id,name,card:card(body),ownerIds:[...new Set(ownerIds)],revision:next,updatedAt:stamp()});
        tx.set(saved,{revision:next,savedBy:uid,payload});
      });
      check();
      known.set(id,JSON.stringify(purchases));
      return next;
    }
    return {list,read,write,stock};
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

  const fields=['capt','ship','speed','hull','complement','crew','quality','nav','sail','windexp','smuggle','sday','smonth','syear','stime'];
  const panel=()=>root.GCCVoyage.state.panelEl;
  const el=id=>panel()?.querySelector('#'+id);
  const campaign=()=>root.GCCSession?.campaign?.()||'';
  const user=()=>typeof ADNDParty!=='undefined' && ADNDParty.me();
  function operates(ship,uid,pc){
    return !!(uid && pc && ship?.operators?.[uid]===pc && ship.ownerIds?.includes(pc));
  }
  let assigned=null;
  const allowed=s=>admin||operates(s,user(),assigned);
  const identity=()=>JSON.stringify([campaign(),user()]);
  const status=text=>{const node=el('vs-status'); if(node) node.textContent=text;};
  const storage=(key,value)=>{try{if(value==null) sessionStorage.removeItem(key);else sessionStorage.setItem(key,value);}catch{}};
  let requested, key,repo,ships=[],roster=[],active,queue,busy=false,attached=false,admin=false,seq=0;
  const sessionKey=()=> 'gcc.ship.selection:'+key;
  const scope=()=>active ? ':'+key : '';
  const recovery=()=> 'gcc.ship.recovery:'+key+':'+active.asset.id;
  function inputs(){
    const values=Object.fromEntries(fields.map(k=>[k,el('ve-'+k)?.value||'']));
    if(!root.GCCVoyage.state.voyage && el('ve-schedule')?.checked)values.scheduled=true;
    return values;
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
        <label id="vs-import-row"><input id="vs-import" type="checkbox"> Import underway local voyage instead of starting fresh</label>
        <details open><summary>PC owners</summary><div id="vs-owners" style="max-height:115px;overflow:auto"></div></details>
        <button class="ve-btn" id="vs-open">Load ship</button>
        <button class="ve-btn" id="vs-register">Register ship</button>
        <button class="ve-btn" id="vs-save">Save setup & owners</button>
        <button class="ve-btn" id="vs-local">Return to local</button>
        <button class="ve-btn" id="vs-retry" hidden>Retry save</button>
      </div>
      <button class="ve-btn" id="vs-refresh">Refresh ships</button>
      <div style="font-size:12px;margin-top:5px">GMs and authorized owners share the ship’s cargo and accounts. Local play stays on this device.</div></div>`;
  }
  function controls(){
    if (!el('vs-gm')) return;
    el('vs-gm').hidden=!admin&&!ships.some(allowed);
    for(const id of ['ve-ship','ve-speed','ve-complement','ve-hull','ve-capt','ve-quality','ve-crew','ve-nav','ve-sail','ve-smuggle']){
      if(el(id))el(id).disabled=!!active&&!admin;
    }
    if(active?.roster && el('ve-capt'))el('ve-capt').disabled=true;
    if(el('ve-ship')){
      const type=el('ve-ship'),sloop=type.querySelector('option[value="sloop"]');
      if(sloop)sloop.disabled=!!active && active.setup.ship!=='sloop';
      if(active?.setup.ship==='sloop')type.disabled=true;
    }
    el('vs-register').hidden=!admin||!!active;
    const local=!!root.GCCVoyage.state.voyage;
    el('vs-import-row').hidden=!admin||!!active || !local;
    el('vs-start').hidden=!admin||!!active || (local && el('vs-import').checked);
    el('vs-register').textContent=local && !el('vs-import').checked?'Register fresh ship':'Register ship';
    el('vs-local').hidden=!active;
    const lost=!!(active?.voyage?.shipSank||active?.asset.voyageCondition?.shipSank||active?.asset.conditionPct===0);
    el('vs-save').hidden=!admin||!active||lost;
    const owners=el('vs-owners')?.closest('details');
    if(owners)owners.hidden=!admin||lost;
    el('vs-retry').hidden=!queue?.failed || queue.conflict;
    el('vs-save').disabled=busy || !!queue?.failed;
    el('vs-open').disabled=!ships.some(allowed) || busy;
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
    menu.replaceChildren(...ships.filter(allowed).map(s=>new Option(s.name+' · r'+s.revision,s.shipId)));
    if (!ships.some(allowed)) menu.add(new Option('No registered ships',''));
    if (active) menu.value=active.asset.id;
    const port=el('vs-port');
    const previous=port.value;
    port.replaceChildren(new Option('Use Finance location',''),...root.GCCVoyage.availablePortNames().map(n=>new Option(n,n)));
    if (previous) port.value=previous;
    else if (root.GCCVoyage.state.voyage && [...port.options].some(o=>o.value==='Verbobonc')) port.value='Verbobonc';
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
    const fresh=state.voyage && !el('vs-import').checked;
    if (fresh) {delete asset.voyageCondition; asset.conditionPct=100;}
    if(!fresh && state.voyage && state.voyage.assetId!==asset.id) throw Error('The active voyage belongs to another vessel.');
    const setup=inputs();
    if (!setup.capt || setup.capt==='Captain') setup.capt=asset.captain||'Captain';
    const voyage=fresh?null:state.voyage;
    if (!voyage){
      asset.location=el('vs-port').value || asset.location;
      if (!root.GCCVoyage.availablePortNames().includes(asset.location)) throw Error('Choose a mapped starting port.');
    }
    if (voyage) Object.assign(setup,{capt:voyage.captain,ship:voyage.shipId,hull:voyage.hullMax,speed:voyage.dailySail,
      complement:voyage.crewRequired||'',crew:voyage.crewQuality,quality:voyage.quality,nav:voyage.navSkill,sail:voyage.sailSkill,
      windexp:voyage.windExposure,smuggle:voyage.smuggleSkill});
    asset.captain=setup.capt;
    return clone({asset,setup,ownerIds:owners(),revision:0,voyage,routeLegs:fresh?[]:state.routeLegs});
  }
  let otherStock={};
  function bind(data,stock={}){
    otherStock=stock;
    if(data) data.asset.linkedVentureId ||= 'venture_'+data.asset.id;
    const api=root.GCCVoyage;
    if(data?.voyage&&!data.deckHealth){
      for(const entry of data.voyage.log||[])recordHealth(data,entry.naval?.heroes);
    }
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
      if (!pending){
        delete data.pendingJournal;
        storage(recovery(),null);
        root.dispatchEvent(new CustomEvent('gcc:ship-saved'));
      }
      else storage(recovery(),JSON.stringify(data));
      const label=error ? 'Unsaved · '+message(error) : pending ? 'Saving…' : 'Saved · r'+revision;
      status(data.asset.name+' · '+label);
      controls();
    });
    if(data)document.querySelector('.vt-panel .vt-close')?.click();
    root.GCCFinance.shipScope(scope(),data?.asset,data?.economy);
    root.GCCVoyageFinance.shipScope(scope(),data?.asset);
    root.GCCVoyageCargo.shipScope(scope(),data?.economy);
    storage(sessionKey(),data?.asset.id);
    api.restoreShip(data);
    const from=el('ve-from');
    if(from){
      if(data && !data.voyage && !data.routeLegs?.length) from.value=data.asset.location;
      from.dispatchEvent(new Event('change'));
    }
    if (data){
      fill({stime:'08:00',...data.setup});
      api.refreshTravel?.();
      status(data.asset.name+' · Saved · r'+data.revision+(stock.unpublished?' · Buying disabled until GM saves older ships.':''));
    }else status('Local simulator');
    render();
  }
  function economyChanged(){
    if(!active)return;
    active.economy=root.GCCShipEconomy.snapshot(active.asset,root.GCCFinance.getState(),root.GCCVoyageCargo.getStore());
    save();
    root.GCCVoyage.refreshAccounts?.();
  }
  function save(){
    if (!active) return;
    if (identity()!==key || !queue) return;
    const {voyage,routeLegs}=root.GCCVoyage.state;
    if (voyage && voyage.assetId!==active.asset.id) throw Error('Wrong campaign ship.');
    active.asset=root.GCCFinance.findAsset(active.asset.id);
    if(voyage && !active.voyage) delete active.previousPassage;
    active.voyage=voyage;
    active.routeLegs=routeLegs;
    if (voyage){
      const {day,month,year}=voyage.calendar;
      const clock={sday:day,smonth:month,syear:year,stime:root.GCCVoyageMMO?.timeValue(voyage.minute??480)||'08:00'};
      Object.assign(active.setup,clock);
      fill(clock);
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
    const store=repository(db,c,uid,()=>firebase.firestore.FieldValue.serverTimestamp(),()=>identity()===pinned,!manager);
    const assignment=manager?null:(await ADNDParty.myPlayer(c)).charId;
    const list=await store.list();
    const pcs=await ownersFor(db,c,manager,manager);
    if (!valid()) return;
    assigned=assignment; repo=store; ships=list; roster=pcs; admin=manager; render();
    if (!active) status(manager ? 'Local simulator · choose a campaign ship or register one.' : ships.some(allowed)?'Choose your ship below.':'Campaign ship list · read only');
    if(active && !list.some(s=>s.shipId===active.asset.id && allowed(s)))bind(null);
    if (requested && !list.some(s=>s.shipId===requested.id && allowed(s))){
      requested=null;
      status('Ask the GM for operating access to this ship.');
    }
    if (requested){
      const {id,to,trade}=requested;
      requested=null;
      if (!list.some(x=>x.shipId===id)) throw Error('Ship not found in this campaign.');
      const loaded=await open(id,valid);
      if(loaded&&trade&&valid())root.GCCVoyage.openTrade();
      if(loaded&&to&&valid())root.GCCVoyage.planStop(to);
      return;
    }
    if (restore){
      let id;
      try {id=sessionStorage.getItem(sessionKey());}catch{}
      if (id && list.some(s=>s.shipId===id)) await open(id,valid,true);
    }
  }
  async function open(id,valid,restore=false){
    if (!id || !ships.some(s=>s.shipId===id && allowed(s))) return;
    if (queue?.pending && !queue.failed) await queue.flush();
    if (!valid()) return;
    if (queue?.failed && !root.confirm('Discard unsaved ship changes and load the server copy?')) return;
    const data=await repo.read(id);
    if (!valid()) return;
    const stock=await repo.stock(id,ships.map(s=>s.shipId));
    if(!valid())return;
    const recoveryKey='gcc.ship.recovery:'+key+':'+id;
    if (restore){
      let pending;
      try{pending=JSON.parse(sessionStorage.getItem(recoveryKey));}catch{}
      if (pending?.asset?.id===id && pending.revision===data.revision &&
          root.confirm('Restore unsaved changes for '+data.asset.name+' and retry saving?')){
        bind(pending,stock); save(); return;
      }
    }
    storage(recoveryKey,null);
    if(admin&&!data.economy){
      const old=root.GCCShipEconomy.legacy(data.asset,':'+key);
      if(old){
        const description=old.treasuryGp+' gp, '+old.transactions.length+' entries, '+(old.manifest?.cargo.length||0)+' cargo lots';
        if(!root.confirm('Import V7 accounts for '+data.asset.name+' from this browser? '+description+'. Cancel to leave this ship closed.')){
          status('V7 import cancelled. No accounts changed.');
          return;
        }
        data.economy=old;
        data.revision=await repo.write(data);
        if(!valid())return;
      }
    }
    bind(data,stock);
    return true;
  }
  function mount(){
    if (!el('vs-ship')) return;
    el('vs-import').onchange=controls;
    el('vs-ship').onchange=controls;
    document.addEventListener('gcc:voyage:changed',controls);
    el('vs-refresh').onclick=()=>action(refresh);
    el('vs-open').onclick=()=>action(valid=>open(el('vs-ship').value,valid));
    el('vs-register').onclick=()=>action(async valid=>{
      if(!admin)return;
      const data=localShip();
      const fresh=!!root.GCCVoyage.state.voyage && !data.voyage;
      const detail=fresh?'Start at '+data.asset.location+' with a sound hull and no itinerary.': 'Include the current ship, route and any voyage log and settlement.';
      if (!root.confirm('Register '+data.asset.name+' in campaign '+campaign()+'? '+detail+' Your local accounts and cargo stay separate. The campaign treasury starts at 0 gp.')) return;
      data.revision=await repo.write(data);
      if (!valid()) return;
      ships.push({shipId:data.asset.id,name:data.asset.name,revision:1});
      const stock=await repo.stock(data.asset.id,ships.map(s=>s.shipId));
      if(valid())bind(data,stock);
    });
    el('vs-local').onclick=()=>action(async valid=>{
      if ((!queue || await queue.flush() || root.confirm('Leave this unsaved ship and return to local mode?')) && valid()) bind(null);
    });
    el('vs-save').onclick=()=>action(async valid=>{
      if (!valid() || queue?.failed) return;
      if(!admin)return;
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
  function launch(id,to,trade=false){
    if (!validId(id)) return;
    if (busy || root.GCCVoyage.advancing){status('Please wait for the current action to finish.');return;}
    requested={id,to,trade};
    const mounted=attached;
    root.GCCVoyage.enter();
    if (mounted) action(valid=>refresh(valid));
  }
  function syncSheet(data){
    if(active?.asset.id===data.asset.id && !busy && !queue?.pending && !root.GCCVoyage.state.active && identity()===key)
      bind(clone(data),otherStock);
  }
  root.GCCFleet={operates,economyChanged,otherPurchases:k=>otherStock.unpublished?Number.MAX_SAFE_INTEGER:otherStock[k]||0,syncSheet,launch,card,candidates,ownersFor,identity,message,captureSetup:()=>{ if(active && admin) active.setup=inputs(); },repository,writer,html,mount,save,scope,
    recordHealth,deckProfile,
    deckPC:id=>admin?deckProfile(active,roster.find(row=>row.charId===id)||{charId:id}):null,
    ownerName:id=>roster.find(pc=>pc.charId===id)?.name||id,
    get canManage(){return admin;},
    get canTestEncounters(){return !!(admin && active && key===identity());},
    get active(){return active;},
    blocked:()=>busy || !!(active && (queue?.failed || identity()!==key)),
    flush:()=>queue?.flush()||Promise.resolve(true)};
})(globalThis);
