// One session per document. Resolve mutable scene state only when requested.
// The map can also run as a standalone editor with no player.
window.GCCSession=(()=>{
  const map=document.currentScript.dataset.host==='world';
  const active=()=>String((map?ADNDWhere.pc:CUR?._id)||'');
  const mode=()=>map?'world':SC==='road'?'road':'scene';
  const campaign=()=>ADNDWhere.camp();
  const scoped=name=>ADNDWhere.scoped(name,active());
  const minute=()=>map?GHWild.currentClock()??ghAbsOf({year:569,monthIdx:15,day:11},state.timeOfDay||'morning'):
    CUR?absMin(getClock(CUR)):null;
  function weather(){
    if(map)return {at:minute(),c:GHClimate.at(partySub()),gm:document.body.classList.contains('gh-gm')&&!window.GHKnowledge?.preview&&!window.GCCFog?.isPreview(),id:active()||'gm'};
    if(!active()||!(SC==='road'||SCENES[SC]?.settlement))return;
    const p=SC==='road'?window.ROAD?.P:null;
    const c=p?.climate||GHClimate.resolve({col:p?.hex?.col??54,row:p?.hex?.row??49,terrain:p?.terrain||'plains',site:SCENES[SC]?.name});
    return {at:minute(),c,gm:false,id:active()};
  }

  // A late seat lookup or queued snapshot must never update the next PC.
  const identity=()=>JSON.stringify([campaign(),active(),ADNDParty.me()]);
  let request=0;
  async function lookup(pc){
    const seq=++request,key=identity(),id=active();
    const current=()=>seq===request&&key===identity();
    if(!id||id!==String(pc?._id)||!ADNDParty.me()||!await ADNDParty.ready()||!current())return;
    const camp=(map&&campaign())||await ADNDParty.campaignOf(pc);
    if(!current())return;
    const pid=camp?await ADNDParty.seatOf(camp,id):null;
    if(!current())return;
    const invites=camp&&!pid?await ADNDParty.invitesFor(camp,[id]).catch(()=>[]):[];
    if(current())return {camp,pid,invites,current};
  }
  const watches=new Set();
  let paused=false;
  function watch(method,...args){
    const cb=args.pop(),key=identity();
    let release,epoch=0;
    function stop(){++epoch;const off=release;release=null;off?.()}
    function start(){
      if(paused||key!==identity())return;
      const generation=++epoch;
      release=ADNDParty[method](...args,data=>{
        if(generation===epoch&&key===identity())cb(data);
      });
    }
    start();watches.add(entry);
    function entry(resume){if(resume)start();else stop()}
    return ()=>{watches.delete(entry);stop()};
  }
  window.addEventListener('pagehide',()=>{
    paused=true;
    for(const fn of watches)fn(false);
  });
  window.addEventListener('pageshow',()=>{
    if(!paused)return;
    paused=false;
    for(const fn of watches)fn(true);
  });
  function partyChat(){
    if(map)return GHTravel.chat();
    if(!PTY.pid)return null;
    const key=identity(),pid=PTY.pid,camp=PTY.camp;
    return {rows:PTY.log,send:async message=>{
      if(identity()!==key||PTY.pid!==pid||PTY.camp!==camp)return false;
      await ADNDParty.say(camp,pid,active(),CUR.characterName||'',message,'chat',minute());
      return true;
    }};
  }
  function read(){
    if(!map)return FEED;
    try{const data=JSON.parse(localStorage.getItem('gcc-feed-'+active()));if(data)return data}catch{}
    return {local:[],log:[]};
  }
  const chat={party:partyChat,read,
    local:html=>map?GCCChat.append(active(),html,'local'):say('local',html,'talk')};

  const transferKey=suffix=>scoped('gcc-sheet-transfer'+suffix);
  function save(data,suffix=''){
    if(active())sessionStorage.setItem(transferKey(suffix),JSON.stringify(data));
  }
  function take(suffix){
    try{
      const k=transferKey(suffix),raw=sessionStorage.getItem(k);
      sessionStorage.removeItem(k);
      const data=JSON.parse(raw),age=Date.now()-data?.at;
      if(data?.to===mode()&&Number.isFinite(data.at)&&age>=0&&age<=120000&&Array.isArray(data.sheets))return data;
    }catch{}
  }
  function restore(){
    if(!active())return;
    const transfer=take(''),reload=take('-reload');
    return transfer||(performance.getEntriesByType('navigation')[0]?.type==='reload'?reload:null);
  }
  return {version:'1.943.00',map,active,mode,campaign,scoped,minute,weather,chat,party:{lookup,watch},windows:{save,restore}};
})();
