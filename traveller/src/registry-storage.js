// Shared by Traveller and GCC's optional recovery export. Only the small
// version fence and the active campaign choice remain in Web Storage.
export const KEY='graycloak-traveller-document-registry-v1';
export const FENCE='{"schemaVersion":2,"storage":"indexedDB"}';
const DB='graycloak-traveller-registry', CHANNEL=DB+'-updates';
const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const id=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const conflict=()=>Error('Traveller data changed in another tab. Close older tabs and reload. Both copies were retained.');
function parse(raw){
  const state=JSON.parse(raw);
  if(state?.schemaVersion!==1||!record(state.documents))throw Error('Unrecognized Traveller registry. The original was kept.');
  return state;
}
function open(){
  return new Promise((resolve,reject)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>{
      for(const key of ['meta','documents','original'])r.result.createObjectStore(key);
    };
    r.onsuccess=()=>resolve(r.result);
    r.onerror=r.onblocked=()=>reject(r.error||Error('Traveller database is blocked.'));
  });
}
async function run(mode,fn){
  const db=await open();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(['meta','documents','original'],mode);
      const result={};
      tx.oncomplete=()=>resolve(result.value);
      tx.onabort=()=>reject(result.error||tx.error||Error('Traveller storage unavailable.'));
      const head=tx.objectStore('meta').get('current');
      head.onsuccess=()=>{
        try{fn(head.result,tx,result)}
        catch(e){result.error=e;tx.abort()}
      };
    });
  }finally{db.close()}
}
function read(){
  return run('readonly',(head,tx,out)=>{
    if(!head)return;
    const docs=tx.objectStore('documents'),keys=docs.getAllKeys(),values=docs.getAll();
    values.onsuccess=()=>{
      const rows=new Map(keys.result.map((key,i)=>[key,values.result[i]]));
      if(head.order.length!==rows.size||head.order.some(k=>!rows.has(k))){
        out.error=Error('Incomplete Traveller registry. Restore a verified backup.');tx.abort();return;
      }
      const documents=Object.fromEntries(head.order.map(k=>[k,rows.get(k)]));
      out.value={revision:head.revision,state:Object.fromEntries(head.layout.map(k=>[k,k==='documents'?documents:head.meta[k]]))};
    };
  });
}
function write(state,expected,revision,edits,legacy){
  const {documents,...meta}=state;
  return run('readwrite',(head,tx)=>{
    if(head?.revision!==expected||localStorage.getItem(KEY)!==legacy)throw conflict();
    const docs=tx.objectStore('documents');
    if(!edits){
      docs.clear();
      for(const [k,v] of Object.entries(documents))docs.put(v,k);
    }else{
      for(const k of edits)Object.hasOwn(documents,k)?docs.put(documents[k],k):docs.delete(k);
    }
    if(!head&&legacy!==null)tx.objectStore('original').put(legacy,'v1');
    tx.objectStore('meta').put({revision,order:Object.keys(documents),layout:Object.keys(state),meta},'current');
  });
}
function notify(revision){
  if(typeof BroadcastChannel==='undefined')return;
  const c=new BroadcastChannel(CHANNEL);c.postMessage(revision);c.close();
}
function locked(fn){
  return navigator.locks?.request?navigator.locks.request(DB,fn):fn();
}
function same(a,b){
  const {documents:x,...m}=a,{documents:y,...n}=b;
  return JSON.stringify([m,x])===JSON.stringify([n,y]);
}
async function load(){
  const legacy=localStorage.getItem(KEY);
  let saved=await read();
  if(legacy===FENCE){
    if(!saved)throw Error('Traveller records missing from IndexedDB. Restore your recovery file.');
    return saved;
  }
  const state=legacy===null?{schemaVersion:1,documents:{}}:parse(legacy);
  if(saved&&!same(saved.state,state))throw Object.assign(conflict(),{code:'older-client'});
  if(!saved){
    const revision=id();
    await write(state,undefined,revision,null,legacy);
    saved=await read();
    if(saved?.revision!==revision||!same(saved.state,state))throw Error('Traveller migration verification failed. Original retained.');
  }
  if(localStorage.getItem(KEY)!==legacy)throw conflict();
  localStorage.setItem(KEY,FENCE);
  return saved;
}
export function migrate(){return locked(load)}
export function original(){
  return run('readonly',(_,tx,out)=>{
    const req=tx.objectStore('original').get('v1');
    req.onsuccess=()=>{out.value=req.result};
  });
}
// An older client may recreate the large key. Retain both versions until
// the owner explicitly chooses the migrated copy. Never replay the old tab.
export function keepMigrated(){
  return locked(async()=>{
    const raw=localStorage.getItem(KEY),saved=await read();
    if(!raw||raw===FENCE||!saved)throw Error('No competing registry found.');
    const k='legacy:'+id();
    await run('readwrite',(head,tx)=>{
      if(head?.revision!==saved.revision)throw conflict();
      tx.objectStore('original').put(raw,k);
    });
    const retained=await run('readonly',(_,tx,out)=>{
      const req=tx.objectStore('original').get(k);
      req.onsuccess=()=>{out.value=req.result};
    });
    if(retained!==raw||raw!==localStorage.getItem(KEY))throw conflict();
    localStorage.setItem(KEY,FENCE);
    notify(saved.revision);
  });
}
export async function snapshot(){
  const raw=localStorage.getItem(KEY);
  if(raw!==FENCE){
    const current=await read();
    if(current&&(!raw||!same(current.state,parse(raw))))throw conflict();
    return raw;
  }
  const saved=await read();
  if(!saved||localStorage.getItem(KEY)!==FENCE)throw conflict();
  return JSON.stringify(saved.state);
}
export async function replace(raw,expected){
  return locked(async()=>{
    const state=raw===null?null:parse(raw);
    if(await snapshot()!==expected)throw conflict();
    const old=await read(),revision=id();
    if(old&&JSON.stringify(old.state)!==expected)throw conflict();
    const legacy=localStorage.getItem(KEY);
    if(!old&&legacy!==expected)throw conflict();
    if(!state){
      await run('readwrite',(head,tx)=>{
        if(head?.revision!==old?.revision||localStorage.getItem(KEY)!==legacy)throw conflict();
        tx.objectStore('documents').clear();tx.objectStore('meta').delete('current');
      });
      if(localStorage.getItem(KEY)===legacy)localStorage.removeItem(KEY);
      notify(revision);return;
    }
    await write(state,old?.revision,revision,null,legacy);
    const saved=await read();
    if(saved?.revision!==revision||!same(saved.state,state)||localStorage.getItem(KEY)!==legacy)throw conflict();
    localStorage.setItem(KEY,FENCE);
    notify(revision);
  });
}
function banner(message,exportRaw){
  let bar=document.getElementById('registry-warning');
  if(!bar){
    bar=document.createElement('aside');bar.id='registry-warning';bar.setAttribute('role','alert');
    bar.style.cssText='position:fixed;inset:auto 10px 10px;z-index:2147483647;padding:12px;background:#391e10;color:white;font:14px system-ui';
    document.body.append(bar);
  }
  bar.textContent=message+' ';
  if(exportRaw){
    const btn=document.createElement('button');btn.textContent='Download local copy';
    btn.onclick=()=>{
      const link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([exportRaw()],{type:'application/json'}));
      link.download='Traveller-registry.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    };
    bar.append(btn);
  }
}
export async function browserRegistry(){
  // Node tests and non-browser consumers keep the injected memory adapter.
  if(typeof indexedDB==='undefined'&&typeof window==='undefined')return null;
  let loaded;
  try{loaded=await migrate()}
  catch(e){
    const raw=localStorage.getItem(KEY);
    banner('Traveller registry unavailable. '+e.message,raw&&raw!==FENCE?()=>raw:null);
    return null;
  }
  let {state,revision}=loaded,tail=Promise.resolve(),failure,pending=0;
  const listeners=new Set();
  function block(e){
    failure=e;
    banner('Local saves stopped. '+e.message,()=>JSON.stringify(state));
  }
  function check(){
    if(failure)throw failure;
    if(localStorage.getItem(KEY)!==FENCE){block(conflict());throw failure}
  }
  function readRegistry(){
    check();
    const copy={...state,documents:{...state.documents}};
    for(const k of ['shipCombats','shipCombatArchives'])if(state[k])copy[k]={...state[k]};
    return copy;
  }
  function writeRegistry(next){
    check();
    const edits=Object.keys(next.documents).filter(k=>next.documents[k]!==state.documents[k]);
    for(const k of Object.keys(state.documents))if(!Object.hasOwn(next.documents,k))edits.push(k);
    const parent=revision,rev=id();
    revision=rev;state=next;pending++;
    tail=tail.then(async()=>{
      check();
      await write(next,parent,rev,edits,FENCE);
      channel?.postMessage(rev);
    }).catch(e=>{if(!failure)block(e)}).finally(()=>pending--);
  }
  async function changed(){
    if(failure)return;
    if(pending||!listeners.size)return block(conflict());
    try{
      const before=revision,saved=await read();
      if(before!==revision||!saved)throw conflict();
      if(saved.revision===revision)return;
      state=saved.state;revision=saved.revision;
      for(const fn of listeners)fn();
    }catch(e){block(e)}
  }
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(CHANNEL);
  if(channel)channel.onmessage=changed;
  window.addEventListener('storage',e=>{if(e.key===KEY||e.key===null)block(conflict())});
  window.addEventListener('beforeunload',e=>{if(pending||failure){e.preventDefault();e.returnValue=''}});
  return {
    readRegistry,writeRegistry,
    async flush(){await tail;check()},
    subscribe(fn){listeners.add(fn)},
    getItem:k=>localStorage.getItem(k),
    setItem:(k,v)=>{check();if(k===KEY)throw Error('Use writeRegistry');localStorage.setItem(k,v)},
    removeItem:k=>{check();if(k===KEY)throw Error('Use writeRegistry');localStorage.removeItem(k)}
  };
}
