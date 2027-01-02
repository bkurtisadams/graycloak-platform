// EF1/EF2. One timeline per campaign and clock owner. A target need not be
// the clock owner (e.g. an item). Instancing never implies stacking bonuses.
globalThis.GHEffects=(()=>{
  'use strict';
  const definitions=new Map(), listeners=new Set();
  const active=e=>e.status==='active'||e.status==='suppressed';
  const validTick=n=>Number.isSafeInteger(n)&&n>=0;
  function text(s){
    if(typeof s!=='string'||!s.trim())throw Error('Expected a nonempty effect identifier or label');
    return s;
  }
  function tick(minute,segment=0){
    if(!validTick(minute)||!Number.isInteger(segment)||segment<0||segment>9||
       !validTick(minute*10+segment))throw Error('Invalid effect time');
    return minute*10+segment;
  }
  function time(at){
    if(!validTick(at))throw Error('Invalid effect tick');
    return {minute:Math.floor(at/10),segment:at%10};
  }
  function copy(value){
    return JSON.parse(JSON.stringify(value,(_,v)=>{
      if(['undefined','function','symbol'].includes(typeof v)||typeof v==='number'&&!Number.isFinite(v))
        throw Error('Effect metadata must be JSON');
      return v;
    }));
  }
  function fields(spec){
    const {data={},modifiers=[],triggers=[]}=spec;
    if(!data||typeof data!=='object'||Array.isArray(data)||!Array.isArray(modifiers)||!Array.isArray(triggers))
      throw Error('Invalid effect details');
    return copy({data,modifiers,triggers});
  }
  function define(type,spec){
    if(definitions.has(text(type)))throw Error('Duplicate effect definition');
    definitions.set(type,{...fields(spec),name:text(spec.name),category:text(spec.category),
      duration:spec.duration??null,visibility:spec.visibility??'owner'});
  }
  function check(e){
    for(const k of ['id','name','type','category','sourceId','targetId','visibility'])text(e[k]);
    if(!validTick(e.startedAt)||e.duration!==null&&(!validTick(e.duration)||!e.duration)||
       e.expiresAt!==(e.duration===null?null:e.startedAt+e.duration)||
       e.expiresAt!==null&&!validTick(e.expiresAt))throw Error('Invalid effect duration');
    if(active(e)){
      if(e.endedAt!==null||e.endReason!==null)throw Error('Invalid live effect');
    }else if(!['expired','removed'].includes(e.status)||!validTick(e.endedAt)||
      e.endedAt<e.startedAt||!text(e.endReason)||e.status==='expired'&&e.endedAt!==e.expiresAt)
      throw Error('Invalid effect ending');
    fields(e);
    return e;
  }
  const key=id=>ADNDWhere.scoped('gh-effects',text(id));
  // EF18. Strict validation (including cloud imports) never invokes recovery.
  // Only a damaged local save can reach the interactive path.
  function shape(e){
    check(e);
    if(!e.data||!Array.isArray(e.modifiers)||!Array.isArray(e.triggers))
      throw Error('Missing effect details');
    for(const mod of e.modifiers)text(mod?.stat);
    for(const trigger of e.triggers)text(trigger);
    const d=e.data,s=d.scope,t=e.targetId;
    if(s!==undefined)text(s);
    if(s?.startsWith('health:')){
      if(s!=='health:'+t||e.category!=='health'||e.type!=='health_'+text(d.key)||
         (d.key==='recovery'&&(e.duration===null||e.expiresAt%10))||
         (d.throughMinute!=null&&(!validTick(d.throughMinute)||tick(d.throughMinute)<e.startedAt)))
        throw Error('Invalid wound');
    }else if(s?.startsWith('character-spells:')){
      const key=text(d.key),type=globalThis.GHCharacterSpells?.typeFor?.(key);
      if(s!=='character-spells:'+t||!['spell','monster'].includes(e.category)||
         (globalThis.GHCharacterSpells?.typeFor&&type!==e.type)||
         (e.type.startsWith('monster_')!==(e.category==='monster'))||
         (d.key==='shadowDrain'&&(!Array.isArray(d.expiries)||!d.expiries.every(validTick)||
           d.sources!=null&&!Array.isArray(d.sources)))||
         (d.key==='mirror'&&d.images!=null&&!validTick(d.images))||
         (d.key==='str'&&d.bonus!=null&&!Number.isFinite(d.bonus)))throw Error('Invalid character spell');
    }else if(s?.startsWith('spell-light:')){
      if(s!=='spell-light:'+t||e.type!=='spell_light'||e.duration===null)throw Error('Invalid light spell');
    }else if(s==='equipment-light'&&(!['torch_light','lantern_light'].includes(e.type)||
      e.sourceId!==t||e.duration===null))throw Error('Invalid light source');
    return e;
  }
  const declined=new Map(),repaired=new WeakSet();
  function preserve(owner,kind,raw,summary){
    writable();
    const prefix=ADNDWhere.scoped('gh-recovery',owner)+':'+kind;
    const stop='Effect recovery paused for '+owner+'. Reload to retry or restore a backup.';
    if(declined.get(prefix)===raw)throw Error(stop);
    if(!globalThis.confirm?.('Damaged '+kind+' effects for '+owner+'. '+summary+
      ' Save the original locally and continue? Missing effects may change play. Cancel to leave this data unchanged.')){
      declined.set(prefix,raw);
      throw Error(stop);
    }
    const k=prefix+':'+newId();
    try{
      if(localStorage.getItem(k)!==null)throw Error();
      localStorage.setItem(k,raw);
      if(localStorage.getItem(k)!==raw)throw Error();
    }catch{throw Error('Could not back up effects. Free browser storage and reload.')}
    console.warn('Original effects saved locally',k);
  }
  // EF20. Keep the latest two pages at most in the working set. Move whole
  // pages of ended records at once. One envelope keeps the archive atomic
  // with the cursor, private checkpoint and travel backup.
  const pageSize=20;
  const columns=['id','type','name','category','sourceId','targetId','visibility',
    'startedAt','duration','expiresAt','status','endedAt','endReason','data','modifiers','triggers'];
  const pack=e=>[...columns.map(k=>e[k]),Object.fromEntries(
    Object.entries(e).filter(([k])=>!columns.includes(k)))];
  function unpack(row){
    const extra=row?.[columns.length];
    if(!Array.isArray(row)||row.length!==columns.length+1||!extra||typeof extra!=='object'||
       Array.isArray(extra)||Object.keys(extra).some(k=>columns.includes(k)))
      throw Error('Invalid effect archive row');
    const e={...Object.fromEntries(columns.map((k,i)=>[k,row[i]])),...extra};
    if(active(e))throw Error('Live effect in archive');
    return shape(e);
  }
  const archivedBooks=new WeakMap(),recentArchives=new Map();
  function archived(b){
    if(!b.archive)return;
    const known=archivedBooks.get(b);
    if(known)return known;
    // Compare the full packed contents, never just a revision or row count.
    const raw=JSON.stringify(b.archive);
    let cache=recentArchives.get(b.owner);
    if(!cache||cache.raw!==raw){
      const index=new Map();
      let last=0;
      for(const row of b.archive){
        const e=unpack(row);
        if(index.has(e.id))throw Error('Duplicate archived effect');
        index.set(e.id,e);
        last=Math.max(last,e.endedAt);
      }
      cache={raw,index,last};
      if(recentArchives.size>=4)recentArchives.delete(recentArchives.keys().next().value);
      recentArchives.set(b.owner,cache);
    }
    if(cache.last>b.through)throw Error('Archive exceeds effect clock');
    archivedBooks.set(b,cache.index);
    return cache.index;
  }
  function rotate(b){
    const ended=b.records.filter(e=>!active(e));
    const count=Math.floor(ended.length/pageSize-1)*pageSize;
    if(count<=0)return;
    const batch=ended.sort((a,b)=>a.endedAt-b.endedAt).slice(0,count);
    const moved=new Set(batch);
    b.version=2;
    b.archive??=[];
    for(const e of batch)b.archive.push(pack(e));
    b.records=b.records.filter(e=>!moved.has(e));
    archivedBooks.delete(b);
  }
  function recover(id,k,raw){
    let b;
    try{b=JSON.parse(raw)}catch{}
    if(b&&((b.owner!=null&&b.owner!==id)||(b.version!=null&&b.version!==1&&!(b.version===2&&Array.isArray(b.archive)))))
      throw Error('Different owner or unsupported effects version. Restore a matching backup for '+id+'.');
    const identified=b?.owner===id&&[1,2].includes(b.version);
    const rows=identified&&Array.isArray(b.records)?b.records.slice():[];
    if(identified&&Array.isArray(b.archive))for(const row of b.archive){
      try{rows.push(unpack(row))}catch{rows.push(null)}
    }
    const valid=new Map(),conflicts=new Set();
    const timed=identified&&validTick(b.through);
    let through=timed?b.through:0;
    for(const e of rows){
      try{shape(e)}catch{continue}
      const at=Math.max(e.startedAt,e.endedAt??0);
      if(timed&&at>through)continue;
      const old=valid.get(e.id);
      if(old&&JSON.stringify(old)!==JSON.stringify(e))conflicts.add(e.id);
      else valid.set(e.id,e);
    }
    for(const id of conflicts)valid.delete(id);
    const records=[...valid.values()];
    for(const f of records)through=Math.max(through,f.startedAt,f.endedAt??0);
    const book={owner:id,version:1,through,records};
    decode(JSON.stringify(book),id);
    preserve(id,'timeline',raw,rows.length?
      'Keep '+records.length+' of '+rows.length+' records and isolate invalid or duplicate entries.':
      'No readable records. Rebuild from available character data. Timeline-only effects may be lost.');
    save({k,raw,book});
    return {k,raw:JSON.stringify(book),book};
  }
  function decode(raw,id){
    if(raw===null)return {version:1,owner:id,through:0,records:[]};
    const b=JSON.parse(raw);
    if(!(b?.version===1&&b.archive===undefined||b?.version===2&&Array.isArray(b.archive)&&b.archive.length>0&&b.archive.length%pageSize===0)||b.owner!==id||!validTick(b.through)||!Array.isArray(b.records))
      throw Error('Invalid effects save for '+id);
    const seen=new Set(),past=archived(b);
    for(const e of b.records){
      shape(e);
      if(past?.has(e.id)||seen.has(e.id)||e.startedAt>b.through||e.endedAt>b.through)throw Error('Invalid effect history');
      seen.add(e.id);
    }
    return b;
  }
  function load(owner){
    const id=text(owner),k=key(id),raw=GHSave.getItem(k);
    try{return {k,raw,book:decode(raw,id)}}catch(error){
      if(typeof globalThis.confirm!=='function')throw error;
      return recover(id,k,raw);
    }
  }
  // Reconnect before any character or inventory write. The local clock can
  // lag behind a restored effect book or the copy attached to a synced actor.
  // Validate the actual projection before clock alignment. Only the affected
  // fields are staged. Character HP, inventory quantities and clocks stay put.
  function migrate(owner,h,fallback){
    if(!h)return false;
    const target=String(h._id||fallback||h.id||owner);
    const {book,k,raw}=load(owner),index=new Map(book.records.map(e=>[e.id,e]));
    const seen=new Set(),changes=[],backup={owner,target};
    let issues=0;
    function match(e,id,scope,type){
      shape(e);
      const ref=index.get(e.id)||archived(book)?.get(e.id);
      if(e.targetId!==id||e.data.scope!==scope||type&&type!==e.type||
        ref&&(ref.targetId!==id||ref.type!==e.type||ref.startedAt!==e.startedAt||ref.data.scope!==scope)||
        seen.has(e.id))throw Error('Conflicting embedded effect');
      seen.add(e.id);
    }
    function filter(field,test){
      if(h[field]==null)return;
      const old=h[field],rows=[];
      if(Array.isArray(old)){
        for(const row of old){
          try{test(row);rows.push(row)}catch{issues++}
        }
        if(old.length===rows.length)return;
      }else issues++;
      backup[field]=old;
      changes.push(()=>{h[field]=rows});
    }
    filter('healthFx',e=>match(e,target,'health:'+target));
    filter('fx',row=>{
      const name=text(row.k),light=name==='light',type=light?'spell_light':globalThis.GHCharacterSpells?.typeFor(name);
      if(row.spellFx&&row.lightFx||light&&row.spellFx||!light&&row.lightFx)throw Error();
      const e=row.lightFx||row.spellFx;
      if(!light&&type&&!globalThis.GHCharacterSpells.tracked(row))throw Error();
      if(e){
        if(!light&&e.data.key!==name)throw Error();
        match(e,target,(light?'spell-light:':'character-spells:')+target,type);
      }else if(type){
        if(row.open){if(row.until!=null||light)throw Error()}
        else tick(row.until);
        if(name==='shadowDrain'&&(!Array.isArray(row.expiries)||!row.expiries.every(validTick)||
            row.sources!=null&&!Array.isArray(row.sources)))throw Error();
        if(name==='mirror'&&row.n!=null&&!validTick(row.n)||name==='str'&&row.n!=null&&!Number.isFinite(row.n))throw Error();
        if(row.casterId!=null)text(row.casterId);
      }
    });
    for(const item of h.items||[]){
      const st=item?.st;
      if(!st?.lightFx)continue;
      const id=String(item._id);
      try{
        if(st.travelThrough!=null){
          const at=tick(st.travelThrough);
          if(at<st.lightFx.startedAt||at>st.lightFx.expiresAt)throw Error();
        }
        match(st.lightFx,id,'equipment-light',/lantern/i.test(item.name)?'lantern_light':'torch_light');
      }catch{
        issues++;
        (backup.lights??=[]).push({id,st});
        const saved=index.get(st.lightFx.id);
        changes.push(()=>{
          if(saved&&active(saved)&&saved.targetId===id&&saved.data.scope==='equipment-light'&&
             saved.type===(/lantern/i.test(item.name)?'lantern_light':'torch_light'))st.lightFx=copy(saved);
          else delete st.lightFx;
          if(!st.lightFx||!validTick(st.travelThrough)||!validTick(st.travelThrough*10)||
             st.travelThrough*10<st.lightFx.startedAt||st.travelThrough*10>st.lightFx.expiresAt)
            delete st.travelThrough;
        });
      }
    }
    if(!changes.length)return false;
    preserve(owner,'sheet',JSON.stringify(backup),issues+' invalid or duplicate entries on '+(h.characterName||target)+
      '. Isolate them and restore available effects from the timeline.');
    if(GHSave.getItem(k)!==raw)throw Error('Effects changed. Reload before continuing.');
    changes.forEach(apply=>apply());
    repaired.add(h);
    return true;
  }
  function lastMinute(owner,actors=[]){
    let at=load(owner).book.through;
    for(const h of actors){
      if(!h)continue;
      const records=[...(h.healthFx||[])];
      for(const row of h.fx||[])records.push(row.spellFx,row.lightFx);
      for(const item of h.items||[]){
        const st=item?.st;
        records.push(st?.lightFx);
        if(st?.lightFx&&validTick(st.travelThrough))at=Math.max(at,tick(st.travelThrough));
      }
      const seen=new Set();
      for(const e of records)if(e!=null){
        shape(e);
        if(seen.has(e.id))throw Error('Duplicate embedded effect '+e.id);
        seen.add(e.id);
        at=Math.max(at,e.startedAt,e.endedAt??0);
      }
    }
    return Math.floor(at/10);
  }
  function save({k,raw,book}){
    if(GHSave.getItem(k)!==raw)throw Error('Effects changed. Reload before continuing.');
    rotate(book);
    const next=JSON.stringify(book);
    GHSave.setItem(k,next);
    if(GHSave.getItem(k)!==next)throw Error('Effects save failed');
    globalThis.GHEffectSync?.changed(book.owner);
  }
  function emit(events){
    events.sort((a,b)=>a.at-b.at||a.effect.id.localeCompare(b.effect.id));
    for(const event of events)for(const fn of listeners){
      try{fn(copy(event))}catch(err){console.error('Effect listener failed',err)}
    }
    return events;
  }
  // Each record and its end receipt share one save. Retry and reload see the
  // terminal state even if the clock committed before the effects write.
  function advance(ids,minute,segment=0){
    const requested=tick(minute,segment),events=[];
    try{
      for(const owner of new Set(ids)){
        const row=load(owner),b=row.book,due=[];
        const until=Math.max(requested,b.through);
        if(!b.records.length)continue;
        if(until<=b.through&&!b.records.some(e=>active(e)&&(
          e.expiresAt!==null&&e.expiresAt<=until||
          e.category==='equipment'&&e.data.changes?.[0]?.at<=until))){
          if(b.version===1&&b.records.filter(e=>!active(e)).length>=2*pageSize)save(row);
          continue;
        }
        b.through=Math.max(b.through,until);
        for(const e of b.records){
          if(active(e)&&e.category==="equipment")globalThis.GHEquipmentEffects?.advance(e,until,owner,due);
          if(!active(e)||e.expiresAt===null||e.expiresAt>until)continue;
          Object.assign(e,{status:'expired',endedAt:e.expiresAt,endReason:'expired'});
          due.push({kind:'expired',owner,at:e.endedAt,effect:e});
        }
        save(row);
        events.push(...due);
      }
    }finally{emit(events)}
    return events;
  }
  function current(owner){
    const minute=GHTime.latest([owner]);
    advance([owner],minute);
    const row=load(owner);
    row.book.through=Math.max(row.book.through,tick(minute));
    return row;
  }
  function list(owner,{history=false,targetId,type}={}){
    const b=current(owner).book;
    const match=e=>(targetId===undefined||e.targetId===targetId)&&(type===undefined||e.type===type);
    const rows=b.records.filter(e=>(history||active(e))&&match(e));
    if(!history||!b.archive)return rows;
    // Callers may edit returned projections. Never expose cached records.
    return [...archived(b).values()].filter(match).map(copy).concat(rows);
  }
  function commit(row,e,kind){
    check(e);
    save(row);
    emit([{kind,owner:row.book.owner,at:row.book.through,effect:e}]);
    return e;
  }
  function writable(){
    if(typeof SceneEconomy!=='undefined'&&SceneEconomy.current)
      throw Error('Apply effects after the transaction commits');
  }
  function newId(){
    if(crypto.randomUUID)return crypto.randomUUID();
    // Offline HTTP fixtures and LAN sessions lack the secure-context helper.
    const b=crypto.getRandomValues(new Uint8Array(16));
    b[6]=(b[6]&15)|64;
    b[8]=(b[8]&63)|128;
    return Array.from(b,(v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('');
  }
  function instance(owner,spec,startedAt){
    const type=text(spec.type),def=definitions.get(type);
    if(!def)throw Error('Unknown effect type '+type);

    const duration=spec.duration===undefined?def.duration:spec.duration;
    const e={id:newId(),type,name:spec.name??def.name,category:def.category,
      sourceId:text(spec.sourceId),targetId:text(spec.targetId??owner),
      visibility:spec.visibility??def.visibility,startedAt,duration,
      expiresAt:duration===null?null:startedAt+duration,status:'active',endedAt:null,endReason:null,
      ...fields({...def,...spec,data:{...def.data,...spec.data}})};
    return check(e);
  }
  function create(owner,spec){
    writable();
    const row=current(owner),e=instance(owner,spec,row.book.through);
    row.book.records.push(e);
    return commit(row,e,'created');
  }
  function change(owner,id,action,details){
    writable();
    const row=current(owner),e=row.book.records.find(r=>r.id===id);
    if(!e){
      const ended=archived(row.book)?.get(id);
      if(ended)return copy(ended);
      throw Error('Unknown effect instance');
    }
    if(!active(e))return e;
    switch(action){
      case 'remove':
        Object.assign(e,{status:'removed',endedAt:row.book.through,endReason:text(details)});
        break;
      case 'suppress':case 'resume':{
        const status=action==='resume'?'active':'suppressed';
        if(e.status===status)return e;
        e.status=status;
        break;
      }
      case 'update':
        Object.assign(e,fields({...e,...details}));
        if(details.targetId!==undefined)e.targetId=text(details.targetId);
        break;
      default:throw Error('Invalid effect action');
    }
    return commit(row,e,action);
  }
  // Publish item/actor records only after their owning inventory has saved.
  // Catch-up may include entire intervals which began and ended between saves.
  function reconcile(owner,scope,records,minute,reason='source ended',segment=0){
    writable();
    const row=load(owner),b=row.book,observed=tick(minute,segment),events=[];
    // A whole-minute projection may run after initiative resets in that
    // minute. Do not rewind the segment cursor or accept older snapshots.
    const at=Math.max(observed,b.through);
    const stale=minute<Math.floor(b.through/10)||segment>0&&observed<b.through;
    const before=JSON.stringify(b.records),seen=new Set();
    for(const source of records){
      const e=check(copy(source));
      if(e.data.scope!==scope||seen.has(e.id)||e.startedAt>observed||e.endedAt>observed)throw Error('Invalid effect snapshot');
      seen.add(e.id);
      const old=b.records.find(r=>r.id===e.id)||archived(b)?.get(e.id);
      if(old&&(old.data.scope!==scope||old.type!==e.type||old.startedAt!==e.startedAt))
        throw Error('Conflicting effect identity');
      // Sleep and fuel can publish completed intervals after clock settlement.
      if(stale&&(old||active(e)&&(e.expiresAt===null||e.expiresAt>observed)))continue;
      if(old&&!active(old))continue;
      if(!old)events.push({owner,kind:'created',at:e.startedAt,effect:copy(e)});
      if(active(e)&&e.expiresAt!==null&&e.expiresAt<=at){
        Object.assign(e,{status:'expired',endedAt:e.expiresAt,endReason:'expired'});
        events.push({owner,kind:'expired',at:e.endedAt,effect:e});
      }else if(old&&old.status!==e.status){
        events.push({owner,kind:e.status==='active'?'resume':'suppress',at,effect:e});
      }
      if(old&&old.status===e.status&&JSON.stringify(old)!==JSON.stringify(e))
        events.push({owner,kind:'update',at,effect:e});
      if(old)Object.assign(old,e);
      else b.records.push(e);
    }
    for(const e of b.records){
      if(stale||e.data.scope!==scope||!active(e)||seen.has(e.id)||e.startedAt>observed)continue;
      const expired=e.expiresAt!==null&&e.expiresAt<=at;
      Object.assign(e,{status:expired?'expired':'removed',endedAt:expired?e.expiresAt:at,
        endReason:expired?'expired':text(reason)});
      events.push({owner,kind:expired?'expired':'remove',at:e.endedAt,effect:e});
    }
    if(before===JSON.stringify(b.records)&&(at===b.through||!b.records.length))return;
    b.through=Math.max(b.through,at);
    save(row);
    emit(events);
  }
  // A character can have only one current cast per spell key. Reconstruct
  // missing projections before publishing a full snapshot. A known ending
  // wins over a replayed row, including pre-ID rows with the same deadline.
  function restoreSpells(holder,owner,target,scope,field,accept,minute){
    const history=list(owner,{history:true,targetId:target}).filter(f=>f.data.scope===scope);
    const key=f=>field==='lightFx'?'light':f.data.key;
    const live=new Map(history.filter(active).map(f=>[key(f),f]));
    const seen=new Set(),rows=[];
    function project(row,f){
      const k=key(f),d=f.data;
      Object.assign(row,{k,[field]:f,src:d.source||'',lvl:d.level,off:f.status==='suppressed',
        until:f.expiresAt===null?null:f.expiresAt/10,open:f.expiresAt===null});
      if(f.sourceId!=='unknown')row.casterId=f.sourceId;
      if(f.category==='monster')row.monster=true;
      if(k==='str')row.n=d.bonus;
      if(k==='mirror')row.n=d.images;
      if(k==='shadowDrain'){row.expiries=d.expiries?.slice()||[];row.sources=d.sources?.slice()}
      return row;
    }
    for(const row of holder.fx||[]){
      if(!accept(row)){rows.push(row);continue}
      if(seen.has(row.k))continue;
      const indexed=live.get(row.k),embedded=row[field];
      if(indexed)rows.push(project(row,indexed));
      else if(embedded){
        if(embedded.targetId!==target||embedded.data.scope!==scope||key(embedded)!==row.k)
          throw Error('Conflicting spell target or scope');
        if(!active(embedded)||history.some(f=>f.id===embedded.id)||
           embedded.expiresAt!==null&&embedded.expiresAt<=tick(minute))continue;
        rows.push(project(row,embedded));
      }else{
        if(history.some(f=>key(f)===row.k&&f.data.source===(row.src||'')&&
          f.expiresAt===(row.open?null:row.until*10)))continue;
        rows.push(row);
      }
      seen.add(row.k);
    }
    for(const [k,f] of live)if(!seen.has(k))rows.push(project({},f));
    if(holder.fx||rows.length)holder.fx=rows;
  }
  // Initiative can restart within a committed campaign minute. A new
  // combat action must not precede a condition already applied this minute.
  function combatTick(owner,minute,segment){
    const now=tick(minute,segment),through=load(owner).book.through;
    return Math.floor(through/10)===minute?Math.max(now,through):now;
  }
  function subscribe(fn){
    if(typeof fn!=='function')throw Error('Missing effect listener');
    listeners.add(fn);
    return ()=>listeners.delete(fn);
  }
  return Object.freeze({pageSize,active,tick,time,newId,combatTick,migrate,repaired:h=>repaired.has(h),lastMinute,restoreSpells,define,instance,reconcile,create,list,advance,subscribe,
    remove:(o,id,reason='removed')=>change(o,id,'remove',reason),
    suppress:(o,id)=>change(o,id,'suppress'),resume:(o,id)=>change(o,id,'resume'),
    update:(o,id,details)=>change(o,id,'update',details),
    validate:(owner,raw)=>{decode(raw,owner);return true}});
})();
