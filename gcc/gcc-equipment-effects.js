// EF8. The existing item rules decide what works. One persistent instance
// follows each equipped source on a wearer. Never apply its bonus twice.
globalThis.GHEquipmentEffects=(()=>{
  'use strict';
  const E=GHEffects;
  const labels={armor:'Worn armor',shield:'Shield',protection:'Worn protection',
    weapon:'Weapon powers',neutralized:'Artifact powers suppressed',load:'Encumbrance'};
  for(const [key,name] of Object.entries(labels))
    E.define('gear_'+key,{name,category:'equipment'});
  function identify(c){
    for(const r of c.items||[])if(r&&!r._id&&(r.worn||r.itemRules||r.magic||
      ['weapon','ranged','armor','shield'].includes(r.notes)||ADNDProtection.worn(r)))
      r._id=E.newId();
  }
  // Resolve one snapshot with the same slot winners and command, charge,
  // race, class and conditional target checks as combat.
  function snapshot(c,o,minute){
    const P=ADNDProtection,R=ADNDItemRules,src={overflow:new Set()};
    const p=P.profile(c,()=>minute,src),chosen=o.weapon&&R.owned(c,o.weapon);
    const rows=new Map();
    function add(key,r,modifiers,extra={},enabled=modifiers.length>0){
      const sourceId=String(r._id);
      rows.set(key+':'+sourceId,{key,sourceId,hidden:!!r.unid,
        status:enabled?'active':'suppressed',modifiers,extra});
    }
    for(const r of c.items||[]){
      if(!r?._id||r.treasure)continue;
      const live=!R.inactive(r,minute);
      if(!live)add('neutralized',r,[],{until:r.itemRules.until},true);
      if(r.away||r.in||r._nocarry)continue;
      if(r===src.armor){
        add('armor',r,[{stat:'baseAC',value:Number(c.acBase===""?10:c.acBase??10)},{stat:'ac',add:-p.bonus}],
          {blocksRingAC:p.blocked});
      }else if(r===src.shield){
        const up=o.shieldUp&&!!Number(c.acShieldAdj);
        add('shield',r,up?[{stat:'ac',add:Number(c.acShieldAdj)-p.shieldBonus}]:[]);
      }
      const e=P.effects(r);
      if(e&&P.worn(r)){
        const mods=[],slot=P.slot(r);
        if(live&&!src.overflow.has(r)){
          const ac=n=>{if(n)mods.push({stat:'ac',add:-n})};
          const save=n=>{if(n)mods.push({stat:'save',add:n})};
          if(e.kind==='fire')mods.push({stat:'fireResistance',value:true});
          else if(src.band===r){if(!p.blocked)ac(e.ac);save(e.save)}
          else if(src.brace===r){
            if(!p.armored&&10-e.ac<Number(c.acBase!==''?c.acBase??10:10))
              mods.push({stat:'baseAC',value:10-e.ac,shieldless:true});
            save(e.save);
          }else{
            if(src.extraAC===r)ac(e.ac);
            if(src.extraSave===r)save(e.save);
          }
        }
        add('protection',r,mods,{slot});
      }
      if(chosen===r){
        const x=r.itemRules?.combat||{},base=o.magicOf(r.name);
        if(!base&&!x.bonus&&!x.abilities?.length&&!x.on20&&!x.keen&&!R.weaponFire(x))continue;
        const power=R.weaponPower(c,r,base,minute),mods=[];
        if(power.allowed){
          if(power.bonus)mods.push({stat:'attack',add:power.bonus},{stat:'damage',add:power.bonus});
          if(R.weaponFire(x))mods.push({stat:'fireResistance',value:true});
          for(const k of ['versus','meleePowers','throwPowers'])
            if(power[k])mods.push({stat:k,value:power[k]});
          if(x.on20)mods.push({stat:'natural20',value:x.on20});
        }
        add('weapon',r,mods,{charges:x.charges??null});
      }
    }
    return rows;
  }
  function sync(c,owner,targetId,minute,o){
    if(!c||!Array.isArray(c.items))return;
    const scope='equipment:'+targetId;
    const previous=E.list(owner,{targetId}).filter(e=>e.data.scope===scope);
    const rows=snapshot(c,o,minute),records=[];
    // An artifact returning to service can change several winners at once.
    // Store only changes at known deadlines, never the inventory or command words.
    const deadlines=[...new Set([...rows.values()].filter(x=>x.key==='neutralized')
      .map(x=>x.extra.until))].sort((a,b)=>a-b);
    const future=deadlines.map(at=>[at,snapshot(c,o,at)]);
    const L=o.load;
    if(L&&L.cat&&L.cat!=='normal')rows.set('load',{key:'load',sourceId:targetId,
      status:'active',modifiers:[{stat:'movement',value:L.move}],extra:{category:L.cat,weight:L.w}});
    for(const [key,r] of rows){
      const type='gear_'+r.key,sourceId=r.sourceId;
      const old=previous.find(e=>e.type===type&&e.sourceId===sourceId);
      const until=r.key==='neutralized'?r.extra.until:null;
      const data={scope,key:r.key,...r.extra},visibility=r.hidden?'gm':'owner';
      let last=r;
      for(const [at,next] of future){
        const state=next.get(key);
        if(!state||JSON.stringify(last)===JSON.stringify(state))continue;
        (data.changes??=[]).push({at:E.tick(at),status:state.status,modifiers:state.modifiers,extra:state.extra});
        last=state;
      }
      const fx=old||E.instance(owner,{type,sourceId,targetId},E.tick(minute));
      fx.expiresAt=until==null?null:E.tick(until);
      fx.duration=fx.expiresAt===null?null:fx.expiresAt-fx.startedAt;
      Object.assign(fx,{data,visibility,modifiers:r.modifiers,status:r.status});
      records.push(fx);
    }
    if(records.length||previous.length)E.reconcile(owner,scope,records,minute,'equipment changed');
  }
  function advance(e,until,owner,events){
    if(e.category!=='equipment'||!e.data.changes)return;
    while(e.data.changes.length&&e.data.changes[0].at<=until){
      const next=e.data.changes.shift(),was=e.status;
      if(!e.data.changes.length)delete e.data.changes;
      Object.assign(e.data,next.extra);
      e.status=next.status;e.modifiers=next.modifiers;
      const kind=was===e.status?'update':e.status==='active'?'resume':'suppress';
      events.push({owner,kind,at:next.at,effect:JSON.parse(JSON.stringify(e))});
      if(!e.data.changes)break;
    }
  }
  return Object.freeze({identify,sync,advance});
})();
