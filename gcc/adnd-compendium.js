// Catalogue templates are never inventory records. Only a live local selection can be granted.
window.GCCCompendium=(()=>{
  function catalog(E,bags){
    const rows=[];
    for(const [key,cat,group] of [['WEAPONS','weapon','Weapons'],['RANGED_WEAPONS','ranged','Missile weapons'],['AMMO','ammo','Ammunition'],['ARMOR','armor','Armour'],['SHIELDS','shield','Shields'],['SUPPLIES','supply','Supplies']]){
      for(const [id,d] of Object.entries(E[key])){
        if(d.mount||d.vehicle||d.barding)continue;
        rows.push({...d,id,cat,group});
      }
    }
    for(const [name,weight,cap,treasureValue] of bags)rows.push({name,weight,cap,treasureValue,material:'cloth',cat:'supply',group:'Magic items',magic:true});
    rows.push({name:'Ring of Fire Resistance',effects:{version:1,kind:'fire',slot:'ring',ac:0,save:0},
      description:'While worn, ignores ordinary fire. Very hot fire deals 1 HP per exposed segment. Exceptional fire grants +4 to save and reduces damage by 2 per die.',
      weight:0,cat:'magical',group:'Magic items',magic:true});
    for(let n=1;n<=5;n++)rows.push({name:'Ring of Protection +'+n,effects:{version:1,kind:'ring',ac:n,save:Math.min(3,n)},weight:0,cat:'magical',group:'Magic items',magic:true});
    function weapon(id,name,description,combat,aliases=[]){
      const base=E.WEAPONS[id];
      if(base)rows.push({...base,id,name,description,combat,cat:'weapon',group:'Magic weapons',magic:true,
        aliases:[base.name,...aliases,...(base.aliases||[])]});
    }
    const dwarf={version:1,race:'dwarf',cls:'fighter',word:'Stone Song'};
    weapon('light_warhammer','Hammer of the Dwarfs',
      '+2 · Dwarf fighters who know its word gain +3 and returning throws. Thrown damage doubles, or triples against giant-kind.',
      {bonus:2,abilities:[
        {...dwarf,name:'Dwarven Thrower',bonus:3,returning:true,thrownFactor:2},
        {...dwarf,name:'Giant Strike',bonus:0,target:'giant',thrownFactor:3}
      ]},['Dwarven Thrower','Hammer of the Dwarves']);
    weapon('long_sword','Frost Brand','+3 or +6 against fire users and dwellers. While wielded, protects as a Ring of Fire Resistance. Below freezing, sheds light. Use the weapon menu to attempt to extinguish flames within 10 ft (50%).',
      {bonus:3,fireResistance:true,abilities:[{version:1,name:'Frost Brand',race:'',cls:'',bonus:6,target:'fiery'}]});
    weapon('long_sword','Trollbane','+1 or +3 against regenerating enemies.',
      {bonus:1,abilities:[{version:1,name:'Trollbane',race:'',cls:'',bonus:3,target:'regenerating'}]});
    weapon('long_sword','Nine Lives Stealer','+2. Natural 20 forces a magic save. A failed save kills and costs one charge.',
      {bonus:2,on20:'steal',charges:9,maximum:9});
    weapon('dagger','Dagger of Venom','+1. A natural 20 hit injects one dose. Save against poison or die. GM may refill.',
      {bonus:1,on20:'venom',charges:6,maximum:6});
    weapon('long_sword','Giantbane','+2 long sword · +3 against giant-kind. Double melee damage against true giants.',
      {bonus:2,abilities:[
        {version:1,name:'Giant slayer',race:'',cls:'',bonus:3,target:'giant'},
        {version:1,name:'True giant slayer',race:'',cls:'',bonus:0,target:'trueGiant',meleeFactor:2}
      ]},['Giant Slayer']);
    weapon('hand_axe','Axe of Hurling','+2 hand axe · Throws up to 60 ft. Recover after combat.',
      {bonus:2,throwRange:60});
    // Campaign variants use the same family checks as the GM ability editor.
    for(const [target,title,id] of [
      ['dragon','Dragonbane','long_sword'],['undead','Gravebane','heavy_mace'],
      ['demon','Demonbane','broad_sword'],['devil','Hellbane','long_sword'],
      ['elemental','Elemental Bane','heavy_warhammer'],['golem','Golembane','heavy_warhammer'],
      ['lycanthrope','Moonbane','long_sword'],['goblinoid','Goblinbane','short_sword'],
      ['orc','Orcbane','battle_axe']
    ]){
      const base=E.WEAPONS[id],family=window.ADNDItemRules?.families[target];
      if(!base||!family)continue;
      weapon(id,title+' '+base.name,'Campaign variant · +1 normally, +3 against '+family.toLowerCase()+'.',
        {bonus:1,abilities:[{version:1,name:title,target,bonus:3,race:'',cls:''}]},[family,target]);
    }
    // Choose the subtype at grant. Its rule stays on the copy across reloads.
    for(const [target,label] of Object.entries(window.ADNDItemRules?.families||{})){
      if(!target.endsWith('Dragon'))continue;
      const colour=label.split(' ')[0];
      weapon('long_sword','Dragonbane Long Sword (OSRIC · '+colour+')',
        'OSRIC · +2 normally, +4 against dragons. Triple melee dice against '+label.toLowerCase()+'.',
        {bonus:2,abilities:[
          {version:1,name:'Dragon slayer',race:'',cls:'',target:'dragon',bonus:4},
          {version:1,name:colour+' dragon slayer',race:'',cls:'',target,bonus:0,meleeFactor:3}
        ]},[label]);
    }
    for(let n=1;n<=5;n++){
      if(n<=4)rows.push({name:'Amulet of Natural Armour +'+n,magic:true,group:'Magic items',cat:'magical',
        weight:0.1,description:'Neck · Improves AC by '+n+'.',
        effects:{version:1,kind:'worn',slot:'neck',ac:n,save:0}});
      rows.push({name:'Cloak of Resistance +'+n,magic:true,group:'Magic items',cat:'magical',
        weight:1,description:'Back · +'+n+' to all saving throws.',
        effects:{version:1,kind:'worn',slot:'back',ac:0,save:n}});
    }
    for(let ac=2;ac<=9;ac++)rows.push({
      name:'Bracers of Defense (AC '+ac+')',aliases:['Bracers of Armor +'+(10-ac),'Bracers of Armor','Bracers of Defence'],
      description:'Base AC '+ac+' without armour or shield. Worn on the wrists.',
      effects:{version:1,kind:'bracers',ac:10-ac,save:0},
      cat:'magical',group:'Magic items',magic:true,weight:1
    });
    return rows;
  }
  function make(d){
    const qty=d.qty||1;
    const row={name:d.name,qty,weight:d.perWeight??Math.round(d.weight*1000/qty)/100,location:'',notes:d.cat,ref:d.id||null};
    if(d.magic)row.magic=true;
    if(d.treasureValue!=null)row.value=d.treasureValue;
    if(d.heal)row.heal=[...d.heal];
    if(d.magic&&d.description)row.description=d.description;
    if(d.cap){row.cap=d.cap;row.fixW=d.weight}
    if(/lantern/i.test(d.name))row.st={fuel:0};
    if(window.ADNDItemRules){
      const {magic, ...rules}=window.ADNDItemRules.profile(row);
      if(d.capLb||d.accepts)rules.type='container';
      if(d.combat){
        rules.combat=JSON.parse(JSON.stringify(d.combat));
        rules.enhancement=d.combat.bonus;
      }
      if(d.material)rules.material=d.material;
      if(d.effects)rules.effects={...d.effects};
      row.itemRules=rules;
    }
    return row;
  }
  // Private user data, partitioned by campaign. No inventory IDs or live links.
  function scope(kind='items'){
    return {uid:(typeof GCCAuth!=='undefined'?GCCAuth.getUser?.()?.uid:null)||'',
      key:'osric-'+kind+'-v1-'+encodeURIComponent(JSON.stringify(GCCSession.campaign()||null))};
  }
  const conflict='This template changed elsewhere. Refresh the library and reopen it.';
  function repository({uid,key}){
    if(uid){
      if(!window.firebase?.firestore)throw Error('Firestore is not ready. Try refreshing the library.');
      const db=firebase.firestore(),items=db.collection('users').doc(uid).collection('data').doc(key).collection('templates');
      return {
        async list(){return (await items.get()).docs.map(d=>({...d.data(),id:d.id}));},
        write(id,rev,next){
          const ref=items.doc(id);
          return db.runTransaction(async t=>{
            const prior=await t.get(ref);
            if((prior.exists?prior.data().rev:0)!==rev)throw Error(conflict);
            if(next)t.set(ref,next);else t.delete(ref);
          });
        }
      };
    }
    // Offline games use IndexedDB so a full map cache cannot block item saves.
    function run(write,work){
      return new Promise((resolve,reject)=>{
        const req=indexedDB.open('gcc-item-templates',1);
        req.onupgradeneeded=()=>req.result.createObjectStore('libraries');
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          const db=req.result,tx=db.transaction('libraries',write?'readwrite':'readonly');
          const store=tx.objectStore('libraries'),read=store.get(key);
          let rows;
          tx.oncomplete=()=>{db.close();resolve(rows)};
          tx.onabort=()=>{db.close();reject(tx.error||Error('Storage unavailable.'))};
          read.onsuccess=()=>{
            rows=read.result||[];
            if(write)try{work(rows);store.put(rows,key)}catch(e){reject(e);tx.abort()}
          };
        };
      });
    }
    return {list:()=>run(false),write:(id,rev,next)=>run(true,rows=>{
      const i=rows.findIndex(d=>d.id===id);
      if((i<0?0:rows[i].rev)!==rev)throw Error(conflict);
      if(i>=0)rows.splice(i,1);
      if(next)rows.push(next);
    })};
  }
  function copy(row){
    const result=JSON.parse(JSON.stringify(row));
    for(const k of ['_new','_id','no','in','away','worn','coins','_nocarry','gearTop','keepLoose'])delete result[k];
    result.location='';
    if(result.itemRules)delete result.itemRules.until;
    return result;
  }
  function mount(main,{active,canGive,bags,esc}){
    const E=window.ADNDEquipment,all=catalog(E,bags),groups=[...new Set(all.map(d=>d.group))];
    main.innerHTML='<div class="book-tools"><input type="search" aria-label="Search compendium" placeholder="Search items…"><select aria-label="Item category"><option value="">All items</option>'+groups.map(g=>'<option>'+g+'</option>').join('')+'</select><small role="status"></small></div><div class="book-list"></div>';
    const bonus=document.createElement('select');
    bonus.setAttribute('aria-label','Magic bonus');
    bonus.add(new Option('Base items',''));
    for(let n=1;n<=5;n++)bonus.add(new Option('Enchanted +'+n,String(n)));
    main.querySelector('small').before(bonus);
    const input=main.querySelector('input'),filter=main.querySelector('select'),status=main.querySelector('small'),list=main.lastElementChild;
    const tell=s=>status.textContent=s;
    const norm=s=>s.toLowerCase().replace(/armour/g,'armor').replace(/[^a-z0-9+]+/g,' ').trim();
    const tools=status.parentNode;
    const controls=document.createElement('div');
    controls.style.cssText='grid-column:1/-1;display:flex;flex-wrap:wrap;gap:5px';
    controls.innerHTML='<button data-library>My items</button><button data-create>+ New item</button><button data-refresh aria-label="Refresh library">↻</button><select aria-label="Folder" style="flex-basis:100%"></select>';
    tools.insertBefore(controls,status);
    const [switcher,create,reload,folder]=controls.children;
    const frame='osric-item-template';
    let library=false,records=[],identity='',store=null,seq=0,notice='',ready=false;
    const current=()=>canGive()?JSON.stringify(scope()):'';
    function guard(token){
      if(!token||token!==identity||current()!==token)throw Error('GM access or campaign changed. Reopen Items.');
    }
    const folders=()=>[...new Set(records.map(x=>x.folder).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    function rebuild(){
      const prev=folder.value;
      folder.replaceChildren(new Option('All folders',''),new Option('Unfiled','-'));
      for(const name of folders())folder.add(new Option(name,'/'+name));
      folder.value=prev;if(folder.selectedIndex<0)folder.value='';
    }
    async function load(){
      const token=identity,n=++seq;
      ready=false;records=[];notice='Loading templates…';show();
      try{
        guard(token);store=repository(JSON.parse(token));
        const data=await store.list();
        if(seq!==n||token!==current())return;
        records=data;ready=true;notice='';rebuild();
      }catch(e){if(seq!==n)return;notice='Library unavailable. '+e.message}
      show();
    }
    function mode(on){
      library=on;input.value='';bonus.value='';filter.value='';folder.value='';notice='';
      if(on&&!ready)load();else show();
    }
    switcher.onclick=()=>mode(!library);
    folder.onchange=()=>{notice='';show()};
    reload.onclick=load;
    create.onclick=()=>edit();
    function edit(doc,duplicate=false,standard=null){
      const token=identity;
      if(!token||token!==current())return tell('GM access required.');
      if(ActorWindows.frames.has(frame)){ActorWindows.frames.get(frame).restore();return tell('Finish the open item first.');}
      const existing=doc&&!duplicate;
      const id=existing?doc.id:Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),rev=existing?doc.rev:0;
      const row=doc?copy(doc.row):standard?make(standard):{name:'',qty:1,weight:0,notes:'',_new:true};
      if(duplicate){
        if(row.ref||['weapon','ranged'].includes(row.notes))row.label=(row.label||row.name)+' (copy)';
        else row.name+=' (copy)';
      }
      row._id='template';
      ActorWindows.open(frame,(root,w,close)=>{
        root.host.style.maxWidth='min(540px, 96vw)';
        const api=GCCSheetRuntime(root,w,{close,toast:msg=>{const el=root.getElementById('iw-status');el.textContent=msg;el.style.color='#ffad90';el.scrollIntoView({block:'nearest'})}});
        api.template(row,{title:existing?'Edit template':duplicate?'Duplicate template':'New template',close,
          folders:folders(),folder:doc?.folder??(folder.value.slice(1)||''),
          async save(draft,group){
            guard(token);
            const next={id,rev:rev+1,folder:group,row:copy(draft)};
            const repo=store||repository(JSON.parse(token));
            await repo.write(id,rev,next);
            if(current()!==token||token!==identity)return;
            seq++;input.value='';folder.value='';library=true;
            if(!ready){await load();return;}
            records=records.filter(x=>x.id!==id).concat(next);rebuild();notice='Saved '+(next.row.label||next.row.name)+'.';show();
          }});
        return {refresh(){}};
      });
    }
    async function remove(doc){
      const token=identity;
      if(!confirm('Delete template “'+(doc.row.label||doc.row.name)+'”? Existing inventory copies will stay.'))return;
      try{
        guard(token);await store.write(doc.id,doc.rev,null);guard(token);
        records=records.filter(x=>x.id!==doc.id);rebuild();notice='Template deleted.';show();
      }catch(e){tell(e.message)}
    }
    function button(el,label,title,fn){
      const b=document.createElement('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;el.append(b);
    }
    function custom(words){
      list.replaceChildren();
      if(!ready){tell(notice);return;}
      const matches=records.filter(doc=>{
        if(folder.value&&folder.value!==(doc.folder?'/'+doc.folder:'-'))return false;
        const r=doc.row,hay=norm([r.label,r.name,doc.folder,r.itemRules?.type,r.memo].join(' '));
        return words.every(w=>hay.includes(w));
      }).sort((a,b)=>(a.row.label||a.row.name).localeCompare(b.row.label||b.row.name));
      tell((notice?notice+' ':'')+matches.length+' templates · '+(JSON.parse(identity).uid?'Private · Firestore':'This browser only'));
      if(!matches.length)list.textContent=records.length?'No matching items.':'Create an item or copy a standard item from the catalogue.';
      for(const doc of matches){
        const r=doc.row,name=r.label||r.name,token=identity;
        const line=document.createElement('div'),info=document.createElement('div'),actions=document.createElement('div');
        line.className='book-row';line.style.cssText='flex-wrap:wrap;gap:6px;overflow-wrap:anywhere';
        info.innerHTML='<b>'+esc(name)+'</b><small>'+esc([doc.folder||'Unfiled',r.itemRules?.type,r.qty+' × '+r.weight/10+' lb'].join(' · '))+'</small>';
        actions.style.cssText='display:flex;flex-wrap:wrap;gap:4px';
        line.append(info,actions);
        const spawn=()=>{
          guard(token);
          if(!records.includes(doc))throw Error(conflict);
          return copy(r);
        };
        line.draggable=true;
        line.ondragstart=e=>GearTransfer.startGrant(e,spawn,tell);
        button(actions,'Give','Give '+name+' to active PC',()=>GearTransfer.grant({pc:active()},spawn,tell));
        button(actions,'Edit','Edit '+name,()=>edit(doc));
        button(actions,'Duplicate','Duplicate '+name,()=>edit(doc,true));
        button(actions,'Delete','Delete '+name,()=>remove(doc));
        list.append(line);
      }
    }
    let prior;
    function show(){
      const gm=canGive(),words=norm(input.value).split(' ');
      const key=current();
      if(key!==identity){
        seq++;identity=key;store=null;ready=false;records=[];library=false;notice='';rebuild();
        ActorWindows.frames.get(frame)?.close();
      }
      controls.style.display=gm?'flex':'none';
      switcher.textContent=library?'Catalogue':'My items';
      reload.hidden=folder.hidden=!library;
      filter.hidden=bonus.hidden=library;
      bonus.disabled=!['','Weapons','Missile weapons','Armour','Shields'].includes(filter.value);
      if(library)return custom(words);
      const matches=all.filter(d=>{
        if(filter.value&&d.group!==filter.value)return false;
        if(bonus.value&&(d.combat||!['weapon','ranged','armor','shield'].includes(d.cat)))return false;
        const hay=norm([d.name,bonus.value?"+"+bonus.value:"",d.osric,d.id,d.group,...(d.aliases||[])].join(' '));
        return words.every(w=>hay.includes(w));
      }).sort((a,b)=>a.name.localeCompare(b.name));
      tell(matches.length+' results · '+(gm?'Drag to a sheet for carried gear or cargo. Give adds to the active PC.':'Browse only · GMs can give items.'));
      list.replaceChildren();
      if(!matches.length)list.textContent='No matches. Try another name or category.';
      for(const base of matches){
        const d=bonus.value?{...base,name:base.name+' +'+bonus.value,magic:true}:base;
        const row=document.createElement('div'),qty=d.qty||1;
        row.className='book-row';
        const info=[d.magic?'Magic':E.priceText(d.cost),d.weight+' lb',d.ac!=null?'AC '+d.ac:'',d.acBonus?'AC −'+d.acBonus:'',d.damage?d.damage.slice(0,2).join('d'):'',d.cap?d.cap+' lb capacity':d.holds].filter(Boolean);
        row.innerHTML='<div><b>'+esc(d.name)+(qty>1?' × '+qty:'')+'</b><small>'+esc(d.magic&&d.description?d.description:info.join(' · '))+'</small></div>';
        if(gm){
          row.draggable=true;
          const button=document.createElement('button');
          button.textContent='Give';button.title='Give '+d.name+' to the active PC';
          button.onclick=()=>GearTransfer.grant({pc:active()},()=>make(d),tell);
          row.ondragstart=e=>GearTransfer.startGrant(e,()=>make(d),tell);
          row.append(button);
          const save=document.createElement('button');
          save.textContent='Copy';save.title='Copy to My items';save.onclick=()=>edit(null,false,d);
          row.append(save);
        }
        list.append(row);
      }
    }
    input.oninput=bonus.onchange=()=>{if(ready)notice='';show()};
    filter.onchange=()=>{
      bonus.disabled=!['','Weapons','Missile weapons','Armour','Shields'].includes(filter.value);
      if(bonus.disabled)bonus.value='';
      show();
    };
    const refresh=()=>{const key=active()+'/'+current();if(key!==prior){prior=key;show()}};
    refresh();
    return refresh;
  }
  return {mount,catalog,make,repository,creatureScope:()=>scope('creatures')};
})();
