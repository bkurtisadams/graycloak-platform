// The independent actor owns its placement. The encounter and token are projections.
window.GCCCreatureScenes=(()=>{
  const current=()=>typeof CUR!=='undefined'&&CUR&&SC!=='road'&&ENC?.scene===SC&&S;
  const here=p=>p&&current()&&p.pc===String(CUR._id)&&p.scene===SC&&p.level===(LV??null);
  const groupId=m=>'individual-'+m.id;
  const state=f=>({...(f.whelp?{whelp:f.whelp}:{}),...(f.sense?{sense:f.sense}:{}),hp:f.hp,hpMax:f.hpMax,x:f.x,y:f.y,dead:!!f.dead,fled:!!f.fled,surrendered:!!f.surrendered,xpPaid:!!f.xpPaid});
  let last='',visitors=[],location='';
  const sceneKey=()=>current()?JSON.stringify([CUR._id,SC,LV]):'';
  const contacts=()=>visitors.length&&location===sceneKey()?visitors:[];

  function records(){
    // Turning off GM tools hides the director controls, not existing encounters.
    try{return JSON.parse(localStorage.getItem(GCCCreatures.key())||'[]')}catch(e){console.warn('Creature records unavailable',e);return []}
  }
  function install(m){
    const p=m.placement,gid=groupId(m),type=gid+'-0';
    const range=ADNDBestiary.get(m.bookId)?.hdRange;
    const roll=range&&m.dice?()=>Math.min(.999999,Math.max(0,(m.dice-range[0]+.5)/(range[1]-range[0]+1))):undefined;
    const M=ADNDRoad.statBlock(m.bookId,roll,m.template);
    if(M.source!=='osric')return;
    // Some encounter log entries accept markup. Keep the actor's saved name unchanged.
    M.name=m.name.replaceAll('<','‹').replaceAll('>','›');
    if(m.dice&&M.hd)M.hd.hitDice=m.dice;
    ADNDMonsters.register(type,M);
    const member={type,x:p.x,y:p.y,hp:m.hpMax};
    const g={id:gid,placed:true,actorId:m.id,bookId:m.bookId,name:M.name,level:LV,aggro:sq5(8),leash:sq5(24),members:[member]};
    const f={...p,hp:m.hp,hpMax:m.hpMax,gid,i:0,type,M,name:M.name,actorId:m.id,hx:p.x,hy:p.y,leads:leadsOf(g,member,M),scope:GCCCreatures.key(),stamp:JSON.stringify(m)};
    ENC.groups.push(g);FOES.push(f);
    if(M.barghest&&window.Barghest)Barghest.restore(f,p.whelp);
  }
  function refresh(force=false){
    if(!current())return;
    if(CB){save();return}
    const placed=records().filter(m=>here(m.placement)),stamp=JSON.stringify([GCCCreatures.key(),CUR._id,SC,LV,placed]);
    if(!force&&stamp===last)return;
    ENC.groups=ENC.groups.filter(g=>!g.actorId);
    FOES=FOES.filter(f=>!f.actorId);
    const old=contacts();location=sceneKey();visitors=[];
    for(const m of placed){
      if(!GCCContacts.peaceful(m)){install(m);continue}
      const p=m.placement;
      if(m.hp<=0||p.dead||p.fled||p.surrendered)continue;
      const next=GCCContacts.place(m);
      visitors.push(old.find(v=>v.contactId===m.id&&JSON.stringify(v)===JSON.stringify(next))||next);
    }
    last=stamp;
    const active=GCCContacts.active();if(active&&!visitors.includes(active))closeWin();
    if(!force)draw();
  }
  function save(){
    const actors=FOES.filter(f=>f.actorId);
    if(!actors.length)return;
    try{
      const rows=records(),changed=[];
      for(const f of actors){
        const m=rows.find(x=>x.id===f.actorId);
        if(f.scope!==GCCCreatures.key())continue;
        if(!m||!here(m.placement)||JSON.stringify(m)!==f.stamp){
          if(!f.saveWarned){toast('Creature changed in another window. Refresh before continuing.');f.saveWarned=true}
          continue;
        }
        const {hp,hpMax,...pos}=state(f);
        Object.assign(m,{hp,hpMax,placement:{...m.placement,...pos}});
        if(f.stamp!==JSON.stringify(m))changed.push([f,m]);
      }
      if(!changed.length)return;
      localStorage.setItem(GCCCreatures.key(),JSON.stringify(rows));
      GCCCreatureSync.modified();
      for(const [f,m] of changed)f.stamp=JSON.stringify(m);
      last='';
    }catch(e){toast('Creature save failed. '+e.message)}
  }
  function change(m,contact){
    if(!current()||CB||!GCCCreatures.allowed()||!here(m.placement))throw Error('Open the original scene outside combat as GM.');
    const p=m.placement;
    if(p.dead||p.fled||p.surrendered||m.hp<=0)throw Error('This encounter has ended.');
    const rows=records(),row=rows.find(x=>x.id===m.id);
    if(JSON.stringify(row)!==JSON.stringify(m))throw Error('Actor changed. Reopen the sheet.');
    row.contact=contact;
    GCCCreatures.write(rows);refresh();GCCCreatures.close(m.id);
  }
  function place(id,i,j,draft=null){
    if(!current()||CB||!GCCCreatures.allowed())throw Error('Choose a scene outside combat.');
    const rows=records();if(draft)rows.push(draft);
    const m=rows.find(x=>x.id===id);
    if(!m||m.placement||m.hp<=0||!GCCMonsterBook.playable(m.template||ADNDBestiary.get(m.bookId)))throw Error('Choose a living, unplaced combat creature.');
    const free=i>=0&&j>=0&&i<NC&&j<NR&&cc(i)<S.cols&&cc(j)<S.rows&&standable(i,j)&&
      ![tok,...party().filter(okPos),...FOES.filter(alive),...contacts()].some(a=>ci(a.x)===i&&ci(a.y)===j);
    if(!free)throw Error('Choose an open, unoccupied square.');
    m.placement={pc:String(CUR._id),scene:SC,level:LV??null,x:cc(i),y:cc(j),dead:false,fled:false,surrendered:false,xpPaid:!!m.xpPaid};
    GCCCreatures.write(rows);GCCCreatures.close(id);refresh();
    toast(m.name+' placed · '+GCCContacts.label(m));
  }
  function remove(m){
    if(!here(m.placement)||CB||!GCCCreatures.allowed())throw Error('Open the original scene with the same character outside combat.');
    const rows=records(),item=rows.find(x=>x.id===m.id);
    if(JSON.stringify(item)!==JSON.stringify(m))throw Error('Creature changed. Reopen its sheet.');
    item.xpPaid=!!item.placement.xpPaid;delete item.placement;
    GCCCreatures.write(rows);refresh();GCCCreatures.close(m.id);
  }
  function position(actor,i,j){
    if(!current()||CB||!GCCCreatures.allowed())throw Error('Choose a scene outside combat as GM.');
    if(actor.source==='independent')return place(actor.member,i,j);
    if(actor.source==='mount')throw Error('Assign a mount on the owner’s Mounts tab.');
    if(actor.pc!==String(CUR._id))throw Error('Switch to that character or assign the NPC as a henchman first.');
    const pc=actor.source==='character';
    const m=pc?tok:party().find(x=>String(x.id)===actor.member);
    if(!m||!okPos(m)||(pc?curHp()<=0:m.fallen||m.carried||aHp(m)<=0))throw Error('Choose a living actor present on this level.');
    if(i<0||j<0||i>=NC||j>=NR||cc(i)>=S.cols||cc(j)>=S.rows||!standable(i,j)||
       [tok,...party().filter(okPos),...FOES.filter(alive),...contacts()].some(x=>x!==m&&ci(x.x)===i&&ci(x.y)===j))
      throw Error('Choose an open, unoccupied square.');
    if(pc)return gmTeleportTo(cc(i),cc(j));
    if(path.length)throw Error('Wait for the party to stop walking.');
    m.x=cc(i);m.y=cc(j);stayOrder(m);
    toast(m.name+' stays here. Use Follow to return to formation.');
  }
  function bind(canvas){
    const dragged=e=>e.dataTransfer.types.includes('application/x-gcc-directory');
    canvas.addEventListener('dragover',e=>{if(dragged(e))e.preventDefault()});
    canvas.addEventListener('drop',e=>{
      if(!dragged(e))return;
      e.preventDefault();e.stopImmediatePropagation();
      try{
        const actor=GCCSidebar.readActorDrop(e);
        if(!actor)throw Error('Start a new drag from Actors as GM outside combat.');
        const r=canvas.getBoundingClientRect(),[x,y]=s2w((e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height);
        position(actor,ci(x),ci(y));
      }catch(err){toast(err.message)}
    },true);
    window.addEventListener('pagehide',()=>{if(current())save()});
  }
  return {refresh,save,place,remove,bind,here,contacts,change};
})();
