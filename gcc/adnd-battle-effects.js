// EF16. Only conditions that belong to this encounter live on the checkpoint.
// Declarations, initiative and movement paths still belong to the scheduler.
const BattleEffects=(()=>{
  'use strict';
  const E=GHEffects;
  E.define('combat_charge',{name:'Charge recovery',category:'combat'});
  E.define('combat_rout',{name:'Broken morale',category:'combat',triggers:['down','combatEnd']});
  const scope=id=>'battle:'+id;
  const owner=w=>String(w.personalPC?w.ch._id:CUR._id);
  const rows=w=>(CB?.actorEffects||[]).filter(e=>e.targetId===fxActorId(w)&&e.endedAt===null);
  const atAction=(w,c)=>E.combatTick(owner(w),c.minute,Math.max(0,Math.min(9,c.seg-1)));
  function publish(w,reason){
    const c=foeClock();
    E.reconcile(owner(w),scope(fxActorId(w)),rows(w),c.minute,reason,atAction(w,c)%10);
  }
  E.subscribe(({effect})=>{
    if(effect.category!=='combat'||!CB?.actorEffects)return;
    const i=CB.actorEffects.findIndex(e=>e.id===effect.id);
    if(i<0)return;
    CB.actorEffects[i]=effect;
    const w=battleActor(effect.targetId);
    if(w&&effect.type==='combat_rout')w.routing=effect.status==='active';
  });
  function apply(w,key,rounds=null){
    const c=foeClock(),id=fxActorId(w),at=atAction(w,c);
    const duration=rounds===null?null:E.tick(c.minute+rounds)-at;
    const fx=E.instance(owner(w),{type:'combat_'+key,sourceId:id,targetId:id,duration,
      data:{key,scope:scope(id),round:c.round,segment:c.seg}},at);
    CB.actorEffects=(CB.actorEffects||[]).filter(e=>e.endedAt===null&&(e.targetId!==id||e.type!==fx.type));
    CB.actorEffects.push(fx);
    publish(w,'replaced');
  }
  function nextCharge(w){
    const fx=rows(w).find(e=>e.type==='combat_charge'&&e.status==='active');
    return fx?CB.round+Math.max(0,Math.ceil(fx.expiresAt/10)-foeClock().minute):0;
  }
  function down(w){
    if(!CB||!rows(w).some(e=>e.type==='combat_rout'))return;
    CB.actorEffects=CB.actorEffects.filter(e=>e.targetId!==fxActorId(w)||e.type!=='combat_rout');
    w.routing=false;
    publish(w,'down');
  }
  function end(){
    for(const w of [ME0,...CB.allies]){
      if(!rows(w).length)continue;
      CB.actorEffects=CB.actorEffects.filter(e=>e.targetId!==fxActorId(w));
      publish(w,'combat ended');
    }
  }
  function restore(){
    let migrated=false;
    for(const w of [ME0,...CB.allies]){
      const id=fxActorId(w),old=w===ME0?CB:w;
      const saved=E.list(owner(w),{history:true,targetId:id}).filter(e=>e.data.scope===scope(id));
      const missing=rows(w).filter(e=>!saved.some(x=>x.id===e.id));
      const live=saved.filter(e=>e.endedAt===null);
      const restored=live.concat(missing.filter(e=>!live.some(x=>x.type===e.type)));
      const hadRout=rows(w).some(e=>e.type==='combat_rout');
      CB.actorEffects=(CB.actorEffects||[]).filter(e=>e.targetId!==id).concat(restored);
      if(missing.length)publish(w,'restore');
      if(hadRout||restored.some(e=>e.type==='combat_rout'))
        w.routing=restored.some(e=>e.type==='combat_rout'&&e.status==='active');
      else if(w!==ME0&&w.routing){apply(w,'rout');migrated=true}
      if(old.lastCharge!=null){
        const remaining=old.lastCharge+10-CB.round;
        if(remaining>0&&!restored.some(e=>e.type==='combat_charge'))apply(w,'charge',remaining);
        delete old.lastCharge;
        migrated=true;
      }
    }
    return migrated;
  }
  return Object.freeze({charge:w=>apply(w,'charge',10),rout:w=>apply(w,'rout'),nextCharge,down,end,restore});
})();
