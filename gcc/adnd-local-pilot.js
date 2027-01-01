// The existing tactical document owns identity, saving, chat and windows.
// Only the map renderer lives in the temporary same-origin frame.
window.GCCLocalPilot=(()=>{
  const world=document.getElementById('world');
  let trip=null;
  const sites=['hommlet','moathouse','abbey'];
  // Back/Forward must not replay a journey, a camp roll or a fight. A history
  // entry is a view of the current save, never permission to rewind that save.
  function address(t,url,push=false){
    const state={greyhawk:true,localShell:true,pc:t.id,campaign:t.camp};
    if(push)history.replaceState(state,'',location.href);
    history[push?'pushState':'replaceState'](state,'',url);
  }
  function reconcile(){
    if(!history.state?.greyhawk&&!trip&&!window.ROAD)return;
    const id=GCCSession.active();
    if(!id)return;
    const url=window.ROAD?'adnd-game.html?enter=1&road=1':
      ADNDWhere.get(id)?.kind==='world'?'greyhawk-map.html':'adnd-game.html?enter=1';
    address({id,camp:ADNDWhere.camp()},ADNDWhere.link(url,id));
  }
  window.addEventListener('popstate',reconcile);
  window.addEventListener('pageshow',e=>{
    if(!e.persisted||!enabled()||!CUR)return;
    const id=GCCSession.active(),loc=ADNDWhere.get(id);
    if(window.ROAD&&!ADNDRoad.pending())return location.replace(ADNDWhere.link('greyhawk-map.html',id));
    if(!window.ROAD&&loc&&((loc.kind==='world')!==!!trip||loc.kind==='scene'&&loc.scene!==SC))
      location.replace(ADNDWhere.link(loc.kind==='world'?'greyhawk-map.html':'adnd-game.html?enter=1',id));
    else reconcile();
  });
  const enabled=()=>{try{return localStorage.getItem('gcc-local-pilot')!=='0'}catch{return false}};
  const permitted=t=>t===trip&&CUR===t.pc&&String(CUR._id)===t.id&&ADNDWhere.camp()===t.camp&&
    t.uid===ADNDParty.me()&&!PTY.pid&&!CB&&SC===t.source&&world.classList.contains('on')&&
    (personalLeader===t.id||playable().some(c=>String(c._id)===t.id));
  async function flush(){
    await GHSave.flush();
    if(typeof GCCSync!=='undefined')await GCCSync.flushPendingSaves?.();
    if(GHSave.conflict()||GHSave.warning())throw Error('Check Storage & Sync before travelling.');
  }
  function remove(t){
    if(trip!==t)return;
    clearTimeout(t.timer);
    trip=null;
    try{t.frame.contentWindow?.GHKnowledge?.disconnect()}catch(e){console.warn('Map journal cleanup',e)}
    t.frame.remove();t.mask.remove();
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
  // A cold outdoor resume may precede the town party listener. Read the
  // seat once, without subscribing to a second party or chat channel.
  async function solo(t){
    let timer;
    try{
      const check=async()=>{
        if(!await ADNDParty.ready())return false;
        const camp=t.camp||await ADNDParty.campaignOf(t.pc);
        if(!camp||trip!==t||t.uid!==ADNDParty.me())return false;
        const pid=await ADNDParty.seatOf(camp,t.id);
        if(!pid&&trip===t&&t.uid===ADNDParty.me()&&!PTY.pid){
          PCARD.char=t.pc._id;PCARD.camp=camp;PCARD.pid=null;
        }
        return !pid;
      };
      return await Promise.race([check(),new Promise(resolve=>{
        timer=setTimeout(()=>resolve(false),8000);
      })]);
    }catch{return false}
    finally{clearTimeout(timer)}
  }
  function open(site,text,resuming=false){
    if(trip)return true;
    if(!enabled()||PTY.pid||CB)return false;
    if(!resuming&&(!sites.includes(SC)||(site||'hommlet')!==SC||window.ROAD))return false;
    const id=String(CUR._id),camp=ADNDWhere.camp();
    try{
      if(!resuming&&GHSave.getItem(ADNDWhere.scoped('gh-journey-active',id)))return false;
    }catch{toast('Cannot check travel storage. You are still here.');return true}
    const frame=document.createElement('iframe'),mask=document.createElement('div');
    const t=trip={id,camp,resuming,source:SC,pc:CUR,uid:ADNDParty.me(),text,frame,mask,phase:'opening',
      map:ADNDWhere.link('greyhawk-map.html',id),town:ADNDWhere.link('adnd-game.html?enter=1',id)};
    (async()=>{
      if(!permitted(t)||(!resuming&&(partyRecovering()||handsWhy(CUR))))throw Error('Cannot change scenes right now.');
      GCCLifecycle.cancel(walking);path=[];
      const previous=ADNDWhere.get(id);
      if(resuming){
        if(previous?.kind!=='world')throw Error('No outdoor location to restore.');
        t.origin=previous;
      }else{
        if(previous&&previous.scene!==SC)throw Error('Location changed. Reload to continue.');
        saveChar(CUR);savePos();if(RET)saveRet();
        t.origin=ADNDWhere.get(id);
        if(t.origin?.scene!==SC)throw Error('Could not save the current scene.');
      }
      mask.id='local-loading';mask.setAttribute('role','status');
      world.append(mask);busy(t,'Opening Local…');
      t.timer=setTimeout(()=>recover(t,Error('Local timed out. Check the map and retry.')),60000);
      const eligible=t.uid?await solo(t):true;
      if(trip!==t)return;
      if(CUR!==t.pc||t.uid!==ADNDParty.me()||ADNDWhere.camp()!==t.camp||CB||SC!==t.source||
         !world.classList.contains('on')||!(personalLeader===t.id||playable().some(c=>String(c._id)===t.id))||
         !ADNDWhere.saved(t.id,t.origin))throw Error('Character or location changed.');
      await flush();
      if(trip!==t||CUR!==t.pc||t.uid!==ADNDParty.me()||!ADNDWhere.saved(t.id,t.origin))throw Error('Character or location changed.');
      if(!eligible||PTY.pid||!enabled()){
        remove(t);
        if(resuming)location.replace(t.map);
        else separateMap(site,text);
        return;
      }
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
        if(t.resuming){
          if(!ADNDWhere.saved(t.id,t.origin))throw Error('Location changed.');
        }else{
          const at=api.here();
          if(!at||!at.sub||!ADNDWhere.saved(t.id,t.origin)||GHSave.getItem(ADNDWhere.scoped('gh-journey-active',t.id)))throw Error('Entrance or location changed.');
          if(!valid())throw Error('Character changed.');
          const record=ADNDWhere.setWorld(t.id,at.col,at.row,at.hex,undefined,at.sub);
          await flush();
          if(!valid()||!ADNDWhere.saved(t.id,record))throw Error('Could not verify the map location.');
        }
        clearTimeout(t.timer);
        t.api=api;t.phase='local';
        if(!t.resuming){
          endPrepare();
          if(SC==='hommlet'&&RET){RET.departAbs=nowAbs();RET.awaySince=nowAbs();saveRet()}
          nar(t.text);
        }
        window.ROAD=null;
        address(t,t.map,!t.resuming);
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
        if(!sites.includes(scene)){
          if(!ADNDWhere.arrive(t.id,scene,here))throw Error('Could not save arrival.');
          location.replace(t.town);return;
        }
        // Load tactical assets while the outdoor map still covers the canvas.
        if(t.resuming||!S||SC!==scene){
          if(!await loadScene(scene,SCENES[scene].start.level))throw Error('Scene load interrupted.');
          t.source=scene;
          buildSegs();
          if(!valid()||!ADNDWhere.saved(t.id,loc))throw Error('Location changed.');
        }
        const record=ADNDWhere.setScene(t.id,scene,null,undefined,here);
        await flush();
        if(!valid()||!ADNDWhere.saved(t.id,record))throw Error('Could not verify arrival.');
        localStorage.removeItem(posKey(CUR,scene));localStorage.setItem(whereKey(CUR),scene);
        address(t,t.town);
        remove(t);
        const at=SCENES[scene].start;
        tok.x=cc(ci(at.x));tok.y=cc(ci(at.y));follow=true;stairHold=true;
        lastBldg=bldgAt(tok.x,tok.y);visCache=null;placeParty();
        if(scene==='hommlet'){
          bankTreasure();
          if(RET){processArrivals();RET.awaySince=null;saveRet()}
        }
        $('leave-btn').textContent=scene==='hommlet'?'Leave town by the road':scene==='abbey'?'Leave the abbey':'Leave the moathouse';
        nar('You enter '+SCENES[scene].name+'.');savePos();hud();resize();draw();
      }catch(e){
        if(ADNDWhere.get(t.id)?.kind==='scene'){location.replace(t.town);return}
        t.phase='local';t.frame.inert=false;t.mask.hidden=true;toast(e.message);
      }
    }
    return {id:t.id,camp:t.camp,source:t.source,resuming:t.resuming,save:GHSave,sync:GCCSync,ready,arrive,
      changed:()=>{if(valid())window.dispatchEvent(new Event('gcc-ride'))},
      sidebar:{
        select:tab=>valid()&&GCCSidebar.select(tab),
        fuelUpdate(changes){
          if(!valid())return;
          // The embedded map keeps the scene alive. Do not let its next save
          // put a spent torch or a used flask back in the party's inventory.
          const copy=structuredClone(changes);
          for(const {id,...gear} of copy){
            const live=id===t.id?t.pc:personalMembers.find(m=>m.id===id)?.ch;
            if(live)Object.assign(live,gear);
          }
          torchLit=!!litRow(t.pc);visCache=null;
          window.GCCSidebar?.fuelUpdate?.(copy);
        },
        campUpdate(changes){
          if(!valid())return;
          // The scene retains these live actors across Local travel, even with
          // no sheet open. A later scene save must retain the night's recovery.
          for(const {who,c,pcId} of changes){
            const live=who==='pc'?t.pc:pcId?personalMembers.find(m=>m.id===pcId)?.ch:RET?.members?.find(m=>String(m.id)===who)?.ch;
            if(live)Object.assign(live,structuredClone({
              spells:c.spells,canPrepare:c.canPrepare,_memBase:c._memBase,_saved:c._saved
            }));
          }
          window.GCCSidebar?.campUpdate?.(changes);
        }
      },
      fail:()=>recover(t,Error('Could not prepare Local. Check the map and retry.')),
      actor:(...args)=>valid()&&window.openTravelActor(...args),
      dungeon:site=>{
        if(t.phase!=='local'||!valid()||t.api.moving())return;
        const url=ADNDWhere.link('adnd-game.html?enter=1&dungeonSite='+encodeURIComponent(site),t.id);
        leaveMap(t,url,'Opening dungeon…');
      },
      full:async(road=false)=>{
        if(t.phase!=='local')return;
        if(!valid())return location.replace(t.map);
        t.phase='leaving';
        try{
          await flush();
          if(!valid())throw Error('Character changed.');
          if(road){
            const pending=ADNDRoad.pending(t.id);
            if(!pending)throw Error('Encounter not saved.');
            const href=ADNDWhere.link('adnd-game.html?enter=1&road=1',t.id);
            busy(t,'Opening encounter…');
            address(t,href);
            try{
              if(!await ADNDRoad.begin(t.id,true))throw Error('Encounter unavailable.');
              remove(t);hud();draw();return;
            }catch(e){
              console.warn('Retrying saved encounter',e);location.replace(href);return;
            }
          }
          GCCSidebar.handoff('world');
          location.replace(t.map);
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
  // Authentication can finish after the local save has been restored.
  // Never keep an old account's map or its sheets attached to a new user.
  function accountChanged(){
    const t=trip;
    if(!t||t.uid===ADNDParty.me())return;
    const signedOut=!!t.uid;
    remove(t);
    if(signedOut){
      ptyStop();stopCompany();show('lobby');
      location.replace(ADNDWhere.link('adnd-game.html',''));
    }else if(ADNDWhere.get(t.id)?.kind==='world'){
      location.replace(t.map);
    }
  }
  // Bound cold-start waiting if the authentication SDK cannot load.
  const identityReady=new Promise(resolve=>{
    if(typeof GCCAuth==='undefined'||!GCCAuth.onAuthChange)return resolve();
    const timer=setTimeout(resolve,3000);
    GCCAuth.onAuthChange(()=>{clearTimeout(timer);resolve();accountChanged()});
  });
  function switchCharacter(){
    const t=trip;
    if(!t?.api||t.phase!=='local'||!permitted(t))return;
    if(t.api.moving())return toast('Finish or stop the journey before changing characters.');
    leaveMap(t,ADNDWhere.link('adnd-game.html',''),'Opening character select…');
  }
  function joinedParty(){
    const t=trip;
    if(!t?.api||t.phase!=='local')return false;
    leaveMap(t,t.map,'Opening party map…');
    return true;
  }
  function leaveMap(t,url,message){
    t.phase='leaving';
    busy(t,message);
    flush().then(()=>{
      if(trip===t&&t.uid===ADNDParty.me())location.replace(url);
    }).catch(e=>{
      if(trip!==t)return;
      t.phase='local';t.frame.inert=false;t.mask.hidden=true;
      toast(e.message);
    });
  }
  // Resolve the current renderer on demand. A sheet can outlive many maps.
  function travel(){
    const t=trip;
    if(!t?.api)return null;
    const current=()=>t.phase==='local'&&permitted(t);
    return {pc:t.id,pace:()=>current()?t.api.pace():null,
      choose:(...args)=>current()&&!t.api.moving()&&t.api.choose(...args)};
  }
  return {open,connect,enabled,travel,identityReady,joinedParty,switchCharacter,get controls(){
    return trip?.phase==='local'&&permitted(trip)?trip.api.controls:null;
  },resume:()=>open(null,null,true),get moving(){return !!trip?.api?.moving()},get active(){return !!trip},get outside(){return !!trip?.api}};
})();
