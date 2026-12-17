// Same-origin map companion. No scene entry, token movement or change of active PC.
(function(){
  if(!window.travelSheetMode)return;
  const host=parent.GHTravel;
  const style=document.createElement('style');
  style.textContent=`
    html,body,#world,.w-body,#vp{background:transparent!important}
    #world> :not(.w-body),.w-body> :not(#vp),#vp> :not(#win):not(#toast){display:none!important}
    #world{display:flex!important}
    #vp{width:100%;height:100%}
    #win{max-width:calc(100vw - 16px)!important;max-height:calc(100dvh - 20px)!important;top:10px!important;left:50%!important;transform:translateX(-50%);overflow:auto}
    #toast{z-index:10000}
    #travel-dock{position:fixed;inset:0;background:#201911;color:#e9d9bd;display:flex;flex-direction:column;font:14px/1.4 system-ui}
    #travel-dock nav{display:flex;height:42px;flex:none;background:#120e0a;border-bottom:1px solid #695335}
    #travel-dock button{background:none;color:inherit;border:none;cursor:pointer;font:inherit;padding:7px 10px}
    #travel-dock button:hover{background:#48341c}
    #travel-dock nav button{flex:auto;font-size:13px}
    #travel-dock nav .on{color:#ffda8c;box-shadow:inset 0 -3px #dbaa51}
    #travel-dock main{overflow:auto;flex:1;padding:9px;overflow-wrap:anywhere}
    #travel-dock small{color:#c5af8d;display:block;font-size:12px}
    #travel-dock .person{width:100%;text-align:left;display:flex;gap:10px;align-items:center;border-bottom:1px solid #463822}
    #travel-dock .seal{width:34px;height:34px;line-height:34px;text-align:center;border-radius:50%;background:#4b3521;color:#e7be77;font: bold 19px/34px Georgia}
    #travel-dock .sub{padding-left:32px}
    #travel-dock section{margin:6px 0;color:#e9bd75;font-weight:bold}
    #travel-dock form{display:flex;padding:8px;border-top:1px solid #56412d}
    #travel-dock input{min-width:0;flex:1;background:#100d0a;border:1px solid #705231;color:#fff1db;padding:7px}
    #travel-dock [hidden],body:has(#win.on) #travel-dock{display:none}
    #travel-dock .msg{margin:6px 0 10px}
    #travel-dock .port{width:34px;height:34px}
  `;
  document.head.append(style);
  const panel=document.createElement('div');panel.id='travel-dock';
  panel.innerHTML='<nav><button data-page="chat">Chat</button><button data-page="actors">Actors</button><button data-page="mounts">Mounts</button><button data-page="log">Log</button><button aria-label="Collapse sidebar" id="fold">−</button></nav><main></main><form hidden><input aria-label="Message" maxlength="500"><button>Send</button></form>';
  document.body.append(panel);
  const main=panel.querySelector('main'),form=panel.querySelector('form'),input=form.querySelector('input');
  let page='actors',previous='',opened=false;
  const mini=()=>frameElement.classList.contains('mini');
  function feed(){return lj('gcc-feed-'+ADNDWhere.pc)||{local:[],log:[]};}
  function who(){return roster().sort((a,b)=>Number(String(b._id)===ADNDWhere.pc)-Number(String(a._id)===ADNDWhere.pc));}
  function person(id,name,sub,member=''){
    return '<button class="person '+(member?'sub':'')+'" data-owner="'+ESC(id)+'" data-member="'+ESC(member)+'"><span class="seal">'+ESC((name||'?')[0])+'</span><span><b>'+ESC(name||'Unnamed')+'</b><small>'+ESC(sub)+'</small></span></button>';
  }
  function render(force=false){
    $('fold').textContent=mini()?'+':'−';
    if(opened||mini())return;
    const partyChat=host.chat();
    let html='';
    form.hidden=page!=='chat';
    if(page==='actors'){
      const pcs=who();
      for(const c of pcs){
        const ret=lj(retKey(c))||{};
        html+=person(c._id,c.characterName,(String(c._id)===ADNDWhere.pc?'Travelling · ':'')+clsLine(c)+' · '+(c.hpCurrent??c.hpMax)+'/'+c.hpMax+' HP');
        for(const m of ret.members||[])if(m.kind==='henchman'&&m.ch)html+=person(c._id,m.name||m.ch.characterName,'Henchman · '+clsLine(m.ch),String(m.id));
      }
      if(!pcs.length)html='<small>Waiting for campaign characters…</small>';
      const pile=lj(groundKey(ADNDWhere.pc));
      if(pile?.some(p=>!isEmptyLoot(p)))html+='<button data-pile>Pick up things left here</button>';
    }else if(page==='mounts'){
      const active=host.current(),choices=host.mounts();
      html='<section>Travel on the ground</section><button data-ride="">'+(!active?'✓ ':'')+'On foot</button>';
      for(const m of choices){
        html+='<button class="person" data-ride="'+ESC(m.id)+'" '+(!m.move?'disabled':'')+'><span><b>'+((active?.id===m.id)?'✓ ':'')+ESC(m.name)+'</b> · '+(m.move?m.move+'″':'Overloaded')+'<small>'+Math.ceil(m.total)+' / '+m.limit+' lb · rider '+m.rider+(m.estimated?' (estimated)':'')+', gear '+Math.ceil(m.gear)+', cargo '+Math.ceil(m.cargo)+'</small></span></button>';
      }
      html+='<small>'+(choices.length?'Select before departing. The slowest companion sets the party pace.':'No available riding mounts.')+'</small>';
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
  function open(id,member,pile,tab){
    const c=who().find(x=>String(x._id)===id);
    if(!c)return;
    opened=true;host.sheet(true);
    try{
      CUR=c;SC='travel';LV=null;tok.x=tok.y=0;loadLoot();loadRet();
      const f=lj('gcc-feed-'+id)||{};FEED.local=f.local||[];FEED.log=f.log||[];
      GEAR.who=member||'';GEAR.tick.clear();GEAR.find='';
      if(pile&&LOOT.some(x=>!isEmptyLoot(x)))lootWin(LOOT.find(x=>!isEmptyLoot(x)));
      else charWin(tab||'sheet');
    }catch(e){console.error(e);exit();parent.showToast('Could not open this sheet.');}
  }
  function exit(){
    if(!opened)return;
    opened=false;CUR=null;RET=null;host.sheet(false);render(true);
  }
  new MutationObserver(()=>{if(!win.classList.contains('on'))exit();}).observe(win,{attributes:true,attributeFilter:['class']});
  panel.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.id==='fold'){frameElement.classList.toggle('mini');render(true);return;}
    if(b.dataset.page){
      frameElement.classList.remove('mini');page=b.dataset.page;
      panel.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x===b));render(true);
    }else if(b.dataset.owner)open(b.dataset.owner,b.dataset.member);
    else if(b.hasAttribute('data-pile'))open(ADNDWhere.pc,'',true);
    else if(b.hasAttribute('data-ride')){host.choose(b.dataset.ride);render(true);}
    else if(b.hasAttribute('data-history'))host.log();
  };
  form.onsubmit=async e=>{
    e.preventDefault();const text=input.value.trim();if(!text)return;
    const chat=host.chat();
    if(chat){if(!await chat.send(text))return;}
    else{const f=feed();f.local=[...(f.local||[]),'<b>You</b> '+ESC(text)].slice(-60);sj('gcc-feed-'+ADNDWhere.pc,f);}
    input.value='';render(true);
  };
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened&&!document.querySelector('.gcc-dlg-overlay.open'))closeWin();});
  panel.querySelector('[data-page=actors]').classList.add('on');
  window.openTravelActor=(id,member,tab)=>{
    if(!who().some(c=>String(c._id)===String(id)))return false;
    open(String(id),member,false,tab);return true;
  };
  window.travelGroundKey=groundKey;
  render();setInterval(render,1300);
})();
