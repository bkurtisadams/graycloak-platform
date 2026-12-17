// Shared sidebar, active scene and both outdoor scales.
(function(){
  const map=!!window.GHTravel;
  const dock=map?document.getElementById('travel-panel'):document.querySelector('.side');
  if(!dock)return;
  const host=window.GHTravel||{chat:()=>null,here:()=>SC};
  const {roster,ESC,lj,sj,clsLine,retKey,isEmptyLoot}=GCCSheetRuntime(null,null,{});
  const active=()=>map?ADNDWhere.pc:String(CUR?._id||'');
  const style=document.createElement('style');
  style.textContent=`
    #travel-panel{overflow:hidden}
    .side:has(#travel-dock.browse)>:is(#tabs,#feed,.say){display:none}
    .side #travel-dock.browse{flex:1;min-height:0}
    .side #travel-dock:not(.browse) main,.side #fold,.side #travel-dock [data-page=log]{display:none}
    #w-port{cursor:pointer}
    #travel-dock{height:100%;background:#201911;color:#e9d9bd;display:flex;flex-direction:column;font:14px/1.4 system-ui}
    .side #travel-dock{height:auto}
    #travel-dock nav{display:flex;height:42px;flex:none;background:#120e0a;border-bottom:1px solid #695335}
    #travel-dock button{background:none;color:inherit;border:none;cursor:pointer;font:inherit;padding:7px 10px}
    #travel-dock button:hover{background:#48341c}
    #travel-dock nav button{flex:auto;font-size:13px}
    #travel-dock nav .on{color:#ffda8c;box-shadow:inset 0 -3px #dbaa51}
    #travel-dock main{overflow:auto;flex:1;padding:9px;overflow-wrap:anywhere}
    #travel-dock small{color:#c5af8d;display:block;font-size:12px}
    #travel-dock .person{width:100%;text-align:left;display:flex;gap:10px;align-items:center;border-bottom:1px solid #463822}
    #travel-dock .seal{width:34px;height:34px;line-height:34px;text-align:center;border-radius:50%;background:#4b3521;color:#e7be77;font: bold 19px/34px Georgia}
    #travel-dock .seal img{width:34px;height:34px;border-radius:50%;object-fit:cover}
    #travel-dock .sub{padding-left:32px}
    #travel-dock section{margin:6px 0;color:#e9bd75;font-weight:bold}
    #travel-dock form{display:flex;padding:8px;border-top:1px solid #56412d}
    #travel-dock input{min-width:0;flex:1;background:#100d0a;border:1px solid #705231;color:#fff1db;padding:7px}
    #travel-dock [hidden]{display:none}
    #travel-dock .msg{margin:6px 0 10px}
    #travel-dock .port{width:34px;height:34px}
  `;
  document.head.append(style);
  const panel=document.createElement('div');panel.id='travel-dock';
  panel.innerHTML='<nav><button data-page="chat">Chat</button><button data-page="actors">Actors</button><button data-page="mounts">Mounts</button><button data-page="log">Log</button><button aria-label="Collapse sidebar" id="fold">−</button></nav><main></main><form hidden><input aria-label="Message" maxlength="500"><button>Send</button></form>';
  if(map)dock.append(panel);else dock.insertBefore(panel,document.getElementById('tabs'));
  const main=panel.querySelector('main'),form=panel.querySelector('form'),input=form.querySelector('input');
  let page=map?'actors':'chat',previous='';
  const mini=()=>dock.classList.contains('mini');
  function feed(){return lj('gcc-feed-'+active())||{local:[],log:[]};}
  function who(){return roster().sort((a,b)=>Number(String(b._id)===active())-Number(String(a._id)===active()));}
  function person(id,name,sub,member='',portrait=''){
    const face=portrait?'<img alt="" src="'+ESC(portrait).replaceAll('"','&quot;')+'">':ESC((name||'?')[0]);
    return '<button class="person '+(member?'sub':'')+'" data-owner="'+ESC(id)+'" data-member="'+ESC(member)+'"><span class="seal">'+face+'</span><span><b>'+ESC(name||'Unnamed')+'</b><small>'+ESC(sub)+'</small></span></button>';
  }
  function render(force=false){
    panel.querySelector('#fold').textContent=mini()?'+':'−';
    panel.classList.toggle('browse',!map&&page!=='chat');
    if(mini()||(!map&&(!CUR||page==='chat')))return;
    const partyChat=host.chat();
    let html='';
    form.hidden=page!=='chat';
    if(page==='actors'){
      const pcs=who();
      for(const c of pcs){
        const ret=lj(retKey(c))||{};
        html+=person(c._id,c.characterName,(String(c._id)===active()?(map?'Travelling · ':'Active · '):'')+clsLine(c)+' · '+(c.hpCurrent??c.hpMax)+'/'+c.hpMax+' HP','',c.portrait);
        for(const m of ret.members||[])if(m.kind==='henchman'&&m.ch)html+=person(c._id,m.name||m.ch.characterName,'Henchman · '+clsLine(m.ch),String(m.id),m.ch.portrait);
      }
      if(!pcs.length)html='<small>Waiting for campaign characters…</small>';
      const pile=map&&lj(groundKey(active()));
      if(map&&pile?.some(p=>!isEmptyLoot(p)))html+='<button data-pile>Pick up things left here</button>';
    }else if(page==='mounts'){
      if(!map){
        for(const m of RET?.mounts||[])html+=person(CUR._id,m.name,'Mount · Gear',String(m.id));
        html+='<small>Choose a riding mount on the outdoor map.</small>';
      }else{
      const riding=host.current(),choices=host.mounts();
      html='<section>Travel on the ground</section><button data-ride="">'+(!riding?'✓ ':'')+'On foot</button>';
      for(const m of choices){
        html+='<button class="person" data-ride="'+ESC(m.id)+'" '+(!m.move?'disabled':'')+'><span><b>'+((riding?.id===m.id)?'✓ ':'')+ESC(m.name)+'</b> · '+(m.move?m.move+'″':'Overloaded')+'<small>'+Math.ceil(m.total)+' / '+m.limit+' lb · rider '+m.rider+(m.estimated?' (estimated)':'')+', gear '+Math.ceil(m.gear)+', cargo '+Math.ceil(m.cargo)+'</small></span></button>';
      }
      html+='<small>'+(choices.length?'Select before departing. The slowest companion sets the party pace.':'No available riding mounts.')+'</small>';
      }
    }else{
      const chat=page==='chat',rows=partyChat?.rows.filter(x=>x.kind===(chat?'chat':'note'))||[];
      if(!chat)html='<button data-history>Journey log ↗</button>';
      input.placeholder=partyChat?'Message your party':'Local note';
      html+='<section>'+(chat?(partyChat?'Party chat':'Local notes'):'Activity')+'</section>';
      if(!chat||!partyChat)html+=(feed()[chat?'local':'log']||[]).map(x=>'<div class="msg">'+x+'</div>').join('');
      html+=rows.map(x=>'<div class="msg"><b>'+ESC(x.name||'')+'</b> '+ESC(x.text)+'</div>').join('');
    }
    if(!force&&previous===html)return;
    previous=html;main.innerHTML=html;
    if(page==='chat')main.scrollTop=main.scrollHeight;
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
  const sessions=new Map(),{frames}=ActorWindows;
  function open(id,member='',pile=false,tab){
    const pc=who().find(x=>String(x._id)===id);
    if(!pc)return;
    if(!map&&id===active()&&(!member||CB)){
      if(frames.has('live')&&GEAR.who===member&&!tab){frames.get('live').restore();return}
      frames.get('live')?.restore();GEAR.who=member;charWin(tab||'sheet');return;
    }
    const key=id+'/'+(pile?'@ground':member);
    try{
      ActorWindows.open(key,(root,w,close)=>{
        const live=!map&&id===active();
        const session=live?{c:CUR,ret:RET}:sessions.get(id)||{c:pc};
        const api=GCCSheetRuntime(root,w,{
          groundKey,close,canDrop:id=>map&&String(id)===active(),changed:()=>{if(live)hud();render()},
          log(t){if(map){const f=feed();f.log=[...(f.log||[]),t].slice(-200);sj('gcc-feed-'+active(),f)}else logl(t)},
          toast:t=>map?showToast(t):toast(t)
        });
        faces(w,()=>id);
        session.ret=api.open(session.c,session.ret,member,pile,tab);
        if(!live)sessions.set(id,session);
        return api;
      });
    }catch(e){console.error(e);if(map)showToast('Could not open this sheet.');else toast('Could not open this sheet.')}
  }
  new MutationObserver(()=>{
    for(const id of sessions.keys())if(![...frames.keys()].some(k=>k.startsWith(id+'/')))sessions.delete(id);
  }).observe(document.body,{childList:true});
  if(!map){
    faces(win,active);
    const world=document.getElementById('world');
    new MutationObserver(()=>{
      if(!world.classList.contains('on')){
        for(const f of frames.values())f.close();
        page='chat';render(true);
      }
    }).observe(world,{attributes:true,attributeFilter:['class']});
    const portrait=document.getElementById('w-port');
    portrait.title='Open character sheet';portrait.tabIndex=0;portrait.setAttribute('role','button');
    portrait.onclick=()=>open(active());
    portrait.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();portrait.click()}};
    new MutationObserver(()=>{
      const f=frames.get('live');
      if(!win.classList.contains('on')||!win.querySelector('[data-cwtab]'))f?.dispose();
      else if(!f)ActorWindows.manage('live',win,win,closeWin);
    }).observe(win,{childList:true,attributes:true,attributeFilter:['class']});
  }
  panel.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.id==='fold'){dock.classList.toggle('mini');render(true);return;}
    if(b.dataset.page){
      dock.classList.remove('mini');page=b.dataset.page;
      panel.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));render(true);
    }else if(b.dataset.owner)open(b.dataset.owner,b.dataset.member,false,page==='mounts'?'inv':'sheet');
    else if(b.hasAttribute('data-pile'))open(active(),'',true);
    else if(b.hasAttribute('data-ride')){host.choose(b.dataset.ride);render(true);}
    else if(b.hasAttribute('data-history'))host.log();
  };
  form.onsubmit=async e=>{
    e.preventDefault();const text=input.value.trim();if(!text)return;
    const chat=host.chat();
    if(chat){if(!await chat.send(text))return;}
    else{const f=feed();f.local=[...(f.local||[]),'<b>You</b> '+ESC(text)].slice(-60);sj('gcc-feed-'+active(),f);}
    input.value='';render(true);
  };
  panel.querySelector('[data-page='+page+']').classList.add('on');
  window.openTravelActor=(id,member,tab)=>{
    if(!who().some(c=>String(c._id)===String(id)))return false;
    open(String(id),member,false,tab);return true;
  };

  render();setInterval(render,1300);
})();
