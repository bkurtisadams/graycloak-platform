// EF7. Field books own the march rules. Only completed intervals enter the
// history. The clock alone cannot supply rest or clear exhaustion.
globalThis.GHRestEffects=(()=>{
  'use strict';
  const E=GHEffects;
  const names={exhaustion:'Exhausted',review:'Pushed on while exhausted',missed:'Missed sleep',
    watch:'On watch',sleep:'Sleep',rest:'Rest',study:'Spell study',recovery:'March recovery'};
  for(const [key,name] of Object.entries(names))E.define('rest_'+key,{name,category:'rest'});
  const ongoing='endurance';
  const active=b=>!!(b.march?.exhausted||b.march?.pending||Object.keys(b.sleepless||{}).length);
  function sync(owner,b,at,reason='rest completed'){
    if(!Number.isSafeInteger(at))return;
    const m=b.march||{},old=E.list(owner).filter(e=>e.data.scope===ongoing),rows=[];
    // A retried travel leg can begin before the last committed midnight.
    if(old.some(e=>e.startedAt>E.tick(at)))return;
    function add(key,targetId,from,source,details){
      const data={scope:ongoing,key,source,...details};
      const fx=old.find(e=>e.targetId===targetId&&e.data.key===key);
      if(fx){fx.data=data;rows.push(fx);return}
      const start=Number.isSafeInteger(from)&&from<=at?from:at;
      rows.push(E.instance(owner,{type:'rest_'+key,sourceId:targetId,targetId,data},E.tick(start)));
    }
    if(m.exhausted){
      const last=m.last?.exhausted?m.last:null;
      add('exhaustion',owner,last?.resolvedAt,'Forced march',{
        roll:last?.roll??null,peak:last?.peak??null,
        restStart:m.rest?.start??null,restMinutes:m.rest?m.rest.end-m.rest.start:0});
    }
    if(m.pending)add('review',owner,m.pending.at,'Forced march',{minutes:m.pending.minutes});
    for(const [id,x] of Object.entries(b.sleepless||{})){
      if(x?.count>0)add('missed',id==='pc'?owner:id,at,'Night watch or travel',{night:x.night,count:x.count});
    }
    if(rows.length||old.length)E.reconcile(owner,ongoing,rows,at,reason);
  }
  function block(list,key,from,to){
    if(to<=from)return;
    const last=list.at(-1);
    if(last?.key===key&&last.to===from)last.to=to;
    else list.push({key,from,to});
  }
  function history(owner,targetId,source,blocks,interrupted=false){
    if(!blocks.length)return;
    const scope='rest-log:'+targetId;
    const seen=new Set(E.list(owner,{history:true,targetId}).filter(e=>e.data.scope===scope)
      .map(e=>[e.type,e.startedAt,e.expiresAt].join('/')));
    const rows=[];
    for(const {key,from,to} of blocks){
      if(!(to>from)||seen.has(['rest_'+key,E.tick(from),E.tick(to)].join('/')))continue;
      rows.push(E.instance(owner,{type:'rest_'+key,targetId,sourceId:targetId,
        duration:E.tick(to-from),data:{scope,key,source,interrupted}},E.tick(from)));
    }
    if(rows.length)E.reconcile(owner,scope,rows,blocks.at(-1).to);
  }
  // Token badges call rows on every draw. Read the book only on first use
  // or after a change, and isolate the cache by campaign as well as owner.
  const cache=new Map();
  E.subscribe(({owner,effect})=>{
    if(effect.data.scope===ongoing)cache.delete(ADNDWhere.scoped('gh-effects',owner));
  });
  globalThis.addEventListener?.('storage',()=>cache.clear());
  globalThis.addEventListener?.('pageshow',()=>cache.clear());
  function rows(owner,targetId){
    const key=ADNDWhere.scoped('gh-effects',owner);
    if(!cache.has(key))cache.set(key,E.list(owner).filter(e=>e.data.scope===ongoing));
    return cache.get(key).filter(e=>e.targetId===targetId).map(e=>{
      const d=e.data;
      const [does,dur]=d.key==='review'?[d.minutes+' min of travel','GM ruling pending']:
        d.key==='missed'?[d.count+' consecutive nights recorded','Last recorded night']:
        ['A full day of rest is required',Math.max(0,1440-d.restMinutes)+' min of rest left'];
      return {grp:'temp',id:e.id,instanceId:e.id,name:e.name,does,dur,src:d.source};
    });
  }
  return Object.freeze({active,sync,block,history,rows});
})();
