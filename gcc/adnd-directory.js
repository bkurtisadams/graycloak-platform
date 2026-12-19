// Personal organization only. Actor records and campaign membership stay in their original stores.
window.GCCDirectory=function(main,{esc,attr,canGive,refresh}){
  const key=()=> 'gcc-directory:'+JSON.stringify([typeof GCCAuth==='undefined'?null:GCCAuth.getUser?.()?.uid||null,ADNDWhere.camp()]);
  let query='',scope='',drag='';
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
    if(scope!==key()){scope=key();query=''}
    let data;
    try{data=read()}catch{return '<small>Folder storage unavailable</small>'+rows.map(r=>r.html).join('')}
    const {folders,places}=data;
    const groups=new Map([['',[]],...folders.map(f=>[f.id,[]])]);
    for(const row of rows.sort((a,b)=>a.name.localeCompare(b.name))){
      (groups.get(places[row.id])||groups.get('')).push(row);
    }
    function list(id){
      return groups.get(id).map(r=>'<div class="ad-row" '+(r.id?'draggable="true"':'')+'>'+r.html+
        (r.id?'<button class="ad-more" data-dir="move" aria-label="Move '+attr(r.name)+' to folder" title="Move to folder">⋮</button>':'')+'</div>').join('');
    }
    let html='<div class="ad-list"><div class="ad-tools"><button data-dir="create">+ Actor</button><button data-dir="new">+ Folder</button></div><input type="search" aria-label="Search actors" placeholder="Search name, class or owner…" value="'+attr(query)+'">';
    for(const f of folders){
      html+='<div class="ad-folder" data-place="'+attr(f.id)+'"><div class="ad-tools"><button data-dir="fold" data-closed="'+!!f.closed+'" aria-expanded="'+(!f.closed||!!query)+'">'+(f.closed&&!query?'▸ ':'▾ ')+esc(f.name)+' · '+groups.get(f.id).length+'</button><button class="ad-more" data-dir="edit" aria-label="Edit folder">⋮</button></div><div class="ad-contents" '+(f.closed&&!query?'hidden':'')+'>'+list(f.id)+'</div></div>';
    }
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
    d.onsubmit=e=>{e.preventDefault();if(at!==key())return d.close();if(submit(new FormData(e.target))!==false)d.close()};
    d.showModal();
  }
  main.addEventListener('click',e=>{
    const b=e.target.closest('[data-dir]');if(!b)return;
    const op=b.dataset.dir,id=b.closest('[data-place]')?.dataset.place;
    if(op==='create')return createActor();
    const data=read(),folder=data.folders.find(f=>f.id===id);
    function createActor(){return modal('Create actor','<label>Type<select name="type"><option value="pc">Player character</option>'+(canGive()?'<option value="npc">Non-player character</option><option value="creature">Creature from Monsters</option>':'')+'</select></label><small>Characters use the creator in a new tab. Campaign membership rules apply.</small>','Create',form=>form.get('type')==='creature'?GCCSidebar.select('monsters'):window.open(ADNDWhere.link('adnd-game.html?createActor='+form.get('type'),''),'_blank','noopener'));}
    if(op==='fold')return change(d=>{const f=d.folders.find(x=>x.id===id);f.closed=!f.closed});
    if(op==='move'){
      const row=b.closest('.ad-row'),actor=row.querySelector('[data-actor-id]').dataset.actorId;
      if(!data.folders.length)return newFolder(actor);
      return modal('Move '+row.querySelector('b').textContent,'<label>Folder<select name="to"><option value="">Unfiled</option>'+data.folders.map(f=>'<option value="'+attr(f.id)+'" '+(id===f.id?'selected':'')+'>'+esc(f.name)+'</option>').join('')+'</select></label>','Move',form=>move(actor,form.get('to')));
    }
    function newFolder(actor){
      modal(folder?'Edit folder':'New folder','<label>Folder name<input name="name" maxlength="50" required value="'+attr(folder?.name||'')+'"></label>'+(folder?'<label><input type="checkbox" name="remove"> Remove folder and keep actors unfiled</label>':''),'Save',form=>{
        const name=form.get('name').trim();
        return change(d=>{
          if(form.has('remove')){
            d.folders=d.folders.filter(f=>f.id!==id);
            for(const a in d.places)if(d.places[a]===id)delete d.places[a];
            return;
          }
          if(!name||d.folders.some(f=>f.id!==id&&f.name.toLowerCase()===name.toLowerCase()))throw Error('Choose a unique name.');
          if(folder)d.folders.find(f=>f.id===id).name=name;
          else{const uid='f'+Date.now();d.folders.push({id:uid,name});if(actor)d.places[actor]=uid}
        });
      });
    }
    newFolder();
  });
  main.addEventListener('dragstart',e=>{
    drag=e.target.closest('.ad-row')?.querySelector('[data-actor-id]')?.dataset.actorId||'';
    if(drag)e.dataTransfer.setData('application/x-gcc-directory',drag);
  });
  main.addEventListener('dragover',e=>{if(drag&&e.target.closest('[data-place]'))e.preventDefault()});
  main.addEventListener('dragend',()=>drag='');
  main.addEventListener('drop',e=>{
    const target=e.target.closest('[data-place]');
    if(drag&&target&&e.dataTransfer.getData('application/x-gcc-directory')===drag){
      e.preventDefault();move(drag,target.dataset.place);drag='';
    }
  });
  return {draw,filter};
};
