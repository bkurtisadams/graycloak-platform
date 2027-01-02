// Carrying is a link, never a second copy of the patient's inventory.
const Rescue=(()=>{
  const id=m=>String(m.carrierId??CUR._id); // legacy pickups belonged to the leader
  const assigned=c=>party().filter(m=>m.carried&&id(m)===String(c._id));
  const carrier=m=>id(m)===String(CUR._id)?null:party().find(a=>String(a.id)===id(m));
  const position=m=>{const a=carrier(m);return a&&okPos(a)?a:tok;};
  const busy=()=>CB||stairBusy||dungeonStep||path?.length||exitingDungeon||SC==='road';
  const near=m=>fallenHere().includes(m)&&Math.hypot(m.x-tok.x,m.y-tok.y)<=1.6&&
    (lane(tok,m,false,true)||lane(tok,m,false,false));
  const accessible=m=>m.carried||near(m);
  const lbs=w=>lbText(w,'0')+' lb';
  const weight=m=>Math.round((bodyLb(m)+packLb(m))*10);
  const canHelp=a=>walks(a)&&!a.dead&&fitToFight(a)&&!disabledByMonster(a)&&!a.out&&!a.routing;
  function helpers(){
    const list=party().filter(a=>a.personalPC&&canHelp(a)).map(a=>a.ch);
    if(curHp()>0&&!recovering()&&!disabledByMonster(ME0))list.unshift(CUR);
    return list;
  }
  function project(c,m){
    const extra=assigned(c).includes(m)?0:weight(m);
    return PartyLoot.load(c,extra);
  }
  function release(m){
    const at=position(m);
    m.x=at.x;m.y=at.y;m.carried=false;delete m.carrierId;
    m.fallen=fallenLocation();
  }
  function check(){
    if(!CUR||!RET||!S||SC!=='dungeon')return false;
    let changed=false;
    for(const m of party()){
      if(!m.carried)continue;
      const a=carrier(m);
      if(id(m)===String(CUR._id)?curHp()>0&&!disabledByMonster(ME0):a&&canHelp(a))continue;
      release(m);changed=true;
      logl(ESC(m.name)+' is on the dungeon floor. The carrier can no longer help.');
    }
    return changed;
  }
  function approach(m,action){
    if(busy())return;
    const go=()=>{
      if(busy()||!accessible(m))return toast('Move next to '+m.name+' first.');
      action();
    };
    if(accessible(m))return go();
    if(!fallenHere().includes(m))return toast('This companion is elsewhere.');
    closeWin();walkTo(m.x,m.y,go);
  }
  function show(m){
    if(busy()||!m.carried&&!fallenHere().includes(m))return toast('Stop beside the companion outside combat.');
    const choices=helpers().filter(c=>c!==m.ch);
    const rows=choices.map((c,i)=>{
      const L=project(c,m),current=assigned(c).includes(m),over=L.cat==='overloaded';
      return '<div class="row"><span class="nm">'+ESC(c.characterName)+'<br><small>'+
        lbs(PartyLoot.load(c).w)+' → '+lbs(L.w)+' / '+lbs(L.th?.maximum??1500)+' · '+
        (over?'Overloaded':L.move+'″')+'</small></span><button id="fl-carry'+(i||'')+
        '" class="buy" '+(current||over?'disabled':'')+'>'+(current?'Carrying':m.carried?'Take over':'Pick up')+'</button></div>';
    }).join('');
    winShell(m.name,status(m),'<p>Body '+lbs(bodyLb(m)*10)+' · Equipment '+lbs(packLb(m)*10)+
      ' · Total '+lbs(weight(m))+'</p><div class="note">Load before and after pickup · capacity · movement</div>'+rows,
      '<div class="win-f" style="flex-wrap:wrap">'+
      (bleeding(m)?'<button class="buy" id="fl-bind">Bind wounds</button>':'')+
      '<button class="btn" id="fl-gear">Redistribute equipment</button>'+
      (m.carried?'<button class="btn" id="fl-down">Set down</button>':'')+
      '<button class="btn" id="fl-back">Party</button><button class="btn" data-close>Close</button></div>','',560);
    bindClose();
    $('fl-back').onclick=open;
    $('fl-gear').onclick=()=>approach(m,()=>PartyLoot.manage(m.personalPC?m.ch:CUR));
    if(m.carried)$('fl-down').onclick=()=>{closeWin();setDown(m);open();};
    if($('fl-bind'))$('fl-bind').onclick=()=>approach(m,()=>{
      if(!helpers().length)return toast('No one can bind wounds right now.');
      if(!bleeding(m))return;
      if(!GHHealth.bind(fxHolder(m),m,nowAbs(),String(CUR._id),'Bound by '+firstName()))return;
      saveRet();closeWin();addMinutes(CUR,1);
      nar('You bind '+m.name+'’s wounds. The bleeding stops.');hud();draw();
    });
    choices.forEach((c,i)=>$('fl-carry'+(i||'')).onclick=()=>approach(m,()=>{
      if(!helpers().includes(c)||project(c,m).cat==='overloaded'||
        (aHp(m)>0&&!disabledByMonster(m)))return show(m);
      m.carried=true;m.carrierId=String(c._id);m.fallen=null;delete m.stay;
      saveRet();savePos();closeWin();
      logl(ESC(c.characterName+' carries '+m.name)+' ('+lbs(weight(m))+').');hud();draw();
    }));
  }
  function status(m){
    const condition=m.dead||aHp(m)<=-10?'Dead':bleeding(m)?'Bleeding':
      GHEligibility.condition(m,nowAbs())==='petrified'?'Petrified':
      paralysed(m)?'Paralyzed':'Unconscious · bound';
    return condition+' · '+aHp(m)+' HP'+(m.carried?' · Carried by '+(carrier(m)?.name||CUR.characterName):'');
  }
  function route(){
    if(busy()||PartyLoot.blocked())return;
    closeWin();
    if(surfaceHere()||PLACES.some(p=>p.kind==='exit'))return leaveOrLocate();
    const next=nearbyStair();
    if(next&&stairUp(next.t))return $('use-stairs').click();
    const up=S.stairs.find(t=>ordinaryStair(t)&&stairUp(t)&&explored(t.x+t.w/2,t.y+t.h/2));
    if(up)return walkTo(up.x+up.w/2,up.y+up.h/2);
    toast('No stairs up discovered on this floor yet.');
  }
  function open(){
    if(!busy())fallenCheck();
    if(busy())return toast('Stop moving and finish combat first.');
    const ms=[...fallenHere(),...party().filter(m=>m.carried)];
    const rows=ms.map((m,i)=>'<div class="row"><span class="nm">'+ESC(m.name)+'<br><small>'+
      ESC(status(m))+' · '+lbs(weight(m))+'</small></span><button class="btn" data-rescue="'+i+'">Manage</button></div>').join('');
    const stairs=nearbyStair();
    const label=surfaceHere()||PLACES.some(p=>p.kind==='exit')?exitLabel():stairs&&stairUp(stairs.t)?'Use stairs up':'Walk to stairs up';
    winShell('Companion rescue','Party movement '+PartyLoot.pace()+'″',rows||'<p>No fallen companions on this floor.</p>',
      '<div class="win-f" style="flex-wrap:wrap"><button class="btn" id="rescue-loads">Party loads</button>'+
      (SC==='dungeon'?'<button class="buy" id="rescue-route">'+label+'</button>':'')+
      '<button class="btn" data-close>Close</button></div>','',540);
    bindClose();
    win.querySelectorAll('[data-rescue]').forEach(b=>b.onclick=()=>show(ms[+b.dataset.rescue]));
    $('rescue-loads').onclick=()=>PartyLoot.manage();
    if($('rescue-route'))$('rescue-route').onclick=route;
  }
  return {assigned,position,accessible,release,check,open,show};
})();
