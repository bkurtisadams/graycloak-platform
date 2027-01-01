// EF4. Persist one timed instance on the affected actor and index it in that
// actor's campaign effects book. Combat still owns rolls, targeting and saves.
globalThis.GHCharacterSpells=(()=>{
  'use strict';
  const E=GHEffects;
  const defs=new Map();
  function register(k,type,name,modifiers=[],triggers=[]){
    type='spell_'+type;
    E.define(type,{name,category:'spell',modifiers,triggers});
    defs.set(k,type);
  }
  register('bless','bless','Bless',[{stat:'toHit',add:1}]);
  register('pfe','protection_from_evil','Protection from Evil',[
    {stat:'enemyToHit',add:-2,against:'evil'},{stat:'save',add:2,against:'evil'}]);
  register('shield','shield','Shield',[{stat:'armorClass',melee:4,missile:3,hurled:2,excludeRear:true}]);
  register('rfire','resist_fire','Resist Fire',[{stat:'save',against:'fire',add:3},{stat:'fireDamage',factor:0.5}]);
  register('haste','haste','Haste',[{stat:'movement',factor:2},{stat:'attacks',factor:2}]);
  register('str','strength','Strength');
  register('invis','invisibility','Invisibility',[
    {stat:'enemyToHit',add:-4},{stat:'save',add:4}],['attack','damagingSpell']);
  register('mirror','mirror_image','Mirror Image',[],['imageHit']);
  // Monster attacks belong to the victim's clock. Their category and the
  // monster flag keep them separate from dispellable character magic.
  const attacks=new Map([['shadowDrain','Shadow touch'],['petrified','Petrified'],['paralysis','Paralysis']]);
  for(const [key,name] of attacks){
    const type='monster_'+key;
    E.define(type,{name,category:'monster'});
    defs.set(key,type);
  }
  const tracked=e=>defs.has(e.k)&&!!e.monster===attacks.has(e.k);
  const record=e=>e.spellFx||e.lightFx;
  // Combat holds references to actor rows. Reflect engine changes without a
  // storage read on every attack preview or frame. Release ended instances.
  const attached=new Map();
  function attach(e){
    const id=e.spellFx.id;
    const refs=attached.get(id)||new Set();
    for(const ref of refs){
      const row=ref.deref();
      if(!row)refs.delete(ref);
      if(row===e)return;
    }
    refs.add(new WeakRef(e));
    attached.set(id,refs);
  }
  E.subscribe(({effect})=>{
    const refs=attached.get(effect.id);
    if(!refs)return;
    for(const ref of refs){
      const row=ref.deref();
      if(!row){refs.delete(ref);continue}
      row.spellFx=effect;
      row.off=effect.status==='suppressed';
      if(row.k==='mirror'&&effect.status!=='removed')row.n=effect.data.images;
      if(row.k==='str')row.n=effect.data.bonus;
    }
    if(!refs.size||['expired','removed'].includes(effect.status))attached.delete(effect.id);
  });
  function live(e,minute){
    const fx=record(e);
    if(!fx)return e.until>minute;
    return (fx.status==='active'||fx.status==='suppressed')&&
      (fx.expiresAt===null||fx.expiresAt>E.tick(minute));
  }
  function enabled(e,minute){
    const fx=record(e);
    return live(e,minute)&&(fx?fx.status==='active':!e.off);
  }
  function remaining(e,minute){
    const fx=record(e);
    return fx?(fx.expiresAt===null?null:Math.ceil((fx.expiresAt-E.tick(minute))/10)):e.until-minute;
  }
  // An old save only knows the remaining time and a caster label. Do not
  // assign the target as the caster when their identities are unknown.
  function sync(holder,owner,target,minute,reason='removed'){
    const scope='character-spells:'+target,records=[];
    const previous=reason==='restore'?new Map(E.list(owner,{history:true,targetId:target})
      .filter(f=>f.data.scope===scope).map(f=>[f.id,f])):null;
    for(const e of holder.fx||[]){
      if(!tracked(e))continue;
      if(e.k==='shadowDrain')e.expiries=e.expiries||[];
      if(!e.spellFx){
        if(!(e.until>minute)&&!(e.open&&e.until==null))continue;
        const sourceId=e.casterId||(e.src==='the GM'?'gm':'unknown');
        // A map sheet may have indexed this legacy row before its next actor save.
        const indexed=previous&&Array.from(previous.values()).find(f=>
          f.type===defs.get(e.k)&&f.sourceId===sourceId&&f.data.source===(e.src||'')&&
          f.expiresAt===(e.open?null:E.tick(e.until))&&
          (f.status==='active'||f.status==='suppressed'));
        e.spellFx=indexed||E.instance(owner,{type:defs.get(e.k),targetId:target,sourceId,
          duration:e.open?null:E.tick(e.until-minute),
          data:{scope,key:e.k,source:e.src||'',level:e.lvl??null}
        },E.tick(minute));
      }
      const prior=previous?.get(e.spellFx.id);
      if(prior){
        e.spellFx=prior;
        e.off=prior.status==='suppressed';
        if(e.k==='str')e.n=prior.data.bonus;
        if(e.k==='mirror')e.n=prior.data.images;
      }
      const fx=e.spellFx;
      if(!live(e,minute))continue;
      fx.status=e.off?'suppressed':'active';
      fx.targetId=target;
      fx.data.scope=scope;
      if(e.k==='shadowDrain'){
        fx.data.expiries=e.expiries.slice();
        fx.data.sources=e.sources||e.expiries.map(()=>fx.sourceId);
      }
      if(e.k==='mirror')fx.data.images=e.n??0;
      if(e.k==='str'){
        fx.data.bonus=e.n??0;
        fx.modifiers=[{stat:'strength',add:fx.data.bonus}];
      }
      // Keep the old sheet properties as projections for combat and exports.
      e.until=fx.expiresAt===null?null:fx.expiresAt/10;
      attach(e);
      records.push(fx);
    }
    E.reconcile(owner,scope,records,minute,reason);
  }
  function setMinutes(e,minute,mins){
    if(!Number.isFinite(mins))throw Error('Invalid spell duration');
    e.until=minute+Math.max(1,Math.round(mins));
    if(tracked(e)){
      e.open=false;
      if(e.spellFx){
        e.spellFx.expiresAt=E.tick(e.until);
        e.spellFx.duration=e.spellFx.expiresAt-e.spellFx.startedAt;
      }
    }
  }
  return Object.freeze({tracked,live,enabled,remaining,sync,setMinutes});
})();
