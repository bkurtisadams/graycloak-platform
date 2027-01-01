// Synchronous travel callers need read-after-write even while leaving for a fight.
// Retain the normal keys, using a tab journal and IndexedDB when Web Storage fills.
window.GHSave=(()=>{
  const prefix=(globalThis.GCCRecovery?.databaseName('osric-overflow')||'osric-overflow')+':',pending=new Map();
  let db,warning='',chain=Promise.resolve();
  const supported=k=>/^(gh-(journey-active|journey-last|checks|flying-time|effects|field-book|weather-observed|party-sub|party-site|enc-periods|goal)(:|$)|gcc-(combat-v1|road-encounter|road-result|clock)(:|-|$)|gcc-loc-)/.test(k);
  function note(s){warning=s;console.warn(s);if(typeof showToast==='function')showToast(s)}
  function transaction(fn,mode='readwrite'){
    return new Promise((ok,fail)=>{
      const tx=db.transaction('overflow',mode),store=tx.objectStore('overflow'),r=fn(store);
      tx.oncomplete=()=>ok(r?.result);
      tx.onabort=()=>fail(tx.error||Error('Travel storage unavailable'));
    });
  }
  const revisions=new Map(),seen=new Map(),dirty=new Set();
  let conflict=false;
  const token=()=>Date.now()+'-'+Math.random();
  function stale(){
    conflict=true;
    note('Journey changed in another tab. Reload before travelling.');
    window.dispatchEvent(new Event('gh-save-conflict'));
    throw Error(warning);
  }
  function guard(k){
    if(!k.startsWith('gh-journey-active'))return;
    if(conflict||seen.has(k)&&seen.get(k)!==localStorage.getItem(k))stale();
    seen.set(k,localStorage.getItem(k));
  }
  function cached(k){
    if(pending.has(k))return pending.get(k);
    try{return JSON.parse(sessionStorage.getItem(prefix+k))}catch{return null}
  }
  function getItem(k){
    if(!supported(k))return localStorage.getItem(k);
    const current=localStorage.getItem(k),row=cached(k);
    if(k.startsWith("gh-journey-active")&&!seen.has(k))seen.set(k,current);
    return row&&row.base===current?row.value:current;
  }
  function enqueue(k,row){
    row.rev=token();
    row.parent=revisions.get(k)||null;
    try{sessionStorage.setItem(prefix+k,JSON.stringify(row))}catch{}
    pending.set(k,row);
    dirty.add(k);
    chain=chain.then(async()=>{
      await ready;
      if(!db)throw Error('IndexedDB unavailable');
      if(pending.get(k)!==row)return;
      let rejected=false;
      await transaction(store=>{
        const r=store.get(k);
        r.onsuccess=()=>{
          if((r.result?.rev||null)!==(revisions.get(k)||null)){rejected=true;return}
          store.put(row,k); // removal also has a revision
        };
      });
      if(rejected)return stale();
      revisions.set(k,row.rev);
      if(pending.get(k)!==row){
        const next=pending.get(k);
        if(next){
          next.parent=row.rev;
          try{sessionStorage.setItem(prefix+k,JSON.stringify(next))}catch{}
        }
        return;
      }
      dirty.delete(k);
      try{sessionStorage.removeItem(prefix+k)}catch{}
      if(!dirty.size&&!conflict)warning='';
    }).catch(()=>{if(!conflict)note('Local travel save pending. Keep this tab open until backed up.')});
  }
  function setItem(k,value){
    const raw=String(value);
    if(!supported(k))return localStorage.setItem(k,raw);
    guard(k);
    const base=localStorage.getItem(k);
    if(pending.has(k)&&pending.get(k).base===base){
      enqueue(k,{base,value:raw});return;
    }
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
    if(k.startsWith("gh-journey-active"))seen.set(k,raw);
    if(cached(k))enqueue(k,{base:raw,value:raw});
  }
  function removeItem(k){
    guard(k);
    localStorage.removeItem(k);
    if(k.startsWith("gh-journey-active"))seen.set(k,null);
    if(supported(k)&&cached(k))enqueue(k,{base:null,value:null});
  }
  const ready=new Promise(resolve=>{
    try{
      const req=indexedDB.open(globalThis.GCCRecovery?.databaseName('gcc-osric-travel-overflow')||'gcc-osric-travel-overflow',1);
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
            if(!supported(k))continue;
            revisions.set(k,row.rev||null);
            if(!dirty.has(k)&&localStorage.getItem(k)===row.base)pending.set(k,row);
          }
          for(const name of Object.keys(sessionStorage)){
            if(!name.startsWith(prefix))continue;
            const k=name.slice(prefix.length);
            if(!supported(k)||dirty.has(k))continue;
            let row;
            try{row=JSON.parse(sessionStorage.getItem(name))}catch{continue}
            if(row&&localStorage.getItem(k)===row.base&&
                (row.rev?row.parent===(revisions.get(k)||null):!revisions.has(k)))enqueue(k,row);
            else sessionStorage.removeItem(name);
          }
          resolve(true);
        }catch{resolve(false)}
      };
    }catch{resolve(false)}
  });
  return {conflict:()=>conflict,getItem,setItem,removeItem,ready,flush:()=>chain,warning:()=>warning,overflow:()=>pending.size>0};
})();
