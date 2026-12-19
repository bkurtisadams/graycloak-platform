// A document owns one renderer. Town, dungeon and road share the tactical
// renderer. Changing map scale does not replace the outdoor renderer.
window.GCCLifecycle=(()=>{
  const resources=new Set(),frames=new Map();
  let running=false,scene=null,pending=null;
  function manage(start){
    let stop;
    const resource={
      enter(){stop=start()},
      exit(){const release=stop;stop=null;release?.()}
    };
    if(running)resource.enter();
    resources.add(resource);
    return ()=>{if(resources.delete(resource))resource.exit()};
  }
  function listen(target,type,fn,options){
    return manage(()=>{
      target.addEventListener(type,fn,options);
      return ()=>target.removeEventListener(type,fn,options);
    });
  }
  function observer(instance){
    return {observe:(node,options)=>manage(()=>{
      instance.observe(node,options);
      return ()=>instance.disconnect();
    })};
  }
  function every(fn,ms){
    return manage(()=>{const id=setInterval(fn,ms);return ()=>clearInterval(id)});
  }
  function schedule(token,row){
    row.id=requestAnimationFrame(time=>{
      if(!running||!frames.delete(token))return;
      row.fn(time);
    });
  }
  function frame(fn){
    const token={},row={fn};
    if(running){frames.set(token,row);schedule(token,row)}
    return token;
  }
  function cancel(token){
    const row=frames.get(token);
    if(row){cancelAnimationFrame(row.id);frames.delete(token)}
  }
  function cancelLoad(){pending?.abort();pending=null}
  function leave(){
    cancelLoad();
    for(const token of frames.keys())cancel(token);
    scene=null;
  }
  function enter(){
    if(running)return;
    running=true;
    for(const resource of resources){
      try{resource.enter()}catch(e){console.warn('Renderer resume',e)}
    }
    for(const [token,row] of frames)schedule(token,row);
  }
  function exit(){
    if(!running)return;
    running=false;
    cancelLoad();
    for(const row of frames.values())cancelAnimationFrame(row.id);
    for(const resource of resources){
      try{resource.exit()}catch(e){console.warn('Renderer pause',e)}
    }
  }
  // Prepare without disturbing the visible scene. Only the latest request
  // may perform the synchronous activation and its caller's arrival work.
  async function load(name,prepare,activate){
    if(!running)return false;
    cancelLoad();
    const task=pending=new AbortController(),owner=GCCSession.active();
    const current=()=>task===pending&&running&&owner===GCCSession.active();
    try{
      let data;
      try{data=await prepare(task.signal)}
      catch(e){if(!current())return false;throw e}
      if(!current())return false;
      pending=null;
      leave();
      activate(data);
      scene=name;
      return true;
    }finally{if(pending===task)pending=null}
  }
  function outdoor(scale){scene=scale}
  window.addEventListener('pagehide',exit);
  window.addEventListener('pageshow',enter);
  enter();
  return {enter,exit,leave,load,outdoor,manage,listen,observer,every,frame,cancel,
    get status(){return {running,scene,loading:!!pending,resources:resources.size,frames:frames.size}}};
})();
