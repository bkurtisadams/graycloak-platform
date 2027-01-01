// Shared sidebar, active scene and both outdoor scales.
(function(){
  if(window.GCCMapOwner){
    window.openTravelActor=GCCMapOwner.actor;
    return;
  }
  const {map,active,mode}=GCCSession;
  const dock=map?document.getElementById('travel-panel'):document.querySelector('.side');
  if(!dock)return;
  const host=window.GHTravel||{chat:()=>null,here:()=>SC};
  const runtime=GCCSheetRuntime(null,null,{}),{roster,ESC,lj,sj,clsLine,retKey,isEmptyLoot}=runtime;
  const panel=document.createElement('div');panel.id='travel-dock';
  const names={chat:'Chat',combat:'Combat',actors:'Actors',ships:'Ships',items:'Items',monsters:'Monsters',journal:'Journal',settings:'Settings'};
  const panes=new Map(),byId=id=>document.getElementById(id);
  const key=()=>GCCSession.scoped('gcc-sidebar');
  const prefs=()=>lj(key())||{};
  const remember=change=>{if(active())sj(key(),{...prefs(),...change})};
  const feed=()=>lj('gcc-feed-'+active())||{local:[],log:[]};
  const who=()=>roster().sort((a,b)=>Number(String(b._id)===active())-Number(String(a._id)===active()));
  const attr=x=>ESC(String(x??'')).replaceAll('"','&quot;');
  panel.innerHTML='<nav></nav>';
  const nav=panel.firstChild;
  if(map)dock.append(panel);else dock.insertBefore(panel,byId('tabs'));
  for(const [id,label] of Object.entries(names)){
    nav.insertAdjacentHTML('beforeend','<button data-page="'+id+'" title="'+label+' · right-click to detach">'+label+'</button>');
    const p=document.createElement('div');
    p.className='gcc-pane';p.dataset.pane=id;p.hidden=true;
    p.innerHTML='<header class="win-h"><b>'+label+'</b><button class="pane-action" data-float title="Detach '+label+'">Pop out</button></header><main></main>';
    panes.set(id,p);panel.append(p);
  }
  nav.insertAdjacentHTML('beforeend','<button id="fold" aria-label="Collapse sidebar">−</button>');
  const layoutKey='gcc-sidebar-layout-v1';
  dock.classList.add('gcc-layout');
  const grip=document.createElement('div');
  grip.className='dock-grip';grip.tabIndex=0;
  grip.title='Drag to resize · Double-click to reset';
  grip.setAttribute('role','separator');grip.setAttribute('aria-orientation','vertical');
  grip.setAttribute('aria-label','Sidebar width');
  dock.append(grip);
  let width=340;
  function size(n){
    width=Math.min(650,Math.max(280,Math.round(n)||340));
    dock.style.setProperty('--dock-width',width+'px');
    for(const [k,v] of Object.entries({min:280,max:650,now:width}))grip.setAttribute('aria-value'+k,v);
  }
  function persist(){try{localStorage.setItem(layoutKey,JSON.stringify({width,mini:dock.classList.contains('mini')}))}catch{}}
  function fold(mini){
    dock.classList.toggle('mini',mini);
    const b=nav.querySelector('#fold');
    b.textContent=mini?'«':'»';b.dataset.mark=b.textContent;
    b.title=mini?'Expand sidebar':'Collapse sidebar';b.setAttribute('aria-label',b.title);
  }
  for(const [i,b] of [...nav.querySelectorAll('[data-page]')].entries()){
    b.dataset.mark=['✉','⚔','♟','⚓','⚒','♞','✎','⚙'][i];b.setAttribute('aria-label',b.textContent);
  }
  const layout=lj(layoutKey)||{};size(layout.width);fold(layout.mini??(innerWidth<1100));
  grip.onpointerdown=e=>{if(!e.button)grip.setPointerCapture(e.pointerId)};
  grip.onpointermove=e=>{if(grip.hasPointerCapture(e.pointerId))size(dock.getBoundingClientRect().right-e.clientX)};
  grip.onlostpointercapture=persist;
  grip.ondblclick=()=>{size(340);persist()};
  grip.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
    e.preventDefault();e.stopPropagation();size(e.key==='Home'?340:width+(e.key==='ArrowLeft'?10:-10));persist();
  };
  if(!map)GCCLifecycle.observer(new ResizeObserver(()=>{if(byId('world').classList.contains('on')&&CUR)resize()})).observe(byId('vp'));
  const chat=panes.get('chat'),body=id=>panes.get(id).querySelector('main');
  const canGive=()=>map?runtime.canGive():isGM()&&(!ADNDWhere.camp()||campGm());
  GCCCreatures.init({canGive,esc:ESC,saved:()=>select('actors')});
  if(!map)GCCCreatureScenes.bind(cv);
  const refreshMonsters=GCCMonsterBook.mount(body('monsters'),{map,canGive,esc:ESC,active});
  const refreshBook=GCCCompendium.mount(body('items'),{active,canGive,bags:runtime.BAGS,esc:ESC});
  if(!map){
    chat.querySelector('main').remove();
    chat.append(byId('tabs'),byId('feed'),dock.querySelector('.say'));
  }else{
    chat.querySelector('main').before(document.createElement('div'));
    chat.append(document.createElement('form'));
  }
  const chatList=map?body('chat'):byId('feed');
  const updateChat=GCCChat.mount({
    pane:chat,list:chatList,filters:chatList.previousElementSibling,form:chat.querySelector('form'),
    active,...GCCSession.chat,escape:ESC,prefs,remember,
    notice:map?showToast:toast
  });
  window.addEventListener('gcc-chat-refresh',updateChat);
  window.addEventListener('gcc-chat-focus',()=>{select('chat');byId('say')?.focus()});
  const floating=id=>frames.get('sidebar-'+id);
  let page='chat',owner='',selected='',restoring=false;
  const empty=document.createElement('small');
  empty.className='dock-empty';
  empty.textContent='All tabs are floating. Right-click a tab to dock it.';
  empty.hidden=true;panel.append(empty);
  // Encounter-only windows must not become permanent sidebar tabs on reload.
  let encounterWindow=false;
  function tracker(live=!!byId('ct-body')){
    if(map)return;
    if(live){
      if(owner!==active())sync();
      const preference=prefs().combatFloat;
      if(!floating('combat')&&preference===true){
        encounterWindow=true;
        attach('combat',true);
      }
      if(!floating('chat')&&!dock.classList.contains('mini'))select('chat');
      else if(page==='combat'&&floating('combat')){
        const next=[...panes.keys()].find(k=>!floating(k));
        const mini=dock.classList.contains('mini');
        if(next)select(next);
        if(mini)fold(true);
      }
      layoutChanged();
    }else if(encounterWindow){
      encounterWindow=false;
      if(floating('combat'))attach('combat',false);
      layoutChanged();
    }
    placeTracker(live);
  }
  function placeTracker(live){
    if(map)return;
    const el=byId('here'),pane=panes.get('combat'),out=live&&!!floating('combat');
    const parent=out?pane:dock;
    if(el.parentElement!==parent)parent.insertBefore(el,out?body('combat'):byId('pty-here'));
    el.classList.toggle('popped',out);
    pane.classList.toggle('live-tracker',out);
    if(live)window.dispatchEvent(new Event('gcc-tracker-layout'));
    const button=byId('ct-switch');
    if(button&&live){
      button.textContent=out?'Dock':'Pop out';
      button.title=out?'Dock the tracker':'Float the tracker';
    }
  }
  function layoutChanged(){
    const out=[...panes.keys()].filter(floating).sort((a,b)=>floating(a).el.style.zIndex-floating(b).el.style.zIndex);
    for(const b of nav.querySelectorAll('[data-page]')){
      const id=b.dataset.page,frame=floating(id);
      b.classList.toggle('on',page===id&&!frame);
      b.classList.toggle('detached',!!frame);
      b.title=names[id]+(frame?(frame.el.hidden?' · restore':' · bring forward')+' · right-click to dock':' · right-click to detach');
    }
    empty.hidden=out.length!==panes.size;
    if(!restoring&&owner===active())remember({page,floating:out.filter(id=>id!=='combat'||!encounterWindow),minimized:out.filter(id=>floating(id).el.hidden)});
  }
  function select(id){
    if(!panes.has(id))return;
    if(floating(id)){floating(id).restore();render();return}
    page=id;fold(false);
    for(const [k,p] of panes)if(!floating(k))p.hidden=k!==id;
    layoutChanged();render();
  }
  function attach(id,out){
    const p=panes.get(id),b=p.querySelector('[data-float]');
    if(out){
      document.body.append(p);p.hidden=false;
      ActorWindows.manage('sidebar-'+id,p,p,()=>toggle(id),null,true,layoutChanged);
    }else{
      floating(id).dispose();p.removeAttribute('style');panel.append(p);p.hidden=true;
    }
    b.title=(out?'Dock ':'Detach ')+names[id];b.textContent=out?'Dock':'Pop out';
    if(id==='combat')placeTracker(!!byId('ct-body'));
  }
  function toggle(id,temporary=false){
    if(!panes.has(id))return;
    const out=!floating(id),mini=dock.classList.contains('mini');
    const liveCombat=id==='combat'&&!map&&!!byId('ct-body');
    if(id==='combat'&&!map){
      encounterWindow=out&&liveCombat;
      if(!temporary)remember({combatFloat:out});
    }
    attach(id,out);
    if(!out&&liveCombat&&!floating('chat'))select('chat');
    else if(!out)select(id);
    else if(page===id){
      const next=[...panes.keys()].find(k=>!floating(k));
      if(next)select(next);
      else page='';
    }
    if(out&&mini)fold(true);
    layoutChanged();persist();render();
  }
  function dockAll(reset=false){
    encounterWindow=false;
    if(!map)remember({combatFloat:reset?null:false});
    restoring=true;
    for(const id of panes.keys()){
      if(floating(id))attach(id,false);
      if(reset)try{localStorage.removeItem(ADNDWhere.scoped('gcc-window-sidebar-'+id,active()))}catch{}
    }
    restoring=false;
    if(reset){
      try{localStorage.removeItem('gcc-tracker-layout')}catch{}
      size(340);
    }
    select(reset?'chat':page||'chat');persist();
  }
  function group(id,title,html){
    return '<details data-group="'+id+'" '+(prefs().closed?.includes(id)?'':'open')+'><summary>'+title+'</summary>'+html+'</details>';
  }
  // Rebuild only from the authorized roster. Never use an old index to open a sheet.
  let actorWarning='';
  function actorIndex(pcs){
    try{
      pcs??=who();
      if(!active()||!pcs.some(c=>String(c._id)===active()))return null;
      const campaign=ADNDWhere.camp()||null;
      const roster=campaign?(JSON.parse(localStorage.getItem('gcc-campaigns')||'[]')
        .find(x=>String(x.id)===String(campaign))?.characters||[]):[];
      const parties=pcs.map(pc=>({pc,ret:JSON.parse(localStorage.getItem(retKey(pc))||'{}')}));
      const account=typeof GCCAuth!=='undefined'?GCCAuth.getUser?.()?.uid:null;
      const index=GCCActors.migrate({campaign,parties,creatures:GCCCreatures.list(),roster,ride:ADNDRiding.read},localStorage,account);
      const issue=index.error?.message||index.data.warnings.join(', ');
      if(issue&&issue!==actorWarning)console.warn('Actor migration',issue);
      actorWarning=issue;
      return index;
    }catch(e){
      if(e.message!==actorWarning)console.warn('Actor migration skipped',e);
      actorWarning=e.message;
      return null;
    }
  }
  function person(index,id,name,sub,member='',portrait=''){
    const actor=index?.lookup(id,member);
    const face=portrait?'<img alt="" src="'+attr(portrait)+'">':ESC((name||'?')[0]);
    return '<button '+(actor?'data-actor-id="'+attr(actor)+'" ':'')+'class="person '+(member?'sub':'')+'" aria-pressed="'+(selected===id+'/'+member)+'" data-owner="'+attr(id)+'" data-member="'+attr(member)+'"><span class="seal">'+face+'</span><span><b>'+ESC(name||'Unnamed')+'</b><small>'+ESC(sub)+'</small></span></button>';
  }
  const cmd=(id,label)=>'<button class="tool" data-cmd="'+id+'">'+label+'</button>';
  const directory=GCCDirectory(body('actors'),{esc:ESC,attr,canGive,refresh:render,actorIndex,choose,active,map});
  function actors(){
    let resources='';const own=[];
    const pcs=who(),index=actorIndex(pcs);
    function row(index,pc,name,sub,member='',portrait,serving=false){
      const id=index?.lookup(pc,member);
      own.push({id,pc:String(pc),member,serving,name:name||'Unnamed',html:person(index,pc,name,sub,member,portrait)});
    }
    for(const c of pcs){
      const mine=String(c._id)===active(),ret=(!map&&mine?RET:lj(retKey(c)))||{};
      row(index,c._id,c.characterName,(ADNDMembership.reason(c)==='Inactive'?'Inactive · ':'')+(mine?(map?'Travelling · ':'Active · '):'')+(index?.get(index.lookup(c._id))?.actor.type==='npc'?'NPC · ':'PC · ')+clsLine(c)+' · '+(c.hpCurrent??c.hpMax)+'/'+c.hpMax+' HP','',c.portrait);
      for(const m of ret.members||[])if(ADNDMembership.withPC(m,c._id))row(index,c._id,m.name||m.ch?.characterName,m.kind==='henchman'?'Henchman of '+c.characterName+' · '+(m.ch?clsLine(m.ch):''):(m.kind||'Hireling'),String(m.id),m.ch?.portrait,m.kind==='henchman');
      for(const m of ret.mounts||[])if(ADNDMembership.mount(m,ret,c._id))row(index,c._id,m.name||m.type,ADNDRiding.owner(c,ret,m)+' · Mount · '+m.hp+'/'+m.hpMax+' HP',String(m.id));
    }
    for(const a of index?.data.actors||[])if(a.source==='independent'){
      const m=index.get(a.id).record;
      row(index,'',m.name,(m.template?.kind||ADNDBestiary.get(m.bookId)?.name||'Creature')+' · '+m.hp+'/'+m.hpMax+' HP · '+(m.placement?(m.placement.dead?'Dead':m.placement.fled?'Fled':m.placement.surrendered?'Surrendered':GCCContacts.label(m))+' · '+m.placement.scene:!map&&GCCMonsterBook.playable(m.template||ADNDBestiary.get(m.bookId))&&m.hp>0?'Drag to scene · '+GCCContacts.label(m):'Independent'),m.id);
    }
    const others=map?window.GHPartyHUD?.companions?.()||[]:ADNDMembership.travellers(PTY.party).filter(id=>String(id)!==active()).map(id=>({...PTY.cards[id],id,lead:id===ptyLeader()}));
    let rows='',shared='';
    for(const c of others){
      rows+='<details><summary>'+ESC(c.name||'Player')+(c.lead?' · Leader':'')+(c.wait?' · Waiting':c.ready?' · Ready':'')+'</summary><small>'+ESC([c.cls,c.level].filter(Boolean).join(' '))+' · '+ESC(c.hp??'—')+'/'+ESC(c.hpMax??'—')+' HP</small>';
      if(c.sharedEffects)rows+='<small>'+ESC(c.sharedEffects)+'</small>';
      const loadout=[c.sheet?.weapon,c.sheet?.armour].filter(Boolean);
      if(loadout.length)shared+='<small>'+ESC(c.name)+' · '+ESC(loadout.join(' · '))+'</small>';
      for(const f of c.followers||[])if(f.kind==='mount')shared+='<small>'+ESC(f.name)+' · '+ESC(c.name)+'</small>';
      for(const f of c.followers||[])rows+='<small>'+ESC(f.name||f.role||'Follower')+'</small>';
      rows+=map?'<button data-inspect="'+attr(c.id)+'">View party card</button></details>':cmd('party','Party details')+'</details>';
    }
    if(!map)rows+=cmd('party','Manage party');
    else if(window.GHPartyHUD?.canForm?.())rows+=cmd("form","Form a party");
    else if(window.GHPartyHUD?.cardInfo()?.leader)rows+=cmd('invite','Invite player');
    if(map){
      const ride=host.current(),choices=host.mounts();
      if(choices.length){
        resources+='<section>Travel</section><button data-ride="">'+(!ride?'✓ ':'')+'On foot</button>';
        for(const m of choices)resources+='<button class="person" data-ride="'+attr(m.id)+'" '+(m.taken||!m.move?'disabled':'')+'><span><b>'+(ride?.id===m.id?'✓ ':'')+ESC(m.name)+'</b> · '+(m.taken?'Ridden by '+ESC(m.taken):m.move?m.move+'″':'Overloaded')+'<small>'+(Math.round(m.total*10)/10)+' / '+m.limit+' lb · rider '+m.rider+(m.estimated?' (est.)':'')+', gear '+(Math.round(m.gear*10)/10)+', cargo '+(Math.round(m.cargo*10)/10)+'</small></span></button>';
      }
      if(lj(groundKey(active()))?.some(x=>!isEmptyLoot(x)))resources+='<button data-pile>Pick up things left here</button>';
    }
    if(shared)resources+='<section>Party equipment · read only</section>'+shared;
    if(map||window.GCCLocalPilot?.controls)resources+=cmd('profile','Travel profile')+cmd('wild','Watches and supplies');
    resources+=cmd('gear','Equipment & transfers');
    const warning=actorWarning?'<small role="status">Actor index needs attention. Original records retained. '+ESC(actorWarning)+'</small>':'';
    return warning+GCCCreatureSync.status()+directory.draw(own)+GCCAccess.draw(ESC)+group('others','Other players',rows||'<small>No other players in this party.</small>')+group('resources','Party resources',resources);
  }
  const voyageInbox=window.GCCVoyageJournal?.mount({
    tab:nav.querySelector('[data-page="journal"]'),main:body('journal'),refresh:render,
    notice:text=>map?showToast(text):toast(text)
  });
  function journal(){
    const c=map?who().find(c=>String(c._id)===active()):CUR;
    const goals=!map&&!window.GCCLocalPilot?.controls&&!CB?townGoals():[];
    const quests=Object.keys(c?.questLog?.active||{}).map(id=>{
      const goal=goals.find(d=>d.id===id);
      return '<div class="msg">'+ESC(window.ADNDQuests?.QUESTS[id]?.title||id)+
        (goal?'<div>'+ESC(townLabel(goal.p))+'</div><button type="button" class="tool" data-town-goal="'+ESC(id)+'">Show on map</button>':'')+'</div>';
    }).join('');
    const tools=(map||window.GCCLocalPilot?.controls)?cmd('history','Journey log')+cmd('wild','Field book & discoveries'):cmd('quests','Quest details')+cmd('journal-log','Full log');
    return (voyageInbox?.html()||'')+tools+'<section>Active quests</section>'+(quests||'<small>No active quests</small>')+'<section>Recent activity</section>'+(feed().log||[]).slice(-30).reverse().map(GCCChat.journal).join('');
  }
  // The map editor without an active character still needs its toolbar gear.
  if(map)byId('btn-settings')?.remove();
  const travelKeys=['gh-roads','gh-continuous'];
  const prefKey=k=>travelKeys.includes(k)?ADNDWhere.scoped(k,active()):k;
  function enabled(k){
    if(k==='gh-legend-off'&&map)return !document.body.classList.contains('gh-legend-off');
    try{
      const v=localStorage.getItem(prefKey(k));
      return k==='gh-legend-off'?v==='0':v!=='0';
    }catch{return k!=='gh-legend-off'&&k!=='gcc-local-pilot'}
  }
  const weatherStyle=document.createElement('style');
  weatherStyle.textContent='#gh-sky{display:none!important}';
  function showWeather(on){
    if(map&&byId('map-clock'))byId('map-clock').hidden=on;
    if(on)return weatherStyle.remove();
    byId('gh-forecast')?.querySelector('button')?.click();
    document.head.append(weatherStyle);
  }
  showWeather(enabled('gh-show-weather'));
  const check=(k,label)=>'<label><input type="checkbox" data-pref="'+k+'" '+
    (enabled(k)?'checked':'')+'> '+label+'</label>';
  function settings(){
    const gm=map?document.body.classList.contains('gh-gm'):isGM();
    const controls=window.GCCLocalPilot?.controls;
    const display=(map||controls)?cmd('display','Grid opacity &amp; toolbar buttons'):
      cmd('grid',ESC(byId('grid-menu').textContent))+cmd('keys','Keys and controls');
    const backup=(map||controls)?'<small>'+ESC(controls?controls.status():GHTravelBackup.status())+'</small>'+
      cmd('backup','Back up travel now')+cmd('restoreJourney','Restore travel from Firestore'):'';
    return '<section>Display &amp; controls</section>'+display+
      check('gcc-local-pilot','Seamless solo travel')+'<small>Keep sheets and chat open between sites. Turn off for separate pages on your next trip. Multiplayer parties use separate pages.</small>'+
      check('gh-show-weather','Show outdoor weather')+check('gh-legend-off','Show terrain key on map')+
      '<section>Travel defaults</section>'+check('gh-roads','Prefer roads on new routes')+
      check('gh-continuous','Keep marching until interrupted')+
      (controls?cmd('switch-pc','Return to character select'):'')+
      '<section>Sidebar layout</section>'+cmd('dock-all','Dock all tabs')+
      cmd('reset-layout','Reset sidebar and pop-out positions')+
      '<section>System · v'+GCCSession.version+'</section><small>'+ESC(window.GCC_VERSION||'Greyhawk')+'</small>'+
      '<section>Data &amp; recovery</section>'+cmd('storage','Storage &amp; Sync')+backup+
      (gm?'<section>Game master</section>'+cmd('gm','GM tools')+
        (map?cmd('preview','Preview map knowledge'):''):'');
  }
  const last=new Map();
  function render(){
    if(!active()||(!map&&!byId('world').classList.contains('on')))return;
    for(const [id,p] of panes){
      if(p.hidden)continue;
      if(id==='chat'){updateChat();continue}
      let html='';
      if(id==='monsters'){refreshMonsters();continue}
      if(id==='items'){refreshBook();continue}
      if(id==='ships'){GCCShips.mount(body(id));continue}
      if(id==='actors')html=actors();
      if(id==='journal')html=journal();
      if(id==='settings')html=settings();
      if(id==='combat'){
        const encounter=map&&state.journey?.pauseReason==='encounter';
        html=encounter?cmd('encounter','Review encounter'):!map&&CB?'<section>Combat log</section>'+FEED.log.slice(-20).reverse().join(''):'<small>No active encounter.</small>';
      }
      if(html===last.get(id))continue;
      last.set(id,html);const main=body(id),y=main.scrollTop;
      const typing=id==='actors'&&document.activeElement===main.querySelector('.ad-list input');
      const pos=typing&&document.activeElement.selectionStart;
      main.innerHTML=html;
      if(id==='actors'){
        directory.filter();
        const search=main.querySelector('.ad-list input');
        if(typing&&search){search.focus({preventScroll:true});search.setSelectionRange(pos,pos)}
      }
      main.scrollTop=y;
    }
  }
  function groundKey(id){return ADNDWhere.scoped('gcc-travel-loot-'+host.here(),id);}

  // A face opens its own sheet, leaving the source actor and tab intact.
  function faces(w,id){
    w.addEventListener('click',e=>{
      const face=e.target.closest('[data-who]');
      if(!face||(!map&&CB))return;
      e.stopPropagation();
      open(id(),face.dataset.who,false,w.querySelector('[data-cwtab].on')?.dataset.cwtab);
    },true);
  }
  // A company shares one inventory across multiple open sheets.
  window.addEventListener('gcc-gear-change',({detail:{id,source}})=>{
    for(const [key,frame] of frames){
      if(key==='live'){
        if(!map&&id===active()&&source!==win&&win.querySelector('[data-cwtab="inv"].on,[data-company],[data-mount-sheet]'))charWin(CW_TAB);
      }else if(key.startsWith(id+'/')&&frame.el.shadowRoot?.querySelector('[data-cwtab="inv"].on,[data-company],[data-mount-sheet]')&&!frame.el.shadowRoot.contains(source))frame.refresh?.();
    }
  });
  const sessions=new Map(),{frames}=ActorWindows;
  GearTransfer.init({
    canGive,people:who,active:c=>String(c._id)===active(),
    locked:()=>!map?!!CB:['active','paused'].includes(window.GHMapHost?.journey()?.status),
    context(id){
      const pc=who().find(c=>String(c._id)===id);if(!pc)return null;
      if(!map&&active()===id)return transferContext();
      const session=sessions.get(id),c=session?.c||pc;
      return GCCSheetRuntime(null,null,{}).transfer(c,session?.ret||lj(retKey(c))||{members:[],mounts:[]});
    },
    token(e,el){
      if(map||!S)return;
      const rect=el.getBoundingClientRect(),w=whoAt(...s2w(e.clientX-rect.left,e.clientY-rect.top));
      if(w)return {el,pc:active(),member:w===ME0?'':String(w.id)};
    },
    changed(contexts,message){
      const ids=contexts.map(x=>String(x.c._id));
      if(map){
        if(ids.includes(active()))host.refreshLoad();
        GCCChat.append(active(),ESC(message));
      }else{
        logl(ESC(message));hud();renderWield();
        if(ids.includes(active())&&win.querySelector('[data-cwtab]'))charWin(CW_TAB);
      }
      for(const [key,frame] of frames)if(ids.some(id=>key.startsWith(id+'/')))frame.refresh?.();
      render();
    }
  });
  function refreshCompany({detail:{id,source}}){
    for(const [key,f] of frames){
      if(key==='live'){
        if(!map&&id===active()&&source!==win&&win.querySelector('[data-cwtab]'))charWin(CW_TAB);
      }else if(key.startsWith(id+'/')&&!f.el.shadowRoot.contains(source))f.refresh?.();
    }
    if(!map&&id===active()){henchSoon();partyCardSoon();}
    render();
  }
  window.addEventListener('gcc-hench-change',refreshCompany);
  window.addEventListener('gcc-mount-change',refreshCompany);
  window.addEventListener('gcc-ride',()=>{
    for(const [k,f] of frames)if(f.el.shadowRoot?.querySelector('[data-move-box],[data-company],[data-mount-sheet],[data-cwtab="inv"].on'))f.refresh();
    if(!map){
      if(win.querySelector('[data-move-box],[data-company],[data-mount-sheet],[data-cwtab="inv"].on'))charWin(CW_TAB);
      partyCardSoon();
    }
    render();
  });
  function open(id,member='',pile=false,tab){
    const pc=who().find(x=>String(x._id)===id);
    if(!pc)return;
    if(!map&&id===active()&&(!member||CB)){
      if(frames.has('live')&&GEAR.who===member&&!tab){frames.get('live').restore();return}
      frames.get('live')?.restore();GEAR.who=member;charWin(tab||'sheet');return;
    }
    const key=id+'/'+(pile?'@ground':member);
    try{
      // A direct Sheet or Gear action must also select that tab on a restored window.
      if(tab&&frames.has(key)){
        const f=frames.get(key);f.restore();
        const buttons=f.el.shadowRoot.querySelectorAll('[data-cwtab]');
        Array.from(buttons).find(b=>b.dataset.cwtab===tab)?.click();
        return;
      }
      ActorWindows.open(key,(root,w,close)=>{
        const live=!map&&id===active();
        const session=live?{c:CUR,ret:RET}:sessions.get(id)||{c:pc};
        const api=GCCSheetRuntime(root,w,{
          storageScene:()=>live&&CUR===session.c?SC:null,
          spellReady:()=>live ? !CB && CUR===session.c && RET===session.ret :
            (map || !CB) && sessions.get(id)===session,
          groundKey,close,canDrop:id=>map&&String(id)===active(),changed:()=>{
            if(live)hud();
            if(map&&id===active())host.refreshLoad();
            render();
          },
          log(t,at){if(map)GCCChat.append(active(),t,'log',at);else logl(t,at)},
          toast:t=>map?showToast(t):toast(t)
        });
        faces(w,()=>id);
        // The first render already checks whether the session owns this actor.
        const register=!live&&!sessions.has(id);
        if(register)sessions.set(id,session);
        try{session.ret=api.open(session.c,session.ret,member,pile,tab)}
        catch(e){if(register)sessions.delete(id);throw e}
        return api;
      });
    }catch(e){console.error(e);if(map)showToast('Could not open this sheet.');else toast('Could not open this sheet.')}
  }
  GCCLifecycle.observer(new MutationObserver(()=>{
    for(const id of sessions.keys())if(![...frames.keys()].some(k=>k.startsWith(id+'/')))sessions.delete(id);
  })).observe(document.body,{childList:true});
  if(!map){
    faces(win,active);
    const world=document.getElementById('world');
    GCCLifecycle.observer(new MutationObserver(()=>{
      if(!world.classList.contains('on')){
        restoring=true;
        for(const id of panes.keys())if(floating(id))attach(id,false);
        for(const f of [...frames.values()])f.close();
        restoring=false;
        owner='';for(const pane of panes.values())pane.hidden=true;
      }
    })).observe(world,{attributes:true,attributeFilter:['class']});
    const portrait=document.getElementById('w-port');
    portrait.title='Open character sheet';portrait.tabIndex=0;portrait.setAttribute('role','button');
    portrait.onclick=()=>open(active());
    portrait.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();portrait.click()}};
    GCCLifecycle.observer(new MutationObserver(()=>{
      const f=frames.get('live');
      if(!win.classList.contains('on')||!win.querySelector('[data-cwtab]'))f?.dispose();
      else if(!f)ActorWindows.manage('live',win,win,closeWin);
    })).observe(win,{childList:true,attributes:true,attributeFilter:['class']});
  }
  function choose(b,tab){
    const id=b.dataset.actorId;
    const target=id?actorIndex()?.get(id)?.actor:b.dataset;
    if(!target||target.source==='familiar'){render();return}
    if(target.source==='independent'){
      const m=GCCCreatures.list().find(x=>x.id===target.member);
      if(m)GCCCreatures.show(m.bookId,m);
      return;
    }
    const pc=id?target.pc:target.owner;
    selected=pc+'/'+target.member;remember({selected});
    open(pc,target.member,false,tab||'sheet');render();
  }
  const menu=document.createElement('div');menu.id='gcc-actions';menu.hidden=true;document.body.append(menu);
  for(const [id,p] of panes){
    p.addEventListener('toggle',e=>{
      const k=e.target.dataset.group;if(!k||!e.target.isConnected)return;
      const closed=new Set(prefs().closed||[]);
      if(e.target.open)closed.delete(k);else closed.add(k);
      remember({closed:[...closed]});
    },true);
    p.addEventListener('contextmenu',e=>{
      const b=e.target.closest('[data-owner]');if(!b||e.defaultPrevented)return;
      e.preventDefault();
      if(!b.dataset.owner)return choose(b);
      menu.innerHTML='<button data-tab="sheet">Open sheet</button><button data-tab="inv">Manage gear</button><button data-tab="level">Details</button>';
      menu.hidden=false;menu.style.left=Math.min(innerWidth-menu.offsetWidth,e.clientX)+'px';menu.style.top=Math.min(innerHeight-menu.offsetHeight,e.clientY)+'px';
      menu.onclick=ev=>{if(ev.target.dataset.tab)choose(b,ev.target.dataset.tab);menu.hidden=true};
    });
    p.addEventListener('change',e=>{
      const k=e.target.dataset.pref,on=e.target.checked;
      if(![...travelKeys,'gcc-local-pilot','gh-legend-off','gh-show-weather'].includes(k))return;
      if(k==='gh-legend-off'&&map){
        if(enabled(k)!==on)viewMenuAction('legend');
      }else{
        try{localStorage.setItem(prefKey(k),(k==='gh-legend-off'?!on:on)?'1':'0')}
        catch{e.target.checked=enabled(k);return}
        const controls=window.GCCLocalPilot?.controls;
        if(k==='gh-show-weather'){showWeather(on);controls?.weather(on)}
        if(k==='gh-legend-off')controls?.legend(on);
      }
      render();
    });
    p.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b)return;
      if(b.hasAttribute('data-view-card'))return GCCAccess.show(b.dataset.viewCard);
      if(b.hasAttribute('data-float'))return toggle(id);
      if(b.hasAttribute('data-owner'))return choose(b);
      if(b.dataset.inspect)return GHPartyHUD.inspect(b.dataset.inspect);
      if(b.hasAttribute('data-pile'))return open(active(),'',true);
      if(b.hasAttribute('data-ride')){host.choose(b.dataset.ride);render();return}
      if(b.dataset.townGoal&&!map&&!CB&&!window.GCCLocalPilot?.controls&&townGoals().some(d=>d.id===b.dataset.townGoal))
        return openWin('map',b.dataset.townGoal);
      const a=b.dataset.cmd;if(!a)return;
      if(a==='dock-all'||a==='reset-layout')return dockAll(a==='reset-layout');
      if(a==='display'&&map)return GCCSettings.openDialog();
      if(!map&&['display','backup','restoreJourney','history','wild','profile'].includes(a))return window.GCCLocalPilot?.controls?.[a]();
      if(a==='switch-pc')return window.GCCLocalPilot?.switchCharacter();
      if(a==='storage')return GCCRecovery.open();
      if(a==='gear')return open(active(),'',false,'inv');
      if(!map){
        if(a==='gm')return byId('gm-btn').click();
        if(['keys','grid'].includes(a))return byId('w-menu').querySelector('[data-menu="'+a+'"]').click();
        return openWin(a);
      }
      const actions={backup:()=>GHTravelBackup.manual(),restoreJourney:()=>GHTravelBackup.restore(),preview:()=>GHKnowledge.open(),form:()=>GHPartyHUD.form(),gm:()=>byId('btn-gm-menu').click(),profile:()=>openTravelDialog(),history:host.log,wild:()=>GHWild.open(),invite:()=>GHPartyHUD.act('invite'),encounter:()=>showJourneyLog()};
      actions[a]?.();
    });
  }
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target))menu.hidden=true},true);
  GCCLifecycle.listen(document,'keydown',e=>{if(e.key==='Escape')menu.hidden=true});
  nav.onclick=e=>{
    const id=e.target.dataset.page;
    if(id){select(id);persist();if(id==='ships')GCCShips.update()}
    if(e.target.id==='fold'){fold(!dock.classList.contains('mini'));persist();render()}
  };
  nav.oncontextmenu=e=>{if(e.target.dataset.page){e.preventDefault();toggle(e.target.dataset.page)}};
  function sync(){
    GCCAccess.watch(render);
    voyageInbox?.sync(map||byId('world').classList.contains('on'));
    if(!active()||(!map&&!byId('world').classList.contains('on')))return;
    GCCCreatureSync.tick();
    if(!map)GCCCreatureScenes.refresh();
    if(owner!==active()){
      restoring=true;
      for(const id of panes.keys())if(floating(id))attach(id,false);
      encounterWindow=false;owner=active();token='pc';parked=null;actorIndex();
      const saved=prefs(),mini=dock.classList.contains('mini');
      selected=saved.selected||'';last.clear();
      const out=new Set(Array.isArray(saved.floating)?saved.floating:[]);
      if(!map&&!Array.isArray(saved.minimized)&&lj('gcc-tracker-layout')?.pop)out.add('combat');
      for(const id of out){
        if(!panes.has(id))continue;
        attach(id,true);
        if(Array.isArray(saved.minimized)&&saved.minimized.includes(id))floating(id).minimize();
      }
      const wanted=panes.has(saved.page)?saved.page:map?'actors':'chat';
      page=floating(wanted)?[...panes.keys()].find(k=>!floating(k))||'':wanted;
      if(page)select(page);
      if(mini)fold(true);
      restoring=false;layoutChanged();
    }
    render();
  }
  // Only UI references cross scenes. Never copy character data or chat content.
  const tabs=new Set(['sheet','inv','level','spells','fx','henchmen','mounts','service']);
  const scrollables='.cw-pack,.sp-page,.win-b';
  let token='pc',parked=null;
  function snapshot(to){
    const sheets=[],order=[];
    const sorted=[...frames].sort((a,b)=>Number(a[1].el.style.zIndex)-Number(b[1].el.style.zIndex));
    for(const [key,f] of sorted){
      if(f.passive){order.push(key);continue}
      if(key.endsWith('/@ground'))continue;
      const root=f.el.shadowRoot||f.el;
      const tab=root.querySelector('[data-cwtab].on')?.dataset.cwtab;
      if(!tabs.has(tab))continue;
      const [id,member]=key==='live'?[active(),GEAR.who||'']:key.split('/');
      const scroll=Array.from(root.querySelectorAll(scrollables),el=>el.scrollTop);
      sheets.push({id,member,tab,mini:f.el.hidden,scroll});
      order.push(id+'/'+member);
    }
    const chatTop=chatList.clientHeight&&chatList.scrollHeight-chatList.scrollTop-chatList.clientHeight>28
      ?chatList.scrollTop:null;
    return {to,at:Date.now(),sheets,order,chatTop,token:map?token:SELID};
  }
  function handoff(to,suffix=''){
    if(!active()||owner!==active())return;
    try{
      const data=snapshot(to);
      // Keep pre-encounter sheets off the battlefield, including across camp checks.
      if(mode()==='road'&&parked){
        data.sheets=parked.sheets;
        data.order=parked.order;
        data.token=parked.token;
      }
      GCCSession.windows.save(data,suffix);
    }catch(e){console.warn('Could not save scene layout',e)}
  }
  window.addEventListener('pagehide',()=>handoff(mode(),'-reload'));
  function resume(){
    if(!active())return;
    sync();
    const data=GCCSession.windows.restore();
    if(!data)return;
    if(mode()==='road'){parked=data;return}
    parked=null;
    const pcs=new Map(who().map(c=>[String(c._id),c]));
    token=typeof data.token==='string'?data.token:'pc';
    if(!map&&!CB)setSel(token);
    const restored=new Map();
    ActorWindows.batch(()=>{
      for(const row of data.sheets){
        if(!row||typeof row.member!=='string'||!pcs.has(row.id)||!tabs.has(row.tab))continue;
        const {id,member,tab,mini,scroll}=row;
        if(member){
          const ret=(!map&&id===active()?RET:lj(retKey(pcs.get(id))))||{};
          const valid=ret.members?.some(m=>String(m.id)===member&&!m.dead&&ADNDMembership.withPC(m,id))||
            ret.mounts?.some(m=>String(m.id)===member&&ADNDMembership.mount(m,ret,id));
          if(!valid)continue;
        }
        try{
          open(id,member,false,tab);
          const live=!map&&id===active()&&!member;
          // The scene sheet is managed by a MutationObserver on normal opens.
          if(live&&!frames.has('live')&&win.querySelector('[data-cwtab]'))
            ActorWindows.manage('live',win,win,closeWin);
          const f=frames.get(live?'live':id+'/'+member);
          if(!f)continue;
          restored.set(id+'/'+member,f);
          const root=f.el.shadowRoot||f.el;
          root.querySelectorAll(scrollables).forEach((el,i)=>{
            if(Number.isFinite(scroll?.[i]))el.scrollTop=scroll[i];
          });
          if(mini)f.minimize();
        }catch(e){console.warn('Skipped unavailable sheet',e)}
      }
      if(Array.isArray(data.order))for(const key of data.order){
        const f=restored.get(key)||frames.get(key);
        if(f&&!f.el.hidden)f.front();
      }
    });
    if(Number.isFinite(data.chatTop)&&chatList.clientHeight)chatList.scrollTop=data.chatTop;
  }
  function fuelUpdate(changes){
    for(const {id,...gear} of changes){
      const session=sessions.get(id);
      if(session)Object.assign(session.c,gear);
      window.dispatchEvent(new CustomEvent('gcc-gear-change',{detail:{id,source:null}}));
    }
  }
  function campUpdate(changes){
    for(const r of changes){
      const s=sessions.get(r.pcId||active());
      if(!s)continue;
      const c=r.pcId||r.who==='pc'?s.c:s.ret?.members?.find(m=>String(m.id)===r.who)?.ch;
      if(c)Object.assign(c,{spells:r.c.spells,canPrepare:true,_memBase:r.c._memBase,_saved:r.c._saved});
    }
    for(const [key,f] of frames)if(key.startsWith(active()+'/')&&!key.endsWith('/@ground'))f.refresh?.();
    render();
  }
  for(const event of ['gcc-ride','gcc-mount-change','gcc-hench-change','gcc-sync-ready']){
    window.addEventListener(event,()=>actorIndex());
  }
  window.GCCSidebar={toggle,tracker,readActorDrop:directory.readDrop,actorIndex,gearLocked:()=>!map&&(!!CB||!!window.GCCLocalPilot?.moving),select,handoff,resume,campUpdate,fuelUpdate};
  if(map){
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',resume,{once:true});
    else resume();
  }
  window.openTravelActor=(id,member,tab)=>{
    if(!who().some(c=>String(c._id)===String(id)))return false;
    open(String(id),member,false,tab);return true;
  };

  if(!map)GCCLifecycle.observer(new MutationObserver(sync)).observe(byId('world'),{attributes:true,attributeFilter:['class']});
  window.addEventListener('gcc-company-sync',({detail:{id,result}})=>{
    // A frame retains its member object. Discard stale references on handoff.
    const affected=new Set([...result.removed,...result.updated].map(m=>String(m.id)));
    for(const [key,f] of frames){
      if(!key.startsWith(id+'/'))continue;
      if(affected.has(key.slice(id.length+1)))f.close();
      else f.refresh?.();
    }
    actorIndex();render();
  });
  let watchSeq=0,unsubscribe,delay;
  async function watchTraveller(){
    const seq=++watchSeq,id=active(),camp=ADNDWhere.camp();
    unsubscribe?.();unsubscribe=null;clearTimeout(delay);
    if(!GCCLifecycle.status.running||!map||!camp||!id||typeof ADNDParty==='undefined'||!ADNDParty.me())return;
    const current=()=>seq===watchSeq&&active()===id;
    try{
      if(!await ADNDParty.ready()||!current())return;
      function receive(docs){
        if(!current())return;
        clearTimeout(delay);
        if(['active','paused'].includes(window.GHMapHost?.journey?.()?.status)){
          delay=setTimeout(()=>receive(docs),1000);return;
        }
        try{
          const key='gcc-retinue-'+id,ret=JSON.parse(localStorage.getItem(key)||'{}');
          const clock=JSON.parse(GHSave.getItem(ADNDWhere.clockKey(id))||"null");
          const now=clock?(clock.year*364+clock.doy)*1440+clock.min:0;
          const result=ADNDHenchmen.reconcile(camp,id,ret,docs,now,m=>{
            localStorage.setItem('gcc-service-recovery:'+camp+':'+id+':'+m.id+':'+Date.now(),JSON.stringify(m));
            showToast('Saved a recovery copy of '+m.name+' before updating service.');
          });
          if(!result.changed)return;
          ret.members=result.members;localStorage.setItem(key,JSON.stringify(ret));
          const session=sessions.get(id);
          if(session?.ret)session.ret.members=result.members;
          for(const m of result.removed)ADNDRiding.write(id,'',String(m.id));
          window.dispatchEvent(new CustomEvent('gcc-company-sync',{detail:{id,result}}));
          host.refreshLoad();showToast('Your company has changed. Review Actors before travelling.');
        }catch(e){console.warn('Travel company',e);showToast('Could not apply company updates. Check browser storage.')}
      }
      unsubscribe=ADNDHenchmen.watchCompany(camp,id,receive,e=>console.warn('Travel company sync',e));
    }catch(e){console.warn('Travel company',e)}
  }
  if(map){
    GCCLifecycle.manage(()=>{
      watchTraveller();
      return ()=>{++watchSeq;clearTimeout(delay);unsubscribe?.();unsubscribe=null};
    });
    if(typeof GCCAuth!=='undefined')GCCAuth.onAuthChange?.(watchTraveller);
  }
  if(voyageInbox)GCCLifecycle.manage(()=>{voyageInbox.sync(map||byId('world').classList.contains('on'));return voyageInbox.stop;});
  sync();if(!map&&byId('ct-body'))tracker(true);GCCLifecycle.every(sync,1100);
})();
