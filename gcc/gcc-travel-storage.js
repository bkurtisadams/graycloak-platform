// Keep the active journey and party reconciliation synchronous. The complete
// previous journey is an archive and can live outside the Web Storage quota.
window.GHTravelStorage=(()=>{
  let opening,cleaning;
  function db(){
    return opening ||= new Promise((resolve,reject)=>{
      const r=indexedDB.open('gcc-travel',1);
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
  return {prepare,archive,message,read:key=>record(key)};
})();

// Backup of the current solo checkpoint, private to this login/campaign/PC.
// Restore is deliberate so a delayed server snapshot never moves a live party.
window.GHTravelBackup=(()=>{
  let timer,waiting,writing=false,status='No upload this session';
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
        'gh-party-sub','gh-goal','gh-field-book','gcc-road-encounter','gcc-road-result'].map(k=>ADNDWhere.scoped(k,pc))];
  }
  async function ref(id){
    if(!id||!await ADNDParty.ready()||scope()!==id)throw Error('Sign in and select a solo traveller.');
    return firebase.firestore().collection('users').doc(user()).collection('data').doc('osric-travel')
      .collection('checkpoints').doc(encodeURIComponent(id));
  }
  async function upload(){
    if(writing)return;
    writing=true;
    try{
      while(waiting){
        const data=waiting;waiting=null;
        try{
          const dest=await ref(data.id);
          if(new Blob([data.payload]).size>950000)throw Error('Checkpoint too large for cloud backup.');
          status='Syncing…';
          await firebase.firestore().runTransaction(async tx=>{
            const old=await tx.get(dest);
            if(scope()!==data.id||old.data()?.at>data.at)throw Error('A newer checkpoint exists. Review before restoring.');
            tx.set(dest,data);
          });
          status='Backed up '+new Date(data.at).toLocaleTimeString('en-US');
        }catch(e){status='Local only · '+e.message}
      }
    }finally{writing=false}
  }
  function save(now=false){
    try{stage(now)}catch(e){status='Local only · '+e.message}
  }
  function stage(now){
    const id=scope();if(!id)return;
    if(!GHSave.getItem(ADNDWhere.key(ADNDWhere.camp(),ADNDWhere.pc)))return;
    const payload=JSON.stringify(keys().map(k=>GHSave.getItem(k)));
    waiting={id,at:Date.now(),version:1,payload};status='Backup scheduled';
    if(now){clearTimeout(timer);timer=null;upload()}
    else if(!timer)timer=setTimeout(()=>{timer=null;upload()},2500);
  }
  async function restore(){
    try{
      const id=scope(),dest=await ref(id),data=(await dest.get({source:'server'})).data();
      if(!data||data.id!==id||data.version!==1)throw Error('No backup for this traveller.');
      if(scope()!==id||journeyBusy()||writing||waiting)throw Error('Finish the current journey and sync first.');
      const rows=JSON.parse(data.payload),names=keys();
      if(!Array.isArray(rows)||rows.length!==names.length||rows.some(x=>x!==null&&typeof x!=='string'))throw Error('Invalid backup.');
      const j=JSON.parse(rows[2]),loc=JSON.parse(rows[0]);
      if(!loc||!(loc.kind==='world'||j&&loc.kind==='scene')||(j&&!['active','paused'].includes(j.status)))throw Error('No outdoor position to restore.');
      if(!confirm('Restore '+(j?.sub?.toName||loc.hex||'travel')+' from '+new Date(data.at).toLocaleString('en-US')+'? This replaces local travel, position, clock and field book for this character.'))return;
      const previous=names.map(k=>GHSave.getItem(k));
      function apply(values){names.forEach((k,i)=>values[i]===null?GHSave.removeItem(k):GHSave.setItem(k,values[i]))}
      try{apply(rows);await GHSave.flush();if(GHSave.warning())throw Error(GHSave.warning())}
      catch(e){apply(previous);throw e}
      location.reload();
    }catch(e){showToast(e.message)}
  }
  return {save,restore,status:()=>GHSave.warning()||(!scope()?'Local or shared party travel':status)};
})();
