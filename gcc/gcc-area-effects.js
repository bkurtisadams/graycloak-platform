// EF9. Geometry stays in scene squares. The last local round is inclusive,
// but the persistent deadline is the first segment of the following minute.
globalThis.GHAreaEffects=(()=>{
  'use strict';
  const E=GHEffects;
  const names={prayer:'Prayer',stink:'Stinking cloud'};
  for(const [k,name] of Object.entries(names))E.define('area_'+k,{category:'area',name});
  E.define('scene_light',{category:'environment',name:'Fixed light',visibility:'gm'});
  E.define('scene_temperature',{category:'environment',name:'Local temperature',visibility:'gm'});

  // Combat holds a working copy for geometry checks. An engine-level
  // suppression, removal or expiry must take effect before the next save.
  const bindings=new Map();
  function attach(z){bindings.set(z.areaFx.id,new WeakRef(z));}
  E.subscribe(({effect})=>{
    if(effect.category!=='area')return;
    const z=bindings.get(effect.id)?.deref();
    if(z)z.areaFx=effect;
    if(!z||!['active','suppressed'].includes(effect.status))bindings.delete(effect.id);
  });

  function location(scene,level,dungeon,road){
    const key=scene==='dungeon'?(dungeon?.site?['site',dungeon.site]:['seed',dungeon?.seed]):
      scene==='road'?[road?.encounterId,road?.stagedAt]:null;
    return 'place:'+JSON.stringify([scene,level??null,key]);
  }
  const segment=c=>Math.min(9,Math.max(0,(c.seg||1)-1));
  const tick=c=>E.tick(c.minute,segment(c));
  const scope=c=>'zones:'+c.place;
  function live(z,c){
    if(!z.areaFx)return z.to>=c.round;
    return z.areaFx.status==='active'&&tick(c)<z.areaFx.expiresAt;
  }
  function make(z,c){
    const expires=E.tick(c.minute+z.to-c.round+1);
    z.areaFx=E.instance(c.owner,{type:'area_'+z.k,sourceId:String(z.casterId||'unknown'),
      targetId:c.place,duration:expires-tick(c),data:{scope:scope(c),key:z.k,
        x:z.x,y:z.y,r:z.r,source:z.src||'',level:z.lvl??null,round:c.round,
        segment:segment(c)+1}},tick(c));
    attach(z);
  }
  // Initiative can reset to segment one before another campaign minute
  // passes. Never re-publish a record before its original cast segment.
  function commit(c,s,records,reason){
    const at=records.reduce((n,e)=>Math.max(n,e.startedAt),tick(c));
    E.reconcile(c.owner,s,records,Math.floor(at/10),reason,at%10);
  }
  function publish(b,c,reason='removed'){
    if(!b.zones?.length&&!b.areaScope)return;
    if(b.areaScope&&b.areaScope!==scope(c))return;
    const records=[];
    b.zones=(b.zones||[]).filter(z=>{
      if(!Object.hasOwn(names,z.k))return true;
      if(z.to<c.round||z.areaFx&&z.areaFx.expiresAt<=tick(c))return false;
      if(!z.areaFx)make(z,c);
      const fx=z.areaFx;
      if(fx.data.scope!==scope(c)||!['active','suppressed'].includes(fx.status))return false;
      Object.assign(fx.data,{holes:z.holes||[],resistance:z.resistance||{},
        cleared:[...new Set([...(z.cleared||[]),...Array.from(z.clear||[],f=>GHMonsterEffects.id(f))])]});
      records.push(fx);
      return true;
    });
    b.areaScope=scope(c);
    commit(c,b.areaScope,records,reason);
  }
  function restore(b,c,foes){
    const s=scope(c);
    const existing=E.list(c.owner,{history:true,targetId:c.place}).filter(e=>e.data.scope===s);
    // Keep a live zone when its checkpoint arrived before the local index.
    const known=new Set(existing.map(e=>e.id));
    let recovered=false;
    for(const z of b.zones||[]){
      const fx=z.areaFx;
      if(!fx||known.has(fx.id)||fx.targetId!==c.place||fx.data.scope!==s||
         fx.endedAt!==null||fx.expiresAt<=tick(c))continue;
      known.add(fx.id);
      existing.push(fx);
      recovered=true;
    }
    // Old checkpoints predate IDs. Adopt once, even when the checkpoint
    // is replayed after a successful dispel or a later clock advance.
    const legacy=(b.zones||[]).filter(z=>!z.areaFx&&z.to>=c.round&&Object.hasOwn(names,z.k));
    b.zones=[];
    for(const fx of existing){
      if(!['active','suppressed'].includes(fx.status)||fx.expiresAt<=tick(c))continue;
      const d=fx.data,ids=new Set(d.cleared);
      b.zones.push({k:d.key,x:d.x,y:d.y,r:d.r,src:d.source,lvl:d.level,
        casterId:fx.sourceId==='unknown'?null:fx.sourceId,
        to:c.round+Math.ceil(fx.expiresAt/10)-c.minute-1,areaFx:fx,
        holes:d.holes,resistance:d.resistance,cleared:d.cleared,
        clear:new Set(foes.filter(f=>ids.has(f.effectTargetId)))});
      attach(b.zones.at(-1));
    }
    if(b.zones.length)b.areaScope=s;
    for(const [index,z] of legacy.entries()){
      const tag=JSON.stringify([index,z.k,z.src,z.x,z.y,z.to,b.round]);
      if(existing.some(e=>e.data.legacy===tag))continue;
      make(z,c);z.areaFx.data.legacy=tag;b.zones.push(z);
    }
    if(legacy.length||recovered)publish(b,c);
  }
  // Map and door saves own the GM settings. Reconcile only committed
  // changes, preserving a light's identity while it is extinguished.
  function environment(c,lights,temperature,actor){
    const s='environment:'+c.place;
    const old=E.list(c.owner,{targetId:c.place}).filter(e=>e.data.scope===s);
    if(!lights.length&&temperature==null&&!old.length)return;
    const records=[];
    function add(type,sourceId,data,status){
      const previous=old.find(e=>e.sourceId===sourceId);
      const fx=previous||E.instance(c.owner,{type,sourceId,targetId:c.place},tick(c));
      const changed=!previous||fx.status!==status||fx.data.fire!==data.fire||fx.data.value!==data.value;
      fx.data={scope:s,...data,changedAt:changed?tick(c):fx.data.changedAt,
        changedBy:changed?(actor||'unknown'):fx.data.changedBy};
      fx.status=status;records.push(fx);
    }
    for(const {key,x,y,r,fire,out} of lights)
      add('scene_light',key,{x,y,r:r??null,fire},out?'suppressed':'active');
    if(temperature!=null)add('scene_temperature','@temperatureF',{value:temperature,unit:'F'},'active');
    commit(c,s,records,'scene changed');
  }
  return Object.freeze({location,live,publish,restore,environment});
})();
