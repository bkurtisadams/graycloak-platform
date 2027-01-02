// EF19. One private checkpoint per signed-in owner, campaign and actor.
// The party projection is a separate, read-only channel for other players.
globalThis.GHEffectSync=(()=>{
  'use strict';
  const sessions=new Map(),wanted=new Set(),listeners=new Set();
  const uid=()=>typeof ADNDParty==='undefined'?null:ADNDParty.me();
  const current=s=>sessions.get(s.id)===s&&uid()===s.user&&s.camp===ADNDWhere.camp();
  const message=m=>{
    if(typeof toast==='function')toast(m);
    else if(typeof showToast==='function')showToast(m);
    else console.warn(m);
  };
  const read=s=>GHSave.getItem(s.key);
  function status(id){
    const s=sessions.get(String(id));
    return !s||!current(s)?'Local effects':s.blocked?'Effects conflict · reload to review':
      !s.ready?'Effects stored locally · reconnecting':s.dirty?'Saving effects…':'Effects synced';
  }
  function block(s){
    if(!current(s)||s.blocked)return;
    s.blocked=true;
    clearTimeout(s.timer);
    message('Effects changed on another device for '+s.id+'. Reload to review before continuing.');
  }
  const meta=s=>JSON.parse(localStorage.getItem(s.memo)||'{}');
  function mark(s,data){
    const raw=JSON.stringify(data);
    localStorage.setItem(s.memo,raw);
    if(localStorage.getItem(s.memo)!==raw)throw Error('Effect sync marker unavailable');
  }
  function validate(s,d){
    if(!(d?.version===1&&d.pages===undefined||d?.version===2&&Array.isArray(d.pages)&&
         d.pages.length&&d.pages.every(p=>typeof p?.id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(p.id)&&
           Number.isInteger(p.parts)&&p.parts>0&&p.parts<=16))||d.owner!==s.id||d.uid!==s.user||d.campaign!==s.camp||
       !Number.isSafeInteger(d.revision)||d.revision<1||!Number.isSafeInteger(d.through)||d.through<0||
       typeof d.token!=='string'||!d.token||!Number.isInteger(d.parts)||d.parts<0||d.parts>16)
      throw Error('Invalid private effect checkpoint');
    return d;
  }
  const part=(s,i)=>s.ref.collection('parts').doc(String(i));
  // Immutable archive pages are referenced by the private head. Splitting a
  // page also handles unusually long source notes. Changes to live records
  // leave existing pages untouched.
  const pageRef=(s,p,i)=>s.ref.collection('archive').doc(p.id+'-'+i);
  async function readPage(tx,s,p){
    const docs=await Promise.all(Array.from({length:p.parts},(_,i)=>tx.get(pageRef(s,p,i))));
    const raw=docs.map((doc,i)=>{
      const row=doc.data();
      if(row?.page!==p.id||row.index!==i||typeof row.payload!=='string')
        throw Error('Incomplete effect archive');
      return row.payload;
    }).join('');
    const rows=JSON.parse(raw);
    if(!Array.isArray(rows)||rows.length!==GHEffects.pageSize)throw Error('Invalid archive length');
    return {raw,rows};
  }
  function pagesFor(s,b){
    const pages=[],writes=[];
    for(let i=0;i<(b.archive?.length||0);i+=GHEffects.pageSize){
      const raw=JSON.stringify(b.archive.slice(i,i+GHEffects.pageSize));
      const prior=s.pages?.[pages.length];
      if(prior?.raw===raw){pages.push(prior);continue}
      const id=GHEffects.newId(),chunks=split(raw);
      if(chunks.length>16)throw Error('Effect archive page too large');
      pages.push({id,parts:chunks.length,raw});
      chunks.forEach((payload,index)=>writes.push({page:id,index,payload}));
    }
    return {pages,writes};
  }
  async function fetchBook(s){
    return s.db.runTransaction(async tx=>{
      const snap=await tx.get(s.ref);
      if(!snap.exists)return null;
      const d=validate(s,snap.data());
      let raw=d.payload;
      if(d.parts){
        const parts=await Promise.all(Array.from({length:d.parts},(_,i)=>tx.get(part(s,i))));
        raw=parts.map(p=>{
          const row=p.data();
          if(row?.token!==d.token||typeof row.payload!=='string')throw Error('Incomplete effect checkpoint');
          return row.payload;
        }).join('');
      }
      let archivePages=[];
      if(d.version===2){
        const b=JSON.parse(raw);
        if(b.version!==2||b.archive!==undefined)throw Error('Invalid effect archive head');
        const data=await Promise.all(d.pages.map(p=>readPage(tx,s,p)));
        archivePages=data.map(({raw},i)=>({...d.pages[i],raw}));
        b.archive=data.flatMap(p=>p.rows);
        raw=JSON.stringify(b);
      }
      if(typeof raw!=='string'||!GHEffects.validate(s.id,raw)||JSON.parse(raw).through!==d.through)
        throw Error('Invalid private effect timeline');
      return {...d,raw,archivePages};
    });
  }
  // Keep each Firestore string under the document limit even for UTF-8 notes.
  function split(raw){
    const parts=[];
    for(let i=0;i<raw.length;){
      let end=Math.min(i+240000,raw.length);
      if(end<raw.length&&/[\uD800-\uDBFF]/.test(raw[end-1]))end--;
      parts.push(raw.slice(i,end));i=end;
    }
    return parts;
  }
  function later(s,ms=140){
    clearTimeout(s.timer);
    if(current(s)&&!s.blocked)s.timer=setTimeout(()=>flush(s.id),ms);
  }
  function changed(id){
    const s=sessions.get(String(id));
    if(!s||!current(s)||s.blocked)return;
    s.dirty=true;
    try{
      const m=meta(s);
      if(m.token!==s.token||m.pending&&m.pending!==s.pending)return block(s);
      if(!m.dirty)mark(s,{...m,dirty:true});
    }catch{return block(s)}
    if(s.ready)later(s);
  }
  async function write(s){
    await GHSave.flush?.();
    if(!current(s)||s.blocked||!s.dirty)return;
    if(GHSave.conflict?.()||GHSave.warning?.())throw Error('Local save pending');
    const raw=read(s);
    if(!raw)return block(s);
    GHEffects.validate(s.id,raw);
    const b=JSON.parse(raw),token=GHEffects.newId();
    const {pages,writes}=pagesFor(s,b);
    delete b.archive;
    const hot=pages.length?JSON.stringify(b):raw,chunks=split(hot);
    const size=t=>new TextEncoder().encode(t).length;
    if(chunks.length>16||size(hot)+writes.reduce((n,w)=>n+size(w.payload),0)>7500000)
      throw Error('Effects exceed the private checkpoint size limit');
    if(meta(s).token!==s.token)return block(s);
    const data={version:1,uid:s.user,campaign:s.camp,owner:s.id,token,
      revision:s.revision+1,through:b.through,parts:chunks.length>1?chunks.length:0,
      payload:chunks.length>1?'':hot};
    if(pages.length){
      data.version=2;
      data.pages=pages.map(({id,parts})=>({id,parts}));
    }
    // Remember an in-flight token so navigation after commit but before ACK
    // does not strand the next page on an obsolete base revision.
    s.pending=token;
    mark(s,{token:s.token,dirty:true,pending:token});
    const ok=await s.db.runTransaction(async tx=>{
      const doc=await tx.get(s.ref),prev=doc.exists?validate(s,doc.data()):null;
      if(!current(s)||s.blocked||prev?.token!==s.token||(prev?.revision||0)!==s.revision||
         b.through<(prev?.through||0))return false;
      for(const w of writes)tx.set(pageRef(s,{id:w.page},w.index),w);
      const kept=new Set(pages.map(p=>p.id));
      for(const p of prev?.pages||[])if(!kept.has(p.id))
        for(let i=0;i<p.parts;i++)tx.delete(pageRef(s,p,i));
      for(let i=0;i<data.parts;i++)tx.set(part(s,i),{token,payload:chunks[i]});
      for(let i=data.parts;i<(prev?.parts||0);i++)tx.delete(part(s,i));
      tx.set(s.ref,data);
      return true;
    });
    if(!current(s))return;
    if(!ok||meta(s).pending!==token)return block(s);
    s.pages=pages;
    s.token=token;s.revision=data.revision;s.pending=null;
    s.dirty=read(s)!==raw;
    mark(s,{token,dirty:s.dirty});
    if(s.dirty)later(s);
    else for(const fn of listeners)fn(s.id);
  }
  async function flush(id){
    const s=sessions.get(String(id));
    if(!s||!current(s)||s.blocked)return false;
    clearTimeout(s.timer);
    if(s.task)await s.task;
    if(!current(s)||s.blocked)return false;
    if(!s.ready||s.dirty){
      if(!s.task)s.task=(s.ready?write(s):connect(s,false)).catch(e=>retry(s,e)).finally(()=>s.task=null);
      await s.task;
    }
    return current(s)&&s.ready&&!s.dirty&&!s.blocked;
  }
  function retry(s,e){
    if(!current(s)||s.blocked)return;
    console.warn('Private effects sync pending',e.message);
    if(!s.failures++)message('Effects saved locally for '+s.id+'. Cloud sync pending.');
    s.ready=false;
    later(s,Math.min(60000,2000*s.failures));
  }
  // A slow network must not trap Enter World. Only the read phase races
  // the timeout. A late result cannot install a timeline after play begins.
  async function bounded(task,ms){
    let timer;
    try{
      return await Promise.race([task,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('Effect sync timed out')),ms);
      })]);
    }finally{clearTimeout(timer)}
  }
  async function connect(s,entry){
    if(!await bounded(ADNDParty.ready(),5000)||!current(s))throw Error('Firestore unavailable');
    s.db=ADNDParty.effectDatabase();
    s.ref=s.db.collection('users').doc(s.user).collection('data').doc('osric-effects')
      .collection('timelines').doc(encodeURIComponent(JSON.stringify([s.camp,s.id])));
    const remote=await bounded(fetchBook(s),8000);
    if(!current(s)||s.blocked)return;
    const local=read(s),m=meta(s);
    if(m.token!==s.token||m.pending!==s.pending&&m.pending)return block(s);
    if(local!==null)GHEffects.validate(s.id,local);
    const committed=remote&&remote.token===m.pending;
    const diverged=remote&&remote.token!==m.token&&!committed;
    if(!remote&&m.token)return block(s);
    if(remote&&local!==remote.raw&&(diverged||local===null||!m.dirty&&!s.dirty)){
      // Never change live combat objects under a running scheduler.
      if(!entry)return block(s);
      if(local!==null){
        if((m.dirty||!m.token||JSON.parse(local).through>remote.through)&&
           !confirm('Different local and cloud effects for '+s.id+'. Back up this browser’s timeline and load the cloud copy? Cancel keeps this session local.'))return block(s);
        const backup=s.memo+':backup:'+GHEffects.newId();
        localStorage.setItem(backup,local);
        if(localStorage.getItem(backup)!==local)throw Error('Effects backup failed');
      }
      if(!current(s)||read(s)!==local)return block(s);
      GHSave.setItem(s.key,remote.raw);
      if(read(s)!==remote.raw)throw Error('Private effect restore failed');
    }
    s.pages=remote?.archivePages||[];
    s.token=remote?.token;s.revision=remote?.revision||0;s.pending=null;
    s.dirty=read(s)!==null&&read(s)!==remote?.raw;
    mark(s,{token:s.token,dirty:s.dirty});
    s.ready=true;s.failures=0;
    s.off?.();
    s.off=s.ref.onSnapshot({includeMetadataChanges:true},doc=>{
      if(!current(s)||doc.metadata.fromCache||doc.metadata.hasPendingWrites)return;
      const data=doc.data();
      if(!doc.exists?s.token:data.token!==s.token&&data.token!==s.pending&&data.revision>=s.revision)block(s);
    },err=>retry(s,err));
    if(s.dirty)later(s);
    else for(const fn of listeners)fn(s.id);
  }
  function stop(){
    for(const s of sessions.values()){clearTimeout(s.timer);s.off?.()}
    sessions.clear();wanted.clear();
  }
  async function start(id,entry){
    const user=uid(),camp=ADNDWhere.camp();
    if(!user||!camp||!id||globalThis.GCCMapOwner)return;
    const prior=sessions.get(id);
    if(prior&&current(prior))return prior.task;
    const key=ADNDWhere.scoped('gh-effects',id),memo='gh-effect-head:'+JSON.stringify([user,camp,id]);
    const s={user,camp,id,key,memo,failures:0,ready:false,dirty:false};
    sessions.set(id,s);
    const tag='gh-effect-account:'+JSON.stringify([camp,id]);
    const previous=localStorage.getItem(tag);
    if(previous&&previous!==user&&read(s)!==null){
      sessions.delete(id);
      throw Error('Effects for this character belong to another sign-in. Use the original browser profile.');
    }
    localStorage.setItem(tag,user);
    s.token=meta(s).token;
    s.pending=meta(s).pending;
    // Route bad local saves through EF18 before considering a replacement.
    GHEffects.lastMinute(id);
    s.task=connect(s,entry).catch(e=>retry(s,e)).finally(()=>s.task=null);
    await s.task;
  }
  let resolveAuth;
  const identity=new Promise(done=>resolveAuth=done);
  async function open(ids){
    await GHSave.ready;
    if(!uid()&&ADNDWhere.camp()&&typeof GCCAuth!=='undefined'&&GCCAuth.onAuthChange){
      try{await bounded(identity,2500)}catch{}
    }
    for(const id of ids)if(id)wanted.add(String(id));
    await Promise.all([...new Set(ids.filter(Boolean).map(String))].map(id=>start(id,true)));
  }
  function bind(){
    if(typeof GCCAuth!=='undefined')GCCAuth.onAuthChange?.(user=>{
      resolveAuth();
      if([...sessions.values()].some(s=>s.user!==user?.uid)){stop();return}
      if(user)for(const id of wanted)start(id,false).catch(e=>message(e.message));
    });
    addEventListener('online',()=>sessions.forEach(s=>later(s,0)));
    addEventListener('pagehide',()=>sessions.forEach(s=>{if(s.dirty)flush(s.id)}));
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)sessions.forEach(s=>{if(s.dirty)flush(s.id)});
    });
  }
  if(typeof document!=='undefined')bind();
  return Object.freeze({open,changed,status,flush,stop,
    confirmed:id=>{const s=sessions.get(id);return !!s&&current(s)&&s.ready&&!s.blocked&&!s.dirty&&s.revision>0},
    committed:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
    publishable:id=>{const s=sessions.get(id);return !s||current(s)&&s.ready&&!s.blocked&&!s.dirty}});
})();
