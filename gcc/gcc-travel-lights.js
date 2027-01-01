// Wilderness only. Tactical scenes already burn lights through addMinutes.
// Work on the owner's stored rows, never on a second copy of mount cargo.
globalThis.GHTravelLights=(()=>{
  function carried(items,row){
    for(let n=0;row&&n<8;n++){
      if(row.away||row._nocarry)return false;
      if(!row.in)return true;
      row=items.find(r=>r._id===row.in);
    }
    return false;
  }
  // Match adnd-items.js: one pint lasts 240 minutes. Use loose oil first.
  function refill(c){
    const oil=c.items.filter(r=>/^oil \(lamp\)|^(flask of )?oil$/i.test(r.name)&&
      +(r.qty??1)>0&&carried(c.items,r));
    const o=oil.find(r=>!r.in)||oil[0];
    if(!o)return false;
    if(+o.qty>1)o.qty--;
    else c.items.splice(c.items.indexOf(o),1);
    return true;
  }
  function burn(c,from,to,notes){
    let changed=false;
    for(const r of [...(c.items||[])]){
      if(!r?.st?.lit||r.treasure||!carried(c.items,r))continue;
      const lantern=/lantern/i.test(r.name);
      if(!lantern&&!/^torch/i.test(r.name))continue;
      // A paused leg, encounter handoff and arrival can report the same
      // minute. Save progress with the fuel so retrying cannot charge twice.
      const st=r.st,last=Number.isSafeInteger(st.travelThrough)?st.travelThrough:from;
      const elapsed=to-Math.max(from,last);
      if(elapsed<=0)continue;
      changed=true;
      st.travelThrough=to;
      const name=c.characterName||'Traveler';
      if(lantern){
        st.fuel=(+st.fuel||0)-elapsed;
        let count=0;
        while(st.fuel<=0&&refill(c)){st.fuel+=240;count++}
        if(count)notes.push(name+' refilled a lantern using '+count+' pint'+(count===1?'':'s')+' of oil.');
        if(st.fuel<=0){
          st.lit=false;st.fuel=0;
          notes.push(name+'’s lantern ran out of oil.');
        }
      }else{
        st.burn=(+st.burn||0)-elapsed;
        if(st.burn<=0){
          c.items.splice(c.items.indexOf(r),1);
          notes.push(name+'’s torch burned out.');
        }
      }
    }
    return changed;
  }
  function advance(ids,from,to){
    if(!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||to<=from||!ids.length)return;
    const key=GCC.KEYS.add1eChars,list=GCC.load(key)||[],changes=[],notes=[];
    const group=new Set(ids.map(String));
    for(const c of list){
      if(!group.has(String(c._id))||!burn(c,from,to,notes))continue;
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
    try{globalThis.GCCSidebar?.fuelUpdate?.(changes);globalThis.GHBadge?.()}
    catch(e){console.warn('Could not refresh travel gear',e)}
    if(notes.length)try{
      GCCChat.append(activePcId(),rcEsc(notes.join(' ')),'log',to);
      showToast(notes.join(' '));
    }catch(e){console.warn('Light report unavailable',e)}
  }
  return {advance};
})();
