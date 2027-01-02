// Wilderness only. Tactical scenes already burn lights through addMinutes.
// Work on the owner's stored rows, never on a second copy of mount cargo.
globalThis.GHTravelLights=(()=>{
  function advance(ids,from,to){
    if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||!ids.length)return;
    const key=GCC.KEYS.add1eChars,list=GCC.load(key)||[],changes=[],notes=[],updates=[];
    const group=new Set(ids.map(String));
    for(const c of list){
      const spent=[];
      if(!group.has(String(c._id)))continue;
      const repaired=GHEffects.migrate(String(c._id),c);
      if(!GHLighting.burn(c,from,to,notes,spent)&&!repaired)continue;
      updates.push({c,spent});
      c._saved=Math.max(Date.now(),(+c._saved||0)+1);
      const view=ActorInventory.view(c);
      if(globalThis.GCCSheetRuntime&&globalThis.GraycloakOSRIC3){
        GCCSheetRuntime(null,null,{}).measure(view);
        c._load=view._load;c._footPace=view._footPace;
      }
      changes.push({id:String(c._id),items:view.items,_load:c._load,_footPace:c._footPace,_saved:c._saved});
    }
    if(!changes.length)return;
    GCC.save(key,list);
    const saved=GCC.load(key);
    if(changes.some(r=>!saved?.some(c=>String(c._id)===r.id&&c._saved===r._saved)))
      throw Error('Light supplies could not be saved. Check storage before continuing.');
    for(const {c,spent} of updates)GHLighting.publish(c,to,spent);
    if(globalThis.GCCSheetRuntime&&globalThis.GraycloakOSRIC3)
      for(const {c} of updates)GCCSheetRuntime(null,null,{}).syncEquipment?.(ActorInventory.view(c),to);
    try{globalThis.GCCSidebar?.fuelUpdate?.(changes);globalThis.GHBadge?.()}
    catch(e){console.warn('Could not refresh travel gear',e)}
    if(notes.length)try{
      for(const {at,text} of notes.sort((a,b)=>a.at-b.at))
        GCCChat.append(activePcId(),rcEsc(text),'log',at);
      showToast(notes.map(n=>n.text).join(' '));
    }catch(e){console.warn('Light report unavailable',e)}
  }
  return {advance};
})();
