// Keep the active journey and party reconciliation synchronous. The complete
// previous journey is an archive and can live outside the Web Storage quota.
window.GHTravelStorage=(()=>{
  let opening,cleaning;
  function db(){
    return opening ||= new Promise((resolve,reject)=>{
      const r=indexedDB.open(globalThis.GCCRecovery?.databaseName('gcc-travel')||'gcc-travel',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('archive');
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    });
  }
  async function record(key,value){
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('archive',value===undefined?'readonly':'readwrite');
      const store=tx.objectStore('archive');
      if(value!==undefined)store.put(value,key);
      const r=store.get(key);
      tx.oncomplete=()=>resolve(r.result);
      tx.onabort=()=>reject(tx.error||Error('Archive unavailable'));
    });
  }
  function summary(j){
    return JSON.stringify({summary:GHMapHost.journey(j)});
  }
  async function archive(key,j){
    const raw=JSON.stringify(j),small=summary(j);
    try{(globalThis.GHSave||localStorage).setItem(key,small)}catch(e){console.warn('Party summary',e)}
    try{
      if(await record(key,raw)!==raw)throw Error('Journey archive mismatch');
    }catch(e){
      if((globalThis.GHSave||localStorage).getItem(key)===small)(globalThis.GHSave||localStorage).setItem(key,raw);
      else throw e;
    }
  }
  function room(size=131072){
    const key='gh-travel-probe-'+Math.random();
    try{localStorage.setItem(key,' '.repeat(size));localStorage.removeItem(key);return true}
    catch(e){if(e.name!=='QuotaExceededError')throw e;return false}
  }
  async function trimTerrain(){
    const key='gcc-subhex-overrides',raw=localStorage.getItem(key);
    if(!raw||!window.GCCSubhexStore)return;
    const cache=JSON.parse(raw);
    await GCCSubhexStore.flush();
    const saved=await GCCSubhexStore.loadAll();
    for(const [id,value] of Object.entries(cache)){
      if(JSON.stringify(saved[id])===JSON.stringify(value))delete cache[id];
    }
    if(localStorage.getItem(key)===raw){
      if(Object.keys(cache).length)localStorage.setItem(key,JSON.stringify(cache));
      else localStorage.removeItem(key);
    }
  }
  async function reclaim(){
    // Only replace completed logs after commit. Never touch an active journey,
    // character, unpublished map edit, or the geography rollback snapshot.
    for(const key of Object.keys(localStorage)){
      if(!/^gh-journey-last(:|$)/.test(key))continue;
      try{
        const raw=localStorage.getItem(key),j=JSON.parse(raw);
        if(!j?.destination||!['arrived','aborted'].includes(j.status))continue;
        const small=summary(j);
        if(small.length<raw.length && await record(key,raw)===raw && localStorage.getItem(key)===raw)
          (globalThis.GHSave||localStorage).setItem(key,small);
      }catch(e){console.warn('Keeping local journey',e)}
    }
    if(!room()){
      try{await trimTerrain()}catch(e){console.warn('Keeping local terrain cache',e)}
    }
    if(!room()){
      const key='gcc-subhex-paths-pre-v3-backup',raw=localStorage.getItem(key);
      if(raw && await record(key,raw)===raw && localStorage.getItem(key)===raw)localStorage.removeItem(key);
    }
    return room(8192);
  }
  function prepare(){
    if(!cleaning)cleaning=reclaim().catch(e=>{console.warn('Travel storage',e);return false}).finally(()=>cleaning=null);
    return cleaning;
  }
  function message(){
    // Show only the key and approximate size, never the contents of a save.
    try{
      let largest='',length=0;
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i),size=localStorage[key]?.length||0;
        if(size>length){largest=key;length=size}
      }
      return 'Browser storage full. Largest entry '+largest+' ('+Math.ceil(length/1024)+'K chars).';
    }catch{return 'Browser storage full. Keep this tab open.'}
  }
  async function update(key,fn){
    const database=await db();
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('archive','readwrite'),store=tx.objectStore('archive');
      const req=store.get(key);
      let row;
      req.onsuccess=()=>{
        try{row=fn(req.result);store.put(row,key)}
        catch(e){reject(e);tx.abort()}
      };
      tx.oncomplete=()=>resolve(row);
      tx.onabort=()=>reject(tx.error||Error('Storage unavailable'));
    });
  }
  return {update,prepare,archive,message,read:key=>record(key)};
})();

// Backup of the current solo checkpoint, private to this login/campaign/PC.
// Restore is deliberate so a delayed server snapshot never moves a live party.
window.GHTravelBackup=(()=>{
  let status='No upload this session';
  const user=()=>typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid;
  function scope(){
    const pc=ADNDWhere.pc,uid=user(),campaign=ADNDWhere.camp()||null;
    if(!pc||!uid||window.GHPartyHUD?.cardInfo()||document.body.classList.contains('phud'))return null;
    return JSON.stringify([uid,campaign,pc]);
  }
  function keys(){
    const pc=ADNDWhere.pc;
    return [ADNDWhere.key(ADNDWhere.camp(),pc),ADNDWhere.clockKey(pc),
      ...['gh-journey-active','gh-journey-last','gh-flying-time','gh-checks','gh-enc-periods',
        'gh-party-sub','gh-goal','gh-field-book','gcc-road-encounter','gcc-road-result','gh-effects'].map(k=>ADNDWhere.scoped(k,pc))];
  }
  async function ref(id){
    if(!id||!await ADNDParty.ready()||scope()!==id)throw Error('Sign in and select a solo traveller.');
    return firebase.firestore().collection('users').doc(user()).collection('data').doc('osric-travel')
      .collection('checkpoints').doc(encodeURIComponent(id));
  }
  // Keep one latest checkpoint per account/campaign/actor. The head survives
  // acknowledgement, so a delayed tab cannot recreate an older queue entry.
  const sessions=new Map();
  const nonce=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  function display(text){
    status=text;
    const el=document.getElementById('travel-sync');
    if(el){el.textContent=text;el.title=text;el.classList.toggle("sync-alert",/failed|denied|review|keep tab open/i.test(text))}
  }
  function problem(e){
    console.warn('[Travel checkpoint]',e.code||e.name,e.message);
    display('Backup failed · '+(e.code||e.message));
  }
  async function change(s,fn){
    const next=fn=>row=>{
      row ||= {head:null,ack:null};
      if(s.head!==undefined&&row.head!==s.head)throw Error('Checkpoint changed in another tab. Reload.');
      return fn(row);
    };
    let row;
    try{row=await GHTravelStorage.update('outbox:'+s.id,next(fn))}
    catch(e){
      if(e.message.includes('another tab')){s.conflict=true;throw e}
      // A full or disabled IDB must not block an online Firestore transaction.
      s.volatile=true;
      row=next(fn)(s.row);
    }
    s.row=row;s.head=row.head;
    return row;
  }
  function serial(s,fn){
    return s.chain=s.chain.then(fn).catch(problem);
  }
  function schedule(s,ms){
    if(s.timer&&ms)return;
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>{s.timer=null;upload(s)},ms);
  }
  function start(){
    const id=scope();
    if(!id)return;
    if(sessions.has(id))return sessions.get(id);
    const s={id,chain:Promise.resolve(),delay:3000};
    sessions.set(id,s);
    serial(s,async()=>{
      const row=await change(s,r=>r);
      if(row.pending){display('Retrying backup…');schedule(s,0)}
      else if(row.at)display('Last backup '+new Date(row.at).toLocaleString('en-US'));
    });
    return s;
  }
  function save(now=false){
    try{
      const s=start();
      if(!s||s.conflict||GHSave.conflict())return;
      const values=keys().map(k=>GHSave.getItem(k));
      if(!values[0])return display('No travel position to back up');
      const payload=JSON.stringify(values);
      const data={id:s.id,version:1,payload,at:Date.now(),revision:nonce()};
      s.latest=data.revision;
      serial(s,async()=>{
        await GHSave.flush();
        if(GHSave.conflict()||s.conflict||scope()!==s.id)return;
        await change(s,r=>({...r,head:data.revision,pending:data}));
        display(s.volatile?'Backup pending · keep tab open':'Backup pending');
        if(!s.remote&&!s.denied)schedule(s,now||s.volatile||GHSave.warning()?0:2500);
        else display(s.remote?"Review cloud journey in Settings":"Cloud access denied · retry in Settings");
      });
    }catch(e){problem(e)}
  }
  async function upload(s){
    if(!s||s.busy||s.conflict||scope()!==s.id||GHSave.conflict())return;
    s.busy=true;
    let data,parents;
    try{
      await serial(s,async()=>{
        const r=await change(s,r=>r.pending?{...r,previous:r.attempt||r.previous||null,attempt:r.pending.revision}:r);
        data=r.pending;
        parents=[r.ack,r.previous,r.attempt].filter(Boolean);
      });
      if(!data||s.conflict)return;
      if(new Blob([data.payload]).size>950000)throw Error('Checkpoint too large for cloud backup.');
      const dest=await ref(s.id);
      display('Syncing travel…');
      await firebase.firestore().runTransaction(async tx=>{
        const old=(await tx.get(dest)).data();
        if(scope()!==s.id||GHSave.conflict()||s.conflict)throw Error('Travel session changed');
        if(old?.revision===data.revision)return;
        if(old&&!(!old.revision&&s.row.legacy&&s.row.legacy===old.at)&&!(old.revision&&parents.includes(old.revision))&&old.payload!==data.payload){
          s.remote=true;
          throw Error('Different cloud journey. Review in Settings.');
        }
        tx.set(dest,data);
      });
      await serial(s,async()=>{
        const row=await change(s,r=>({...r,ack:data.revision,at:data.at,attempt:null,previous:null,
          pending:r.head===data.revision?null:r.pending}));
        s.delay=3000;s.remote=false;
        if(row.pending)schedule(s,2500);
        else display('Cloud saved '+new Date(data.at).toLocaleTimeString('en-US'));
      });
    }catch(e){
      problem(e);
      if(['permission-denied','unauthenticated'].includes(e.code))s.denied=true;
      if(data&&!s.conflict&&!s.remote&&!['permission-denied','unauthenticated','invalid-argument'].includes(e.code)&&!e.message.includes('too large')){
        schedule(s,s.delay);s.delay=Math.min(60000,s.delay*2);
      }
    }finally{s.busy=false}
  }
  window.addEventListener('online',()=>{const s=start();if(s)schedule(s,0)});
  window.addEventListener('gcc-sync-ready',()=>{if(typeof ADNDWhere!=='undefined')start()});
  async function manual(){
    const s=start();
    if(!s)return showToast('Select a signed-in solo traveller.');
    if(s.conflict||GHSave.conflict())return showToast('Reload this tab first.');
    if(s.remote){
      const dest=await ref(s.id),old=(await dest.get({source:'server'})).data();
      if(!old||scope()!==s.id||!confirm('Replace the cloud journey from '+new Date(old.at).toLocaleString()+' with this local journey? Cancel to keep it.'))return;
      await serial(s,()=>change(s,r=>({...r,ack:old.revision||null,legacy:old.revision?null:old.at})));
      s.remote=false;
    }
    s.denied=false;
    save(true);
  }
  // When even IndexedDB failed, wait for the current server receipt before
  // advancing the clock. Never treat a previous checkpoint as this receipt.
  async function safe(){
    await GHSave.flush();
    if(GHSave.conflict())return false;
    const s=sessions.get(scope());
    if(s?.conflict)return false;
    if(!GHSave.warning())return true;
    if(!s?.latest)return false;
    const wanted=s.latest;
    for(let i=0;i<80;i++){
      if(s.conflict||s.denied||s.remote||scope()!==s.id)return false;
      if(s.row?.ack===wanted)return true;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    return false;
  }
  async function restore(){
    try{
      const s=start();if(!s)throw Error("Select a solo traveller.");await s.chain;
      const id=s.id,dest=await ref(id),data=(await dest.get({source:'server'})).data();
      if(!data||data.id!==id||data.version!==1)throw Error('No backup for this traveller.');
      if(scope()!==id||(journeyBusy()&&!(s.remote&&state.journey?.status==='paused'))||s.busy||s.conflict||GHSave.conflict())throw Error('Finish the current journey and sync first.');
      const rows=JSON.parse(data.payload),names=keys();
      // The effects slot is appended. Earlier checkpoints have no such slot.
      const legacy=Array.isArray(rows)&&rows.length===names.length-1;
      if(legacy)names.pop();
      if(!Array.isArray(rows)||rows.length!==names.length||rows.some(x=>x!==null&&typeof x!=='string'))throw Error('Invalid backup.');
      if(!legacy)GHEffects.validate(String(ADNDWhere.pc),rows[rows.length-1]);
      const j=JSON.parse(rows[2]),loc=JSON.parse(rows[0]);
      if(!loc||!(loc.kind==='world'||j&&loc.kind==='scene')||(j&&!['active','paused'].includes(j.status)))throw Error('No outdoor position to restore.');
      if(!confirm('Restore '+(j?.sub?.toName||loc.hex||'travel')+' from '+new Date(data.at).toLocaleString('en-US')+'? This replaces local travel, position, clock and field book for this character.'+(legacy?' This older backup leaves local effects unchanged.':' This also replaces the character’s effects.')))return;
      clearTimeout(s.timer);
      const previous=names.map(k=>GHSave.getItem(k));
      function apply(values){names.forEach((k,i)=>values[i]===null?GHSave.removeItem(k):GHSave.setItem(k,values[i]))}
      try{apply(rows);await GHSave.flush();if(GHSave.warning())throw Error(GHSave.warning())}
      catch(e){apply(previous);throw e}
      await change(s,()=>({head:nonce(),ack:data.revision||null,legacy:data.revision?null:data.at,at:data.at}));
      location.reload();
    }catch(e){showToast(e.message)}
  }
  return {safe,start,manual:()=>manual().catch(problem),save,restore,status:()=>(!scope()?'Local or shared party travel':status)};
})();
