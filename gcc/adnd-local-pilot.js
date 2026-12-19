// The existing tactical document owns identity, saving, chat and windows.
// Only the map renderer lives in the temporary same-origin frame.
window.GCCLocalPilot=(()=>{
  const world=document.getElementById('world');
  let trip=null;
  const enabled=()=>{try{return localStorage.getItem('gcc-local-pilot')==='1'}catch{return false}};
  const permitted=t=>t===trip&&CUR===t.pc&&String(CUR._id)===t.id&&ADNDWhere.camp()===t.camp&&
    t.uid===ADNDParty.me()&&!PTY.pid&&!CB&&SC==='hommlet'&&world.classList.contains('on')&&
    playable().some(c=>String(c._id)===t.id);
  async function flush(){
    await GHSave.flush();
    if(typeof GCCSync!=='undefined')await GCCSync.flushPendingSaves?.();
    if(GHSave.conflict()||GHSave.warning())throw Error('Check Storage & Sync before travelling.');
  }
  function remove(t){
    if(trip!==t)return;
    clearTimeout(t.timer);
    trip=null;t.frame.remove();t.mask.remove();
    world.classList.remove('local-pilot');
    resize();
  }
  function recover(t,error){
    if(trip!==t)return;
    const loc=ADNDWhere.get(t.id);
    if(loc?.kind==='world'&&permitted(t)){
      location.replace(t.map);return;
    }
    remove(t);
    toast(error.message||'Could not open Local. Try again.');
  }
  function busy(t,text){
    t.mask.textContent=text;t.mask.hidden=false;
    t.frame.inert=true;
  }
  function open(site,text){
    if(trip)return true;
    if(!enabled()||SC!=='hommlet'||(site&&site!=='hommlet')||PTY.pid||window.ROAD)return false;
    const id=String(CUR._id),camp=ADNDWhere.camp();
    try{
      if(GHSave.getItem(ADNDWhere.scoped('gh-journey-active',id)))return false;
    }catch{toast('Cannot check travel storage. You are still here.');return true}
    const frame=document.createElement('iframe'),mask=document.createElement('div');
    const t=trip={id,camp,pc:CUR,uid:ADNDParty.me(),text,frame,mask,phase:'opening',
      map:ADNDWhere.link('greyhawk-map.html',id),town:ADNDWhere.link('adnd-game.html?enter=1',id)};
    (async()=>{
      if(!permitted(t)||recovering()||handsWhy(CUR))throw Error('Cannot leave Hommlet right now.');
      GCCLifecycle.cancel(walking);path=[];
      const previous=ADNDWhere.get(id);
      if(previous&&previous.scene!=='hommlet')throw Error('Location changed. Reload to continue.');
      saveChar(CUR);savePos();if(RET)saveRet();
      t.origin=ADNDWhere.get(id);
      if(t.origin?.scene!=='hommlet')throw Error('Could not save Hommlet.');
      mask.id='local-loading';mask.setAttribute('role','status');
      world.append(mask);busy(t,'Opening Local…');
      t.timer=setTimeout(()=>recover(t,Error('Local timed out. You are still in Hommlet.')),60000);
      await flush();
      if(!permitted(t))throw Error('Character changed.');
      frame.id='local-renderer';frame.title='Greyhawk local map';
      frame.src=ADNDWhere.link('greyhawk-map.html?renderer=local',id);
      document.getElementById('vp').prepend(frame);
    })().catch(e=>recover(t,e));
    return true;
  }
  function connect(w){
    const t=trip;
    if(!t||w!==t.frame.contentWindow||t.phase!=='opening')return null;
    const valid=()=>permitted(t)&&w===t.frame.contentWindow;
    async function ready(api){
      if(t.phase!=='opening')return;
      if(!valid())return recover(t,Error('Character changed.'));
      t.phase='committing';
      try{
        const at=api.here();
        if(!at||!at.sub||!ADNDWhere.saved(t.id,t.origin)||GHSave.getItem(ADNDWhere.scoped('gh-journey-active',t.id)))throw Error('Hommlet entrance or location changed.');
        if(!valid())throw Error('Character changed.');
        const record=ADNDWhere.setWorld(t.id,at.col,at.row,at.hex,undefined,at.sub);
        await flush();
        if(!valid()||!ADNDWhere.saved(t.id,record))throw Error('Could not verify the map location.');
        clearTimeout(t.timer);
        t.api=api;t.phase='local';
        endPrepare();
        if(RET){RET.departAbs=nowAbs();RET.awaySince=nowAbs();saveRet()}
        nar(t.text);
        history.replaceState(null,'',t.map);
        world.classList.add('local-pilot');
        t.mask.hidden=true;t.frame.inert=false;
        api.activate();t.frame.focus();
      }catch(e){recover(t,e)}
    }
    async function arrive(scene,entrance){
      if(t.phase!=='local')return;
      if(!valid())return location.replace(t.map);
      const here=t.api.place(scene),loc=ADNDWhere.get(t.id);
      if(!Object.hasOwn(SCENES,scene)||!here||!entrance||loc?.kind!=='world'||here.sub!==loc.sub||here.sub!==entrance.sub||
         here.col!==loc.col||here.row!==loc.row)return toast('Stop at the entrance first.');
      t.phase='returning';busy(t,'Entering '+SCENES[scene].name+'…');
      try{
        await flush();
        if(!valid()||!ADNDWhere.saved(t.id,loc)||t.api.place(scene)?.sub!==here.sub)throw Error('Location changed.');
        const record=ADNDWhere.setScene(t.id,scene,null,undefined,here);
        await flush();
        if(!valid()||!ADNDWhere.saved(t.id,record))throw Error('Could not verify arrival.');
        localStorage.removeItem(posKey(CUR,scene));localStorage.setItem(whereKey(CUR),scene);
        if(scene!=='hommlet'){GCCSidebar.handoff('scene');location.replace(t.town);return}
        history.replaceState(null,'',t.town);
        remove(t);
        const at=SCENES.hommlet.start;
        tok.x=cc(ci(at.x));tok.y=cc(ci(at.y));follow=true;stairHold=true;
        lastBldg=bldgAt(tok.x,tok.y);visCache=null;placeParty();
        bankTreasure();
        if(RET){processArrivals();RET.awaySince=null;saveRet()}
        nar('You return to Hommlet.');savePos();hud();resize();draw();
      }catch(e){
        if(ADNDWhere.get(t.id)?.kind==='scene'){location.replace(t.town);return}
        t.phase='local';t.frame.inert=false;t.mask.hidden=true;toast(e.message);
      }
    }
    return {id:t.id,camp:t.camp,save:GHSave,sync:GCCSync,ready,arrive,
      changed:()=>{if(valid())window.dispatchEvent(new Event('gcc-ride'))},
      sidebar:{select:tab=>valid()&&GCCSidebar.select(tab)},
      fail:()=>recover(t,Error('Could not prepare Local. You are still in Hommlet.')),
      actor:(...args)=>valid()&&window.openTravelActor(...args),
      full:async(road=false)=>{
        if(t.phase!=='local')return;
        if(!valid())return location.replace(t.map);
        t.phase='leaving';
        try{
          await flush();
          if(!valid())throw Error('Character changed.');
          if(road&&!GHSave.getItem(ADNDWhere.scoped('gcc-road-encounter',t.id)))throw Error('Encounter not saved.');
          GCCSidebar.handoff(road?'road':'world');
          location.replace(road?ADNDWhere.link('adnd-game.html?enter=1&road=1',t.id):t.map);
        }catch(e){t.phase='local';toast(e.message)}
      }};
  }
  // A travel note is saved by the map renderer in the same local feed.
  // Update its rows without recreating the composer or changing its destination.
  window.addEventListener('storage',e=>{
    if(!trip?.api||!permitted(trip)||e.key!=='gcc-feed-'+trip.id)return;
    const rows=lj(e.key);
    if(Array.isArray(rows?.local)&&Array.isArray(rows?.log)){
      FEED.local=rows.local;FEED.log=rows.log;renderFeed();
    }
  });
  for(const event of ['gcc-gear-change','gcc-mount-change','gcc-hench-change']){
    window.addEventListener(event,()=>{if(trip?.phase==='local')trip.api.refresh()});
  }
  return {open,connect,get moving(){return !!trip?.api?.moving()},get active(){return !!trip},get outside(){return !!trip?.api}};
})();
