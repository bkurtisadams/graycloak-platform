// A placed group belongs to the same character and scene as its saved combat state.
window.GCCMonsterBook=(()=>{
  const entry=id=>ADNDBestiary.get(id);
  const playable=b=>!!(b&&Number.isFinite(b.ac)&&(b.hp||b.hd?.hitDice>0)&&b.attacks?.length&&
    b.attacks.every(a=>a.byWeapon||/^\d+(d\d+)?(\s*[+-]\s*\d+)?$/.test(a.dmg)));
  function hd(b){
    const h=b.hd;
    return b.hdText||b.hdRange?.join('–')||(b.hp?b.hp+' hp':h?String(h.hitDice)+(h.bonus?(h.modifier==='minus'?'−':'+')+h.bonus:''):'—');
  }
  function restore(enc,st){
    enc.groups=enc.groups.filter(g=>!g.placed);
    for(const g of st._placed||[]){
      if(g.level!==LV||!entry(g.bookId)||!g.members?.length)continue;
      for(const m of g.members)ADNDMonsters.register(m.type,m.stats);
      enc.groups.push(g);
    }
  }
  function mount(main,{map,canGive,esc,active}){
    const all=Object.entries(ADNDBestiary.B).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    const scene=()=>!map&&SC!=='road'&&ENC?.scene===SC&&!!S;
    const stamp=()=>JSON.stringify([active(),canGive(),map?'':SC,map?'':LV,scene(),!map&&!!CB]);
    let prior,selected='',drag;
    main.innerHTML='<div class="mb-tools"><input type="search" aria-label="Search monsters" placeholder="Search monsters…"><select aria-label="Monster size"><option value="">All sizes</option></select><select aria-label="Group size" title="Number to place"></select><small role="status"></small></div><div class="mb-list"></div>';
    const search=main.querySelector('input'),[size,count]=main.querySelectorAll('select'),msg=main.querySelector('small'),list=main.lastChild;
    for(const s of [...new Set(all.map(([,b])=>b.size).filter(Boolean))].sort())size.add(new Option(({T:'Tiny',S:'Small',M:'Medium',L:'Large',H:'Huge',G:'Giant'})[s]||s,s));
    for(let i=1;i<=8;i++)count.add(new Option('Place × '+i,i));
    let last;
    const undo=document.createElement('button');
    undo.textContent='Undo placement';undo.hidden=true;
    main.firstChild.append(undo);
    undo.onclick=()=>{
      try{
        if(!last||!scene()||!canGive()||CB||stamp()!==last.key)throw Error('Placement no longer available.');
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
      box.innerHTML='<button data-back>‹ All monsters</button><h3>'+esc(b.name)+'</h3><small>OSRIC · p. '+esc(String(b.page||'—'))+'</small><dl>'+lines.filter(([,v])=>v!=null&&v!=='').map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(String(v))+'</dd>').join('')+'</dl>';
      box.querySelector('button').onclick=()=>{selected='';show()};
      if(gm){
        const make=document.createElement('button');
        make.dataset.makeActor='';make.textContent='Create actor';
        make.onclick=()=>GCCCreatures.show(id);
        box.querySelector('dl').before(make);
        const note=document.createElement('small');
        note.textContent=playable(b)?'Uses wilderness combat statistics. Special abilities may need GM adjudication.'+(b.attacks.some(a=>a.byWeapon)?' Weapon attacks use 1d6.':''):'Reference only · incomplete combat data.';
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
        drag={id,n:+count.value,stamp:stamp(),scene:S};
        e.dataTransfer.setData('application/x-gcc-monster','local');e.dataTransfer.effectAllowed='copy';
      };
    }
    function show(){
      const gm=canGive(),place=gm&&scene()&&!CB;
      count.hidden=!gm||!scene();count.disabled=!place;
      list.replaceChildren();main.scrollTop=0;
      if(selected){list.append(sheet(selected,entry(selected),gm));tell(place&&playable(entry(selected))?'Drag from the sheet to place a group.':'Monster reference');return}
      const words=search.value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      let n=0;
      for(const [id,b] of all){
        if(size.value&&size.value!==b.size||!words.every(w=>(id+' '+b.name).toLowerCase().includes(w)))continue;
        const row=document.createElement('button');row.className='mb-row';
        row.innerHTML='<b>'+esc(b.name)+'</b><small>'+esc(gm?'AC '+(b.ac??'—')+' · HD '+hd(b)+(playable(b)?'':' · Reference only'):(b.size||'')+' · '+(b.freq||'—'))+'</small>';
        if(place&&playable(b))enable(row,id);
        row.onclick=()=>{selected=id;show()};list.append(row);n++;
      }
      tell(n+' monsters · '+(place?'Click for sheet or drag to scene.':map&&gm?'Browse here. Place in a scene.':gm?'Placement unavailable.':'Click for details.'));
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
          const id=placeGroup(d.id,d.n,ci(x),ci(y));
          last={id,key:stamp()};undo.hidden=false;
          tell('Placed '+d.n+' × '+entry(d.id).name+'.');
        }catch(err){tell(err.message);toast(err.message)}
      },true);
    }
    return ()=>{const key=stamp();if(key!==prior){prior=key;last=null;undo.hidden=true;show()}};
  }
  function placeGroup(id,n,x,y){
    const b=entry(id);
    if(!playable(b)||!Number.isInteger(n)||n<1||n>8)throw Error('Check monster and group size.');
    const occupied=[tok,...party().filter(okPos),...FOES.filter(alive)];
    const free=(i,j)=>i>=0&&j>=0&&i<NC&&j<NR&&cc(i)<S.cols&&cc(j)<S.rows&&standable(i,j)&&!occupied.some(a=>ci(a.x)===i&&ci(a.y)===j);
    if(!free(x,y))throw Error('Choose an open, unoccupied square.');
    const spots=[[x,y]];
    for(let k=0;k<spots.length&&spots.length<n;k++){
      const [i,j]=spots[k];
      for(const [u,v] of [[i+1,j],[i-1,j],[i,j-1],[i,j+1]]){
        if(spots.length>=n)break;
        if(!spots.some(([a,b])=>a===u&&b===v)&&free(u,v)&&!stepBlocked(i,j,u,v))spots.push([u,v]);
      }
    }
    if(spots.length<n)throw Error('Not enough adjacent open squares.');
    const gid='book-'+crypto.getRandomValues(new Uint32Array(3)).join('-');
    const members=spots.map(([i,j],k)=>{
      const stats=ADNDRoad.statBlock(id),h=stats.hd;
      const hp=Math.max(1,stats.hp?ADNDMonsters.rollDice(stats.hp):ADNDMonsters.rollDice(h.hitDice+'d8')+(h.modifier==='minus'?-1:1)*(h.bonus||0)+(b.hpBonus?ADNDMonsters.rollDice(b.hpBonus):0));
      return {x:cc(i),y:cc(j),hp,type:gid+'-'+k,stats};
    });
    const g={placed:true,bookId:id,id:gid,name:b.name,level:LV,aggro:sq5(8),leash:sq5(24),members};
    const key=foesKey(CUR,SC),st=lj(key)||{};
    (st._placed??=[]).push(g);
    st[gid]=members.map(m=>({x:m.x,y:m.y,hp:m.hp,hpMax:m.hp}));
    if(SC==='dungeon')sj(key,st);
    else localStorage.setItem(key,JSON.stringify(st));
    ENC.groups.push(g);
    members.forEach((m,i)=>{
      const M=ADNDMonsters.register(m.type,m.stats);
      FOES.push({gid,i,type:m.type,M,name:M.name,leads:leadsOf(g,m,M),hx:m.x,hy:m.y,x:m.x,y:m.y,hp:m.hp,hpMax:m.hp,dead:false,fled:false,surrendered:false,xpPaid:false});
    });
    draw();return gid;
  }
  return {mount,restore,playable,hd,placeGroup};
})();
