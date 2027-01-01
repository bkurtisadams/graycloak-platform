// Personal organization only. Actor records and campaign membership stay in their original stores.
window.GCCDirectory=function(main,{esc,attr,canGive,refresh,actorIndex,choose,active,map}){
  const key=()=> 'gcc-directory:'+JSON.stringify([typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid||null,ADNDWhere.camp()]);
  let archive=false,query='',scope='',drag='';
  function read(){
    const data=JSON.parse(localStorage.getItem(key())||'{"folders":[],"places":{}}');
    if(!Array.isArray(data.folders)||!data.places)throw Error('Invalid folder data');
    return data;
  }
  function change(fn){
    try{const data=read();fn(data);localStorage.setItem(key(),JSON.stringify(data));refresh();return true}
    catch(e){alert('Folder changes could not be saved. '+e.message);return false}
  }
  function move(id,to){
    change(data=>{
      if(to&&!data.folders.some(f=>f.id===to))throw Error('Folder no longer exists.');
      if(to)data.places[id]=to;else delete data.places[id];
    });
  }
  function draw(rows){
    if(scope!==key()){scope=key();query='';archive=false;drag=''}
    let data;
    try{data=read()}catch{return '<small>Folder storage unavailable</small>'+rows.map(r=>r.html).join('')}
    const {folders,places}=data;
    const archived=new Set(data.archive||[]);
    rows=rows.filter(r=>archived.has(r.id)===archive);
    const groups=new Map([['',[]],...folders.map(f=>[f.id,[]])]);
    // Group after visibility and archive checks. Keep stored personal placements
    // intact so a released member can return to its original folder.
    rows.sort((a,b)=>a.name.localeCompare(b.name));
    const owners=new Map(rows.filter(r=>r.pc&&!r.member).map(r=>[r.pc,r]));
    const children=new Map();
    for(const row of rows){
      const owner=row.serving&&owners.get(row.pc);
      if(owner){
        if(!children.has(owner))children.set(owner,[]);
        children.get(owner).push(row);
      }
    }
    for(const row of rows){
      if(row.serving&&owners.has(row.pc))continue;
      (groups.get(places[row.id])||groups.get('')).push(row,...(children.get(row)||[]));
    }
    function list(id){
      return groups.get(id).map(r=>'<div class="ad-row" '+(r.serving&&owners.has(r.pc)?'data-follower style="margin-left:16px;border-left:2px solid var(--brd2)" ':'')+(r.id?'draggable="true"':'')+'>'+r.html+
        (r.id?(r.serving&&owners.has(r.pc)?'':'<button class="ad-more" data-dir="move" aria-label="Move '+attr(r.name)+' to folder" title="Move to folder">↪</button>')+'<button class="ad-more" data-dir="menu"  aria-label="Actor actions">⋮</button>':'')+'</div>').join('');
    }
    let html='<div class="ad-list"><div class="ad-tools"><button data-dir="create">+ Actor</button><button data-dir="new">+ Folder</button><button data-dir="archive">'+(archive?'Back':'Archive')+'</button></div><input type="search" aria-label="Search actors" placeholder="Search name, class or owner…" value="'+attr(query)+'">';
    const seen=new Set();
    function tree(parent){
      return folders.filter(f=>(f.parent||'')===parent&&!seen.has(f.id)).sort((a,b)=>a.name.localeCompare(b.name)).map(f=>{
        seen.add(f.id);
        const color=/^#[a-f0-9]{6}$/i.test(f.color)?f.color:'#b68d54';
        return '<div class="ad-folder" style="--stripe:'+color+'" data-place="'+attr(f.id)+'"><div class="ad-tools" draggable="true"><button data-dir="fold" data-closed="'+!!f.closed+'" aria-expanded="'+(!f.closed||!!query)+'">'+(f.closed&&!query?'▸ ':'▾ ')+esc(f.name)+' · '+groups.get(f.id).length+'</button><button class="ad-more" data-dir="sub" title="New subfolder">+</button><button class="ad-more" data-dir="edit" aria-label="Edit folder">⋮</button></div><div class="ad-contents" '+(f.closed&&!query?'hidden':'')+'>'+tree(f.id)+list(f.id)+'</div></div>';
      }).join('');
    }
    if(!archive&&canGive())html+='<small>Drag to Henchmen or Mounts on a sheet.'+(map?'':' Drop on the scene to position your party or place a hostile creature.')+'</small>';
    html+=tree('');
    return html+'<div data-place="">'+(folders.length?'<small>Unfiled</small>':'')+list('')+'</div><small data-empty hidden>No matching actors</small></div>';
  }
  function filter(){
    const root=main.querySelector('.ad-list');if(!root)return;
    const term=query.trim().toLowerCase();
    let count=0;
    for(const row of root.querySelectorAll('.ad-row')){
      row.hidden=!row.textContent.toLowerCase().includes(term);
      if(!row.hidden)count++;
    }
    let parent=null,matched=false;
    for(const row of root.querySelectorAll('.ad-row')){
      if(!row.hasAttribute('data-follower')){parent=row;matched=!row.hidden}
      else if(parent){
        if(matched)row.hidden=false;
        if(!row.hidden)parent.hidden=false;
      }
    }
    for(const folder of root.querySelectorAll('.ad-folder')){
      folder.hidden=!!term&&!folder.querySelector('.ad-row:not([hidden])');
      const b=folder.querySelector('[data-dir=fold]');
      const closed=term?false:b.dataset.closed==='true';
      folder.querySelector('.ad-contents').hidden=closed;
      b.setAttribute('aria-expanded',String(!closed));
    }
    root.querySelector('[data-empty]').hidden=!!count;
  }
  main.addEventListener('input',e=>{if(e.target.matches('.ad-list input')){query=e.target.value;filter()}});
  function modal(title,content,action,submit){
    const d=document.createElement('dialog');
    d.className='ad-dialog';
    d.innerHTML='<form><strong>'+esc(title)+'</strong>'+content+'<div class="ad-tools"><button type="button" data-close>Cancel</button><button>'+action+'</button></div></form>';
    document.body.append(d);
    d.querySelector('[data-close]').onclick=()=>d.close();
    d.onclose=()=>d.remove();
    const at=key();
    d.onsubmit=async e=>{
      e.preventDefault();if(at!==key())return d.close();
      if(d.dataset.busy)return;
      d.dataset.busy='1';
      try{if(await submit(new FormData(e.target),d)!==false)d.close()}catch(err){
      let out=d.querySelector('[role=alert]');if(!out){out=document.createElement('small');out.setAttribute('role','alert');d.querySelector('form').append(out)}out.textContent=err.message;
      }finally{delete d.dataset.busy}
    };
    d.showModal();return d;
  }
  function createActor(parent=''){
    const gm=canGive(),cp=ADNDWhere.camp(),scope=key();
    const folders=read().folders;
    const d=modal('Create actor',
      '<label>Actor type<select name="type"><option value="pc">Player character</option>'+
      (gm?'<option value="npc">Non-player character</option><option value="creature">Creature from Monsters</option>':'')+
      '</select></label><label hidden data-book>Monster<select name="book"><option value="">Browse Monsters tab…</option></select></label>'+
      '<label>Name<input name="name" maxlength="60" placeholder="Optional · choose during creation"></label>'+
      '<label>Folder<select name="folder"><option value="">Unfiled</option>'+
      folders.map(f=>'<option value="'+attr(f.id)+'" '+(parent===f.id?'selected':'')+'>'+esc(f.name)+'</option>').join('')+'</select></label>'+
      (gm&&cp?'<label data-party><input type="checkbox" name="party"> Add to campaign Party</label>':'')+
      '<label><input type="checkbox" name="open"> Open sheet after saving</label><small data-help></small>',
      'Continue',form=>{
        const type=form.get('type'),name=form.get('name').trim(),folder=form.get('folder'),show=form.has('open');
        if(type!=='pc'&&!canGive())throw Error('GM permission required.');
        const options={origin:originId,scope,folder,show,name,party:type==='pc'&&canGive()&&form.has('party')};
        if(type==='creature'){
          if(!form.get('book')){
            if(folder||name||show)throw Error('Choose a monster here to keep these options.');
            GCCSidebar.select('monsters');return;
          }
          GCCCreatures.show(form.get('book'),undefined,{name,saved:m=>{
            if(key()===scope)created(GCCActors.uid('creature',m.id),options);
          }});
          return;
        }
        const token='gcc-create-'+crypto.getRandomValues(new Uint32Array(4)).join('-');
        localStorage.setItem(token,JSON.stringify({...options,at:Date.now()}));
        window.open(ADNDWhere.link('adnd-game.html?createActor='+type+'&draft='+token,''),'_blank','noopener');
      });
    const f=d.querySelector('form'),book=f.querySelector('[data-book]'),party=f.querySelector('[data-party]');
    function update(){
      const type=f.elements.type.value;
      if(party)party.hidden=type!=='pc';
      book.hidden=type!=='creature';
      if(!book.hidden&&f.elements.book.length===1)
        for(const [id,m] of Object.entries(ADNDBestiary.B).sort((a,b)=>a[1].name.localeCompare(b[1].name)))
          f.elements.book.add(new Option(m.name,id));
      f.querySelector('[data-help]').textContent=book.hidden?'Finish the character in a new tab. Your active traveller stays selected.':'Review hit points and save the creature here.';
    }
    f.elements.type.onchange=update;update();
  }
  function created(id,options){
    archive=false;query='';
    if(options.folder&&read().folders.some(f=>f.id===options.folder)&&read().places[id]!==options.folder)move(id,options.folder);
    refresh();
    if(options.show&&actorIndex()?.get(id))choose({dataset:{actorId:id}});
  }
  window.addEventListener('storage',e=>{
    if(!e.key?.startsWith('gcc-created-')||!e.newValue)return;
    const data=JSON.parse(e.newValue);
    if(data.scope===key()&&data.origin===originId)created(data.id,data);
  });
  const originId=crypto.getRandomValues(new Uint32Array(3)).join('-');

  main.addEventListener('click',e=>{
    const b=e.target.closest('[data-dir]');if(!b)return;
    const op=b.dataset.dir,id=b.closest('[data-place]')?.dataset.place;
    if(op==='menu')return actorMenu(e,b.closest('.ad-row'));
    if(op==='archive'){archive=!archive;query='';refresh();return}
    if(op==='create')return createActor();
    const data=read(),folder=op==='edit'?data.folders.find(f=>f.id===id):null;
    if(op==='fold')return change(d=>{const f=d.folders.find(x=>x.id===id);f.closed=!f.closed});
    if(op==='move'){
      const row=b.closest('.ad-row'),actor=row.querySelector('[data-actor-id]').dataset.actorId;
      if(!data.folders.length)return newFolder(actor);
      return modal('Move '+row.querySelector('b').textContent,'<label>Folder<select name="to"><option value="">Unfiled</option>'+data.folders.map(f=>'<option value="'+attr(f.id)+'" '+(id===f.id?'selected':'')+'>'+esc(f.name)+'</option>').join('')+'</select></label>','Move',form=>move(actor,form.get('to')));
    }
    function newFolder(actor){
      const parent=folder?.parent||(op==='sub'?id:'');
      const choices=data.folders.filter(f=>f!==folder).map(f=>'<option value="'+attr(f.id)+'" '+(f.id===parent?'selected':'')+'>'+esc(f.name)+'</option>').join('');
      modal(folder?'Edit folder':'New folder','<label>Folder name<input name="name" maxlength="50" required value="'+attr(folder?.name||'')+'"></label><label>Parent<select name="parent"><option value="">Top level</option>'+choices+'</select></label><label>Color<input type="color" name="color" value="'+attr(folder?.color||'#b68d54')+'"></label>'+(folder?'<label><input type="checkbox" name="remove"> Remove folder and move contents to parent</label>':''),'Save',form=>{
        const name=form.get('name').trim();
        return change(d=>{
          const f=folder&&d.folders.find(x=>x.id===id);
          if(form.has('remove')&&f){
            d.folders=d.folders.filter(x=>x!==f);
            for(const x of d.folders)if(x.parent===id)x.parent=f.parent||'';
            for(const a in d.places)if(d.places[a]===id)d.places[a]=f.parent||'';
            return;
          }
          if(!name||d.folders.some(x=>x!==f&&x.name.toLowerCase()===name.toLowerCase()))throw Error('Choose a unique name.');
          const item=f||{id:'f'+Date.now()};
          if(!f)d.folders.push(item);
          item.name=name;item.color=form.get('color');
          reparent(d,item.id,form.get('parent'));
          if(actor)d.places[actor]=item.id;
        });
      });
    }
    newFolder();
  });
  // Resolve again at confirmation time. Never edit a cached sheet or a retinue projection.
  function mutate(id,op,name){
    const binding=actorIndex()?.get(id);
    if(!canGive()||!binding)throw Error('GM access and a current actor are required.');
    const {actor:a,record:r}=binding,copy=op==='copy',del=op==='delete';
    if(!del&&!name)throw Error('Enter a name.');
    const uid=crypto.getRandomValues(new Uint32Array(4)).join('-');
    if(a.source==='independent'){
      if(r.placement&&!copy)throw Error('Remove this creature from its scene first.');
      const rows=GCCCreatures.list(),i=rows.findIndex(x=>x.id===a.member);
      if(i<0)throw Error('Creature no longer available.');
      if(copy){const x={...rows[i],id:'beast-'+uid,name};delete x.placement;rows.push(x)}
      else if(del)rows.splice(i,1);
      else rows[i].name=name;
      if(!copy)GCCCreatures.close(a.member);
      GCCCreatures.write(rows);
      return;
    }
    if(a.source!=='character')
      throw Error('Release this actor from its company first.');
    const key=GCC.KEYS?.add1eChars||'gcc-add1e-chars',cp=ADNDWhere.camp();
    const list=JSON.parse(localStorage.getItem(key)||'[]'),pc=a.pc;
    const i=list.findIndex(x=>String(x._id)===pc);
    if(i<0)throw Error('Character no longer available.');
    const camps=JSON.parse(localStorage.getItem(GCC.KEYS?.campaigns||'gcc-campaigns')||'[]');
    const camp=camps.find(c=>String(c.id)===String(cp));
    if(cp&&!camp)throw Error('Reload the campaign before making changes.');
    const same=x=>String(x?._id||x?._ref?._id)===pc;
    const refs=(camp?.characters||[]),ref=refs.find(same);
    const ret=JSON.parse(localStorage.getItem('gcc-retinue-'+pc)||'{}');
    const before=JSON.stringify(list);
    let next=refs;
    if(copy){
      const x=structuredClone(list[i]);
      if(!x)throw Error('This actor has no character sheet.');
      for(const k of ['ownerUid','playerUid','henchmanOf','henchman','partyId','familiar','actorInventories','_ref','_load','_footPace'])delete x[k];
      if(x.items){
        const away=new Set(x.items.filter(v=>v.away?.hold).map(v=>v._id));
        for(let n=away.size;n;){for(const v of x.items)if(v.in&&away.has(v.in))away.add(v._id);if(n===away.size)break;n=away.size}
        x.items=x.items.filter(v=>!away.has(v._id));
      }
      delete x._born;
      if(cp)x._born={camp:cp,at:Date.now()};
      x._id='copy-'+uid;x.characterName=name;x._saved=Date.now();x.actorType=a.type;
      list.push(x);
      next=refs.concat([{_id:x._id,name,storageKey:key,role:a.type,partyMember:false}]);
    }else{
      if(pc===active())throw Error('Switch to another character before changing the character in play.');
      if(refs.filter(same).length>1||list.filter(same).length>1)throw Error('Resolve duplicate records on the campaign page first.');
      if(del&&Object.keys(localStorage).some(k=>k.startsWith('gcc-joined-')&&localStorage.getItem(k)===pc))
        throw Error('Unassign this player character from the campaign first.');
      if([...ActorWindows.frames.keys()].some(k=>k.startsWith(pc+'/')))throw Error('Close this character’s sheets first.');
      if(camps.some(c=>c!==camp&&c.characters?.some(same)))throw Error('Also used in another campaign. Archive locally instead.');
      if(ref?._ref||ref?.henchmanOf||ref?.pendingService||ref?.playerUid||list[i].ownerUid&&list[i].ownerUid!==(typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid))
        throw Error('Manage this linked character from the campaign first.');
      if(del){
        if(camp&&(!ref||(ref.partyMember??(a.type==='pc'&&String(list[i]._born?.camp)!==String(cp)))))throw Error('Remove this character from the campaign party first.');
        if(ret.members?.length||ret.mounts?.length||list[i].familiar||list[i].actorInventories?.actors?.length||
          camps.some(c=>c.characters?.some(x=>String(x.henchmanOf)===pc)))throw Error('Release followers, mounts and familiars before deleting.');
        if((globalThis.GHSave||localStorage).getItem(ADNDWhere.scoped('gh-journey-active',pc))||
           (!map&&(CB||ADNDMembership.travellers(PTY.party).map(String).includes(pc)))||
           (map&&window.GHPartyHUD?.companions?.()?.some(x=>String(x.id)===pc)))
          throw Error('Finish the journey or combat and leave the travelling party first.');
        list.splice(i,1);next=refs.filter(x=>!same(x));
      }else{
        list[i].characterName=name;list[i]._saved=Date.now();
        next=refs.map(x=>same(x)?{...x,name}:x);
      }
    }
    const json=JSON.stringify(list);
    try{
      GCC.save(key,list);
      if(localStorage.getItem(key)!==json)throw Error('Character save failed.');
      if(camp){
        GCC.updateCampaign(cp,{characters:next,players:next.length});
        if(JSON.stringify(GCC.getCampaign(cp)?.characters)!==JSON.stringify(next))throw Error('Campaign save failed.');
      }
    }catch(err){
      if(localStorage.getItem(key)===json)GCC.save(key,JSON.parse(before));
      throw err;
    }
    if(del){
      (globalThis.GHSave||localStorage).removeItem(ADNDWhere.scoped('gh-effects',pc));
      if(typeof GCCSync!=='undefined')GCCSync.recordListDeletes?.(key,[pc]);
      for(const k of Object.keys(localStorage)){
        if((/^gcc-(scenepos|foes|met)-/.test(k)&&k.endsWith('-'+pc))||
            ['gcc-retinue-'+pc,'gcc-where-'+pc,'gcc-clock-'+pc,ADNDWhere.key(cp,pc),
             ADNDWhere.scoped('gcc-clock',pc),ADNDWhere.scoped('gh-flying-time',pc)].includes(k))localStorage.removeItem(k);
      }
    }
  }
  function popup(e,title,items){
    const d=document.createElement('dialog');d.className='ad-dialog ad-popup';
    const heading=document.createElement('strong');heading.textContent=title;d.append(heading);
    for(const [label,fn] of items){
      const b=document.createElement('button');b.textContent=label;b.type='button';
      b.onclick=()=>{d.close();fn()};d.append(b);
    }
    d.onclose=()=>d.remove();
    d.onclick=ev=>{if(ev.target===d)d.close()};
    document.body.append(d);d.showModal();
    const rect=e.target.getBoundingClientRect();
    d.style.left=Math.max(0,Math.min(innerWidth-d.offsetWidth,e.clientX||rect.left))+'px';
    d.style.top=Math.max(0,Math.min(innerHeight-d.offsetHeight,e.clientY||rect.bottom))+'px';
  }
  function actorMenu(e,row){
    const b=row.querySelector('[data-actor-id]');if(!b)return;
    const id=b.dataset.actorId,a=actorIndex()?.get(id)?.actor;if(!a)return;
    const name=b.querySelector('b').textContent.trim();
    const items=[['Open sheet',()=>choose(b)]];
    if(a.pc)items.push(['Manage gear',()=>choose(b,'inv')]);
    const moveButton=row.querySelector('[data-dir=move]');
    if(moveButton)items.push(['Move to folder',()=>moveButton.click()]);
    items.push(
      [archive?'Restore':'Archive on this device',()=>change(d=>{
        d.archive=(d.archive||[]).filter(x=>x!==id);if(!archive)d.archive.push(id);
      })]);
    function action(op,label){
      items.push([label,()=>modal(label+' · '+name,op==='delete'?
        '<small>Permanently delete this record and its equipment? Type the actor name to confirm.</small><input name="name" required autocomplete="off">':
        '<label>Name<input required maxlength="80" name="name" value="'+attr(name+(op==='copy'?' copy':''))+'"></label>',label,async(form,dialog)=>{
          const value=form.get('name').trim();
          if(op==='delete'&&value!==name)throw Error('The name does not match.');
          if(op==='delete'){
            const scope=key();
            await GCCAccess.checkDeletion(id,a);
            if(!dialog.open||scope!==key())return false;
          }
          const current=actorIndex()?.get(id);
          if(!current||current.actor.source!==a.source||current.actor.pc!==a.pc||
            String((a.source==='character'?current.record.characterName:current.record.name)||'Unnamed').trim()!==name)
            throw Error('Actor changed. Reopen the menu.');
          mutate(id,op,value);
          if(op==='delete')change(d=>{delete d.places[id];d.archive=(d.archive||[]).filter(x=>x!==id)});
          else {archive=false;query='';refresh()}
        })]);
    }
    if(canGive()){
      items.push(['Configure ownership',()=>GCCAccess.configure(id,name)]);
      if(['character','independent'].includes(a.source)){
        action('rename','Rename');action('copy','Duplicate');action('delete','Delete actor');
      }else if(a.pc)items.push(['Manage in company',()=>choose({dataset:{owner:a.pc,member:''}},a.source==='mount'?'mounts':'henchmen')]);
    }
    popup(e,name,items);
  }
  main.addEventListener('contextmenu',e=>{
    const row=e.target.closest('.ad-row'),head=e.target.closest('.ad-folder>.ad-tools');
    if(!row&&!head)return;
    e.preventDefault();e.stopPropagation();
    if(row)return actorMenu(e,row);
    popup(e,'Folder',[['Create actor here',()=>createActor(head.parentElement.dataset.place)],['New subfolder',()=>head.querySelector('[data-dir=sub]').click()],
      ['Edit or remove folder',()=>head.querySelector('[data-dir=edit]').click()]]);
  });
  function reparent(d,id,parent){
    const byId=new Map(d.folders.map(f=>[f.id,f]));
    const seen=new Set([id]);
    for(let k=parent;k;k=byId.get(k).parent){
      if(!byId.has(k)||seen.has(k))throw Error('Choose a parent outside this folder.');
      seen.add(k);
    }
    byId.get(id).parent=parent;
  }
  // The browser payload identifies the row. Only a drag from this live directory
  // can initiate a placement or assignment, even across detached sheet roots.
  const mime='application/x-gcc-directory';
  let origin=null,highlight=null;
  function mark(el){
    if(el===highlight?.el)return;
    if(highlight)highlight.el.style.outline=highlight.before;
    highlight=el?{el,before:el.style.outline}:null;
    if(el)el.style.outline='2px solid #e6b858';
  }
  function clearDrag(){mark(null);origin=null;drag=''}
  function readDrop(e){
    const id=e.dataTransfer.getData(mime);
    const start=origin;
    if(!start||drag!==id)return;
    clearDrag();
    if(start.scope!==key()||start.pc!==active()||archive||!canGive()||
       (!map&&(start.scene!==S||start.level!==LV||CB))||read().archive?.includes(id))return;
    const actor=actorIndex()?.get(id)?.actor;
    if(actor&&actor.source===start.actor.source&&actor.pc===start.actor.pc&&actor.member===start.actor.member)return actor;
  }
  function target(e){
    return e.composedPath().find(el=>el.matches?.('[data-cwtab="mounts"],[data-cwtab="henchmen"],[data-company="mounts"],[data-company="henchmen"]'));
  }
  window.addEventListener('dragover',e=>{
    if(!origin)return;
    const el=target(e);mark(el);
    if(el){e.preventDefault();e.dataTransfer.dropEffect='link'}
  },true);
  window.addEventListener('drop',e=>{
    mark(null);
    const el=origin&&target(e);
    if(!el)return;
    e.preventDefault();e.stopImmediatePropagation();
    try{
      const actor=readDrop(e);
      if(!actor)throw Error('Actor or permissions changed. Start a new drag outside combat.');
      const tab=el.dataset.cwtab||el.dataset.company;
      const sheet=el.dataset.cwtab?el.parentElement.parentElement:el.parentElement;
      if(el.dataset.cwtab&&!el.classList.contains('on'))el.click();
      const panel=sheet.querySelector('[data-company="'+tab+'"]');
      if(!panel?.assignActor)throw Error('Open an eligible character sheet first.');
      panel.assignActor(actor);
    }catch(err){if(map)showToast(err.message);else toast(err.message)}
  },true);
  window.addEventListener('dragend',clearDrag,true);
  main.addEventListener('dragstart',e=>{
    clearDrag();
    const header=e.target.closest('.ad-folder>.ad-tools');
    const actor=e.target.closest('.ad-row')?.querySelector('[data-actor-id]')?.dataset.actorId;
    drag=header?'folder:'+header.parentElement.dataset.place:actor||'';
    if(drag)e.dataTransfer.setData(mime,drag);
    if(actor&&!archive&&canGive()){
      const a=actorIndex()?.get(actor)?.actor;
      if(a)origin={actor:a,scope:key(),pc:active(),scene:map?null:S,level:map?null:LV};
    }
  });
  main.addEventListener('dragover',e=>{if(drag&&e.target.closest('[data-place]'))e.preventDefault()});

  main.addEventListener('drop',e=>{
    const target=e.target.closest('[data-place]');
    if(drag&&target&&e.dataTransfer.getData('application/x-gcc-directory')===drag){
      e.preventDefault();const to=target.dataset.place;
      if(drag.startsWith('folder:'))change(d=>reparent(d,drag.slice(7),to));
      else {
        const button=Array.from(main.querySelectorAll('[data-actor-id]')).find(b=>b.dataset.actorId===drag);
        if(button?.closest('[data-follower]'))alert('Move the PC to a folder. Serving henchmen follow that PC.');
        else move(drag,to);
      }
      drag='';
    }
  });
  return {draw,filter,readDrop};
};
