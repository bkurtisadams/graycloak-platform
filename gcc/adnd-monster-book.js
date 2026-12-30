// A placed group belongs to the same character and scene as its saved combat state.
window.GCCMonsterBook=(()=>{
  const entry=id=>ADNDBestiary.get(id);
  const playable=b=>!!(b&&!b.gmAttack&&Number.isFinite(b.ac)&&(b.hp||b.hd?.hitDice>0)&&b.attacks?.length&&
    b.attacks.every(a=>a.byWeapon||/^\d+(d\d+)?(\s*[+-]\s*\d+)?$/.test(a.dmg)));
  const placeable=b=>playable(b)||!!(b&&Number.isFinite(b.ac)&&(b.hp||b.hd?.hitDice>0));
  function hd(b){
    const h=b.hd;
    if(b.version===1&&h)return h.hitDice+(h.bonus?(h.modifier==='minus'?'−':'+')+h.bonus:'')+(b.hp?' · '+b.hp+' hp':'');
    return b.hdText||b.hdRange?.join('–')||(b.hp?b.hp+' hp':h?String(h.hitDice)+(h.bonus?(h.modifier==='minus'?'−':'+')+h.bonus:''):'—');
  }
  function restore(enc,st){
    enc.groups=enc.groups.filter(g=>!g.placed);
    const placed=[...(st._placed||[])];
    if(SC==='dungeon'&&st[LV+'-wander']?.group)placed.push(st[LV+'-wander'].group);
    for(const g of placed){
      if(g.level!==LV||(!g.custom&&!entry(g.bookId))||!g.members?.length)continue;
      const base=g.custom?null:entry(g.bookId);
      for(const m of g.members)ADNDMonsters.register(m.type,base&&window.ADNDRoad?.restoredStats?ADNDRoad.restoredStats(m.stats,base):m.stats);
      enc.groups.push(g);
    }
  }
  // A template is a private bestiary entry. Placed groups and named actors
  // receive snapshots, so neither needs a library read during scene load.
  const clone=x=>JSON.parse(JSON.stringify(x));
  const frame='osric-creature-template';
  function editTemplate(source,folders,save){
    ActorWindows.open(frame,(root,w,close)=>{
      root.host.style.maxWidth='min(590px,96vw)';
      const b=source.block;
      w.classList.add('on');
      w.innerHTML=`<style>
      .be-form{display:grid;gap:9px;padding:12px;align-content:start;overflow:auto}
      .be-form label{min-width:0;color:#dfcba9;font-size:14px}
      .be-form :is(input:not([type=checkbox]),select,textarea){box-sizing:border-box;display:block;width:100%;min-width:0;background:#18120d;color:#f6e9d1;border:1px solid #735937;border-radius:4px;padding:6px}
      .be-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:7px}
      .be-row{display:grid;grid-template-columns:1.5fr 1fr auto;align-items:end;gap:6px;margin-bottom:5px}
      .be-form strong{color:#efc273}
      </style><div class="win-h"><b>Creature template</b><button class="win-x" aria-label="Close">×</button></div>
      <form class="be-form win-b" id="be-form">
      <div class="be-grid"><label>Name<input name="label" required maxlength="60"></label>
      <label>Kind<select name="kind"><option>Monster</option><option>NPC</option></select></label>
      <label>Folder<input name="folder" list="be-folders" maxlength="64" placeholder="Unfiled"></label></div><datalist id="be-folders"></datalist>
      <strong>Combat</strong><div class="be-grid" data-stats></div>
      <small>Leave HP blank to roll d8s. Blank morale means fearless. Leave both XP fields blank for table XP.</small>
      <strong>Attacks per routine</strong><div data-attacks></div>
      <button class="btn" type="button" data-add>+ Attack</button>
      <strong>Abilities</strong><div class="be-grid" data-tags></div>
      <strong>Weapon target categories</strong>
      <label><input type="checkbox" name="customFamilies"> Override automatic categories</label>
      <div class="be-grid" data-families></div>
      <label>Special abilities · GM adjudicates<textarea name="abilities" rows="3" maxlength="2000"></textarea></label>
      </form><div class="win-f"><small role="alert" style="color:#ffb09c;flex:1"></small><button class="btn" data-cancel>Cancel</button><button class="buy" form="be-form">Save template</button></div>`;
      const form=w.querySelector('form'),field=k=>form.elements.namedItem(k),error=w.querySelector('[role=alert]');
      w.querySelector('.win-x').onclick=w.querySelector('[data-cancel]').onclick=close;
      const interaction=GCCContacts.editor(form,b,form.querySelector('strong'));
      for(const f of folders)w.querySelector('datalist').append(new Option(f,f));
      field('label').value=b.name;field('folder').value=source.folder;field('kind').value=b.kind||'Monster';
      field('abilities').value=b.abilities||'';
      const rules=window.ADNDItemRules,override=field('customFamilies'),boxes=[];
      override.checked=Array.isArray(b.creatureFamilies);
      for(const [key,title] of Object.entries(rules.families)){
        const l=document.createElement('label'),el=document.createElement('input');
        el.type='checkbox';el.value=key;boxes.push(el);l.append(el,' '+title);
        form.querySelector('[data-families]').append(l);
      }
      function syncFamilies(){
        const auto=rules.creatureFamilies((b.baseId&&entry(b.baseId))||{name:field('label').value});
        for(const el of boxes){
          el.disabled=!override.checked;
          if(el.disabled)el.checked=auto.includes(el.value);
        }
      }
      for(const el of boxes)el.checked=b.creatureFamilies?.includes(el.value)||false;
      override.onchange=field('label').oninput=syncFamilies;syncFamilies();
      function add(k,title,value,range){
        const label=document.createElement('label'),el=document.createElement(range?.options?'select':'input');
        label.textContent=title;el.name=k;
        if(range?.options){for(const option of range.options)el.add(new Option(option,option));}
        else if(range){el.type='number';el.min=range[0];el.max=range[1];el.required=!!range[2];}
        else el.maxLength=80;
        el.value=value??'';label.append(el);form.querySelector('[data-stats]').append(label);
      }
      add('ac','AC',b.ac,[-30,20,true]);add('hd','Hit dice',b.hd?.hitDice??b.hdRange?.[0]??1,[0,100,true]);
      add('adj','HD modifier',(b.hd?.modifier==='minus'?-1:1)*(b.hd?.bonus||0),[-100,100]);
      add('hp','HP or dice',b.hp);add('move','Move, ft',b.move||b.fly||b.swim||90,[1,3000,true]);
      add('fly','Fly, ft',b.fly,[0,3000]);add('swim','Swim, ft',b.swim,[0,3000]);
      add('size','Size',b.size||'M',{options:['T','S','M','L','H','G']});
      add('morale','Morale %',b.morale,[0,200]);add('xp','Base XP',b.xp?.[0],[0,10000000]);add('per','XP per HP',b.xp?.[1],[0,10000]);
      add('align','Alignment',b.align);add('int','Intelligence',b.int);add('senses','Senses',b.senses);
      const tags={person:'Person',mindless:'Mindless',construct:'Construct',elemental:'Elemental',infra:'Infravision'};
      for(const [k,label] of Object.entries(tags)){
        const l=document.createElement('label'),el=document.createElement('select');
        l.textContent=label;el.name=k;
        if(b.baseId)el.add(new Option('Inherit',''));
        el.add(new Option('No','no'));el.add(new Option('Yes','yes'));
        const value=b.tags?.[k]??(b.baseId?null:k==='infra'&&/infravision/i.test(b.senses||''));
        el.value=value==null?'':value?'yes':'no';
        l.append(el);form.querySelector('[data-tags]').append(l);
      }
      const turns=['skeleton','zombie','ghoul','shadow','wight','ghast','wraith','mummy','spectre','vampire','ghost','lich','fiend'];
      add('undead','Turn as',b.tags?.undead||(b.baseId?'Inherit':'None'),{options:[...(b.baseId?['Inherit']:[]),'None',...turns]});
      const attacks=w.querySelector('[data-attacks]');
      function attack(a={}){
        if(attacks.children.length>=12)return;
        const row=document.createElement('div');row.className='be-row';
        row.innerHTML='<label>Attack<input required maxlength="50" placeholder="Bite"></label><label>Damage<input required maxlength="18" placeholder="1d6"></label><button type="button" class="btn" aria-label="Remove attack">×</button>';
        const [n,d]=row.querySelectorAll('input');n.value=a.name||'';d.value=a.byWeapon?'1d6':a.dmg||'';
        row.querySelector('button').onclick=()=>row.remove();attacks.append(row);
      }
      for(const a of b.attacks||[])attack(a);
      if(!attacks.children.length)attack();
      w.querySelector('[data-add]').onclick=()=>attack();
      form.onsubmit=async e=>{
        e.preventDefault();
        const button=w.querySelector('.buy');
        try{
          const text=k=>field(k).value.trim(),num=k=>text(k)===''?null:+text(k);
          const safe=t=>{if(!t||/[<>]/.test(t))throw Error('Enter a name without angle brackets.');return t};
          function dice(s){
            s=s.toLowerCase().replace(/\s/g,'').replace(/^d/,'1d');
            if(!/^(?:[1-9]\d{0,5}|(?:100|[1-9]\d?)d[1-9]\d{0,2})(?:[+-]\d{1,4})?$/.test(s))throw Error('Use HP and damage such as 5 or 2d6+1.');
            return s;
          }
          const list=[...attacks.children].map(row=>{
            const [n,d]=row.querySelectorAll('input');return {name:safe(n.value.trim()),dmg:dice(d.value)};
          });
          if(!list.length)throw Error('Add at least one attack.');
          if(!num('hd')&&!text('hp'))throw Error('Zero HD needs an HP value.');
          const adj=num('adj')||0;
          const block={version:1,contact:interaction(),name:safe(text('label')),kind:text('kind'),ac:num('ac'),size:text('size'),
            hd:{hitDice:num('hd'),modifier:adj<0?'minus':adj?'plus':null,bonus:Math.abs(adj)},
            hp:text('hp')?dice(text('hp')):null,move:num('move'),fly:num('fly'),swim:num('swim'),
            xp:num('xp')==null&&num('per')==null?null:[num('xp')||0,num('per')||0],morale:num('morale'),
            align:text('align'),int:text('int'),senses:text('senses'),abilities:text('abilities'),attacks:list,
            tags:Object.fromEntries(Object.keys(tags).filter(k=>text(k)).map(k=>[k,text(k)==='yes']))};
          if(text('undead')!=='Inherit')block.tags.undead=text('undead');
          if(override.checked)block.creatureFamilies=boxes.filter(el=>el.checked).map(el=>el.value);
          if(b.baseId)block.baseId=b.baseId;
          if(b.loot)block.loot=clone(b.loot);
          button.disabled=true;await save(block,text('folder'));close();
        }catch(err){error.textContent=err.message;button.disabled=false}
      };
      return {};
    });
  }
  function mount(main,{map,canGive,esc,active}){
    const all=Object.entries(ADNDBestiary.B).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    const scene=()=>!map&&SC!=='road'&&ENC?.scene===SC&&!!S;
    const stamp=()=>JSON.stringify([scope(),active(),canGive(),map?'':SC,map?'':LV,scene(),!map&&!!CB]);
    let prior,selected='',drag;
    main.innerHTML='<div class="mb-tools"><input type="search" aria-label="Search monsters" placeholder="Search monsters…"><select aria-label="Monster size"><option value="">All sizes</option></select><select aria-label="Group size" title="Number to place"></select><small role="status"></small></div><div class="mb-list"></div>';
    const search=main.querySelector('input'),[size,count]=main.querySelectorAll('select'),msg=main.querySelector('small'),list=main.lastChild;
    for(const s of [...new Set(all.map(([,b])=>b.size).filter(Boolean))].sort())size.add(new Option(({T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Giant'})[s]||s,s));
    for(let i=1;i<=8;i++)count.add(new Option('Place × '+i,i));
    const controls=document.createElement('div');
    controls.style.cssText='grid-column:1/-1;display:flex;gap:5px;flex-wrap:wrap';
    controls.innerHTML='<button data-library>My creatures</button><button data-new>+ New creature</button><button aria-label="Refresh creatures">↻</button><select style="flex-basis:100%" aria-label="Creature folder"></select>';
    main.firstChild.insertBefore(controls,msg);
    const [toggle,create,reload,folder]=controls.children;
    const scope=()=>canGive()?JSON.stringify(GCCCompendium.creatureScope()):'';
    let token='',custom=false,records=[],ready=false,sequence=0,notice='';
    const folders=()=>[...new Set(records.map(r=>r.folder).filter(Boolean))].sort();
    const find=id=>records.find(r=>r.id===id);
    const lookup=id=>custom?find(id)?.block:entry(id);
    function guard(key){
      if(!key||key!==token||key!==scope())throw Error('Campaign or GM access changed.');
      return GCCCompendium.repository(JSON.parse(key));
    }
    function organize(){
      const prev=folder.value;folder.replaceChildren(new Option('All folders',''),new Option('Unfiled','-'));
      for(const f of folders())folder.add(new Option(f,'/'+f));
      folder.value=prev;if(folder.selectedIndex<0)folder.value='';
    }
    async function load(){
      const seq=++sequence,key=token;
      ready=false;selected='';records=[];notice='Loading creatures…';show();
      try{
        const data=await guard(key).list();
        if(seq!==sequence||key!==scope())return;
        records=data;ready=true;notice='';organize();
      }catch(e){if(seq!==sequence)return;notice=e.message}
      show();
    }
    function edit(doc,duplicate=false){
      const key=token;
      if(!key||key!==scope())return;
      const editing=doc?.id&&!duplicate;
      const id=editing?doc.id:'custom-'+crypto.getRandomValues(new Uint32Array(4)).join('-'),rev=editing?doc.rev:0;
      const block=doc?clone(doc.block):{name:'',ac:10,hd:{hitDice:1},move:90,morale:55,size:'M',attacks:[{name:'Strike',dmg:'1d6'}]};
      if(duplicate)block.name=block.name.slice(0,53)+' (copy)';
      editTemplate({block,folder:doc?.folder??folder.value.slice(1)},folders(),async (block,group)=>{
        const next={id,rev:rev+1,folder:group,block};
        await guard(key).write(id,rev,next);
        if(key!==scope())return;
        custom=true;selected='';search.value=size.value=folder.value='';
        if(!ready){await load();return}
        records=records.filter(d=>d.id!==id).concat(next);organize();show();
      });
    }
    async function remove(doc){
      const key=token;
      if(!confirm('Delete “'+doc.block.name+'”? Existing actors and encounters will stay.'))return;
      try{
        await guard(key).write(doc.id,doc.rev,null);
        if(key!==scope())return;
        records=records.filter(d=>d.id!==doc.id);selected='';organize();show();
      }catch(e){tell(e.message)}
    }
    toggle.onclick=()=>{
      custom=!custom;selected='';search.value=size.value=folder.value='';
      if(custom&&!ready)load();else show();
    };
    create.onclick=()=>edit();
    reload.onclick=load;
    folder.onchange=()=>{selected='';show()};
    let last;
    const undo=document.createElement('button');
    undo.textContent='Undo placement';undo.hidden=true;
    main.firstChild.insertBefore(undo,controls);
    undo.onclick=()=>{
      try{
        if(!last||!scene()||!canGive()||CB||stamp()!==last.key)throw Error('Placement no longer available.');
        if(last.actor){
          const rows=GCCCreatures.list(),m=rows.find(x=>x.id===last.actor.id);
          if(JSON.stringify(m)!==JSON.stringify(last.actor))throw Error('This actor has already changed.');
          GCCCreatures.write(rows.filter(x=>x.id!==m.id));GCCCreatureScenes.refresh();
          undo.hidden=true;last=null;tell('Placement undone.');return;
        }
        const id=last.id,key=foesKey(CUR,SC),st=lj(key)||{};
        if(!st._placed?.some(g=>g.id===id)||lj(metKey())?.[id]||st[id]?.some(f=>f.dead||f.fled||f.surrendered||f.hp!==f.hpMax))
          throw Error('This group has already changed.');
        st._placed=st._placed.filter(g=>g.id!==id);delete st[id];
        if(SC==='dungeon')sj(key,st);
        else localStorage.setItem(key,JSON.stringify(st));
        ENC.groups=ENC.groups.filter(g=>g.id!==id);FOES=FOES.filter(f=>f.gid!==id);
        undo.hidden=true;last=null;draw();tell('Placement undone.');
      }catch(err){tell(err.message)}
    };
    function tell(t){msg.textContent=t}
    function sheet(id,b,gm){
      const box=document.createElement('article');
      const lines=[['Size',b.size],['Alignment',b.align],['Frequency',b.freq],['Intelligence',b.int]];
      if(gm)lines.push(['Armour class',b.acText??b.ac],['Hit dice',hd(b)],['Movement',['move','fly','swim','burrow'].filter(k=>b[k]!=null).map(k=>(k==='move'?'Ground':k)+' '+b[k]+' ft').join(' · ')],
        ['Attacks',b.attacks?.some(a=>a.byWeapon)?b.attacks.map(a=>a.name+' '+(a.byWeapon?'1d6':a.dmg)).join(' · '):b.atkText||b.attacks?.map(a=>a.name+' '+a.dmg).join(' · ')],['Morale',b.morale],['Senses',b.senses],['Number appearing',b.noEnc],['In lair',b.lair!=null?b.lair+'%':null],
        ['Treasure',b.lootText||[b.loot?.carried,b.loot?.lair].flat().filter(Boolean).join(', ')],['XP',b.xpText||(b.xp&&b.xp[0]+' + '+b.xp[1]+'/hp')]);
      if(gm&&custom)lines.push(['Disposition',GCCContacts.label(b)],['Greeting',b.contact?.greeting],['Merchant',b.contact?.shop],['Quest contact',b.contact?.quest]);
      if(gm){
        const rules=window.ADNDItemRules;
        const list=rules.creatureFamilies(!Array.isArray(b.creatureFamilies)&&b.baseId&&entry(b.baseId)||b);
        if(list.length)lines.push(['Weapon targets',list.map(k=>rules.families[k]).join(', ')]);
      }
      if(gm&&(b.gmAttack||b.gmEffect))lines.push(['GM resolution',b.gmAttack||b.gmEffect]);
      if(gm&&b.magicResistance)lines.push(['Magic resistance',b.magicResistance+'%']);
      if(gm&&b.strength)lines.push(['Strength',b.strength]);
      if(gm&&b.powers)lines.push(['Powers',b.powers]);
      if(gm&&b.abilities)lines.push(['Special abilities',b.abilities]);
      if(gm&&b.tags)lines.push(['Traits',Object.keys(b.tags).filter(k=>b.tags[k]&&b.tags[k]!=='None').map(k=>k==='undead'?'Turn as '+b.tags[k]:k).join(', ')]);
      box.innerHTML='<button data-back>‹ All monsters</button><h3>'+esc(b.name)+'</h3><small>'+(custom?esc(b.kind+' · '+(find(id).folder||'Unfiled')):b.reference?esc(b.reference):'OSRIC · p. '+esc(String(b.page||'—')))+'</small><dl>'+lines.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(String(v))+'</dd>').join('')+'</dl>';
      box.querySelector('button').onclick=()=>{selected='';show()};
      if(gm){
        const make=document.createElement('button');
        make.dataset.makeActor='';make.textContent='Create actor';
        const record=custom?find(id):null;
        make.onclick=()=>{if(canGive()&&(!record||find(id)===record))GCCCreatures.show(id,undefined,undefined,record?.block)};
        const action=(label,fn)=>{
          const btn=document.createElement('button');btn.textContent=label;btn.onclick=fn;
          box.querySelector('dl').before(btn);
        };
        if(record){
          action('Edit',()=>edit(record));action('Duplicate',()=>edit(record,true));action('Delete',()=>remove(record));
        }else action('Copy to My creatures',()=>edit({block:{...b,baseId:id}}));
        box.querySelector('dl').before(make);
        const note=document.createElement('small');
        note.textContent=custom?(GCCContacts.peaceful(b)?'Drag to place one independent contact.':'Scene placement creates hostile foes. Written abilities need GM adjudication.'):playable(b)?'Uses wilderness combat statistics. Special abilities may need GM adjudication.'+(b.attacks.some(a=>a.byWeapon)?' Weapon attacks use 1d6.':''):'Reference only · incomplete combat data.';
        box.append(note);
        if(scene()&&playable(b)&&!CB){
          const handle=document.createElement('div');handle.className='mb-handle';handle.textContent='⠿ Drag '+b.name+' onto scene';enable(handle,id);box.querySelector('dl').before(handle);
        }
      }
      return box;
    }
    function enable(el,id){
      el.draggable=true;
      el.ondragstart=e=>{
        if(!scene()||!canGive()||CB){e.preventDefault();return}
        drag={id,record:custom?find(id):null,n:+count.value,stamp:stamp(),scene:S};
        e.dataTransfer.setData('application/x-gcc-monster','local');e.dataTransfer.effectAllowed='copy';
      };
    }
    function show(){
      const gm=canGive(),place=gm&&scene()&&!CB;
      const identity=scope();
      if(token!==identity){
        token=identity;sequence++;custom=false;records=[];selected='';ready=false;drag=null;organize();
        ActorWindows.frames.get(frame)?.close();
      }
      controls.style.display=gm?'flex':'none';toggle.textContent=custom?'Bestiary':'My creatures';
      reload.hidden=folder.hidden=!custom;
      count.hidden=!gm||!scene();count.disabled=!place||!!(selected&&GCCContacts.peaceful(lookup(selected)));
      list.replaceChildren();main.scrollTop=0;
      if(custom&&!ready){tell(notice);return}
      if(selected&&lookup(selected)){list.append(sheet(selected,lookup(selected),gm));tell(place&&playable(lookup(selected))?GCCContacts.peaceful(lookup(selected))?'Drag to place one contact.':'Drag from the sheet to place a hostile group.':'Monster reference');return}
      const words=search.value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      let n=0;
      const entries=custom?records.filter(d=>!folder.value||folder.value===(d.folder?'/'+d.folder:'-'))
        .map(d=>[d.id,d.block]).sort((a,b)=>a[1].name.localeCompare(b[1].name)):all;
      for(const [id,b] of entries){
        if(size.value&&size.value!==b.size||!words.every(w=>(id+' '+b.name+' '+(b.kind||'')+' '+(custom?find(id).folder:'')).toLowerCase().includes(w)))continue;
        const row=document.createElement('button');row.className='mb-row';
        row.innerHTML='<b>'+esc(b.name)+'</b><small>'+esc(gm?(custom?b.kind+' · '+GCCContacts.label(b)+' · ':'')+'AC '+(b.ac??'—')+' · HD '+hd(b)+(playable(b)?'':' · Reference only'):(b.size||'')+' · '+(b.freq||'—'))+'</small>';
        if(place&&playable(b))enable(row,id);
        row.onclick=()=>{selected=id;show()};list.append(row);n++;
      }
      if(custom&&!n)list.textContent=records.length?'No matches. Change the search or folder.':'Create a creature or open a bestiary entry and choose Copy to My creatures.';
      tell(n+(custom?' creatures · '+(JSON.parse(token).uid?'Private Firestore':'This browser only')+' · ':' monsters · ')+(place?'Open a sheet or drag onto the scene.':map&&gm?'Browse here. Place in a scene.':gm?'Placement unavailable.':'Click for details.'));
    }
    search.oninput=size.onchange=()=>{selected='';show()};
    if(!map){
      window.addEventListener('dragend',()=>drag=null,true);
      cv.addEventListener('dragover',e=>{if(drag){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
      cv.addEventListener('drop',e=>{
        if(!drag)return;
        const d=drag;drag=null;e.preventDefault();e.stopImmediatePropagation();
        try{
          if(!canGive()||!scene()||CB||d.stamp!==stamp()||d.scene!==S)throw Error('Scene or permissions changed.');
          const r=cv.getBoundingClientRect();
          const [x,y]=s2w((e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height);
          if(d.record&&find(d.id)!==d.record)throw Error('Creature changed. Drag again.');
          if(GCCContacts.peaceful(d.record?.block)){
            const b=clone(d.record.block),dice=b.hd.hitDice,hp=GCCCreatures.initialHP(b,dice);
            const actor={id:'beast-'+crypto.getRandomValues(new Uint32Array(3)).join('-'),bookId:d.id,
              name:b.name,template:b,dice,hp,hpMax:hp,notes:'',contact:b.contact};
            GCCCreatureScenes.place(actor.id,ci(x),ci(y),actor);
            last={actor,key:stamp()};undo.hidden=false;tell('Placed '+b.name+' · '+GCCContacts.label(actor));return;
          }
          const id=placeGroup(d.id,d.n,ci(x),ci(y),d.record?.block);
          last={id,key:stamp()};undo.hidden=false;
          tell('Placed '+d.n+' × '+(d.record?.block||entry(d.id)).name+'.');
        }catch(err){tell(err.message);toast(err.message)}
      },true);
    }
    return ()=>{const key=stamp();if(key!==prior){prior=key;last=null;undo.hidden=true;show()}};
  }
  function placeGroup(id,n,x,y,block,arrival=null){
    const b=block||entry(id);
    if(!(arrival?placeable(b):playable(b))||!Number.isInteger(n)||n<1||(!arrival&&n>8))throw Error('Check monster and group size.');
    const occupied=[tok,...party().filter(okPos),...FOES.filter(alive),...GCCCreatureScenes.contacts()];
    const free=(i,j)=>i>=0&&j>=0&&i<NC&&j<NR&&cc(i)<S.cols&&cc(j)<S.rows&&standable(i,j)&&(!arrival||arrival.free(i,j))&&!occupied.some(a=>ci(a.x)===i&&ci(a.y)===j);
    if(!free(x,y))throw Error('Choose an open, unoccupied square.');
    const spots=[[x,y]];
    for(let k=0;k<spots.length&&spots.length<n;k++){
      const [i,j]=spots[k];
      for(const [u,v] of [[i+1,j],[i-1,j],[i,j-1],[i,j+1]]){
        if(spots.length>=n)break;
        if(!spots.some(([a,b])=>a===u&&b===v)&&free(u,v)&&!stepBlocked(i,j,u,v))spots.push([u,v]);
      }
    }
    if(arrival&&spots.length<n)return null;
    if(!arrival&&spots.length<n)throw Error('Not enough adjacent open squares.');
    const gid=(arrival?LV+'-w':'book-')+crypto.getRandomValues(new Uint32Array(3)).join('-');
    const members=spots.map(([i,j],k)=>{
      const stats=ADNDRoad.statBlock(id,undefined,block),h=stats.hd;
      const hp=Math.max(1,stats.hp?ADNDMonsters.rollDice(stats.hp):ADNDMonsters.rollDice(h.hitDice+'d8')+(h.modifier==='minus'?-1:1)*(h.bonus||0)+(b.hpBonus?ADNDMonsters.rollDice(b.hpBonus):0));
      return {x:cc(i),y:cc(j),hp,type:gid+'-'+k,stats};
    });
    const g={placed:true,custom:!!block,bookId:id,id:gid,name:b.name,level:LV,aggro:sq5(8),leash:sq5(24),members};
    const key=foesKey(CUR,SC),st=lj(key)||{};
    if(arrival){
      const key=LV+'-wander', prior=st[key]?.group;
      if(prior){
        const members=st[prior.id];
        if(!members?.length || members.some(f=>!f?.dead&&!f?.fled))return null;
        delete st[prior.id];
        ENC.groups=ENC.groups.filter(other=>other.id!==prior.id);
        FOES=FOES.filter(f=>f.gid!==prior.id);
      }
      g.wandering=true;
      st[key]={at:arrival.at,group:g};
    }else (st._placed??=[]).push(g);
    st[gid]=members.map(m=>({x:m.x,y:m.y,hp:m.hp,hpMax:m.hp}));
    if(SC==='dungeon')sj(key,st);
    else localStorage.setItem(key,JSON.stringify(st));
    ENC.groups.push(g);
    members.forEach((m,i)=>{
      const M=ADNDMonsters.register(m.type,m.stats);
      FOES.push({gid,i,type:m.type,M,name:M.name,leads:leadsOf(g,m,M),hx:m.x,hy:m.y,x:m.x,y:m.y,hp:m.hp,hpMax:m.hp,dead:false,fled:false,surrendered:false,xpPaid:false});
    });
    if(b.barghest&&window.Barghest)FOES.filter(f=>f.gid===gid).forEach(f=>Barghest.restore(f));
    draw();return gid;
  }
  return {mount,restore,playable,placeable,hd,placeGroup};
})();
