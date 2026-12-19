// Synchronous travel callers need read-after-write even while leaving for a fight.
// Retain the normal keys, using a tab journal and IndexedDB when Web Storage fills.
window.GHSave=(()=>{
  const prefix='osric-overflow:',pending=new Map();
  let db,warning='',chain=Promise.resolve();
  const supported=k=>/^(gh-(journey-active|journey-last|checks|flying-time|field-book|weather-observed|party-sub|party-site|enc-periods|goal)(:|$)|gcc-(road-encounter|road-result|clock)(:|-|$)|gcc-loc-)/.test(k);
  function note(s){warning=s;console.warn(s);if(typeof showToast==='function')showToast(s)}
  function transaction(fn,mode='readwrite'){
    return new Promise((ok,fail)=>{
      const tx=db.transaction('overflow',mode),store=tx.objectStore('overflow'),r=fn(store);
      tx.oncomplete=()=>ok(r?.result);
      tx.onabort=()=>fail(tx.error||Error('Travel storage unavailable'));
    });
  }
  function cached(k){
    if(pending.has(k))return pending.get(k);
    try{return JSON.parse(sessionStorage.getItem(prefix+k))}catch{return null}
  }
  function getItem(k){
    if(!supported(k))return localStorage.getItem(k);
    const current=localStorage.getItem(k),row=cached(k);
    return row&&row.base===current?row.value:current;
  }
  function enqueue(k,row){
    try{sessionStorage.setItem(prefix+k,JSON.stringify(row))}catch(e){if(!db)throw e}
    pending.set(k,row);
    chain=chain.then(async()=>{
      await ready;
      if(!db)throw Error('IndexedDB unavailable');
      if(pending.get(k)!==row)return;
      await transaction(store=>row.value===null?store.delete(k):store.put(row,k));
      if(pending.get(k)!==row)return;
      if(row.value===null){pending.delete(k);sessionStorage.removeItem(prefix+k)}
    }).catch(()=>note('Travel save is temporary. Keep this tab open until backed up.'));
  }
  function setItem(k,value){
    const raw=String(value);
    if(!supported(k))return localStorage.setItem(k,raw);
    const base=localStorage.getItem(k);
    try{localStorage.setItem(k,raw)}
    catch(e){
      if(e.name!=='QuotaExceededError')throw e;
      // Do not silently mask a policy blocking one key on a healthy origin.
      const probe='gh-space-'+Math.random();
      try{localStorage.setItem(probe,' '.repeat(Math.max(8192,raw.length)));localStorage.removeItem(probe)}
      catch(full){
        if(full.name!=='QuotaExceededError')throw full;
        enqueue(k,{base,value:raw});return;
      }
      throw e;
    }
    if(cached(k))enqueue(k,{base:null,value:null});
  }
  function removeItem(k){
    localStorage.removeItem(k);
    if(supported(k)&&cached(k))enqueue(k,{base:null,value:null});
  }
  const ready=new Promise(resolve=>{
    try{
      const req=indexedDB.open('gcc-osric-travel-overflow',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('overflow');
      req.onerror=req.onblocked=()=>resolve(false);
      req.onsuccess=async()=>{
        db=req.result;
        try{
          const rows=await transaction(store=>{
            const result={result:[]},cursor=store.openCursor();
            cursor.onsuccess=()=>{const c=cursor.result;if(c){result.result.push([c.key,c.value]);c.continue()}};
            return result;
          },'readonly');
          for(const [k,row] of rows){
            if(supported(k)&&!cached(k)&&localStorage.getItem(k)===row.base)pending.set(k,row);
          }
          // Replay a tab journal left by navigation before the IDB commit.
          for(const name of Object.keys(sessionStorage)){
            if(!name.startsWith(prefix))continue;
            const k=name.slice(prefix.length),row=cached(k);
            if(supported(k)&&!pending.has(k)&&row&&localStorage.getItem(k)===row.base)enqueue(k,row);
          }
          resolve(true);
        }catch{resolve(false)}
      };
    }catch{resolve(false)}
  });
  return {getItem,setItem,removeItem,ready,flush:()=>chain,warning:()=>warning,overflow:()=>pending.size>0};
})();
