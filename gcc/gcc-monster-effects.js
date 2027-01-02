// EF5. The combat scheduler uses inclusive round/segment limits. The campaign
// timeline stores the first tick after each limit, in tenths of a minute.
globalThis.GHMonsterEffects=(()=>{
  'use strict';
  const E=GHEffects,refs=new Map();
  const names={sleep:'Asleep',held:'Held',out:'Unconscious',stunned:'Stunned',
    entangled:'Entangled',retching:'Retching',choking:'Choking',webbed:'Webbed',
    hypnotised:'Hypnotised',blind:'Blinded',slowed:'Slowed',lit:'Faerie fire',
    turned:'Turned',charmed:'Charmed',command:'Command',prone:'Prone',
    constrict:'Constricting',routed:'Broken morale',reload:'Reloading',chargeRest:'Charge recovery'};
  const triggers={hypnotised:['damage'],command:['nextAction'],prone:['rise'],
    constrict:['outOfReach','combatEnd'],routed:['rally','combatEnd']};
  for(const [key,name] of Object.entries(names))
    E.define('foe_'+key,{name,category:'monster',triggers:triggers[key]||[]});
  const id=f=>f.effectTargetId??=('foe:'+E.newId());
  const active=e=>!e.foeFx||e.foeFx.status==='active';
  const live=e=>active(e)||e.foeFx.status==='suppressed';
  const start=c=>E.tick(c.minute);
  const at=c=>start(c)+Math.max(0,Math.min(9,(c.seg||1)-1));
  const committed=c=>E.combatTick(c.owner,c.minute,at(c)-start(c));
  function expired(e,c){
    return e.foeFx?.status==='expired'||(e.foeFx?.expiresAt!=null&&at(c)>=e.foeFx.expiresAt)||
      (e.seg!=null?c.round*10+(c.seg||1)>e.seg:e.to!=null&&c.round>e.to);
  }
  function attach(f,e){
    refs.set(e.foeFx.id,{target:new WeakRef(f),row:new WeakRef(e)});
  }
  E.subscribe(({effect})=>{
    const ref=refs.get(effect.id);
    if(!ref)return;
    const e=ref.row.deref(),f=ref.target.deref();
    if(!e||!f){refs.delete(effect.id);return}
    e.foeFx=effect;
    if(e.k==='turned'||e.k==='routed')f.routing=!!f.fx?.some(x=>['turned','routed'].includes(x.k)&&active(x));
    if(e.k==='charmed')f.charmed=active(e);
    if(!live(e))refs.delete(effect.id);
  });
  function make(f,e,c){
    const now=committed(c),targetId=id(f),end=e.seg!=null?e.seg-c.round*10:
      e.to!=null?(e.to-c.round+1)*10:null;
    if(end!=null&&start(c)+end<=now)return false;
    const {k,src,casterId,...details}=e;
    e.foeFx=E.instance(c.owner,{type:'foe_'+k,sourceId:casterId||'unknown',targetId,
      duration:end===null?null:start(c)+end-now,
      data:{scope:targetId,key:k,source:src||'',round:c.round,segment:c.seg||1,
        name:f.name||'',group:f.gid??null,index:f.i??null,...details}},now);
    attach(f,e);
    return true;
  }
  function publish(f,c,reason){
    const records=f.fx.filter(e=>e.foeFx&&live(e)).map(e=>e.foeFx);
    E.reconcile(c.owner,id(f),records,c.minute,reason,committed(c)-start(c));
  }
  function add(f,k,o,c){
    const e={k,...o};
    if(!make(f,e,c))return null;
    f.fx=(f.fx||[]).filter(x=>x.k!==k&&live(x));
    f.fx.push(e);
    if(k==='routed')f.routing=true;
    publish(f,c,'replaced');
    return e;
  }
  function drop(f,key,c,reason='removed'){
    if(!f?.fx?.length)return;
    const keep=f.fx.filter(e=>typeof key==='function'?!key(e):e.k!==key);
    if(keep.length===f.fx.length)return;
    f.fx=keep;
    publish(f,c,reason);
  }
  // Checkpoints keep combat coordinates. A fresh initiative sequence must
  // instead project deadlines relative to the new round counter.
  function restore(f,c,rebase=false){
    if(!f.fx?.length&&!f.effectTargetId)return;
    const target=id(f);
    const saved=new Map(E.list(c.owner,{history:true,targetId:target})
      .filter(x=>x.data.scope===target).map(x=>[x.id,x]));
    f.fx??=[];
    // Prefer the current cast for each condition over a partial checkpoint.
    const recovered=new Set();
    for(const fx of saved.values()){
      if(f.dead||fx.endedAt!==null)continue;
      const {scope,key,source,round,segment,name,group,index,...details}=fx.data;
      f.fx=f.fx.filter(e=>e.k!==key);
      f.fx.push({...details,k:key,src:source,casterId:fx.sourceId,foeFx:fx});
      recovered.add(fx.id);
    }
    f.fx=f.fx.filter(e=>{
      if(f.dead)return false;
      if(!e.foeFx)return make(f,e,c);
      const fx=e.foeFx=saved.get(e.foeFx.id)||e.foeFx;
      if(!live(e)||fx.expiresAt!==null&&fx.expiresAt<=at(c)){
        if(e.k==='turned'||e.k==='routed')f.routing=false;
        if(e.k==='charmed')f.charmed=false;
        return false;
      }
      if((rebase||recovered.has(fx.id))&&fx.expiresAt!==null){
        const ticks=fx.expiresAt-start(c);
        if(e.seg!=null)e.seg=c.round*10+ticks;
        else{
          const to=c.round+Math.ceil(ticks/10)-1;
          if(e.from!=null)e.from+=to-e.to;
          e.to=to;
        }
      }
      if(e.k==='turned'||e.k==='routed')f.routing=!!f.fx?.some(x=>['turned','routed'].includes(x.k)&&active(x));
      if(e.k==='charmed')f.charmed=active(e);
      attach(f,e);
      return true;
    });
    // A scene snapshot may precede a newer combat checkpoint. A partial
    // restore must never close other effects belonging to that checkpoint.
    if(f.dead)publish(f,c,'death');
    else if(f.fx.some(e=>!saved.has(e.foeFx.id))||[...saved.values()].some(e=>e.endedAt===null&&e.expiresAt!==null&&e.expiresAt<=at(c))){
      const records=new Map([...saved].filter(([,r])=>['active','suppressed'].includes(r.status)));
      for(const e of f.fx)records.set(e.foeFx.id,e.foeFx);
      E.reconcile(c.owner,id(f),[...records.values()],c.minute,'restore',committed(c)-start(c));
    }
  }
  // Pre-EF16 checkpoints contain actual actor references. Keep only stable
  // identities in effect metadata, never an actor graph or a fallback victim.
  function migrate(f,c,actorId){
    const legacy=f.cmd||f.prone||f.constricting||f.reloadTo!=null||f.lastCharge!=null||
      (f.routing&&!f.fx?.some(e=>['turned','routed'].includes(e.k)));
    if(!legacy)return false;
    const self=id(f),casterId=f.cmdBy?actorId(f.cmdBy):'unknown';
    function adopt(k,data){
      if(!f.dead&&!f.fx?.some(e=>e.k===k))add(f,k,data,c);
    }
    if(f.cmd)adopt('command',{word:f.cmd,casterId,src:'Command'});
    if(f.prone)adopt('prone',{casterId,src:'Knocked down'});
    if(f.constricting&&f.constrictOn)adopt('constrict',{victimId:actorId(f.constrictOn),casterId:self,src:f.name});
    if(f.routing&&!f.fx?.some(e=>e.k==='turned'))adopt('routed',{casterId:self,src:'Morale'});
    if(f.reloadTo>c.round)adopt('reload',{casterId:self,src:'Missile weapon',to:f.reloadTo-1});
    if(f.lastCharge+10>c.round)adopt('chargeRest',{casterId:self,src:'Charge',to:f.lastCharge+9});
    for(const k of ['cmd','cmdBy','prone','constricting','constrictOn','lastCharge','reloadTo'])delete f[k];
    return true;
  }
  return Object.freeze({id,active,expired,add,drop,restore,migrate});
})();
