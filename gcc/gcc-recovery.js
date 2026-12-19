// Browser recovery bundle. The older GCCBackup download remains independent.
window.GCCRecovery=(()=>{
  'use strict';
  const registryKey='graycloak-traveller-document-registry-v1';
  const marker='{"schemaVersion":2,"storage":"indexedDB"}';
  // Published site has GCC at the root. Local development serves /gcc/
  // and /traveller/ as siblings.
  const registry=()=>import('../traveller/src/registry-storage.js?v=193200');
  const migrated=()=>localStorage.getItem(registryKey)===marker;
  async function logicalLocal(uid,shared,traveller){
    const rows=local(uid,shared,traveller);
    if(traveller&&migrated()){
      const row=rows.find(([k])=>k===registryKey);
      row[1]=await (await registry()).snapshot();
    }
    return rows;
  }
  const current=()=>localStorage.getItem('gcc-sync-last-uid');
  const first=localStorage.getItem('gcc-storage-first-owner'),pinned=current();
  const databaseName=name=>first&&pinned&&first!==pinned?name+'::'+encodeURIComponent(pinned):name;
  const stores={
    overflow:['gcc-osric-travel-overflow','overflow'],
    travel:['gcc-travel','archive'],
    knowledge:['gcc-character-maps','books'],
    subhex:['gcc-subhex','overrides',true],
    geography:['gcc-geography','map',true],
    images:['gcc-images','images',true]
  };
  const bytes=x=>new Blob([JSON.stringify(x)]).size;
  const size=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';
  const fail=msg=>{throw Error(msg)};
  function owner(){
    const uid=typeof GCCAuth!=='undefined'?GCCAuth.getUser()?.uid||null:null;
    if(current()!==uid||pinned&&pinned!==uid)fail('Wait for sign-in or reload under the original account.');
    return uid;
  }
  function allowed(k,uid,shared,traveller=false){
    if(typeof k!=='string')return false;
    if(GCCSync.privateKey(k))return true;
    if(/^gcc-(directory|creatures):/.test(k)){
      try{return JSON.parse(k.slice(k.indexOf(':')+1).replace(/:ack$/,''))[0]===uid}catch{return false}
    }
    if(k==='graycloak-traveller-document-registry-v1')return traveller;
    return shared&&/^(gcc-(subhex-|geography-|paths-|region-|edge-flags$|landmark-overrides-v1$|terrain-overrides-v1$|fog-(greyhawk$|preview$))|mp-campaign(s|-sel)$|gw-character-starter-draft$)/.test(k);
  }
  function include(group,k,uid){
    if(typeof k!=='string')return false;
    if(group==='travel'&&k.startsWith('outbox:')){
      try{return JSON.parse(k.slice(7))[0]===uid}catch{return false}
    }
    return true;
  }
  async function access(group,changes){
    const [name,store,shared]=stores[group];
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open(shared?name:databaseName(name));
      req.onupgradeneeded=()=>req.result.createObjectStore(store,group==='images'?{keyPath:'key'}:undefined);
      req.onsuccess=()=>resolve(req.result);
      req.onerror=req.onblocked=()=>reject(Error('Cannot open '+group));
    });
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(store,changes?'readwrite':'readonly'),s=tx.objectStore(store),rows=[];
        tx.oncomplete=()=>resolve(rows);
        tx.onabort=()=>reject(tx.error||Error('Cannot save '+group));
        if(changes){
          try{
            for(const [k,v,remove] of changes){
              if(remove)s.delete(k);
              else if(s.keyPath)s.put(v);
              else s.put(v,k);
            }
          }catch(e){tx.abort();reject(e)}
        }else{
          // Avoid one event-loop turn per terrain cell on large maps.
          const keys=s.getAllKeys(),values=s.getAll();
          values.onsuccess=()=>values.result.forEach((v,i)=>rows.push([keys.result[i],v]));
        }
      });
    }finally{db.close()}
  }
  const local=(uid,shared,traveller)=>Object.keys(localStorage).sort().filter(k=>allowed(k,uid,shared,traveller)).map(k=>[k,localStorage.getItem(k)]);
  const groups=shared=>Object.keys(stores).filter(g=>shared||!stores[g][2]);
  async function scan(shared=false,traveller=false){
    const uid=owner();
    await window.GHSave?.ready;
    await window.GHSave?.flush();
    if(shared){
      await window.GCCSubhexStore?.flush();
      await window.GCCGeography?.flush();
    }
    const data={local:await logicalLocal(uid,shared,traveller)};
    for(const g of groups(shared)){
      data[g]=(await access(g)).filter(([k])=>include(g,k,uid));
    }
    if(owner()!==uid||JSON.stringify(data.local)!==JSON.stringify(await logicalLocal(uid,shared,traveller)))fail('Data changed. Pause play and try again.');
    return data;
  }
  async function digest(data){
    const raw=new TextEncoder().encode(JSON.stringify(data));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),v=>v.toString(16).padStart(2,'0')).join('');
  }
  async function pack(shared=false,traveller=false){
    if(window.GHSave?.warning()||window.GHSave?.conflict())fail('Resolve the local travel warning before exporting.');
    const uid=owner(),data=await scan(shared,traveller);
    const body={format:'graycloak-recovery',version:2,uid,shared,traveller,created:new Date().toISOString(),data};
    return {...body,checksum:await digest(body)};
  }
  async function verify(bundle){
    const {checksum,...body}=bundle;
    if(body.format!=='graycloak-recovery'||body.version!==2||typeof body.shared!=='boolean'||typeof body.traveller!=='boolean')fail('Choose a Slice 18B recovery file.');
    if(body.uid!==owner())fail('This backup belongs to another account.');
    if(await digest(body)!==checksum)fail('Backup checksum failed.');
    const names=['local',...groups(body.shared)];
    if(Object.keys(body.data).length!==names.length)fail('Unexpected backup sections.');
    for(const g of names){
      const rows=body.data[g],seen=new Set();
      if(!Array.isArray(rows))fail('Missing section '+g);
      for(const row of rows){
        if(!Array.isArray(row)||row.length!==2)fail('Invalid entry');
        const [k,v]=row;
        if(seen.has(k)||!include(g,k,body.uid))fail('Duplicate or foreign entry');
        seen.add(k);
        if(g==='local'&&(!allowed(k,body.uid,body.shared,body.traveller)||typeof v!=='string'))fail('Unexpected browser key');
        if(g==='images'&&v?.key!==k)fail('Incorrect image key');
      }
    }
    return body;
  }
  // Only touch keys in the file. Keep a durable inverse until read-back passes.
  function inverse(data,before){
    return Object.fromEntries(Object.entries(data).map(([g,rows])=>{
      const old=new Map(before[g]);
      return [g,rows.map(([k,v])=>k===registryKey
        ?[k,old.get(k)??null,!old.has(k),v]:[k,old.get(k)??null,!old.has(k)])];
    }));
  }
  async function apply(data,uid,original){
    // Restore Traveller last, after every other store passes verification.
    const entry=data.local.find(([k])=>k===registryKey);
    const logical=entry&&(migrated()||/^\s*\{/.test(entry[1]||''));
    const registryRows=logical?data.local.filter(([k])=>k!==registryKey):data.local;
    data={...data,local:registryRows};
    for(const [g,rows] of Object.entries(data)){
      if(owner()!==uid)fail('Account changed');
      if(g==='local'){
        // Release space before growing any values, including during rollback.
        const delta=([k,v,remove])=>(remove?0:k.length+v.length)-(localStorage.getItem(k)===null?0:k.length+localStorage.getItem(k).length);
        for(const [k,v,remove] of [...rows].sort((a,b)=>delta(a)-delta(b))){
          if(remove)localStorage.removeItem(k);
          else if(localStorage.getItem(k)!==v)localStorage.setItem(k,v);
        }
      }else if(rows.length)await access(g,rows);
    }
    for(const [g,rows] of Object.entries(data)){
      const saved=new Map(g==='local'?local(uid,true,true):await access(g));
      for(const [k,v,remove] of rows){
        if(remove?saved.has(k):!saved.has(k)||JSON.stringify(saved.get(k))!==JSON.stringify(v))fail('Verification failed for '+g);
      }
    }
    if(logical){
      if(owner()!==uid)fail('Account changed');
      const store=await registry(),raw=entry[2]?null:entry[1];
      const currentRaw=await store.snapshot();
      if(raw!==currentRaw){
        // Undo only the version this restore attempted to write.
        if(!original&&entry.length===4&&currentRaw!==entry[3])return;
        const prior=original?.local.find(([k])=>k===registryKey);
        if(prior&&prior[1]!==currentRaw)fail('Traveller changed. Close other tabs and retry.');
        await store.replace(raw,currentRaw);
      }
    }
  }
  async function journal(uid,value){
    const db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('gcc-recovery-undo',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('undo');
      r.onsuccess=()=>resolve(r.result);
      r.onerror=r.onblocked=()=>reject(Error('Could not open undo storage'));
    });
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction('undo','readwrite'),s=tx.objectStore('undo'),k=JSON.stringify(uid);
        if(value===null)s.delete(k);else if(value)s.put(value,k);
        const r=s.get(k);
        tx.oncomplete=()=>resolve(r.result);
        tx.onabort=()=>reject(tx.error||Error('No space for rollback'));
      });
    }finally{db.close()}
  }
  async function rollback(uid){
    const undo=await journal(uid);
    if(!undo)fail('No interrupted restore.');
    await apply(undo,uid);
    await journal(uid,null);
  }
  async function restore(bundle){
    const {uid,data,shared,traveller}=await verify(bundle);
    if(await journal(uid))fail('Undo the interrupted restore first.');
    const undo=inverse(data,await scan(shared,traveller));
    if(JSON.stringify(await journal(uid,undo))!==JSON.stringify(undo))fail('Cannot verify rollback copy.');
    try{await apply(data,uid,undo)}
    catch(e){await rollback(uid);throw e}
    await journal(uid,null);
  }
  function locked(fn){
    return navigator.locks?.request?navigator.locks.request('gcc-account-change',fn):fn();
  }
  function stopped(){
    if(typeof state!=='undefined'&&state?.journey?.status==='active')fail('Pause the journey first.');
    if(typeof CB!=='undefined'&&CB?.phase)fail('Finish combat first.');
  }
  function open(){
    const d=document.createElement('dialog');
    d.id='gcc-recovery';
    d.innerHTML=`<style>
    #gcc-recovery{color:#f2e6cf;background:#251d15;border:1px solid #98713b;border-radius:9px;width:min(420px,88vw);padding:18px;font:14px/1.5 system-ui;max-height:82vh;overflow:auto}
    #gcc-recovery::backdrop{background:#0007}
    #gcc-recovery header,#gcc-recovery .line{display:flex;align-items:center;justify-content:space-between;gap:10px}
    #gcc-recovery header{font:bold 21px Georgia;color:#ebc371}
    #gcc-recovery .line{border-bottom:1px solid #ffffff18;padding:5px 0}
    #gcc-recovery p{font-size:13px;color:#d1c3ae;margin:10px 0}
    #gcc-recovery button{cursor:pointer;border:1px solid #906b39;border-radius:5px;padding:7px 10px;background:#36291a;color:inherit;font:inherit}
    #gcc-recovery button.primary{color:#231807;background:#e4b75b;font-weight:bold}
    #gcc-recovery output{display:block;color:#ffda8b;overflow-wrap:anywhere;margin-top:9px}
    #gcc-recovery footer{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
    </style><header>Storage &amp; Sync<button aria-label="Close">×</button></header>
    <p class="who"></p><div class="rows"></div>
    <p>Recovery covers this profile’s local records. Cloud-only documents, other logins and unsaved edits are excluded.</p>
    <label><input type="checkbox"> Include shared maps and images</label><br>
    <label><input type="checkbox" id="include-traveller"> Include shared Traveller registry</label>
    <p>Pause play and close other game tabs before restoring. Use only your own trusted files. Restored records may sync on reload.</p>
    <footer><button class="primary">Export backup</button><button>Inspect file</button><button>Refresh</button></footer>
    <button hidden data-migrate style="margin-top:10px">Move Traveller to IndexedDB</button>
    <button hidden data-original style="margin-top:10px">Download original Traveller JSON</button>
    <input hidden type="file" accept=".json"><output role="status"></output>`;
    document.body.append(d);
    const $=sel=>d.querySelector(sel),out=$('output'),box=$('input'),trav=$('#include-traveller'),file=$('[type=file]');
    const [close,download,inspect,refresh]=d.querySelectorAll('button');
    close.onclick=()=>d.close();
    d.onclose=()=>d.remove();
    function line(label,value){
      const r=document.createElement('div'),v=document.createElement('strong');
      r.className='line';v.textContent=value;r.append(label,v);$('.rows').append(r);
    }
    let busy=false;
    async function run(fn){
      if(busy)return;
      busy=true;out.textContent='Checking…';
      try{await fn()}catch(e){out.textContent=e.message}
      finally{busy=false}
    }
    function update(){return run(async()=>{
      const uid=owner(),data=await scan(box.checked,trav.checked);
      $('.rows').replaceChildren();
      $('.who').textContent=uid?'Signed in · '+GCCAuth.getUser().email:'Guest · local only';
      const issues=Object.entries(GCCSync.issues());
      line('Account sync',!uid?'Local only':issues.length?issues.length+' issues':GCCSync.isActive()?'Connected':'Waiting');
      for(const [k,v] of issues)line(k,v);
      line('Travel',window.GHTravelBackup?.status()||'See world map');
      const saved=Math.max(0,...data.travel.filter(([k])=>k.startsWith('outbox:')).map(([,v])=>Number(v.at)||0));
      if(saved)line('Latest travel backup',new Date(saved).toLocaleString());
      line('Queued journeys',data.travel.filter(([k,v])=>k.startsWith('outbox:')&&v.pending).length);
      line('Queued map edits',data.knowledge.reduce((n,[,v])=>n+(v.queue?.length||0),0));
      line('Browser storage','Approx. JSON size');
      const totals={};
      for(const k of Object.keys(localStorage)){
        const name=k.includes('traveller')?'Traveller':/^gw-|gamma-world|^graycloak\.gw\./.test(k)?'Gamma World':allowed(k,uid,false)?'Account & OSRIC':'Other / shared';
        totals[name]=(totals[name]||0)+bytes([k,localStorage.getItem(k)]);
      }
      for(const [k,v] of Object.entries(totals))line(k,size(v));
      line('Included IndexedDB',size(bytes({...data,local:[]})));
      const registryRaw=localStorage.getItem(registryKey);
      $('[data-migrate]').hidden=!registryRaw||migrated();
      $('[data-original]').hidden=!migrated();
      if(registryRaw)line('Traveller registry',migrated()?'IndexedDB':'Web Storage');
      line('Recovery file estimate',size(bytes(data)));
      out.textContent=summary(data);
      if(await journal(uid)){
        out.textContent='Interrupted restore. ';
        const undo=document.createElement('button');undo.textContent='Undo restore';out.append(undo);
        undo.onclick=()=>run(async()=>{stopped();await locked(()=>rollback(uid));location.reload()});
      }
    })}
    function summary(data){return Object.entries(data).map(([g,rows])=>g+' '+rows.length).join(' · ')}
    function downloadRaw(raw,name){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
      a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }
    $('[data-original]').onclick=()=>run(async()=>{
      const raw=await (await registry()).original();
      if(!raw)fail('No pre-migration registry on this device.');
      downloadRaw(raw,'Traveller-before-migration.json');
      out.textContent='Original registry downloaded. Use Export backup for current records.';
    });
    const move=$('[data-migrate]');
    move.onclick=()=>run(async()=>{
      stopped();
      if(!confirm('Close other Traveller tabs first. Copy all Traveller documents to IndexedDB, verify them and replace the large browser entry with a small pointer?')){
        out.textContent='Cancelled';return;
      }
      const store=await registry();
      let state;
      try{({state}=await store.migrate())}
      catch(e){
        if(e.code!=='older-client')throw e;
        const old=localStorage.getItem(registryKey);
        if(!confirm('An older tab recreated the registry. Download its copy and keep using the existing IndexedDB records? Cancel leaves both untouched.'))throw e;
        if(old!==localStorage.getItem(registryKey))throw e;
        downloadRaw(old,'Traveller-older-tab.json');
        await store.keepMigrated();
        move.hidden=true;
        out.textContent='Older copy archived. Reload all Traveller tabs.';
        return;
      }
      move.hidden=true;$('[data-original]').hidden=false;
      out.textContent='Verified '+Object.keys(state.documents).length+' Traveller documents. Refresh to see the new size.';
    });
    refresh.onclick=box.onchange=trav.onchange=update;
    download.onclick=()=>run(async()=>{
      stopped();
      const b=await locked(()=>pack(box.checked,trav.checked));
      const raw=JSON.stringify(b);await verify(JSON.parse(raw));
      const a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([raw],{type:'application/json'}));
      a.download='Graycloak-recovery-'+b.created.replace(/[:.]/g,'-')+'.json';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
      out.textContent='Verified export · '+summary(b.data);
    });
    inspect.onclick=()=>{file.value='';file.click()};
    file.onchange=()=>run(async()=>{
      const b=JSON.parse(await file.files[0].text());await verify(b);
      out.textContent='Verified '+b.created+' · '+summary(b.data)+(b.shared?' · Shared maps and images. ':' ')+(b.traveller?' · Traveller registry. ':' ');
      const btn=document.createElement('button');btn.textContent='Restore…';out.append(btn);
      btn.onclick=()=>run(async()=>{
        stopped();
        if(!confirm('Replace matching local records'+(b.shared?' including shared maps and images':'')+(b.traveller?' including Traveller data':'')+' and reload? Unrelated keys will remain.')){out.textContent='Cancelled';return}
        await locked(()=>restore(b));location.reload();
      });
    });
    d.showModal();update();
  }
  return {databaseName,open,pack,verify,restore};
})();
