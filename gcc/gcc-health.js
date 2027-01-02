// EF17. One wound lifecycle. The scene or expedition scheduler supplies
// elapsed time. Reading or restoring a sheet never rolls or spends a round.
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
  const week=7*1440;
  const hpOf=h=>Number(h.hpCurrent!==''&&h.hpCurrent!=null?h.hpCurrent:h.hp??h.hpMax);
  function state(h,m=h,minute=0){
    const hp=hpOf(h),max=Number(h.hpMax);
    const until=Number(m.recoverUntil===undefined?h.recoverUntil??h.personalHommlet?.recoverUntil:m.recoverUntil);
    const dead=!!(m.dead||h.dead||hp<=-10);
    const out=!dead&&(hp<=0||!!m.ko);
    const bound=!dead&&hp<=0&&!!m.bound;
    const bleeding=!dead&&hp<=0&&!bound&&h.sharedBleed!==10&&h.sharedBleed!=='awaiting';
    const recovering=!dead&&Number.isSafeInteger(until)&&until>minute;
    const keys=[];
    if(!dead){
      if(hp<max)keys.push('injury');
      if(out)keys.push('out');
      if(bound)keys.push('bound');
      if(bleeding)keys.push('bleed');
      if(recovering)keys.push('recovery');
    }
    return {hp,max,until,keys,dead,out,bound,bleeding,recovering};
  }
  function fall(m,{resetRecovery=false,resetRest=false}={}){
    delete (m.ch||m).sharedBleed;
    m.bound=false;
    if(resetRecovery)m.recoverUntil=null;
    if(resetRest)m.restStreak=0;
    if(m.ch&&m.personalPC){m.ch.bound=false;if(resetRecovery)m.ch.recoverUntil=null}
  }
  function bind(h,m,minute,sourceId,source='Wounds bound'){
    if(!state(h,m).bleeding)return false;
    m.bound=true;
    prepare(h,m,minute);
    const fx=h.healthFx.find(e=>e.data.key==='bound');
    fx.sourceId=String(sourceId);
    fx.data.source=source;
    return true;
  }
  // A bleeding interval is (from,to]. Its cursor travels with this wound,
  // including when the bearer is left on another floor or changes scenes.
  function bleed(h,m,from,to){
    if(h.sharedBleed!=null||!state(h,m).bleeding||to<=from)return 0;
    prepare(h,m,from);
    const fx=h.healthFx.find(e=>e.data.key==='bleed');
    const last=Math.max(from,fx.data.throughMinute??Math.floor(fx.startedAt/10));
    const before=hpOf(h),loss=Math.min(before+10,Math.floor(to-last));
    if(loss<=0)return 0;
    fx.data.throughMinute=last+loss;
    fx.data.hp=before-loss;
    if(h===m&&m.hpCurrent==null&&m.hp!=null)m.hp=before-loss;
    else h.hpCurrent=before-loss;
    if(before-loss<=-10&&m!==h)m.dead=true;
    return loss;
  }
  function bleedRoster(list,holder,from,to){
    const died=[];
    for(const m of list){
      const h=holder(m);
      if(bleed(h,m,from,to)&&hpOf(h)<=-10){m.dead=true;died.push(m)}
    }
    return died;
  }
  function elapsed(ret,list,holder,minute,amount){
    if(!(amount>0))return [];
    const total=(+ret.bleedAcc||0)+amount,whole=Math.floor(total);
    ret.bleedAcc=total-whole;
    return whole?bleedRoster(list,holder,minute-whole,minute):[];
  }
  function recovery(m,minute,daysToOne=0){
    m.recoverUntil=minute+daysToOne*1440+week;
    return m.recoverUntil;
  }
  function settle(h,m,minute){
    const {hp,dead}=state(h,m);
    if(!dead&&(m.ko||hp<=0&&!m.recoverUntil))recovery(m,minute,Math.max(0,1-hp));
    m.ko=false;
  }
  function rested(m,was,hp,minute,days,adjustment){
    if(was>0||hp<=0)return;
    m.bound=false;
    const toOne=1-was+Math.max(0,-(adjustment||0)-(+m.restStreak||0));
    m.recoverUntil=Math.max(+m.recoverUntil||0,minute+week-Math.max(0,days-toOne)*1440);
  }
  function prepare(h,m,minute,restoreOwner){
    const old=h.healthFx||[],before=JSON.stringify(old),id=target(h,m);
    const prior=restoreOwner?E.list(restoreOwner,{history:true,targetId:id})
      .filter(e=>e.data.scope===scope(id)):[];
    let repaired=false;
    if(restoreOwner&&hpOf(h)>-10&&!m.dead){
      // A missing projection can be repaired from an active record. Explicit
      // clears and ended instances are never treated as a fresh wound.
      const live=k=>prior.find(e=>e.data.key===k&&e.endedAt===null)||
        old.find(e=>e.data.key===k&&e.endedAt===null&&!prior.some(p=>p.id===e.id));
      const blood=live('bleed');
      const embedded=blood&&old.find(e=>e.id===blood.id);
      if(embedded&&hpOf(h)<=0&&blood.data.throughMinute>(embedded.data.throughMinute??-1)&&
         blood.data.hp<hpOf(h)&&blood.data.hp>-10){
        if(h===m&&m.hpCurrent==null&&m.hp!=null)m.hp=blood.data.hp;
        else h.hpCurrent=blood.data.hp;
        repaired=true;
      }
      if(m.bound==null&&hpOf(h)<=0&&live('bound')){m.bound=true;repaired=true}
      const end=live('recovery')?.expiresAt;
      if(m.recoverUntil===undefined&&end>E.tick(minute)){m.recoverUntil=end/10;repaired=true}
    }
    const {hp,max,until,keys}=state(h,m,minute);
    if(!restoreOwner&&!h.healthFx&&!keys.length)return false;
    const ended=new Set(prior.filter(e=>e.endedAt!==null).map(e=>e.id));
    const diseases=new Map();
    for(const e of [...old,...prior]){
      if(e.data.key==='disease'&&e.endedAt===null&&!ended.has(e.id))diseases.set(e.id,e);
    }
    const rows=[...diseases.values()];
    if(!rows.length&&!keys.length&&!h.healthFx&&!prior.some(e=>e.endedAt===null))return false;
    for(const k of keys){
      const matches=e=>e.data.key===k&&e.endedAt===null&&!ended.has(e.id)&&
        (e.expiresAt===null||e.expiresAt>E.tick(minute));
      const end=k==='recovery'?until:null;
      let fx=prior.find(matches)||old.find(matches)||make(h,m,k,minute,id,'Wounds',end);
      const local=old.find(e=>e.id===fx.id);
      if(k==='bleed'&&local&&local.data.throughMinute>(fx.data.throughMinute??-1))fx=local;
      if(end!==null){
        fx.expiresAt=E.tick(end);
        fx.duration=fx.expiresAt-fx.startedAt;
      }
      if(Number.isFinite(hp))fx.data.hp=hp;
      if(Number.isFinite(max))fx.data.maxHp=max;
      rows.push(fx);
    }
    h.healthFx=rows;
    return repaired||before!==JSON.stringify(rows);
  }
  const rulings=new WeakMap();
  function publish(h,m,owner,minute){
    if(!h.healthFx)return;
    const {hp}=state(h,m,minute);
    const reason=m.dead||hp<=-10?'death':hp>0?'healed':m.bound?'wounds bound':
      h.sharedBleed===10?'awaiting entrance recovery':'condition changed';
    E.reconcile(owner,scope(target(h,m)),h.healthFx,minute,rulings.get(h)||reason);
    rulings.delete(h);
  }
  function stamp(h){
    return JSON.stringify((h.healthFx||[]).filter(e=>e.data.key!=='disease')
      .map(e=>[e.id,e.data.hp,e.data.throughMinute,e.expiresAt]));
  }
  // Shared expeditions use zero HP and an independent ten-round counter.
  // Only public wound facts are projected. Never send a private health book.
  function shared(unit,minute,legacy){
    const id=unit.id,old=unit.wounds||[],rows=[];
    const remaining=unit.recoveryEnd;
    if(old.length){
      E.validate(id,JSON.stringify({version:1,owner:id,through:E.tick(minute),records:old}));
      if(old.some(f=>f.targetId!==id||f.category!=='health'||f.data.scope!==scope(id)||
          f.type!=='health_'+f.data.key||f.status!=='active'))throw Error('Invalid shared wound');
    }
    function keep(key,source,until=null){
      let fx=old.find(e=>e.data.key===key&&e.expiresAt===(until===null?null:E.tick(until)));
      if(!fx){
        fx=make({_id:id},unit,key,minute,key==='bound'?unit.boundBy||id:id,source,until);
        if(legacy)fx.id='wound:'+JSON.stringify([legacy,id,key]);
      }
      fx.data.hp=unit.hp;
      fx.data.maxHp=unit.max;
      if(key==='out'||key==='bleed')fx.data.rounds=unit.bleed||0;
      rows.push(fx);
    }
    if(!unit.hp){
      if(legacy){
        const out=old.find(e=>e.data.key==='out');
        if(unit.bleed==null&&out)unit.bleed=out.data.rounds;
        if(unit.bound==null&&old.some(e=>e.data.key==='bound'))unit.bound=true;
      }
      keep('out','Shared expedition');
      if(unit.bound)keep('bound','Wounds bound');
      else if(unit.arms&&(unit.bleed||0)<10)keep('bleed','Shared expedition');
    }else delete unit.boundBy;
    if(remaining>minute)keep('recovery','Evacuated',remaining);
    if(rows.length)unit.wounds=rows;
    else delete unit.wounds;
  }
  function sharedRoster(s,minute,legacy){
    for(const h of s.heroes){
      shared(h,minute,legacy);
      for(const m of h.company||[])shared(m,minute,legacy);
    }
  }
  function receive(h,m,unit,minute){
    const id=target(h,m),incoming=unit.wounds||[];
    if(unit.hp>0)h.sharedBleed=null;
    else h.sharedBleed=unit.arms?unit.bleed||0:'awaiting';
    m.bound=!unit.hp&&!!unit.bound;
    const old=h.healthFx||[];
    for(const e of incoming){
      const k=e.data.key;
      if(k==='recovery')m.recoverUntil=e.expiresAt/10;
      const existing=old.find(x=>x.data.key===k&&x.endedAt===null&&
        (x.expiresAt===null||x.expiresAt>E.tick(minute)));
      if(existing){
        if(e.data.rounds!=null)existing.data.rounds=e.data.rounds;
        continue;
      }
      const fx=structuredClone(e);
      fx.targetId=id;
      fx.data.scope=scope(id);
      old.push(fx);
    }
    h.healthFx=old;
    prepare(h,m,minute);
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
    const {keys,hp,max,until}=state(h,m,minute);
    const list=h.healthFx||[],out=[];
    const text={injury:[(max-hp)+' HP below maximum','until healed'],
      out:['helpless and unable to act','until healed'],bleed:[Number.isInteger(h.sharedBleed)?'Shared expedition · '+h.sharedBleed+'/10 rounds':'losing blood until the wounds are bound','until bound'],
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
  return Object.freeze({stamp,sharedRoster,receive,state,fall,bind,bleed,bleedRoster,elapsed,recovery,settle,rested,prepare,publish,infection,resolve,poison,rows});
})();
