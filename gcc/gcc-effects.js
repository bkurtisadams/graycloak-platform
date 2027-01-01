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
  function decode(raw,id){
    if(raw===null)return {version:1,owner:id,through:0,records:[]};
    const b=JSON.parse(raw);
    if(b?.version!==1||b.owner!==id||!validTick(b.through)||!Array.isArray(b.records))
      throw Error('Invalid effects save for '+id);
    const seen=new Set();
    for(const e of b.records){
      check(e);
      if(seen.has(e.id)||e.startedAt>b.through||e.endedAt>b.through)throw Error('Invalid effect history');
      seen.add(e.id);
    }
    return b;
  }
  function load(owner){
    const id=text(owner),k=key(id),raw=GHSave.getItem(k);
    return {k,raw,book:decode(raw,id)};
  }
  function save({k,raw,book}){
    if(GHSave.getItem(k)!==raw)throw Error('Effects changed. Reload before continuing.');
    const next=JSON.stringify(book);
    GHSave.setItem(k,next);
    if(GHSave.getItem(k)!==next)throw Error('Effects save failed');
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
    const until=tick(minute,segment),events=[];
    try{
      for(const owner of new Set(ids)){
        const row=load(owner),b=row.book,due=[];
        if(!b.records.some(active)||until<=b.through)continue;
        b.through=until;
        for(const e of b.records){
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
    return current(owner).book.records.filter(e=>(history||active(e))&&
      (targetId===undefined||e.targetId===targetId)&&(type===undefined||e.type===type));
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
  function create(owner,spec){
    writable();
    const type=text(spec.type),def=definitions.get(type);
    if(!def)throw Error('Unknown effect type '+type);
    const row=current(owner),startedAt=row.book.through;
    const duration=spec.duration===undefined?def.duration:spec.duration;
    const e={id:crypto.randomUUID(),type,name:spec.name??def.name,category:def.category,
      sourceId:text(spec.sourceId),targetId:text(spec.targetId??owner),
      visibility:spec.visibility??def.visibility,startedAt,duration,
      expiresAt:duration===null?null:startedAt+duration,status:'active',endedAt:null,endReason:null,
      ...fields({...def,...spec,data:{...def.data,...spec.data}})};
    row.book.records.push(e);
    return commit(row,e,'created');
  }
  function change(owner,id,action,details){
    writable();
    const row=current(owner),e=row.book.records.find(r=>r.id===id);
    if(!e)throw Error('Unknown effect instance');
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
  function subscribe(fn){
    if(typeof fn!=='function')throw Error('Missing effect listener');
    listeners.add(fn);
    return ()=>listeners.delete(fn);
  }
  return Object.freeze({tick,time,define,create,list,advance,subscribe,
    remove:(o,id,reason='removed')=>change(o,id,'remove',reason),
    suppress:(o,id)=>change(o,id,'suppress'),resume:(o,id)=>change(o,id,'resume'),
    update:(o,id,details)=>change(o,id,'update',details),
    validate:(owner,raw)=>{decode(raw,owner);return true}});
})();
