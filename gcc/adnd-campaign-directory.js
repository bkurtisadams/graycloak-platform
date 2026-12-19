// The campaign page owns mutations. The directory joins read-only views by actor ID.
const CampaignDirectory=(()=>{
  const prefKey='gcc-actor-view:'+new URLSearchParams(location.search).get('id');
  const read=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))??def}catch{return def}};
  const pref=read(prefKey,{});
  const folded=new Set(Array.isArray(pref.folded)?pref.folded:[]);
  const view={flat:pref.flat===true,q:'',kind:'',status:''};
  function remember(){
    try{localStorage.setItem(prefKey,JSON.stringify({flat:view.flat,folded:[...folded]}))}catch{}
  }
  function layout(gm){
    return `<section id="actor-directory">
      <div class="cad-bar"><h2>Campaign actors <span id="roster-count"></span></h2>
      ${gm?'<button class="btn-add" id="check-actors">Check relationships</button><button class="btn-add" id="btn-edit-team">Edit roster</button><button class="btn-add" data-create>＋ Create actor</button>':''}</div>
      <div class="cad-tools">
        <input type="search" placeholder="Search name, class, player or employer…" aria-label="Search actors">
        <select aria-label="Actor type" data-kind><option value="">All actors</option><option value="PC">Player characters</option><option value="Henchman">Henchmen</option><option value="NPC">Independent NPCs</option><option value="Creature">Creatures and mounts</option><option value="Mount">Mounts</option></select>
        <select aria-label="Actor status" data-status><option value="">All statuses</option><option>Active</option><option>Inactive</option><option>Deceased</option><option>Needs review</option></select>
        <select aria-label="Grouping" data-group><option value="group">By employer</option><option value="flat">Flat list</option></select>
        <button data-expand>Collapse all</button>
      </div>
      <div class="cad-summary"><span role="status">Loading actors…</span><button data-reset hidden>Clear filters</button></div>
      <div id="roster-grid"></div>
    </section>`;
  }
  function element(tag,text,cls){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  }
  function action(text,fn,label){
    const b=element('button',text);b.type='button';b.onclick=fn;
    if(label)b.setAttribute('aria-label',label);
    return b;
  }
  function details(name,fields){
    const d=element('dialog',null,'cad-dialog');
    d.append(element('h3',name));
    for(const [k,v] of fields)if(v!=null&&v!==''){
      const p=element('p');p.append(element('strong',k+'  '),document.createTextNode(String(v)));d.append(p);
    }
    d.append(action('Close',()=>d.close()));d.onclose=()=>d.remove();
    document.body.append(d);d.showModal();
    return d;
  }
  function create(){
    const d=details('Create actor',[['','Choose a character type to open the campaign creator. NPCs require GM mode.']]);
    for(const [type,label] of [['pc','Player character'],['npc','Non-player character']]){
      const link=element('a',label);
      link.href='adnd-game.html?campaign='+encodeURIComponent(campId)+'&createActor='+type;
      d.lastChild.before(link);
    }
  }
  function rowsFor(camp,players,snapshots,pm){
    const rows=[],byId=new Map(),controls=new Map();
    for(const p of players)if(p.charId){
      const k=String(p.charId);if(!controls.has(k))controls.set(k,[]);
      controls.get(k).push(p);
    }
    const names=list=>list.map(p=>p.displayName||'Player').join(', ');
    const saved=new Map(),lastSeen=buildLastSeenMap(camp);
    function character(ref){
      const id=ADNDRoster.id(ref);
      if(id&&byId.has(id))return;
      const direct=controls.get(id)||[],p=direct[0],remote=snapshots.get(id);
      const key=ref.storageKey||ref.listKey||'gcc-add1e-chars';
      if(!pm&&!saved.has(key))saved.set(key,read(key,[]));
      const local=!pm&&id&&Array.isArray(saved.get(key))&&saved.get(key).find(x=>x?._id===id);
      const source=remote||local||(pm&&!ref.playerOnly?ref:null);
      const data=source||ref;
      const kind=CampaignActors.serving(ref)?'Henchman':CampaignActors.role(ref,data).toUpperCase();
      const conflict=direct.length>1||p&&kind!=='PC';
      const inactive=kind==='PC'&&(ref.reserve??camp.playerReserve?.[p?.uid]);
      const name=data.characterName||data.name||ref.name||p?.displayName||'Unnamed';
      const row={id,key:'actor:'+id,ref,data,kind,name,direct,p,local,conflict,source,
        parent:kind==='Henchman'?String(ref.henchmanOf||''):'',
        last:lastSeen[id],controller:conflict?'Conflict · '+names(direct):p?names(direct):data.playerName||data.player||(kind==='PC'?'Unassigned':'GM'),
        status:inactive?'Inactive':'Active',note:!id?'Missing ID':!source?'Sheet unavailable':'',
        href:local?'adnd.html?id='+encodeURIComponent(id)+'&campaign='+encodeURIComponent(camp.id):''};
      rows.push(row);if(id)byId.set(id,row);
    }
    for(const ref of camp.characters||[])character(ref);
    for(const id of controls.keys())if(!byId.has(id))character({_id:id,playerOnly:true});
    if(!pm){
      const creatureIds=new Set();
      function creature(m,owner,slot){
        if(!m?.id||m.campaignId&&String(m.campaignId)!==String(camp.id))return;
        if(!owner&&creatureIds.has(String(m.id)))return;
        creatureIds.add(String(m.id));
        rows.push({id:String(m.id),key:JSON.stringify(['beast',slot,m.id]),parent:owner,
          kind:owner?'Mount':'Creature',name:m.name||m.type||m.bookId||'Creature',data:m,
          status:m.away||m.leftBehind?'Inactive':'Active',controller:'GM',note:''});
      }
      for(const id of Array.from(byId.keys())){
        const ret=read('gcc-retinue-'+id,{});
        // A local recruit may have a company sheet but no standalone roster entry yet.
        const aliases=new Map();
        for(const m of Array.isArray(ret.members)?ret.members:[]){
          if(!m||m.kind!=='henchman'||!m.id||m.campaignId&&String(m.campaignId)!==String(camp.id))continue;
          const slot=String(m.id),sheetId=String(m.ch?._id||'');
          const actor=byId.get(slot)||(sheetId&&sheetId!==id?byId.get(sheetId):null);
          if(actor){
            if(actor.parent!==id){actor.note='Check employer';actor.conflict=true}
            else if(!actor.source&&m.ch){actor.source=actor.data=m.ch;actor.note=''}
          }else if(m.ch){
            const recruit={id:slot,key:JSON.stringify(['member',id,slot]),name:m.name||m.ch.characterName||'Henchman',
              kind:'Henchman',data:m.ch,parent:id,direct:[],status:m.away||m.leftBehind?'Inactive':'Active',
              controller:'GM',note:m.campaign?'Check membership':''};
            rows.push(recruit);byId.set(slot,recruit);
          }
          if(sheetId&&sheetId!==id)aliases.set(sheetId,actor?.id||slot);
          aliases.set(slot,actor?.id||slot);
        }
        if(Array.isArray(ret.mounts))for(const m of ret.mounts){
          if(!m)continue;
          const owner=String(m.ownerId||id);
          creature(m,aliases.get(owner)||owner,id);
        }
      }
      const uid=GCCAuth.getUser()?.uid||null;
      const beasts=read('gcc-creatures:'+JSON.stringify([uid,camp.id]),[]);
      if(Array.isArray(beasts))for(const m of beasts)creature(m,'','');
    }
    for(const r of rows){
      const owner=byId.get(r.parent);
      if(r.kind==='Henchman'||r.kind==='Mount'){
        if(owner&&(owner.kind==='PC'||r.kind==='Mount')){
          r.owner=owner;
          r.relation=(r.kind==='Mount'?'Owned by ':'Serves ')+owner.name;
          const via=owner.direct.length?owner.direct:controls.get(owner.parent)||[];
          if(!r.conflict)r.controller=via.length?'via '+names(via):'GM';
        }else r.note=r.kind==='Mount'?'Owner unresolved':'Employer unresolved';
      }
      if(r.data.dead||r.data.placement?.dead)r.status='Deceased';
      if(r.conflict||r.note||r.ref?.pendingService)r.status='Needs review';
      if(r.ref?.pendingService&&!r.note)r.note='Pending sync';
    }
    return rows.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  }
  function attach(root,pm){
    const grid=root.querySelector('#roster-grid'),q=root.querySelector('input');
    const kind=root.querySelector('[data-kind]'),status=root.querySelector('[data-status]'),group=root.querySelector('[data-group]');
    const reset=root.querySelector('[data-reset]'),expand=root.querySelector('[data-expand]');
    const add=root.querySelector('[data-create]');if(add)add.onclick=create;
    let rows=[],menu;
    q.value=view.q;kind.value=view.kind;status.value=view.status;group.value=view.flat?'flat':'group';
    function change(){
      view.q=q.value;view.kind=kind.value;view.status=status.value;view.flat=group.value==='flat';
      remember();draw();
    }
    q.oninput=kind.onchange=status.onchange=group.onchange=change;
    reset.onclick=()=>{q.value=kind.value=status.value='';change();q.focus()};
    function summary(r){
      const d=r.data;
      const stats=['str','int','wis','dex','con','cha'].filter(k=>d[k]!=null&&d[k]!=='').map(k=>k.toUpperCase()+' '+d[k]+(k==='str'&&d.strPct?'/'+d.strPct:'')).join(' · ');
      details(r.name,[['Type',r.kind],['Relationship',r.relation],['Control',r.controller],
        ['Class / Level',[d.characterClass||d.bookId||d.type,d.level].filter(Boolean).join(' ')],
        ['HP',[d.hpCurrent??d.hp??'—',d.hpMax].filter(x=>x!=null).join('/')],['AC',d.ac],['XP',d.xpTotal],
        ['Abilities',stats],['Last session',r.last],['Location',d.placement?.scene],['Status',r.note||r.status],
        ['',!r.ref?'Manage this actor in the game’s Actors sidebar.':null]]);
    }
    function commands(r,cell){
      if(pm||!r.ref||!r.id)return;
      const items=[];
      function add(label,fn,attr,value=r.id){
        const b=action(label,()=>{menu.hidePopover();fn()});
        if(attr)b.dataset[attr]=value;
        items.push(b);return b;
      }
      add('Actor details',()=>summary(r));
      if(r.href)add('Edit sheet',()=>location.href=r.href);
      if(r.p){
        add('Manage players',()=>document.querySelector('[data-tab=players]').click());
        if(!r.conflict)add((r.ref.reserve??getCamp()?.playerReserve?.[r.p.uid])?'Set active':'Set inactive',()=>togglePlayerReserve(r.p.uid,r.id),'playerReserve',r.p.uid);
      }else if(r.kind==='Henchman'){
        if(r.ref.henchman&&r.parent){
          add('Reassign employer',()=>henchAssign(r.id),'charServes');
          add('Release from service',()=>henchAssign(r.id,true),'charHench');
        }
      }else{
        const pc=r.kind==='PC';
        if(pc)add(r.ref.reserve?'Set active':'Set inactive',()=>toggleCharFlag(r.id,'reserve'),'charReserve');
        else add('Assign as henchman',()=>henchAssign(r.id),'charHench');
        add(pc?'Convert to NPC':'Promote to PC',()=>setCharRole(r.id,pc?'npc':'pc'),'charRole');
        add('Remove from campaign',()=>deleteCharFromCampaign(r.id),'charDel').className='cad-remove';
      }
      if(r.status==='Needs review')add('Check relationships',()=>root.querySelector('#check-actors').click());
      const trigger=action('⋮',()=>{
        if(menu)menu.remove();
        menu=element('div',null,'cad-menu');menu.popover='auto';menu.append(...items);root.append(menu);
        menu.showPopover();
        const box=trigger.getBoundingClientRect(),width=menu.offsetWidth,height=menu.offsetHeight;
        menu.style.left=Math.max(6,Math.min(innerWidth-width-6,box.right-width))+'px';
        menu.style.top=Math.max(6,Math.min(innerHeight-height-6,box.bottom+height<innerHeight?box.bottom:box.top-height))+'px';
        menu.onkeydown=e=>{if(e.key==='Escape')trigger.focus()};
        items[0].focus();
      },'Actions for '+r.name);
      trigger.className='cad-more';cell.append(trigger);
    }
    function draw(){
      menu?.remove();
      const needle=view.q.trim().toLowerCase(),filtered=!!(needle||view.kind||view.status);
      const children=new Map();
      if(!view.flat)for(const r of rows)if(r.owner){
        if(!children.has(r.owner))children.set(r.owner,[]);
        children.get(r.owner).push(r);
      }
      const matches=rows.filter(r=>(!view.kind||r.kind===view.kind||view.kind==='Creature'&&r.kind==='Mount')&&
        (!view.status||r.status===view.status)&&
        [r.name,r.data.characterClass,r.data.race,r.controller,r.relation,r.kind,r.data.type,r.data.bookId,r.id].join(' ').toLowerCase().includes(needle));
      const hits=new Set(matches),shown=new Set(matches);
      for(const r of matches)if(!view.flat)for(let p=r.owner;p&&!shown.has(p);p=p.owner)shown.add(p);
      const groups=[...children.keys()];
      const allClosed=groups.every(r=>folded.has(r.key));
      expand.hidden=!groups.length||filtered;
      expand.textContent=allClosed?'Expand all':'Collapse all';
      expand.onclick=()=>{for(const r of groups)if(allClosed)folded.delete(r.key);else folded.add(r.key);remember();draw()};
      reset.hidden=!filtered;
      const frag=document.createDocumentFragment();
      const head=element('div',null,'cad-columns cad-head');
      for(const title of ['Actor','Class / Level','HP','AC','Control','Status',''])head.append(element('span',title));
      frag.append(head);
      let visible=0;
      function row(r,depth){
        if(!shown.has(r))return;
        visible++;
        const data=r.data,el=element('div',null,'cad-columns cad-row entity-card');
        el.dataset.charId=r.id;el.dataset.actorKind=r.kind;
        if(!hits.has(r))el.classList.add('cad-context');
        const identity=element('div',null,'cad-identity');
        identity.style.setProperty('--depth',depth);
        const nested=children.get(r),closed=!filtered&&folded.has(r.key);
        if(nested&&!filtered){
          const toggle=action(closed?'▸':'▾',()=>{
            if(closed)folded.delete(r.key);else folded.add(r.key);
            remember();draw();
            [...grid.querySelectorAll('[data-fold]')].find(x=>x.dataset.fold===r.key)?.focus({preventScroll:true});
          },(closed?'Expand ':'Collapse ')+r.name);
          toggle.dataset.fold=r.key;toggle.setAttribute('aria-expanded',String(!closed));identity.append(toggle);
        }else identity.append(element('span',depth?'↳':'','cad-branch'));
        const hp=data.hpCurrent??data.hp,max=data.hpMax;
        const hpText=(hp==null||hp===''?'—':String(hp))+(max!=null&&max!==''?'/'+max:'');
        const cls=data.characterClass||data.bookId||data.type||'';
        const description=[cls,data.level].filter(Boolean).join(' ')||'—';
        const name=element(r.href?'a':'button',null,'cad-name');
        if(r.href){name.href=r.href+'&mode=view';el.dataset.viewHref=name.href}
        else name.onclick=()=>summary(r);
        const face=element('span',r.name.slice(0,1).toUpperCase(),'cad-face');
        const portrait=data.portrait||data.portraitData;
        if(portrait){
          const img=element('img');img.alt='';img.loading='lazy';img.onerror=()=>img.remove();img.src=portrait;face.append(img);
        }
        const caption=element('span');caption.append(element('strong',r.name),element('small',[r.kind,data.race,nested?nested.length+' linked':''].filter(Boolean).join(' · ')));
        name.append(face,caption);identity.append(name);
        const info=element('div',r.relation||r.controller,'cad-control');
        if(r.relation){
          info.dataset.serviceLabel='';
          info.textContent=r.relation+' · '+r.controller;
        }
        if(r.ref?.playerOnly)info.append(element('small','Player only'));
        const state=element('div',null,'cad-state');
        state.dataset.status=r.status;state.append(element('span',r.status));
        if(r.note)state.append(element('small',r.note));
        const menuCell=element('div',null,'cad-actions');
        commands(r,menuCell);
        el.append(identity,element('div',description,'cad-class'),element('div',hpText,'cad-hp'),element('div',data.ac??'—','cad-ac'),info,state,menuCell);
        frag.append(el);
        if(nested&&!closed)for(const child of nested)row(child,depth+1);
      }
      const order={PC:0,Henchman:1,NPC:2,Mount:3,Creature:4};
      const roots=view.flat?rows:rows.filter(r=>!r.owner).sort((a,b)=>order[a.kind]-order[b.kind]);
      for(const r of roots)row(r,0);
      if(!visible)frag.append(element('p',rows.length?'No actors match these filters.':'No actors on this roster.','cad-empty'));
      grid.replaceChildren(frag);
      root.querySelector('[role=status]').textContent=filtered?matches.length+' matching · '+(visible-matches.length)+' linked parents':visible+' of '+rows.length+' shown';
    }
    return (camp,players,snapshots)=>{
      rows=rowsFor(camp,players,snapshots,pm);
      root.querySelector('#roster-count').textContent=String(rows.length);
      document.querySelector('[data-tab=party]').textContent='ACTORS ('+rows.length+')';
      draw();
    };
  }
  return {layout,attach};
})();
