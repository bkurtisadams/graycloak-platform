// EF11. Shared encounters have one writer. Party cards are read-only views
// of individual books and must never feed back into combat or actor saves.
globalThis.GHPartyEffects=(()=>{
  'use strict';
  const E=GHEffects;
  const spells=new Set(['sleep','hold person','protection from evil','shield','bless']);
  const type=k=>'shared_'+k.replaceAll(' ','_');
  for(const k of spells)E.define(type(k),{category:'shared',name:k,visibility:'party'});
  function requireValid(ok){if(!ok)throw Error('Invalid party effect snapshot')}
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const at=(b,r,seg=0)=>{
    requireValid(natural(r)&&natural(seg)&&seg<=10);
    return E.tick(b.effectBase+r)+seg;
  };
  // Opening segments end at round one, segment zero.
  const current=b=>at(b,b.round,b.round===0&&b.ambush?10-b.ambush.max+b.seg:b.seg);
  function cast(s,row,sourceId,legacyId){
    const b=s.battle;
    requireValid(spells.has(row.key));
    b.effectBase??=Math.max(0,(typeof nowAbs==='function'?nowAbs():globalThis.GHTime?.startAbs||0)-b.round);
    const start=current(b);
    row.effect=E.instance(row.id,{type:type(row.key),sourceId,
      duration:at(b,row.until,row.seg)-start,data:{migrated:!!legacyId}},start);
    if(legacyId)row.effect.id=legacyId;
  }
  // Shared weapon recovery counts combat rounds only. Walking can advance
  // the expedition minute independently. Keep an absolute start and a round
  // trigger instead of inventing an expiry during exploration.
  const recovery={charge:'Charge recovery',reload:'Reloading'};
  for(const [k,name] of Object.entries(recovery))
    E.define(type(k),{name,category:'shared',visibility:'party',triggers:['combatRound']});
  function delay(s,unit,key,rounds,legacy){
    const start=E.tick((s.modifierBase||0)+s.rounds);
    const fx=E.instance(unit.id,{type:type(key),sourceId:unit.id,
      data:{key,rounds,untilRound:s.rounds+rounds,migrated:!!legacy}},start);
    if(legacy)fx.id='legacy:'+JSON.stringify([legacy,unit.id,key,s.rounds]);
    unit.roundEffects=(unit.roundEffects||[]).filter(x=>x.type!==fx.type);
    unit.roundEffects.push(fx);
  }
  function normalizeRecovery(s,scope){
    const records=[];
    for(const unit of [...s.heroes,...s.heroes.flatMap(h=>h.company||[]),...s.monsters]){
      for(const key of Object.keys(recovery)){
        const field=key+'Until';
        if(!Object.hasOwn(unit,field))continue;
        if(unit[field]>s.rounds&&!unit.roundEffects?.some(e=>e.type===type(key)))
          delay(s,unit,key,unit[field]-s.rounds,scope);
        delete unit[field];
      }
      if(!unit.roundEffects)continue;
      const known=new Set();
      unit.roundEffects=unit.roundEffects.filter(e=>{
        const k=e.data?.key;
        requireValid(Object.hasOwn(recovery,k)&&!known.has(k)&&e.type===type(k)&&
          e.targetId===unit.id&&e.sourceId===unit.id&&e.category==='shared'&&e.status==='active'&&
          e.duration===null&&natural(e.data.untilRound)&&natural(e.data.rounds)&&
          e.data.rounds>0&&e.data.rounds<=(k==='charge'?10:2)&&e.data.untilRound<=s.rounds+e.data.rounds);
        known.add(k);
        records.push(e);
        return e.data.untilRound>s.rounds;
      });
      if(!unit.roundEffects.length)delete unit.roundEffects;
    }
    if(records.length)E.validate('recovery',JSON.stringify({version:1,owner:'recovery',
      through:E.tick((s.modifierBase||0)+s.rounds),records}));
  }
  function normalize(s,scope,minute){
    normalizeRecovery(s,scope);
    const b=s.battle;
    if(!b||b.effects==null)return;
    requireValid(Array.isArray(b.effects));
    if(!b.effects.length)return;
    requireValid(natural(b.round)&&natural(s.rounds)&&natural(b.seg??0));
    const targets=new Set([...s.heroes,...s.heroes.flatMap(h=>h.company||[]),...s.monsters].map(p=>p.id));
    const pairs=new Set(),records=[];
    const legacy=b.effects.every(e=>!Object.hasOwn(e,'effect'));
    requireValid(legacy||natural(b.effectBase));
    for(const row of b.effects){
      const pair=JSON.stringify([row.id,row.key]);
      requireValid(targets.has(row.id)&&spells.has(row.key)&&!pairs.has(pair));
      pairs.add(pair);
      if(!Object.hasOwn(row,'effect')){
        requireValid(legacy);
        // Legacy saves have no cast time. Record only the remaining interval.
        b.effectBase??=Math.max(0,(minute||globalThis.GHTime?.startAbs||0)-b.round);
        cast(s,row,'legacy','legacy:'+JSON.stringify([scope,s.rounds,row.id,row.key]));
      }
      const e=row.effect;
      requireValid(natural(b.effectBase)&&e?.type===type(row.key)&&e.targetId===row.id&&
        e.category==='shared'&&e.status==='active'&&e.expiresAt===at(b,row.until,row.seg)&&
        (row.until>b.round||row.until===b.round&&row.seg>b.seg));
      records.push(e);
    }
    E.validate('battle',JSON.stringify({version:1,owner:'battle',through:current(b),records}));
  }

  // Only fixed public labels. No names supplied by players, GM notes, item
  // identifiers, sources, modifiers or private metadata cross this boundary.
  const labels=new Map(Object.entries({
    spell_bless:'Bless',spell_protection_from_evil:'Protection from Evil',spell_shield:'Shield',
    spell_resist_fire:'Resist Fire',spell_haste:'Haste',spell_strength:'Strength',
    spell_invisibility:'Invisibility',spell_mirror_image:'Mirror Image',spell_light:'Light',
    monster_shadowDrain:'Shadow touch',monster_petrified:'Petrified',monster_paralysis:'Paralysis',
    health_injury:'Wounded',health_out:'Unconscious',health_bleed:'Bleeding',health_bound:'Wounds bound',
    health_recovery:'Injury recovery',health_disease:'Serious disease',health_poison:'Poison exposure',
    rest_exhaustion:'Exhausted',rest_review:'Pushed on while exhausted',rest_missed:'Missed sleep',
    rest_watch:'On watch',rest_sleep:'Sleep',rest_rest:'Rest',rest_study:'Spell study',rest_recovery:'March recovery',
    torch_light:'Torch',lantern_light:'Lantern'
  }));
  function project(id,rows){
    return JSON.stringify(rows.filter(e=>labels.has(e.type)&&e.visibility!=='gm'&&
      (e.targetId===id||['torch_light','lantern_light'].includes(e.type)))
      .map(({id,type,status,startedAt,expiresAt})=>({id,type,status,startedAt,expiresAt}))
      .sort((a,b)=>a.id.localeCompare(b.id)));
  }
  function read(data,uid){
    requireValid(data.uid===uid&&natural(data.revision)&&data.revision>0&&natural(data.minute));
    const seen=new Set(),rows=JSON.parse(data.payload);
    requireValid(Array.isArray(rows));
    for(const e of rows){
      requireValid(typeof e.id==='string'&&e.id.length&&!seen.has(e.id)&&labels.has(e.type)&&
        ['active','suppressed'].includes(e.status)&&natural(e.startedAt)&&e.startedAt<E.tick(data.minute+1)&&
        (e.expiresAt===null||natural(e.expiresAt)&&e.expiresAt>e.startedAt));
      seen.add(e.id);
    }
    return rows;
  }
  function watch(db,ref,me,notify,camp){
    const seats=new Map();
    let party;
    const current=x=>seats.get(x.id)===x;
    const local=x=>current(x)&&me()===x.uid&&
      (typeof ADNDWhere==='undefined'||!ADNDWhere.camp()||ADNDWhere.camp()===camp)&&String((typeof CUR!=='undefined'?CUR:null)?._id||
      globalThis.GCC_ACTIVE_PC?._id||'')===x.id;
    function schedule(x,delay=60){
      if(!local(x))return;
      clearTimeout(x.timer);
      x.timer=setTimeout(()=>publish(x),delay);
    }
    async function publish(x){
      if(!local(x)||!x.ready)return;
      if(x.busy){x.pending=true;return}
      x.busy=true;
      try{
        await GHSave.ready;
        if(!local(x)||globalThis.GHEffectSync&&!GHEffectSync.publishable(x.id))return;
        const payload=project(x.id,E.list(x.id)),minute=GHTime.latest([x.id]);
        const expected=x.rev;
        if(minute<x.minute||payload===x.payload&&minute===x.minute)return;
        const data={uid:x.uid,revision:expected+1,minute,payload};
        read(data,x.uid);
        const saved=await db.runTransaction(async tx=>{
          const doc=await tx.get(x.ref);
          if(!local(x)||(doc.exists?doc.data().revision:0)!==expected||
             globalThis.GHEffectSync&&!GHEffectSync.publishable(x.id))return;
          tx.set(x.ref,data);
          return true;
        });
        // A second edit can land before the listener echoes this commit.
        if(saved&&current(x)&&x.rev===expected){
          Object.assign(x,{rev:data.revision,minute,payload,rows:read(data,x.uid)});
          notify();
        }
        x.failures=0;
      }catch(err){
        console.warn('Party effects could not sync',err);
        if(++x.failures<=3)schedule(x,1000*x.failures);
      }finally{
        x.busy=false;
        if(x.pending){x.pending=false;schedule(x)}
      }
    }
    function add(id,uid){
      const x={id,uid,ref:ref.collection('effects').doc(id),rev:0,minute:0,rows:[],failures:0};
      seats.set(id,x);
      x.off=x.ref.onSnapshot({includeMetadataChanges:true},doc=>{
        if(!current(x)||doc.metadata.fromCache||doc.metadata.hasPendingWrites)return;
        const data=doc.exists?doc.data():null,first=!x.ready;
        if(data&&data.revision<=x.rev)return;
        try{
          x.rows=data?read(data,uid):[];
          x.rev=data?.revision||0;x.minute=data?.minute||0;
          x.payload=data?.payload||'[]';x.ready=true;
        }catch(err){console.warn('Party effects rejected',err);return}
        notify();
        // An idle second browser must never clear a live owner's effects.
        if(first&&local(x)&&(!data||x.changed||globalThis.GHEffectSync?.confirmed(id)||GHTime.latest([id])>x.minute))schedule(x);
      },err=>{
        if(!current(x))return;
        // A departing seat can lose read access before the roster arrives.
        x.ready=false;x.rows=[];clearTimeout(x.timer);notify();
        if(err.code!=='permission-denied')console.warn('Party effects unavailable',err);
        else setTimeout(()=>{
          if(current(x))console.warn('Check party membership and EF11 Firestore rules.',err);
        },1500);
      });
    }
    const off=E.subscribe(({owner})=>{
      const x=seats.get(owner);
      if(x&&local(x)){x.changed=true;schedule(x)}
    });
    const detach=globalThis.GHEffectSync?.committed(id=>{
      const x=seats.get(id);
      if(x&&local(x)){x.changed=true;schedule(x)}
    });
    function update(p){
      party=p;
      const members=p?.members||{},joined=Object.values(members).includes(me());
      for(const [id,x] of seats)if(!joined||members[id]!==x.uid){
        seats.delete(id);clearTimeout(x.timer);x.off();
      }
      if(joined)for(const [id,uid] of Object.entries(members))if(!seats.has(id))add(id,uid);
    }
    function decorate(cards){
      const out={...cards};
      for(const [id,x] of seats)if(cards[id]&&x.rows.length){
        const now=E.tick(Math.max(x.minute,party?.clock?.abs||0));
        const sharedEffects=x.rows.filter(e=>e.expiresAt===null||e.expiresAt>now)
          .map(e=>labels.get(e.type)+(e.status==='suppressed'?' (suppressed)':'')+
            (e.expiresAt===null?'':' '+Math.ceil((e.expiresAt-now)/10)+' min')).join(', ');
        out[id]={...cards[id],sharedEffects};
      }
      return out;
    }
    return {update,decorate,stop(){detach?.();off();update(null)}};
  }
  return Object.freeze({watch,cast,normalize,project,read,delay});
})();
