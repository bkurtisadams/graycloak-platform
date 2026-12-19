// Slice 14A. Normalized identity and relationship records, legacy payloads.
// This is a rebuildable local index. Never authorize access from a cached row.
(function(root){
  'use strict';
  const version=1;
  const text=x=>String(x??'');
  function required(x){
    const id=text(x);
    if(!id.trim())throw Error('Missing actor ID');
    return id;
  }
  const uid=(kind,id)=>kind+':'+encodeURIComponent(required(id));
  const address=(pc,member)=>JSON.stringify([text(pc),text(member)]);
  function build({campaign,parties,creatures=[],roster=[],ride,previous}){
    const actors=[],relations=[],warnings=[],bindings=new Map(),addresses=new Map();
    const prior=new Map((previous?.actors||[]).map(a=>[a.id,a.type]));
    const rows=new Map();
    for(const r of roster){
      if(!r||r.isTeam)continue;
      const id=text(r._ref?._id||r._id);
      if(id)rows.set(id,r);
    }
    function add(id,type,pc,member,source,sheet,record){
      if(bindings.has(id))throw Error('Duplicate actor '+id);
      const actor={id,type,source,pc,member};
      if(source!=='familiar'){
        const key=address(pc,member);
        if(addresses.has(key))throw Error('Duplicate company slot '+key);
        addresses.set(key,id);
      }
      actors.push(actor);
      bindings.set(id,{actor,sheet,record});
      return id;
    }
    const link=(kind,from,to)=>relations.push({kind,from,to});
    function familiar(ch,owner,pc,member){
      const f=ch?.familiar;
      if(!f)return;
      const id=uid('familiar',f.id||JSON.stringify([owner,f.since??null,f.kind]));
      add(id,'creature',pc,member,'familiar',f,f);
      link('familiarOf',id,owner);
    }
    for(const {pc:c,ret} of parties){
      const pc=required(c._id),id=uid('actor',pc),row=rows.get(pc);
      const type=row?.role==='npc'?'npc':row?.role==='pc'?'pc':(c.actorType==='npc'?'npc':prior.get(id)||'pc');
      add(id,type,pc,'','character',c,c);
      familiar(c,id,pc,'');
      const owners=new Map([[pc,id]]),mounts=new Map(),riders=[['',id]];
      const alias=(key,value)=>{
        if(!key)return;
        if(owners.has(key)&&owners.get(key)!==value)throw Error('Ambiguous owner '+key);
        owners.set(key,value);
      };
      for(const m of ret.members||[]){
        if(m.campaignId&&text(m.campaignId)!==text(campaign))continue;
        const slot=required(m.id),npc=uid('actor',slot),ref=rows.get(slot);
        if(ref?.henchmanOf&&text(ref.henchmanOf)!==pc)throw Error('Conflicting service for '+slot);
        add(npc,m.kind==='henchman'?'npc':ref?.role==='pc'?'pc':ref?.role==='npc'?'npc':prior.get(npc)||'npc',pc,slot,'member',m.ch||m,m);
        alias(slot,npc);
        const sheetId=text(m.ch?._id);
        if(sheetId!==pc)alias(sheetId,npc);
        link('serves',npc,id);
        if(m.kind==='henchman'&&m.ch)riders.push([slot,npc]);
        familiar(m.ch,npc,pc,slot);
      }
      for(const m of ret.mounts||[]){
        const slot=required(m.id),mount=uid('creature',slot);
        add(mount,'creature',pc,slot,'mount',m,m);
        mounts.set(slot,mount);
        const owner=owners.get(text(m.ownerId||pc));
        if(owner)link('ownedBy',mount,owner);
        else warnings.push('Unknown owner for '+mount);
      }
      const occupied=new Set();
      for(const [slot,rider] of riders){
        const target=text(ride(pc,slot));
        if(!target)continue;
        const mount=mounts.get(target);
        if(!mount){warnings.push('Missing mount for '+rider);continue}
        if(occupied.has(mount))throw Error('Conflicting riders for '+mount);
        occupied.add(mount);
        link('rides',rider,mount);
      }
    }
    for(const m of creatures){
      add(uid('creature',m.id),'creature','',required(m.id),'independent',m,m);
    }
    const data={version,campaign:campaign||null,actors,relations,warnings};
    return {data,lookup:(pc,member='')=>addresses.get(address(pc,member)),get:id=>bindings.get(id),
      related:(id,kind)=>relations.filter(r=>r.from===id&&r.kind===kind).map(r=>bindings.get(r.to))};
  }
  function migrate(input,storage,account){
    const key='gcc-actor-index:'+JSON.stringify([account||null,input.campaign||null]);
    let before,previous,error;
    try{
      before=storage.getItem(key);
      if(before!==null){
        previous=JSON.parse(before);
        if(previous?.version!==version||!Array.isArray(previous.actors)||previous.actors.some(a=>!a?.id||!['pc','npc','creature'].includes(a.type))||previous.campaign!==(input.campaign||null))
          throw Error('Incompatible actor index');
      }
    }catch(e){error=e;previous=null}
    const graph=build({...input,previous});
    const after=JSON.stringify(graph.data);
    if(!error&&before!==after){
      try{
        if(storage.getItem(key)!==before)throw Error('Actor index changed in another tab');
        storage.setItem(key,after);
      }catch(e){error=e}
    }
    return {...graph,key,error};
  }
  const api={build,migrate,uid};
  if(typeof module!=='undefined')module.exports=api;
  if(root)root.GCCActors=api;
})(typeof window==='undefined'?null:window);
