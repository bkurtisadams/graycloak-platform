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
    try{localStorage.setItem(key,small)}catch(e){console.warn('Party summary',e)}
    try{
      if(await record(key,raw)!==raw)throw Error('Journey archive mismatch');
    }catch(e){
      if(localStorage.getItem(key)===small)localStorage.setItem(key,raw);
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
          localStorage.setItem(key,small);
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
