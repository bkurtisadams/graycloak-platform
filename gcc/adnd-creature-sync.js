// Same-account sync under the existing user-private Firestore rule.
// Compare the last acknowledged snapshot with both inputs before writing either one.
(function(root){
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function index(rows){
    if(!Array.isArray(rows))throw Error('Invalid creature list');
    const result=new Map();
    for(const row of rows){
      if(!row?.id||!row.bookId||result.has(row.id))throw Error('Invalid or duplicate creature');
      result.set(row.id,row);
    }
    return result;
  }
  function merge(base,local,remote){
    const old=index(base),left=index(local),right=index(remote),rows=[];
    for(const id of new Set([...left.keys(),...right.keys()])){
      const a=left.get(id),b=right.get(id),o=old.get(id);
      if(!equal(a,b)&&!equal(a,o)&&!equal(b,o))throw Error('Conflict');
      const item=equal(a,o)?b:a;
      if(item)rows.push(item);
    }
    return rows.sort((a,b)=>String(a.id).localeCompare(String(b.id)));
  }
  async function exchange(db,ref,base,local,valid){
    return db.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      if(!valid())throw Error('Local changes');
      const doc=snap.exists?snap.data():{rev:0,rows:'[]'};
      if(!Number.isSafeInteger(doc.rev)||doc.rev<0)throw Error('Invalid revision');
      const remote=JSON.parse(doc.rows),rows=merge(base,local,remote);
      if(!equal(rows,remote))tx.set(ref,{rev:doc.rev+1,rows:JSON.stringify(rows)});
      return rows;
    });
  }
  if(typeof module!=='undefined')module.exports={merge,exchange};
  if(!root)return;
  let busy=false,next=0,message='',scope='';
  const fighting=()=>typeof CB!=='undefined'&&!!CB;
  function modified(){next=0;message='';queueMicrotask(tick)}
  async function tick(){
    if(busy||!GCCCreatures.allowed())return;
    const key=GCCCreatures.key(),[uid,campaign]=JSON.parse(key.slice(key.indexOf(':')+1));
    if(scope!==key){scope=key;next=0;message=''}
    if(!uid||!campaign||Date.now()<next||fighting()||typeof firebase==='undefined'||!firebase.firestore)return;
    busy=true;next=Date.now()+30000;
    const meta=key+':ack';
    try{
      const raw=localStorage.getItem(key),ack=localStorage.getItem(meta);
      const valid=()=>GCCCreatures.key()===key&&GCCCreatures.allowed()&&!fighting()&&
        localStorage.getItem(key)===raw&&localStorage.getItem(meta)===ack;
      const db=firebase.firestore();
      const ref=db.collection('users').doc(uid).collection('data').doc('osric-creatures').collection('campaigns').doc(String(campaign));
      const rows=await exchange(db,ref,JSON.parse(ack||'[]'),JSON.parse(raw||'[]'),valid);
      if(!valid()){next=0;return}
      const json=JSON.stringify(rows);
      if(json!==raw)localStorage.setItem(key,json);
      if(json!==ack)localStorage.setItem(meta,json);
      message='Creature records synced';
    }catch(e){
      if(e.message==='Local changes')next=0;
      else message=e.message==='Conflict'?'Creature sync conflict. Both versions retained.':'Creature sync pending. Retrying in 30 seconds.';
    }finally{busy=false}
  }
  root.GCCCreatureSync={tick,modified,status:()=>message&&GCCCreatures.allowed()?'<small role="status">'+message+'</small>':''};
})(typeof window==='undefined'?null:window);
