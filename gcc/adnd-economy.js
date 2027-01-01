// Synchronous scene actions. Stage dependent records and use the character's
// receipt as the commit point. Only committed data goes to the sync bridge.
window.SceneEconomy=(()=>{
  let tx=null;
  const journal='gcc-scene-payment-v1';
  const storage=k=>k.startsWith('gcc-clock')?GHSave:localStorage;
  const read=k=>storage(k).getItem(k);
  const chars=()=>JSON.parse(localStorage.getItem(CHARS_KEY)||'[]');
  const find=(list,id)=>list.find(c=>String(c._id)===String(id));
  function write(k,v){
    const s=storage(k);
    if(v===null)s.removeItem(k);else s.setItem(k,v);
    if(read(k)!==v)throw Error('Could not verify save.');
  }
  function restore(j){
    if(find(chars(),j.id)?._payment!==j.token){
      for(const [key,before] of j.undo){
        if(![j.ret,j.clock,j.foes,j.loot].includes(key)||!/^gcc-(retinue-|clock|loot-|foes-)/.test(key))throw Error('Unknown payment record.');
        if(read(key)!==before)write(key,before);
      }
    }
    localStorage.removeItem(journal);
  }
  function recover(){
    const raw=localStorage.getItem(journal);
    if(raw)restore(JSON.parse(raw));
  }
  function reset(obj,snapshot){
    if(!obj)return;
    if(Array.isArray(obj))obj.length=snapshot.length;
    for(const k of Object.keys(obj))if(!Object.hasOwn(snapshot,k))delete obj[k];
    for(const [k,v] of Object.entries(snapshot)){
      if(v&&typeof v==='object'&&obj[k]&&typeof obj[k]==='object'&&Array.isArray(obj[k])===Array.isArray(v))reset(obj[k],v);
      else obj[k]=v;
    }
  }
  function run(action,withLoot=false){
    if(tx||!CUR)return false;
    const id=CUR._id,token=crypto.getRandomValues(new Uint32Array(4)).join('-');
    const j={id,token,ret:retKey(CUR),clock:clockKey(CUR),foes:foesKey(CUR,SC),loot:lootKey(),undo:[]};
    let snapshot,armed=false,result,work;
    try{
      if(localStorage.getItem(journal))throw Error('Unfinished save. Reload first.');
      const old=find(chars(),id);
      if(!old||old._payment!==CUR._payment||(+old._saved||0)>(+CUR._saved||0))throw Error('Character changed. Reload first.');
      snapshot=JSON.parse(JSON.stringify([CUR,RET,withLoot?LOOT:null,personalMembers.map(m=>m.ch)]));
      tx=work={keys:[j.ret,j.clock,j.foes,j.loot],pending:new Map(),messages:[],dirty:false};
      result=action();
      if(!work.dirty&&!work.pending.size)return result;
      if(result===false)throw Error('Action cancelled.');
      const list=chars(),record=find(list,id);
      if(!record||record._payment!==old._payment||record._saved!==old._saved)throw Error('Character changed. Reload first.');
      CUR._payment=token;
      const outgoing=saveChar(CUR,true);
      if(!outgoing||find(outgoing,id)?._payment!==token)throw Error('Inventory could not be saved.');
      personalRecords(outgoing);
      for(const [key,value] of work.pending){
        if(key.startsWith("gcc-expedition:rd2:"))continue;
        const before=read(key);
        if(before!==value)j.undo.push([key,before]);
      }
      if(j.undo.length){
        write(journal,JSON.stringify(j));armed=true;
        for(const [key] of j.undo)write(key,work.pending.get(key));
      }
      write(CHARS_KEY,JSON.stringify(outgoing));
    }catch(e){
      tx=null;
      if(snapshot){reset(CUR,snapshot[0]);reset(RET,snapshot[1]);personalMembers.forEach((m,i)=>reset(m.ch,snapshot[3][i]));if(withLoot)reset(LOOT,snapshot[2]);}
      try{if(armed)restore(j);}catch{toast('Payment recovery pending. Reload before continuing.');return false;}
      console.warn('Payment cancelled',e);
      toast('Not saved. '+e.message);hud();draw();return false;
    }finally{tx=null;}
    try{if(armed)localStorage.removeItem(journal);
      for(const [key,value] of work.pending)if(key.startsWith("gcc-expedition:rd2:"))ADNDDungeon.write(key,JSON.parse(value));
      for(const k of [CHARS_KEY,...work.pending.keys()])if(!k.startsWith('gcc-expedition:rd2:')&&typeof GCCSync!=="undefined")GCCSync.notifySync?.(k);
      if(work.pending.has(j.ret))henchSoon();
    }catch(e){console.warn(e);toast('Saved locally. Check sync status.');}
    if(work.pending.has(j.clock))GHTime.saved(id);
    GHHealth.publish(CUR,CUR,String(id),nowAbs());
    rosterHealth(true);
    syncGearEffects();
    for(const {c,done} of work.lights||[])GHLighting.publish(c,nowAbs(),done);
    for(const message of work.messages)say(...message);
    return result;
  }
  function stale(c){
    if(!c||tx)return false;
    const old=find(chars(),c._id);
    return old&&old._payment!==c._payment;
  }
  return {run,recover,stale,get current(){return tx}};
})();
