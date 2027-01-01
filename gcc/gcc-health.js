// EF6. Each health record describes one existing condition. The combat, rest
// and travel routines remain the only writers of HP and recovery deadlines.
globalThis.GHHealth=(()=>{
  'use strict';
  const E=GHEffects;
  const labels={injury:'Wounded',out:'Unconscious',bleed:'Bleeding',bound:'Wounds bound',
    recovery:'Injury recovery',disease:'Serious disease',poison:'Poison exposure'};
  for(const [k,name] of Object.entries(labels))
    E.define('health_'+k,{name,category:'health',triggers:k==='bleed'?['bleeding']:[]});
  const target=(h,m)=>String(h._id||m.id);
  const scope=id=>'health:'+id;
  function make(h,m,k,minute,sourceId,source,until=null){
    const id=target(h,m);
    return E.instance(id,{type:'health_'+k,sourceId,targetId:id,
      duration:until===null?null:E.tick(until-minute),
      data:{scope:scope(id),key:k,source}},E.tick(minute));
  }
  function desired(h,m,minute){
    const hp=Number(h.hpCurrent!==''&&h.hpCurrent!=null?h.hpCurrent:h.hp??h.hpMax);
    const max=Number(h.hpMax),until=Number(m.recoverUntil);
    const keys=[];
    if(!m.dead&&hp>-10){
      if(hp<max)keys.push('injury');
      if(hp<=0)keys.push('out',m.bound?'bound':'bleed');
      if(Number.isSafeInteger(until)&&until>minute)keys.push('recovery');
    }
    return {hp,max,until,keys};
  }
  function prepare(h,m,minute,restoreOwner){
    const {hp,max,until,keys}=desired(h,m,minute);
    if(!restoreOwner&&!h.healthFx&&!keys.length)return false;
    const old=h.healthFx||[],before=JSON.stringify(old),id=target(h,m);
    const prior=restoreOwner?E.list(restoreOwner,{history:true,targetId:id})
      .filter(e=>e.data.scope===scope(id)):[];
    const ended=new Set(prior.filter(e=>e.endedAt!==null).map(e=>e.id));
    const diseases=new Map();
    for(const e of [...old,...prior]){
      if(e.data.key==='disease'&&e.endedAt===null&&!ended.has(e.id))diseases.set(e.id,e);
    }
    const rows=[...diseases.values()];
    if(!rows.length&&!keys.length&&!h.healthFx)return false;
    for(const k of keys){
      const matches=e=>e.data.key===k&&e.endedAt===null&&!ended.has(e.id)&&
        (e.expiresAt===null||e.expiresAt>E.tick(minute));
      const end=k==='recovery'?until:null;
      const fx=prior.find(matches)||old.find(matches)||make(h,m,k,minute,id,'Wounds',end);
      if(end!==null){
        fx.expiresAt=E.tick(end);
        fx.duration=fx.expiresAt-fx.startedAt;
      }
      if(Number.isFinite(hp))fx.data.hp=hp;
      if(Number.isFinite(max))fx.data.maxHp=max;
      rows.push(fx);
    }
    h.healthFx=rows;
    return before!==JSON.stringify(rows);
  }
  const rulings=new WeakMap();
  function publish(h,m,owner,minute){
    if(!h.healthFx)return;
    const {hp}=desired(h,m,minute);
    const reason=m.dead||hp<=-10?'death':hp>0?'healed':m.bound?'wounds bound':'condition changed';
    E.reconcile(owner,scope(target(h,m)),h.healthFx,minute,rulings.get(h)||reason);
    rulings.delete(h);
  }
  function infection(h,m,minute,sourceId,source){
    const fx=make(h,m,'disease',minute,sourceId,source);
    fx.data.requiresGM=true;
    (h.healthFx??=[]).push(fx);
    return fx;
  }
  function resolve(h,id){
    const i=h.healthFx?.findIndex(e=>e.id===id&&e.data.key==='disease')??-1;
    if(i<0)return false;
    h.healthFx.splice(i,1);
    rulings.set(h,'GM resolved disease');
    return true;
  }
  // Instantaneous saves leave history only. Pending treasure rulings still
  // belong to the original trap, which stores its own roll and GM decision.
  function poison(owner,targetId,minute,sourceId,source,saved,detail){
    const at=E.tick(minute),result=saved===true?'saved':saved===false?'failed save':'GM review';
    const e=E.instance(owner,{type:'health_poison',sourceId,targetId,
      data:{source,result,detail}},at);
    e.data.scope='poison:'+e.id;
    Object.assign(e,{status:'removed',endedAt:at,endReason:result});
    E.reconcile(owner,e.data.scope,[e],minute);
    return e.id;
  }
  function rows(h,m,minute){
    const {keys,hp,max,until}=desired(h,m,minute);
    const list=h.healthFx||[],out=[];
    const text={injury:[(max-hp)+' HP below maximum','until healed'],
      out:['helpless and unable to act','until healed'],bleed:['losing blood until the wounds are bound','until bound'],
      bound:['the bleeding is stopped','until healed'],recovery:['Rest required', (until-minute)+' min remaining'],
      disease:['GM resolution required','until resolved']};
    function add(k,e){
      const [does,dur]=text[k];
      out.push({grp:k==='injury'?'passive':'temp',id:e?.id||'c:'+k,instanceId:e?.id,
        name:labels[k],src:e?.data.source||'Wounds',does,dur,diagnosis:k==='disease'});
    }
    for(const k of keys)add(k,list.find(e=>e.data.key===k));
    for(const e of list)if(e.data.key==='disease')add('disease',e);
    return out;
  }
  return Object.freeze({prepare,publish,infection,resolve,poison,rows});
})();
