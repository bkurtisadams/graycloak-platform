// Actor cargo is saved alongside the owner's record in one write. Personal
// henchman equipment stays on member.ch, where combat and recruitment read it.
window.ActorInventory=(()=>{
  const json=JSON.stringify;
  function actors(ret){
    const map=new Map();
    for(const [kind,list] of [['member',ret.members],['mount',ret.mounts]]){
      for(const m of list||[]){
        const id=String(m.id??'');
        if(!id||map.has(id))throw Error('Missing or duplicate companion ID. Check the company roster.');
        map.set(id,{id,kind,name:m.name||id,items:[]});
      }
    }
    return map;
  }
  // Compatibility view for existing scene, sheet and travel rules. Never save
  // these synthesized holder links as a second copy of the actor inventory.
  function view(pc){
    if(!pc?.actorInventories)return pc;
    const {actorInventories,...out}=pc;
    if(actorInventories.version!==1)throw Error('Unsupported actor inventory version.');
    out.items=[...pc.items];
    for(const a of actorInventories.actors){
      for(const r of a.items)out.items.push(r.in?r:{...r,away:{hold:a.id,name:a.name,sc:null,...r.away}});
    }
    out.inventoryVersion=1;
    return out;
  }
  function pack(pc,ret,previous){
    if(pc.inventoryVersion!==1||pc.actorInventories)return pc;
    const owners=actors(ret),items=[],byId=new Map();
    for(const r of pc.items){
      if(!r?._id||byId.has(String(r._id)))throw Error('Missing or duplicate item ID. Check '+(r?.name||'inventory')+'.');
      byId.set(String(r._id),r);
    }
    for(const r of pc.items){
      let root=r;
      const seen=new Set();
      while(root.in){
        if(seen.has(root))throw Error('Container loop at '+r.name+'.');
        if(root.away)throw Error('Two locations for '+root.name+'.');
        seen.add(root);
        root=byId.get(String(root.in));
        if(!root)throw Error('Missing container for '+r.name+'.');
      }
      if(root.away?.hold==null){items.push(r);continue;}
      const id=String(root.away.hold);
      // A retinue may still be syncing on another device. Keep its cargo
      // under the last verified actor identity until the roster is available.
      if(!owners.has(id)){
        const prior=previous?.actors.find(a=>a.id===id);
        if(prior)owners.set(id,{...prior,items:[]});
      }
      const owner=owners.get(id);
      if(!owner)throw Error('Unknown carrier for '+root.name+'. Check the company roster.');
      const row={...r};
      if(r===root){
        const {hold,name,sc,...extra}=row.away;
        if(sc!=null)extra.sc=sc;
        if(Object.keys(extra).length)row.away=extra;else delete row.away;
      }
      owner.items.push(row);
    }
    const {inventoryVersion,...stored}=pc;
    return {...stored,items,actorInventories:{version:1,actors:[...owners.values()]}};
  }
  function verify(pc,ret){
    const stored=pack({...pc,inventoryVersion:1},ret);
    const check=view(JSON.parse(json(stored)));
    const normalize=r=>{
      const {away,...rest}=r;
      if(away?.hold==null)return json({...rest,away});
      const {name,hold,sc,...other}=away;
      return json({...rest,away:{hold:String(hold),sc:sc??null,...other}});
    };
    const original=new Map(pc.items.map(r=>[r._id,normalize(r)]));
    for(const r of check.items){
      if(original.get(r._id)!==normalize(r))throw Error('Verification failed for '+r.name+'.');
      original.delete(r._id);
    }
    if(original.size)throw Error('Items missing after conversion.');
    return stored;
  }
  function review(pc,ret,key,done){
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(420px,90vw);background:#291f16;color:#f2e6cc;border:1px solid #be9651;border-radius:8px;padding:20px;line-height:1.5';
    function add(tag,text){
      const el=document.createElement(tag);el.textContent=text;dialog.append(el);return el;
    }
    function button(text,action){
      const b=add('button',text);b.style.cssText='padding:8px;margin:5px;cursor:pointer';b.onclick=action;return b;
    }
    add('strong','Actor inventories · '+pc.characterName);
    const status=add('p','');
    const rk='gcc-retinue-'+pc._id;
    function snapshot(){
      const rows=JSON.parse(localStorage.getItem(key)||'[]').filter(c=>String(c._id)===String(pc._id));
      if(rows.length!==1)throw Error('Expected one saved character. Reopen the sheet.');
      const company=JSON.parse(localStorage.getItem(rk)||'{}');
      const character=rows[0];
      if(character.actorInventories||character._saved!==pc._saved||json(character.items)!==json(pc.items))
        throw Error('Character changed. Reopen the game before reviewing.');
      if(json([...actors(ret).values()])!==json([...actors(company).values()]))throw Error('Save the company and reopen the sheet first.');
      return {character,company};
    }
    try{
      const before=snapshot(),stored=verify(before.character,before.company);
      status.textContent=pc.items.length+' item rows verified, including container contents. No changes saved.';
      add('div',pc.characterName+' · '+stored.items.length+' rows including stored gear');
      for(const a of stored.actorInventories.actors){
        const own=before.company.members?.find(m=>String(m.id)===a.id)?.ch?.items?.length||0;
        add('div',a.name+' · '+a.items.length+' cargo rows'+(own?' · '+own+' personal rows unchanged':''));
      }
      add('p','Save the JSON backup before converting. Use the updated game on every device.');
      button('Download backup',()=>{
        const link=document.createElement('a');
        link.href=URL.createObjectURL(new Blob([json(before)],{type:'application/json'}));
        link.download='inventory-before-'+pc._id+'.json';link.click();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);apply.disabled=false;
      });
      const apply=button('Convert inventories',()=>{
        try{
          if(json(snapshot())!==json(before)||window.GCCSidebar?.gearLocked?.()||['active','paused'].includes(window.GHMapHost?.journey()?.status))throw Error('Finish travel or combat and review the current save again.');
          const list=JSON.parse(localStorage.getItem(key));
          stored._saved=Math.max(Date.now(),(+pc._saved||0)+1);
          list[list.findIndex(c=>String(c._id)===String(pc._id))]=stored;
          // setItem is atomic. A quota failure must not trigger a cloud save.
          localStorage.setItem(key,json(list));
        }catch(e){status.textContent=e.message+' Conversion cancelled.';return;}
        pc.inventoryVersion=1;pc._saved=stored._saved;
        dialog.close();done();
        if(typeof GCCSync!=='undefined')GCCSync.notifySync?.(key);
      });
      apply.disabled=true;
    }catch(e){status.textContent=e.message+' Nothing changed.';}
    button('Close',()=>dialog.close());
    dialog.onclose=()=>dialog.remove();document.body.append(dialog);dialog.showModal();
  }
  // Older followers have only names on their combat rows. Reserve explicit
  // links first, then pair the remaining copies in inventory order.
  function weaponIndex(c,row){
    const ws=c.weapons||[], linked=w=>w?.itemId!=null;
    if(row._id!=null){
      const i=ws.findIndex(w=>linked(w)&&String(w.itemId)===String(row._id));
      if(i>=0)return i;
    }
    const copies=(c.items||[]).filter(r=>r?.name===row.name&&['weapon','ranged'].includes(r.notes)
      &&!ws.some(w=>linked(w)&&String(w.itemId)===String(r._id)));
    let n=copies.indexOf(row);
    return ws.findIndex(w=>w&&!linked(w)&&w.name===row.name&&n--===0);
  }

  // Sheet edits touch one record only. Keep personal gear separate from
  // cargo, even when a follower is carrying both.
  function saveSheet({pc,member,ret,key,snapshot,changes,newId,write}){
    const live=member?member.ch:pc, original=JSON.parse(snapshot);
    const stored=JSON.parse(localStorage.getItem(key)||'null');
    const matches=(member?stored?.members:stored)?.filter(x=>x&&
      (member?String(x.id)===String(member.id):String(x._id)===String(pc._id)))||[];
    const record=matches[0], saved=member?record?.ch:record&&view(record);
    const stale=()=>{throw Error('Inventory changed. Reopen the sheet before editing.');};
    if(matches.length!==1||!saved||original._id!==live._id||saved._id!==live._id||
      (member?record.rev!==member.rev: saved._payment!==pc._payment||saved.inventoryVersion!==pc.inventoryVersion||
        saved._saved!==original._saved||pc._saved!==original._saved||saved.ownerUid!==pc.ownerUid))stale();
    const patch=Object.fromEntries(Object.entries(changes).filter(([k,v])=>json(v)!==json(original[k])));
    if('items' in changes||'weapons' in changes){
      // Check both halves together, including a wield change during editing.
      for(const k of ['items','weapons','wieldIdx']){
        if(json(original[k])!==json(live[k]))stale();
        if(member&&json(original[k])!==json(saved[k]))stale();
      }
      if(member&&('items' in patch||'weapons' in patch)){
        const next={items:(changes.items||live.items||[]).map(r=>({...r,_id:r._id||newId()})),
          weapons:(changes.weapons||live.weapons||[]).map(w=>({...w}))};
        if(new Set(next.items.map(r=>String(r._id))).size!==next.items.length)stale();
        for(const r of next.items)if(['weapon','ranged'].includes(r.notes)){
          const i=weaponIndex(next,r);
          if(i>=0)next.weapons[i].itemId=r._id;
        }
        Object.assign(patch,next);
      }
    }
    for(const k of Object.keys(patch)){
      if(json(original[k])!==json(live[k])||(member&&json(original[k])!==json(saved[k])))stale();
    }
    if(member)Object.assign(saved,patch);
    else{
      patch._saved=Math.max(Date.now(),(+pc._saved||0)+1);
      stored[stored.indexOf(record)]=pack({...saved,...patch},ret,record.actorInventories);
    }
    const expected=json(stored);
    if(write)write(key,stored);else localStorage.setItem(key,expected);
    if(json(JSON.parse(localStorage.getItem(key)||'null'))!==expected)throw Error('Inventory was not saved. Check browser storage and retry.');
    Object.assign(live,patch);
  }
  return {view,pack,verify,review,weaponIndex,saveSheet};
})();
