// The drag payload is only a handle to a live local selection. Never accept
// inventory data or character authority supplied by external drag sources.
window.GearTransfer=(()=>{
  const windows=new WeakMap(),type='application/x-gcc-gear';
  let drag,host,highlight;
  const id=c=>String(c._id),json=JSON.stringify;
  function requireOK(ok,message){if(!ok)throw Error(message)}
  function together(a,b){
    if(id(a)===id(b))return true;
    const uid=typeof GCCAuth!=='undefined'&&GCCAuth.getUser?.()?.uid;
    if(uid?(a.ownerUid!==uid||b.ownerUid!==uid):(a.ownerUid||b.ownerUid))return false;
    const x=ADNDWhere.get(id(a)),y=ADNDWhere.get(id(b));
    if(!x||!y||x.kind!==y.kind)return false;
    if(x.kind==='world')return !!x.sub&&x.sub===y.sub&&x.col===y.col&&x.row===y.row;
    return x.kind==='scene'&&x.scene===y.scene&&(x.level||0)===(y.level||0)&&
      [x.fx,x.fy,y.fx,y.fy].every(Number.isFinite)&&Math.hypot(x.fx-y.fx,x.fy-y.fy)<=.02;
  }
  function carrier(ctx,key){
    if(!key)return null;
    const h=ctx.holders.find(h=>h.id===String(key));
    requireOK(h,'Carrier unavailable.');
    requireOK(!h.reason,h.reason);
    return h;
  }
  function ready(source,target){
    requireOK(!localStorage.getItem('gcc-fight-'+id(source.c))&&!localStorage.getItem('gcc-fight-'+id(target.c)),'Finish combat first.');
    requireOK(!host.locked(),'Finish combat or travel before moving gear.');
    requireOK(together(source.c,target.c),'Only your own characters at the same location can exchange gear.');
  }
  function move(src,ids,dest,amount,coin,create){
    try{
      const s=create?src:host.context(id(src.c)),t=dest.pc===id(src.c)?s:host.context(dest.pc);
      requireOK(s&&t&&s.c===src.c,'Reopen the actor sheets and retry.');
      ready(s,t);
      if(create)requireOK(host.canGive(),'GM access required.');
      const key=GCC.KEYS.add1eChars,list=JSON.parse(localStorage.getItem(key)||'[]');
      const contexts=[...new Set([s,t])];
      for(const ctx of contexts){
        const matches=list.filter(c=>id(c)===id(ctx.c));
        requireOK(matches.length===1,'Character record missing or ambiguous.');
        const saved=matches[0];
        requireOK(saved.ownerUid===ctx.c.ownerUid&&saved._saved===ctx.c._saved&&!!saved.actorInventories===!!ctx.c.inventoryVersion,
          'Character changed. Reload before transferring.');
        ctx.index=list.indexOf(saved);
        ctx.draft=JSON.parse(json(ctx.c));
        ctx.draft.items??=[];
      }
      const a=s.draft,b=t.draft,items=a.items;
      const box=dest.box&&b.items.find(r=>r._id===dest.box);
      const h=carrier(t,box&&dest.inferOwner?t.owner(b,box):dest.member);
      if(dest.box)requireOK(box&&t.container(box)&&!box._nocarry&&t.owner(b,box)===(h?.id||''),'Container unavailable.');
      const selected=new Set(ids),roots=[],moving=new Set();
      for(const ctx of contexts){
        const used=new Set();
        for(const r of ctx.draft.items){
          if(!r._id)r._id=ctx.newId();
          requireOK(!used.has(r._id),'Duplicate item ID. Check the inventory.');
          used.add(r._id);
        }
      }
      if(create)roots.push({...create(),_id:s.newId()});
      for(const k of selected){
        const r=items.find(x=>x._id===k);
        requireOK(r,'Item no longer available.');
        let parent=r,skip=false;
        for(let depth=0;parent.in;depth++){
          requireOK(depth<8,'Invalid container chain.');
          parent=items.find(x=>x._id===parent.in);
          requireOK(parent,'Missing container.');
          if(selected.has(parent._id))skip=true;
        }
        if(skip)continue;
        const from=s.owner(a,r);
        requireOK(from!==null,'Retrieve stored gear first.');
        carrier(s,from);
        requireOK(!s.blocked(r),'Unequip the item or put out its light first.');
        roots.push(r);
      }
      function collect(r){
        requireOK(!moving.has(r),'Circular container.');
        moving.add(r);
        for(const x of items)if(x.in&&x.in===r._id)collect(x);
      }
      if(coin){
        requireOK(['cp','sp','ep','gp','pp'].includes(coin),'Unknown currency.');
        const field='wealth'+coin.toUpperCase();
        requireOK(Number.isSafeInteger(amount)&&amount>0&&amount<=+a[field],'Check the coin amount.');
        requireOK(!h||box,'Choose a container for the coins.');
        requireOK(!box||t.capacity(box)>0&&!t.def(box).accepts,'That container cannot hold coins.');
        requireOK(s===t||!(+a.pendingCoins?.[coin]),typeof PartyLoot==='undefined'?'Bank treasure before giving coins to another PC.':'Use Party → Party loads for unbanked coins and treasure.');
        a[field]-=amount;
        if(box){box.coins??={};box.coins[coin]=(+box.coins[coin]||0)+amount;}
        else b[field]=(+b[field]||0)+amount;
      }else{
        requireOK(roots.length,'Select gear first.');
        const same=!create&&s===t&&roots.every(r=>(r.in||'')===(box?box._id:'')&&s.owner(a,r)===(h?.id||''));
        if(same&&amount==null&&!dest.pin&&!(dest.unpin&&roots.some(r=>r.gearTop))&&!roots.some(r=>r.treasure&&!r.keepLoose&&!r.in)){
          requireOK(dest.anchor&&!selected.has(dest.anchor),'Already there. Drop onto a different item or container.');
          requireOK(!src.sorted?.(),'Select As packed before reordering items.');
        }
        if(amount!=null){
          const r=roots[0];
          requireOK(roots.length===1&&Number.isSafeInteger(amount)&&amount>0&&amount<=+r.qty&&!s.container(r)&&!r.st&&!r.coins,'Invalid stack quantity.');
          if(amount<+r.qty){
            r.qty-=amount;
            const part={...r,_id:s.newId(),qty:amount};delete part.no;roots[0]=part;
          }
        }
        roots.forEach(collect);
        requireOK(!moving.has(box),'A container cannot hold itself.');
        for(const r of moving){
          requireOK(!r._nocarry&&!r.worn&&!r.st?.lit,'Remove equipped or lit items first.');
          if(a!==b)requireOK(!r.pendingXP&&!(r.coins&&Object.values(a.pendingCoins||{}).some(Number)),typeof PartyLoot==='undefined'?'Bank treasure before transferring.':'Use Party → Party loads for unbanked coins and treasure.');
        }
        a.items=items.filter(r=>!moving.has(r));
        const remap=new Map(),used=new Set(b.items.map(x=>x._id));
        for(const r of moving){
          if(used.has(r._id))remap.set(r._id,s.newId());
          used.add(remap.get(r._id)||r._id);
        }
        for(const r of moving){
          if(roots.includes(r)){
            delete r.gearTop;delete r.away;r.in=box?box._id:null;
            if(r.treasure)r.keepLoose=!box&&!h;
            if(!box&&h)r.away={hold:h.id,name:h.name,sc:null};
          }else if(remap.has(r.in))r.in=remap.get(r.in);
          r._id=remap.get(r._id)||r._id;
          if(a!==b||!r.no){b._no=Math.max(1000,+b._no||0,...b.items.map(x=>+x.no||0))+1;r.no=b._no;}
          if(!box||!roots.includes(r))b.items.push(r);
        }
        if(box){
          for(const r of roots){
            const d=t.def(box);
            if(d.accepts)requireOK(d.accepts.includes(t.def(r).id),'Wrong ammunition for this container.');
            if(t.container(r)){
              const parent=b.items.find(x=>x._id===box.in);
              requireOK(!box.in||(parent&&t.magic(parent)&&!parent.in),'Too many nested containers.');
              if(b.items.some(x=>x.in===r._id&&t.container(x)))requireOK(!box.in&&t.magic(box),'Too many nested containers.');
            }
            b.items.push(r);
          }
        }
        if(same&&amount==null&&(dest.pin||dest.unpin))b.items=items;
      }
      // Keep the original item IDs when ordering siblings. Children refer to parents by ID.
      if(!coin&&dest.pin&&!box&&!h){
        const top=b.items.filter(r=>r.gearTop>0&&!r.in&&!r.away&&!moving.has(r)).sort((x,y)=>x.gearTop-y.gearTop);
        const index=top.findIndex(r=>r._id===dest.anchor);
        top.splice(index<0?0:index+Number(!!dest.after),0,...roots);
        top.forEach((r,i)=>r.gearTop=i+1);
      }else if(!coin&&dest.anchor&&!selected.has(dest.anchor)){
        const anchor=b.items.find(x=>x._id===dest.anchor&&!moving.has(x));
        if(anchor&&roots.every(r=>r.in=== (anchor.in||null)&&t.owner(b,r)===t.owner(b,anchor))){
          b.items=b.items.filter(x=>!roots.includes(x));
          b.items.splice(b.items.indexOf(anchor)+(dest.after?1:0),0,...roots);
        }
      }
      if(box&&b._fold)delete b._fold[box._id];
      for(let p=box,depth=0;p;p=b.items.find(x=>x._id===p.in)){
        requireOK(++depth<=8,'Container loop.');
        const d=t.def(p),kids=b.items.filter(x=>x.in===p._id);
        if(d.capQty)requireOK(kids.reduce((sum,x)=>sum+(+x.qty||1),0)<=d.capQty,'Not enough ammunition space.');
        else requireOK(kids.reduce((sum,x)=>sum+t.weight(b,x),t.coins(p))<=t.capacity(p)*10+1e-6,'Not enough room in '+p.name+'.');
      }
      if(h){
        const load=b.items.filter(x=>x.away?.hold!=null&&String(x.away.hold)===h.id).reduce((n,x)=>n+t.weight(b,x),0);
        requireOK(load<=h.cap+1e-6,h.name+' cannot carry that load.');
      }
      for(const ctx of contexts){
        const c=ctx.draft;
        const load=ctx.prepare(c);
        if(ctx===t&&(create||s!==t)&&!h)requireOK(load.cat!=='overloaded','The recipient cannot carry that load.');
        for(const next of ctx.rides(c)){
          if(next.total<=next.limit+1e-6)continue;
          const before=ctx.rides(ctx.c).find(m=>m.id===next.id);
          requireOK(next.total<=(before?.total||0)+1e-6,next.name+' cannot carry the rider and this load.');
        }
        c._saved=Math.max(Date.now(),(+c._saved||0)+1);
        const record=ActorInventory.pack(c,ctx.ret,list[ctx.index].actorInventories);
        list[ctx.index]=record;
      }
      localStorage.setItem(key,json(list));
      for(const ctx of contexts)Object.assign(ctx.c,ctx.draft);
      src.clear();
      const what=coin?amount+' '+coin.toUpperCase():roots.map(r=>s.label(r)).join(', ');
      try{
        for(const ctx of contexts)ctx.syncEquipment?.();
        if(typeof GCCSync!=='undefined')GCCSync.notifySync?.(key);
        host.changed(contexts,what+' → '+(h?.name||b.characterName)+(box?' · '+t.label(box):''));
      }catch(e){console.error(e);src.toast('Saved locally. Reload before moving more gear.');}
      return coin?1:roots.length;
    }catch(e){src.error=e.message;src.toast(e.message);return 0;}
  }
  function picker(src,ids,coin){
    const d=document.createElement('dialog');
    d.onkeydown=e=>e.stopPropagation();
    d.style.cssText='background:#271e15;color:#eee2cc;border:1px solid #ba9555;border-radius:7px;padding:18px;width:min(360px,90vw)';
    const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;e.style.cssText='display:block;width:100%;margin:6px 0;padding:7px;box-sizing:border-box';d.append(e);return e;};
    const row=src.c.items.find(x=>x._id===ids[0]);
    add('strong','Transfer · '+(coin?coin.toUpperCase():ids.length===1?src.label(row):ids.length+' selected'));
    d.style.colorScheme='dark';
    d.style.boxSizing='border-box';
    const field=(tag,label)=>{
      const name=add('label',label);
      name.style.cssText='display:block;color:#dab97c;margin:10px 0 4px';
      const el=add(tag,'');
      el.id='gear-'+label.toLowerCase();name.htmlFor=el.id;
      el.style.cssText+=';color:inherit;background:#19140e;border:1px solid #775d38;border-radius:4px;font:inherit';
      return el;
    };
    const actor=field('select','Recipient'),bag=field('select','Container');
    actor.setAttribute('aria-label','Recipient');bag.setAttribute('aria-label','Container');
    const choices=[];
    for(const pc of host.people()){
      if(!together(src.c,pc))continue;
      const ctx=host.context(id(pc));if(!ctx)continue;
      for(const h of [null,...ctx.holders.filter(x=>x.cap&&!x.reason)]){
        actor.add(new Option(pc.characterName+(h?' · '+h.name:''),choices.length));
        choices.push({ctx,member:h?.id||''});
      }
    }
    if(!choices.length)return src.toast('No available recipients.');
    // Start with the current carrier, even when a second PC's sheet is in front.
    const current=choices.findIndex(x=>id(x.ctx.c)===id(src.c)&&x.member===(src.member||''));
    if(current>=0)actor.selectedIndex=current;
    actor.onchange=()=>{
      const {ctx,member}=choices[+actor.value];bag.replaceChildren();
      if(!coin||!member)bag.add(new Option(member?'Loose cargo':'Carried directly',''));
      const rows=ctx.c.items||[],byId=new Map(rows.map(r=>[r._id,r]));
      const seen=new Map();
      for(const r of rows){
        if(!ctx.container(r)||ctx.owner(ctx.c,r)!==member||r._nocarry)continue;
        const def=ctx.def(r);
        if(coin&&(!ctx.capacity(r)||def.accepts))continue;
        const path=[],visited=new Set();
        let blocked=false;
        for(let x=r;x;x=byId.get(x.in)){
          if(visited.has(x)||(id(ctx.c)===id(src.c)&&ids.includes(x._id))){blocked=true;break;}
          visited.add(x);path.unshift(ctx.label(x));
          if(!x.in)break;
        }
        if(blocked)continue;
        const name=path.join(' / '),n=(seen.get(name)||0)+1;
        seen.set(name,n);
        const used=rows.filter(k=>k.in===r._id).reduce((v,k)=>v+(def.capQty?(+k.qty||1):ctx.weight(ctx.c,k)),def.capQty?0:ctx.coins(r));
        const space=def.capQty?Math.max(0,def.capQty-used)+' slots':Math.max(0,Math.round(ctx.capacity(r)*10-used)/10)+' lb';
        bag.add(new Option(name+(n>1?' ('+n+')':'')+' · '+space+' free',r._id));
      }
      if(!bag.length)bag.add(new Option('No suitable container','-'));
    };
    actor.onchange();
    const max=coin?+src.c['wealth'+coin.toUpperCase()]:ids.length===1&&!src.container(row)&&!row.st&&!row.coins?+row.qty:0;
    let qty;
    if(coin||max>1){qty=field('input','Quantity');qty.type='number';qty.min=1;qty.max=qty.value=max;qty.setAttribute('aria-label','Quantity');}
    const submit=add('button','Transfer');
    submit.style.cssText+=';background:#deb658;color:#241706;font-weight:bold;border:0;border-radius:4px;cursor:pointer';
    submit.onclick=()=>{
      if(bag.value==='-'){error.textContent='Choose a recipient with a coin container.';return;}
      const {ctx,member}=choices[+actor.value];
      if(id(ctx.c)===id(src.c)&&member===(src.member||'')&&
         (coin?!bag.value:ids.every(key=>{const r=src.c.items.find(x=>x._id===key);return (r?.in||'')===bag.value&&!(r?.treasure&&!r.keepLoose&&!r.in);}))){
        error.textContent='Choose a different recipient or container.';return;
      }
      if(move(src,ids,{pc:id(ctx.c),member,box:bag.value},qty?+qty.value:null,coin))d.close();
      else error.textContent=src.error;
    };
    const error=add('small','');
    add('button','Cancel').onclick=()=>d.close();d.onclose=()=>d.remove();document.body.append(d);d.showModal();
  }
  function target(e){
    for(const z of e.composedPath()){
      if(z.dataset?.owner)return {el:z,pc:z.dataset.owner,member:z.dataset.member||''};
      if(z.id==='cv')return host.token(e,z)||{el:z,ground:true};
      if(z.id==='hex-svg')return {el:z,ground:true};
      const ctx=windows.get(z);if(!ctx||!z.querySelector('[data-cwtab]'))continue;
      const zone=e.composedPath().find(x=>x.dataset?.drop||x.dataset?.who!=null);
      const key=zone?.dataset.drop||'';
      const row=e.composedPath().find(x=>x.matches?.('.gr-row[data-gid]'));
      const rect=row?.getBoundingClientRect();
      const pin=key==='loose'&&!!(zone.dataset.top||zone.dataset.pin);
      return {el:zone||z,pin,unpin:key==='loose'&&!pin,row,anchor:row?.dataset.gid,after:row&&e.clientY>rect.top+rect.height/2,pc:id(ctx.c),inferOwner:true,member:zone?.dataset.who??(key.startsWith('h:')?key.slice(2):key==='loose'?'':ctx.member),
        box:key&&key!=='loose'&&!key.startsWith('h:')?key:''};
    }
  }
  function grant(dst,create,tell){
    if(!host.canGive())return tell('GM access required.');
    if(!dst?.pc)return tell('Drop onto an actor sheet or container.');
    const ctx=host.context(dst.pc);
    if(!ctx)return tell('Reopen the actor sheet.');
    const src={...ctx,toast:tell,clear:()=>{}};
    if(move(src,[],dst,null,null,create))tell('Gave '+create().name+' to '+(ctx.holders.find(h=>h.id===dst.member)?.name||ctx.c.characterName)+'.');
  }
  let marker;
  function reset(){
    marker?.classList.remove('insert-before','insert-after');marker=null;
    highlight?.classList.remove('over');highlight=null;
  }
  window.addEventListener('dragover',e=>{
    if(!drag)return;
    const dst=target(e);reset();if(!dst)return;
    e.preventDefault();e.stopPropagation();highlight=dst.el;highlight?.classList.add('over');
    if(dst.row&&!drag.coin&&!drag.create){marker=dst.row;marker.classList.add(dst.after?'insert-after':'insert-before');}
  },true);
  window.addEventListener('dragend',()=>{reset();drag=null;},true);
  window.addEventListener('drop',async e=>{
    if(!drag)return;
    if(drag.create){
      const {create,tell}=drag;drag=null;reset();e.preventDefault();e.stopPropagation();
      return grant(target(e),create,tell);
    }
    const {src,ids,shift,coin}=drag,dst=target(e);reset();drag=null;
    e.preventDefault();e.stopPropagation();if(!dst)return;
    if(dst.ground){
      if(coin||ids.length!==1||!host.active(src.c)||host.locked())return src.toast('Drop one item from the active character at a time.');
      const r=src.c.items.find(x=>x._id===ids[0]);
      if(!r||r.in||r.away||host.context(id(src.c)).blocked(r))return src.toast('Carry the item loose before dropping it.');
      if(await GCCDialog.confirm('Drop gear?', 'Leave this item and its contents at your current position?',{okText:'Drop'})){
        if(host.active(src.c)&&!host.locked()&&src.c.items.includes(r)&&!r.in&&!r.away&&!host.context(id(src.c)).blocked(r))src.ground(r);
      }
      return;
    }
    let amount=null;
    if(coin||(ids.length===1&&(shift||e.shiftKey))){
      const max=coin?src.c['wealth'+coin.toUpperCase()]:src.c.items.find(r=>r._id===ids[0])?.qty;
      if(coin||max>1){
        const value=await GCCDialog.prompt('Transfer quantity',{intro:'How many? Maximum '+max+'.',placeholder:String(max),okText:'Transfer'});
        if(value==null)return;amount=Number(value);
      }
    }
    move(src,ids,dst,amount,coin);
  },true);
  return {grant,startGrant(e,create,tell){
      if(!host.canGive()){e.preventDefault();return}
      drag={create,tell};e.dataTransfer.setData('application/x-gcc-template','local');e.dataTransfer.effectAllowed='copy';
    },init(h){host=h;},bind(w,ctx){windows.set(w,ctx);},
    start(e,w,ids,coin){drag={src:windows.get(w),ids,coin,shift:e.shiftKey};e.dataTransfer.setData(type,'local');e.dataTransfer.effectAllowed='move';},
    pin(w,r,pin){
      const src=windows.get(w);
      return move(src,[r._id],{pc:id(src.c),member:'',pin,unpin:!pin});
    },
    pick(w,ids,coin){picker(windows.get(w),ids,coin);},
    storeCoins(w,box,member,n,k){const src=windows.get(w);return move(src,[],{pc:id(src.c),member,box},n,k);},
    send(w,rows,member,box){const src=windows.get(w);return move(src,rows.map(r=>r._id),{pc:id(src.c),member,box});}};
})();
