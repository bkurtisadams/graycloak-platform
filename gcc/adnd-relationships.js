// A service link is campaign-specific. The actor and its personal inventory survive release.
window.ADNDRelationships=(()=>{
  const campaigns='gcc-campaigns', chars='gcc-add1e-chars', ret=id=>'gcc-retinue-'+id;
  const idOf=c=>String(c?._id||''), label=c=>c.name||c.characterName||idOf(c);
  const eligible=c=>idOf(c)&&!c.henchman&&!c.henchmanOf&&!c.pendingService&&!c.isTeam&&(!c.role||c.role==='pc');
  const ownedMounts=(company,owner,actor)=>(company.mounts||[]).filter(m=>String(m.ownerId||owner)===String(actor));
  function here(h){
    return !h.campaignId||typeof ADNDWhere==='undefined'||String(h.campaignId)===String(ADNDWhere.camp());
  }
  function ownerChoices(pc,company){
    return [[idOf(pc),pc.characterName||'PC'],...(company.members||[])
      .filter(h=>here(h)&&h.kind==='henchman'&&h.ch&&h.id&&!h.dead&&!h.away&&!h.leftBehind)
      .map(h=>[String(h.id),h.name||h.ch.characterName||String(h.id)])];
  }
  function ownerField(pc,company,m){
    const select=document.createElement('select');
    select.className='gr-in';
    select.dataset.mountOwner='';
    select.style.width='100%';
    const current=String(m.ownerId||idOf(pc));
    for(const [id,name] of ownerChoices(pc,company))select.add(new Option(name,id,id===current,id===current));
    if(!Array.from(select.options).some(o=>o.value===current))
      select.add(new Option(ADNDRiding.owner(pc,company,m)+' (current)',current,true,true));
    return '<label class="gr-f">Owner'+select.outerHTML+'</label><small>Changing owner keeps the current rider and cargo. Reassign mounts before releasing a henchman.</small>';
  }
  function validateOwner(pc,company,m,id){
    if(String(m.ownerId||idOf(pc))===id)return;
    check(ownerChoices(pc,company).some(([key])=>key===id),'Owner unavailable. Reopen the sheet.');
  }
  function check(ok,msg){if(!ok)throw Error(msg)}
  function guard(){
    check(!window.GCCSidebar?.gearLocked?.(),'Finish combat before changing service.');
    check(!['active','moving','running','paused'].includes(window.GHMapHost?.journey?.()?.status),'Finish or stop travel before changing service.');
  }
  function returnCargo(pc,id){
    if(!pc)return;
    const inv=pc.actorInventories;
    if(inv){
      check(inv.version===1,'Unknown inventory format.');
      for(const a of inv.actors.filter(a=>a.id===id)){
        pc.items??=[];
        for(const r of a.items){
          check(!pc.items.some(x=>x._id===r._id),'Duplicate cargo ID. Check the inventory first.');
          pc.items.push(r);
        }
      }
      inv.actors=inv.actors.filter(a=>a.id!==id);
    }
    for(const r of pc.items||[])if(String(r.away?.hold)===id)delete r.away;
    pc._saved=Date.now();
  }
  // Read only the records involved. Reject stale dialogs and undo partial quota failures.
  function batch(){
    const before=new Map(),after=new Map();
    function read(k,fallback){
      if(!before.has(k))before.set(k,localStorage.getItem(k));
      return JSON.parse(before.get(k))??fallback;
    }
    function verify(){
      guard();
      for(const [k,v] of before)check(localStorage.getItem(k)===v,'The roster or sheet changed. Reopen and try again.');
    }
    function commit(){
      verify();
      const done=[];
      try{
        for(const [k,v] of after){
          v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v));
          done.push(k);
        }
      }catch(e){
        for(const k of done.reverse())before.get(k)===null?localStorage.removeItem(k):localStorage.setItem(k,before.get(k));
        throw e;
      }
      if(typeof GCCSync!=='undefined')for(const k of done)try{GCCSync.notifySync(k)}catch(e){console.warn(e)}
    }
    return {read,verify,commit,put:(k,v)=>{if(!before.has(k))before.set(k,localStorage.getItem(k));after.set(k,v)}};
  }
  function context(cp,owner){
    const b=batch(),list=b.read(campaigns,[]),sheets=b.read(chars,[]);
    const camp=list.find(x=>String(x.id)===cp);
    check(!cp||camp,'Campaign roster unavailable. Open the campaign first.');
    const uid=typeof GCCAuth==="undefined"?null:GCCAuth.getUser?.()?.uid;
    const roster=camp?(camp.characters||[]):sheets.filter(c=>!uid||!c.ownerUid||c.ownerUid===uid).map(c=>({_id:c._id,name:label(c),role:c.actorType}));
    const company=b.read(ret(owner),{}),locals=(company.members||[]).filter(m=>!m.campaign&&!m.linked&&m.kind==='henchman'&&m.ch);
    if(!camp)for(const pc of roster){
      const group=b.read(ret(idOf(pc)),{});
      for(const m of group.members||[])if(m.linked&&!m.campaign){
        const row=roster.find(x=>idOf(x)===String(m.id));
        if(row){row.henchman=true;row.henchmanOf=idOf(pc)}
      }
    }
    const entries=roster.filter(c=>idOf(c)&&!c.isTeam).concat(locals.map(m=>({_id:m.id,name:m.name,henchman:true,henchmanOf:owner,local:true})));
    return {b,list,sheets,camp,roster,entries,cp,owner};
  }
  async function change(ctx,id,to){
    const {b,list,sheets,camp,roster,entries,cp,recruitOnly}=ctx;
    b.verify();
    const matches=entries.filter(c=>idOf(c)===id),entry=matches[0];
    check(id&&matches.length===1,'Missing or ambiguous actor ID.');
    const from=String(entry.henchmanOf||'');
    check(to!==from||(!to&&entry.henchman),'Choose a different PC or release the henchman.');
    check(!to||(to!==id&&roster.some(c=>eligible(c)&&idOf(c)===to)),'Choose an independent PC.');
    check(!to||!entries.some(c=>String(c.henchmanOf)===id),'Reassign this actor’s own henchmen first.');
    const prev=b.read(ret(from),{}),m=(prev.members||[]).find(x=>String(x.id)===id);
    if(from){
      const keys=[id,String(m?.ch?._id||id)].filter(k=>k!==from);
      const mounts=(prev.mounts||[]).filter(x=>x.ownerId&&keys.includes(String(x.ownerId)));
      check(!mounts.length,'Reassign these mounts in Mount Details before changing service — '+mounts.map(x=>x.name||x.type||x.id).join(', '));
    }
    check(!m||m.kind==='henchman'&&(!m.campaignId||m.campaignId===cp),'Conflicting company record.');
    check(!recruitOnly||entry.local&&!to,'Only a local recruit can be dismissed here.');
    const online=!!cp&&!recruitOnly&&!!(typeof ADNDParty!=='undefined'&&ADNDParty.me());
    if(online)check(cp&&await ADNDParty.ready()&&await ADNDParty.isCampaignGM(cp),'Only the campaign GM may change service.');
    check(online||!m?.rev,'Sign in as campaign GM before changing a published henchman.');
    if(camp&&to&&!from&&!entry.local){
      const sheet=sheets.find(s=>idOf(s)===id);
      check(!entry.henchman&&!entry.pendingService,'Check unresolved service on the campaign Party tab first.');
      check((entry.role||sheet?.actorType)==='npc','Convert the independent PC to an NPC before assigning service.');
      const own=b.read(ret(id),{});
      check(!own.members?.length&&!own.mounts?.length,'Reassign this actor’s company and mounts first.');
    }
    if(online&&to)check(!await ADNDHenchmen.hasPlayer(cp,id),'Unassign this actor on Players first.');
    const doc=online?await ADNDHenchmen.get(cp,id):null;
    check(!doc||String(doc.of)===from,'Service changed online. Refresh the campaign.');
    const key=entry.storageKey||entry.listKey||chars;
    const actors=key===chars?sheets:b.read(key,[]);
    const local=actors.find(x=>idOf(x)===id);
    check(!entry.local||!local,'A character already has this recruit’s ID.');
    const dirty=m?.ch&&(!m.sig||m.sig!==JSON.stringify(ADNDHenchmen.sheetOf(m.ch)));
    check(!dirty||!doc||+doc.rev===+m.rev||JSON.stringify(doc.sheet)===JSON.stringify(ADNDHenchmen.sheetOf(m.ch)),'Both copies changed. Reconcile the henchman’s sheet before release.');
    const source=dirty?m.ch:doc?.sheet&&(!local||+doc.updatedAt>=(+local._saved||0))?doc.sheet:local||m?.ch;
    check(source,'No saved sheet found for this actor. Nothing changed.');
    const ch={...source,_id:id,_saved:Date.now()};
    if(entry.local||entry.role==='npc'||from||to)ch.actorType='npc';
    for(const k of ['portrait','portraitData','_image'])if(local?.[k]!=null)ch[k]=local[k];
    if(local)actors[actors.indexOf(local)]=ch;else actors.push(ch);
    if(from){
      if(m){prev.members.splice(prev.members.indexOf(m),1);b.put(ret(from),prev)}
      returnCargo(sheets.find(x=>idOf(x)===from),id);
      const ride='gcc-ride-member-'+encodeURIComponent(id)+':'+(cp||'none')+':'+from;
      b.put(ride,null);
    }
    if(entry.local&&camp&&!recruitOnly)roster.push({_id:id,name:label(entry),role:'npc',storageKey:chars});
    const row=roster.find(c=>idOf(c)===id);
    if(row){
      row.henchman=!!to;
      row.role='npc';delete row.reserve;delete row.isTeam;
      row._updated=new Date().toISOString();
      if(to&&!online)row.pendingService=true;else delete row.pendingService;
      if(to)row.henchmanOf=to;else delete row.henchmanOf;
    }
    if(camp&&!recruitOnly){camp.characters=roster;camp.updated=new Date().toISOString();b.put(campaigns,list)}
    b.put(chars,sheets);if(key!==chars)b.put(key,actors);
    let member;
    if(to){
      const dest=b.read(ret(to),{});dest.members??=[];
      check(![...dest.members,...dest.mounts||[]].some(x=>String(x.id)===id),'Already in that company.');
      member={...m,id,kind:'henchman',linked:true,pendingService:!!camp&&!online,campaign:!!camp,campaignId:cp,name:ch.characterName||label(entry),
        sex:ch.sex,race:ch.race,classes:ADNDHenchmen.classesOf(ch),ch,x:null,y:null,
        sig:JSON.stringify(ADNDHenchmen.sheetOf(ch)),rev:0};
      dest.members.push(member);b.put(ret(to),dest);
    }
    b.verify();
    const next=online?await ADNDHenchmen.transition(cp,id,doc,to,ch):null;
    if(next)member.rev=next.rev;
    try{b.commit()}catch(e){
      if(online)await ADNDHenchmen.replace(cp,id,next,doc);
      throw e;
    }
  }
  function open({cp=(typeof ADNDWhere==='undefined'?'':ADNDWhere.camp()),owner='',actor='',assign=false,reassignDrop=false,release=false,recruitOnly=false,done}={}){
    try{
      guard();
      const ctx=context(String(cp||''),String(owner));
      const dropScope=assign&&actor?GCCCreatures.key():null;
      ctx.recruitOnly=recruitOnly;
      const d=document.createElement('dialog');
      d.style.cssText='background:#281f16;color:#ebdec5;border:1px solid #ad8851;border-radius:8px;width:min(360px,85vw);padding:18px;font:16px/1.4 Georgia';
      d.innerHTML='<strong>Henchman service</strong><p>Actor<select aria-label="Actor"></select></p><p>Serves<select aria-label="Serves"></select></p><div></div><p role="alert" style="color:#ffb298"></p><button>Cancel</button> <button style="background:#deb658;color:#241706">Apply</button>';
      const [who,master]=d.querySelectorAll('select'),[cancel,apply]=d.querySelectorAll('button');
      for(const s of [who,master])s.style.cssText='display:block;width:100%;padding:7px;color:#fff;background:#392e21';
      for(const s of [cancel,apply])s.style.cssText+=';padding:7px 14px;cursor:pointer';
      const candidates=ctx.entries.filter(c=>{
        if(actor&&idOf(c)!==String(actor))return false;
        if(actor&&(!assign||reassignDrop))return true;
        if(idOf(c)===String(owner))return false;
        if(!assign)return true;
        const sheet=ctx.sheets.find(x=>idOf(x)===idOf(c));
        if(idOf(c)===String(typeof CUR!=='undefined'&&CUR?CUR._id:ADNDWhere.pc))return false;
        const own=ctx.b.read(ret(idOf(c)),{});
        if(own.members?.length||own.mounts?.length)return false;
        return !c.henchman&&!c.henchmanOf&&(c.role||sheet?.actorType)==='npc'&&
          !ctx.entries.some(r=>String(r.henchmanOf)===idOf(c));
      });
      for(const c of candidates){
        const sheet=ctx.sheets.find(x=>idOf(x)===idOf(c));
        const detail=assign&&sheet?[sheet.characterClass,sheet.level].filter(Boolean).join(' '):'';
        who.add(new Option(label(c)+(detail?' · '+detail:''),idOf(c)));
      }
      if(assign&&!who.length){
        d.querySelector('strong').textContent='Assign henchman';
        d.querySelectorAll('p').forEach(p=>p.hidden=true);
        d.querySelector('div').textContent='No eligible NPCs. Use Actors → + Actor to create one. Switch away from the NPC first and reassign its followers and mounts before adding it.';
        apply.hidden=true;cancel.textContent='Close';cancel.onclick=()=>d.close();d.onclose=()=>d.remove();
        document.body.append(d);d.showModal();return;
      }
      check(who.length,'No eligible actors. Add a character to the campaign first.');
      who.disabled=!!actor;
      who.onchange=()=>{
        const c=ctx.entries.find(x=>idOf(x)===who.value),old=String(c.henchmanOf||'');
        master.replaceChildren();
        if(c.henchman)master.add(new Option('Independent — release',''));
        if(!recruitOnly)for(const pc of ctx.roster)if(eligible(pc)&&idOf(pc)!==who.value)master.add(new Option(label(pc)+(idOf(pc)===old?' (current)':''),idOf(pc)));
        if(release)master.value='';else if(owner&&(assign||!actor))master.value=owner;else if(old)master.value=old;
        master.disabled=assign||release;
        master.onchange=()=>{
          apply.disabled=master.selectedIndex<0||!!old&&master.value===old;
          apply.textContent=!master.value?'Release':old?'Reassign':'Assign';
          d.querySelector('div').textContent=(old?'Personal gear stays with the actor. Cargo returns to the previous PC and the rider assignment ends. ':'')+
            (recruitOnly?'The recruit’s sheet is kept in local characters. ':ctx.cp?'The actor stays on the roster. ':'Local game only. ')+(done?'':'The page will reload.');
        };
        master.onchange();
      };
      who.onchange();
      d.onclose=()=>d.remove();cancel.onclick=()=>d.close();
      apply.onclick=async()=>{
        apply.disabled=cancel.disabled=master.disabled=who.disabled=true;d.oncancel=e=>e.preventDefault();
        try{
          if(dropScope){
            guard();
            check(GCCCreatures.allowed()&&GCCCreatures.key()===dropScope&&who.value===actor&&master.value===owner,'GM access, campaign or assignment changed.');
          }
          await change(ctx,who.value,master.value);d.close();if(done)done();else {
          if(typeof GCCSync!=='undefined')await GCCSync.flushPendingSaves?.();
          location.reload();
        }}
        catch(e){d.querySelector('[role=alert]').textContent=e.message;cancel.disabled=false;d.oncancel=null}
      };
      document.body.append(d);d.showModal();
    }catch(e){alert(e.message)}
  }
  // Shared by the scene character window and the detached/map sheet runtime.
  function henchTab({RET,orders,canTrain,c,people,gm,travel,win,ESC,aHp,aMax,aStat,clsLine,limit,hires}){
    const owner=String(c._id),cp=ADNDWhere.camp();
    const rows=people.filter(h=>!h.m.campaignId||String(h.m.campaignId)===String(cp));
    const actions=[];
    const button=(name,fn,disabled=false)=>'<button type="button" class="btn" style="min-height:34px;padding:5px 9px" data-company-action="'+(actions.push(fn)-1)+'"'+(disabled?' disabled':'')+'>'+name+'</button>';
    let lock='';
    try{guard()}catch(e){lock=e.message}
    const canAssign=gm&&c.actorType!=='npc';
    let html='<div class="win-b" data-company="henchmen" style="padding:12px 16px;overflow:auto">'+
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><div class="cat" style="margin:0">Henchmen · '+rows.length+' / '+ESC(limit)+'</div>'+
      (canAssign?button('Assign henchman',()=>open({owner,assign:true}),!!lock):'')+'</div>';
    const note=lock||(rows.length>limit?'Above the Charisma limit.':!rows.length?canAssign?'Choose an independent NPC or create one from Actors.':'No henchmen in service.':'');
    if(note)html+='<p style="color:var(--tx3)">'+ESC(note)+'</p>';
    for(const h of rows){
      const m=h.m,ch=m.ch,{ride,L}=travel(h),available=ADNDRiding.available(m);
      const pace=ride?ride.move:L.move;
      const status=m.dead?'Dead':m.leftBehind?'Left behind':m.away?'Away':!available?'Unavailable':
        (ride?'Riding '+ride.name:'On foot')+' · '+(pace?pace+'″':'Overloaded');
      const service=release=>open({owner,actor:h.id,release,recruitOnly:!gm});
      const sheet=tab=>()=>window.openTravelActor(c._id,h.id,tab);
      html+='<article data-company-row style="padding:12px 0;border-bottom:1px solid var(--brd2);overflow-wrap:anywhere">'+
        '<div style="display:flex;align-items:center;gap:5px 12px;flex-wrap:wrap"><b style="flex:1 1 140px;font-size:17px">'+ESC(ch.characterName||h.name)+'</b>'+
        '<span>HP '+aHp(m)+' / '+aMax(m)+' · AC '+ESC(aStat(m).ac)+'</span></div>'+
        '<div style="margin:4px 0 8px;color:var(--tx3)">'+ESC([clsLine(ch),status,control(m,RET),(m.autoHench??RET.autoHench)?orders.find(o=>o[0]===(m.order||''))?.[1]:'',m.pendingService?'Pending sync':''].filter(Boolean).join(' · '))+'</div>'+
        '<div style="display:flex;gap:6px;flex-wrap:wrap">'+button('Sheet',sheet('sheet'))+button('Service',sheet('service'))+button('Gear',sheet('inv'))+
        (canTrain(ch)?button('Training',sheet('level')):'')+
        (gm?button('Reassign',()=>service(false),!!lock):'')+
        (gm||(!m.linked&&!m.campaign)?button('Release',()=>service(true),!!lock):'')+'</div></article>';
    }

    if(hires.length)html+='<div class="cat">Hirelings · '+hires.length+'</div>';
    for(const h of hires){
      const m=h.m,show=tab=>()=>window.openTravelActor(c._id,h.id,tab);
      html+='<article style="padding:8px 0;border-bottom:1px solid var(--brd2)"><b>'+ESC(h.name)+'</b> · '+ESC(h.role)+' · '+aHp(m)+' / '+aMax(m)+' HP'+
        (m.quest?' · Quest only':m.owedSp?' · Owed '+m.owedSp/10+' gp':'')+ESC(window.ADNDService?.paidUntil(m)||"")+
        '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:5px">'+button('Sheet',show('sheet'))+button('Gear',show('inv'))+
        (window.ADNDService?.live(c)?button('Dismiss',()=>ADNDService.dismiss(c,m),!!lock):'')+'</div></article>';
    }
    return {html:html+'</div>',bind:()=>{
      win.querySelectorAll('[data-company-action]').forEach(b=>b.onclick=actions[b.dataset.companyAction]);
      win.querySelector('[data-company=henchmen]').assignActor=a=>{
        guard();
        check(canAssign&&GCCCreatures.allowed(),'Only a GM can assign henchmen to a PC.');
        const existing=a.source==='member';
        check(a.type==='npc'&&(existing||a.source==='character'),'Drop an NPC here. Convert independent PCs to NPCs first.');
        check(a.pc!==owner,'This actor is already in this company.');
        if(existing){
          const m=GCCSidebar.actorIndex()?.get(a.id)?.record;
          check(m?.kind==='henchman'&&(m.linked||m.campaign),'Only linked henchmen can change companies here.');
        }
        open({owner,actor:existing?a.member:a.pc,assign:true,reassignDrop:existing});
      };
      window.ADNDService?.append(win,c);
    }};
  }
  // Assign existing company mounts by ID. Store each new animal once, even with multiple sheets open.
  function mountEditor({c,RET,who,rows,win,canCreate,newMount,mountDef,MOUNT_BEAST,henchLocked,refresh},mode,target){
    const owner=String(who?.id||c._id),ownerName=who?.name||c.characterName;
    const b=batch(),key=ret(c._id),saved=b.read(key,{members:[],mounts:[]});
    saved.mounts??=[];
    const snapshot=JSON.stringify(RET.mounts||[]);
    const poolKey=GCCCreatures.key(),pool=GCCCreatures.allowed()&&mode!=='new'?b.read(poolKey,[]):[];
    const profile=m=>m.bookId||MOUNT_BEAST[m.type];
    const d=document.createElement('dialog');
    d.dataset.mountEditor=mode;
    d.style.cssText='width:min(360px,82vw);background:#281f16;color:#ebdec5;border:1px solid #ad8851;border-radius:8px;padding:18px;font:16px/1.4 Georgia';
    d.innerHTML='<form style="display:grid;gap:12px"><strong></strong><label><span></span><select required style="display:block;width:100%;padding:8px;background:#392e21;color:inherit"></select></label><label>Name (optional)<input maxlength="60" style="display:block;box-sizing:border-box;width:100%;padding:8px;background:#392e21;color:inherit"></label><small></small><div role="alert" style="color:#ffb298"></div><div><button type="button">Cancel</button> <button type="submit" style="background:#deb658;color:#241706">Save</button></div></form>';
    const q=s=>d.querySelector(s),select=q('select'),create=mode==='new',transfer=mode==='transfer';
    const loose=mode==='loose';
    const title=loose?'Turn loose '+target.name+'?':transfer?'Change owner of '+target.name:(create?'New mount for ':'Assign mount to ')+ownerName;
    q('strong').textContent=title;
    q('span').textContent=transfer?'New owner':create?'Mount type':'Company mount · current owner';
    q('input').parentElement.hidden=!create;
    q('small').textContent=create?'The new mount starts without a rider. Use Ride to mount up.':'Only ownership changes. The rider and all cargo stay with the mount.';
    if(loose){
      select.add(new Option('Confirm','@loose'));select.parentElement.hidden=true;
      q('small').textContent='This permanently removes the animal. Dismount and unload all cargo first.';
      q('[type=submit]').textContent='Turn loose';
    }else if(create){
      for(const type of Object.keys(MOUNT_BEAST))if(mountDef(type))select.add(new Option(mountDef(type).name,type));
    }else if(transfer){
      for(const [id,name] of ownerChoices(c,RET))if(id!==owner)select.add(new Option(name,id));
      if(profile(target.m)&&GCCCreatures.allowed())select.add(new Option('Independent creature · unassign','@independent'));
    }else{
      for(const m of pool)if(!m.placement&&m.type&&MOUNT_BEAST[m.type]===m.bookId)
        select.add(new Option(m.name+' · Independent · '+m.hp+'/'+m.hpMax+' HP','@pool:'+m.id));
      for(const [i,m] of (RET.mounts||[]).entries())if(!rows.some(h=>h.m===m))
        select.add(new Option('#'+(i+1)+' '+m.name+' · '+ADNDRiding.owner(c,RET,m)+' · '+m.hp+'/'+m.hpMax+' HP',m.id));
    }
    if(mode==='assign'&&target){
      select.value=target;
      check(select.selectedIndex>=0,'Choose an unplaced mount or a mount owned by another member of this company.');
      select.disabled=true;
    }
    if(!create&&!loose){
      select.onchange=()=>q('small').textContent=select.value==='@independent'?'Dismount and unload first. The creature will remain in Actors.':
        select.value.startsWith('@pool:')?'This creature will join the company with its current HP and notes.':'Only ownership changes. Rider and cargo stay with the mount.';
      select.onchange();
    }
    if(!select.length){
      select.parentElement.hidden=true;
      q('small').textContent=transfer?'No other eligible owners in this company.':'No other company mounts. A GM can add one with New mount.';
      q('[type=submit]').hidden=true;
    }
    for(const btn of d.querySelectorAll('button'))btn.style.cssText+=';padding:8px 14px;cursor:pointer';
    q('[type=button]').onclick=()=>d.close();
    d.onclose=()=>d.remove();
    d.onsubmit=e=>{
      e.preventDefault();
      let closeActor='',released='';
      try{
        check(!henchLocked(),'Finish combat or travel before editing mounts.');
        if(mode==='assign'&&target)check(GCCCreatures.allowed()&&GCCCreatures.key()===poolKey&&select.value===target,'GM access or target changed.');
        guard();b.verify();
        const to=transfer?select.value:owner;
        const releasing=transfer&&to==='@independent',joining=mode==='assign'&&select.value.startsWith('@pool:');
        if(releasing||joining)check(GCCCreatures.allowed()&&poolKey===GCCCreatures.key(),'GM access or campaign changed.');
        check(releasing||ownerChoices(c,saved).some(([id])=>id===to),'Owner unavailable. Reopen the sheet.');
        const mounts=RET.mounts||[];
        check(JSON.stringify(saved.mounts)===snapshot&&JSON.stringify(mounts)===snapshot,'Mounts changed. Reload to see the latest company.');
        let m;
        if(joining){
          const id=select.value.slice(6);
          m=pool.find(x=>x.id===id);
          check(m&&!m.placement&&m.type&&MOUNT_BEAST[m.type]===m.bookId&&!mounts.some(x=>x.id===id),'Creature unavailable.');
          closeActor=id;
        }else if(create){
          check(canCreate()&&Object.hasOwn(MOUNT_BEAST,select.value),'GM access and a valid mount type are required.');
          m=newMount(select.value);
          check(m&&!mounts.some(x=>x.id===m.id),'Could not create a unique mount.');
          m.name=q('input').value.trim()||m.name;
        }else{
          const id=transfer||loose?target.id:select.value;
          const matches=mounts.filter(x=>String(x.id)===id);
          check(matches.length===1,'Mount unavailable or duplicate ID.');
          m=matches[0];
        }
        // A retry after a failed commit must not retain writes for an earlier selection.
        const write=batch();
        b.verify();
        if(releasing||loose){
          if(releasing)check(profile(m)&&!pool.some(x=>x.id===m.id),'Creature already exists.');
          check(!['',...(saved.members||[]).map(x=>String(x.id))].some(id=>ADNDRiding.read(c._id,id)===m.id),'Dismount first.');
          const pc=b.read(chars,[]).find(x=>idOf(x)===String(c._id));
          const loaded=x=>x?.items?.some(i=>i.away?.hold===m.id)||x?.actorInventories?.actors?.some(a=>a.id===m.id&&a.items?.length);
          check(pc&&!loaded(c)&&!loaded(pc),'Unload all cargo before removing this mount.');
          const {ownerId,...free}=m;free.bookId=profile(m);
          if(releasing)write.put(poolKey,[...pool,free]);
          write.put(key,{...saved,mounts:mounts.filter(x=>x!==m)});write.commit();
          mounts.splice(mounts.indexOf(m),1);released=m.id;
        }else{
          if(joining)write.put(poolKey,pool.filter(x=>x!==m));
          const next={...m,ownerId:to};
          const list=create||joining?[...mounts,next]:mounts.map(x=>x===m?next:x);
          write.put(key,{...saved,mounts:list});write.commit();
          if(create||joining)(RET.mounts??=[]).push(next);else m.ownerId=to;
        }
      }catch(err){q('[role=alert]').textContent=err.message;return}
      if(closeActor||released)GCCCreatureSync.modified();
      if(closeActor)GCCCreatures.close(closeActor);
      if(released)ActorWindows.frames.get(c._id+'/'+released)?.close();
      d.close();refresh();
      window.dispatchEvent(new CustomEvent('gcc-mount-change',{detail:{id:String(c._id),source:win}}));
    };
    document.body.append(d);d.showModal();
  }
  function control(m,company){
    return (m.autoHench??company.autoHench)?'Standing orders':'Player commands';
  }
  function serviceTab({c,who,RET,win,ESC,gm,travel,henchLocked,refresh,orders,weaponFor,since,loyalty,notify}){
    const m=who.m,owner=String(c._id),actor=String(m.id),{ride,L}=travel(who);
    const locked=()=>henchLocked()||m.pendingService||!here(m);
    const disabled=locked()?' disabled':'';
    const select=(key,title,items,value)=>'<label style="display:grid;gap:5px">'+title+
      '<select data-command="'+key+'" style="font:inherit;min-height:38px;background:var(--bg2,#241c14);color:inherit;padding:5px"'+disabled+'>'+
      items.map(([k,name])=>'<option value="'+k+'"'+(k===value?' selected':'')+'>'+ESC(name)+'</option>').join('')+'</select></label>';
    const action=(key,title,block=false)=>'<button class="btn" type="button" data-duty="'+key+'"'+(block?disabled:'')+'>'+title+'</button>';
    const order=orders.find(o=>o[0]===(m.order||''))||orders[0];
    const mode=m.autoHench==null?'default':m.autoHench?'auto':'manual';
    const status=!ADNDRiding.available(m)?'Unavailable':ride?'Riding '+ride.name+' · '+ride.move+'″':'On foot · '+(L.move?L.move+'″':'Overloaded');
    let html='<div class="win-b" data-company="service" style="padding:14px 18px;overflow:auto">'+
      '<div class="cat">In service to '+ESC(c.characterName||owner)+'</div>'+
      '<p>'+ESC([m.hiredAbs!=null?'Since '+since(m):'', 'Half share',m.owedSp?'Owed '+m.owedSp+' sp':'',status].filter(Boolean).join(' · '))+'</p>'+
      '<div style="display:flex;flex-wrap:wrap;gap:6px">'+action('owner','Employer’s henchmen')+action('move','Movement')+
      (gm?action('assign','Reassign',true):'')+(gm||(!m.linked&&!m.campaign)?action('release','Release',true):'')+'</div>'+
      (m.campaign||m.linked?'<p style="color:var(--tx3)">Player access follows the employer. Combat settings only affect turns.</p>':'')+
      '<div class="cat" style="margin-top:18px">Combat</div>'+
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr));gap:12px">'+
      select('mode','Who acts',[['default','Company default · '+control({},RET)],['manual','Player commands'],['auto','Standing orders']],mode)+
      select('order','Standing order',orders,order[0])+'</div>'+
      '<p style="color:var(--tx3)">'+ESC(control(m,RET)==='Player commands'?'You choose each turn. Standing orders apply during automatic play.':order[2])+'</p>'+
      '<p role="status">'+(m.pendingService?'Pending sync':locked()?'Service changes are unavailable during combat or travel.':'')+'</p>';
    if(gm){
      const l=loyalty(m);
      html+='<details><summary style="cursor:pointer;color:var(--gold)">Loyalty · '+ESC(l.word.name)+' ('+l.score+') · GM</summary><p>'+
        l.parts.map(([k,n])=>ESC(k)+' '+(n>0?'+':'')+n).join(' · ')+'</p></details>';
    }
    // Compare only service fields so unrelated edits to other actors survive.
    const signature=x=>JSON.stringify([x.rev,x.kind,x.linked,x.campaign,x.campaignId,x.pendingService,x.autoHench,x.order,x.ch?._id,x.ch?.weapons,x.ch?.wieldIdx]);
    const before=signature(m);
    return {html:html+'</div>',bind(){
      const error=e=>win.querySelector('[data-company=service] [role=status]').textContent=e.message;
      win.querySelectorAll('[data-duty]').forEach(b=>b.onclick=()=>{
        const k=b.dataset.duty;
        if(k==='owner')return window.openTravelActor(owner,'','henchmen');
        if(k==='move'){win.querySelector('[data-cwtab=sheet]').click();win.querySelector('[data-move-box]')?.click();return}
        if(!locked())open({owner,actor,release:k==='release',recruitOnly:!gm});
      });
      win.querySelectorAll('[data-command]').forEach(s=>s.onchange=()=>{
        try{
          guard();
          const stored=JSON.parse(localStorage.getItem(ret(owner)));
          const saved=stored?.members?.find(x=>String(x.id)===actor);
          check(!locked()&&saved&&here(saved)&&signature(saved)===before&&signature(m)===before,'Company changed or locked. Reopen the sheet.');
          const value=s.value,setting=s.dataset.command==='mode';
          const idx=setting?null:weaponFor(m,value);
          function apply(x){
            if(setting){
              if(value==='default')delete x.autoHench;
              else x.autoHench=value==='auto';
            }else{
              x.order=value||null;
              if(idx!=null)x.ch.wieldIdx=idx;
            }
          }
          apply(saved);
          localStorage.setItem(ret(owner),JSON.stringify(stored));
          apply(m);
        }catch(e){s.value=s.dataset.command==='mode'?mode:order[0];error(e);return}
        notify();
        window.dispatchEvent(new CustomEvent('gcc-hench-change',{detail:{id:owner,source:win}}));
        refresh();
      });
    }};
  }
function companyTab(ctx){
  const {c,who,tab,RET,win,ESC,holderList,holderById,loadInfo,holdW,lbText,mountBeast,
    rideLock,setTravelRide,aHp,aMax,aStat,clsLine,maxHench,canCreate,henchLocked}=ctx;
  const mounts=tab==='mounts',member=who?.id||'',actor=member||String(c._id);
  const people=holderList().filter(h=>here(h.m)&&!h.mount&&h.m.kind==='henchman'&&h.m.ch);
  const owned=mounts?ownedMounts(RET,c._id,actor):[];
  // Imported henchmen can have a sheet ID distinct from their company slot.
  const sheetId=who?.m.ch?._id;
  if(sheetId&&String(sheetId)!==actor&&String(sheetId)!==String(c._id))
    owned.push(...ownedMounts(RET,c._id,sheetId));
  const rows=mounts?owned.map(m=>holderById(m.id)).filter(Boolean):people;
  const gm=canCreate();
  const buttons=[],button=(name,fn,disabled=false)=>{
    const i=buttons.push(fn)-1;
    return '<button type="button" class="btn" style="padding:6px 10px;min-height:34px" data-company-action="'+i+'"'+(disabled?' disabled':'')+'>'+ESC(name)+'</button>';
  };
  const loads=new Map();
  function travel(h){
    const id=h?.id||'';
    if(!loads.has(id)){
      const L=h?loadInfo(holdW(id),h.m.ch):loadInfo();
      const choices=ADNDRiding.mounts(h?c:{...c,_load:L.w},RET,id,L.w);
      loads.set(id,{L,choices,ride:choices.find(r=>r.id===ADNDRiding.read(c._id,id)&&!r.taken)});
    }
    return loads.get(id);
  }
  if(tab==="service")return serviceTab({...ctx,gm,travel});
  if(!mounts)return henchTab({RET,orders:ctx.orders,canTrain:ctx.canTrain,c,people,gm,travel,win,ESC,aHp,aMax,aStat,clsLine,limit:maxHench(),hires:holderList().filter(h=>here(h.m)&&!h.mount&&h.m.kind!=='henchman')});
  const stat=(label,value)=>'<div style="min-width:62px"><small style="color:var(--tx3);display:block">'+label+'</small><b>'+ESC(value)+'</b></div>';
  const edit=(mode,h)=>()=>{
    try{mountEditor({...ctx,rows},mode,h)}
    catch(error){alert('Cannot open mount editor. '+error.message)}
  };
  const locked=henchLocked();
  let html='<div class="win-b" data-company="mounts" style="padding:12px 16px;overflow:auto"><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><div class="cat" style="flex:1;margin:0">Mounts · '+rows.length+'</div>'+
    button('Assign mount',edit('assign'),locked)+(gm?button('New mount',edit('new'),locked):'')+'</div>';
  if(locked)html+='<small>Finish combat or travel to change ownership.</small>';
  if(!rows.length)html+='<p class="cw-empty">No mounts owned by '+ESC(who?.name||c.characterName)+'.</p>';
  for(const h of rows){
    const m=h.m,showSheet=t=>()=>window.openTravelActor(c._id,h.id,t);
    let info='',actions='',sub='';
    {
      const rider=[null,...people].find(p=>ADNDRiding.read(c._id,p?.id||'')===h.id);
      const riding=rider!==undefined,ownRide=riding&&(rider?.id||'')===member;
      const current=riding?travel(rider).ride:null;
      const option=travel(who).choices.find(x=>x.id===h.id);
      const unavailable=!ADNDRiding.available(m);
      const load=current?Math.round(current.total*10)/10:lbText(holdW(h.id),'0');
      const fly=mountBeast(m.type)?.fly;
      const speed=current?current.move:(mountBeast(m.type)?.move||0)/10;
      sub=(h.name===h.role?'':h.role+' · ')+(unavailable?'Unavailable':riding?'Ridden by '+(rider?.name||c.characterName):'No rider');
      info=stat('HP',m.hp+' / '+m.hpMax)+stat(current?'Travel':'Base move',unavailable?'—':speed?speed+'″':current?'Overloaded':'—')+
        (fly?stat('Flight',fly/10+'″'):'')+stat(current?'Total load':'Cargo',load+' / '+lbText(h.cap,'0')+' lb');
      if(!riding||ownRide){
        const locked=rideLock(c,who);
        actions+=button(ownRide?'Dismount':'Ride',()=>setTravelRide(c,who,ownRide?'':h.id,tab),!!locked||(!ownRide&&(unavailable||!option?.move||!!option.taken)));
        if(locked)sub+=' · '+locked;
        else if(!riding&&!unavailable&&option&&!option.move)sub+=' · Too heavy with rider';
      }
    }
    if(!m.bookId)actions+=button('Turn loose',edit('loose',h),locked);
    if(((m.bookId||ctx.MOUNT_BEAST[m.type])&&GCCCreatures.allowed())||ownerChoices(c,RET).some(([id])=>id!==actor))actions+=button('Change owner',edit('transfer',h),locked);
    html+='<div data-company-row style="display:flex;align-items:center;flex-wrap:wrap;gap:8px 16px;padding:12px 0;border-bottom:1px solid var(--brd2)">'+
      '<div style="flex:1 1 155px;min-width:0;overflow-wrap:anywhere"><b style="font-size:17px">'+ESC(h.name)+'</b><div style="font-size:14px;color:var(--tx3)">'+ESC(sub)+'</div></div>'+
      info+'<div style="display:flex;gap:5px;flex-wrap:wrap">'+button('Sheet',showSheet('sheet'))+button('Gear',showSheet('inv'))+actions+'</div></div>';
  }
  return {html:html+'</div>',bind:()=>{
    win.querySelectorAll('[data-company-action]').forEach(b=>b.onclick=buttons[b.dataset.companyAction]);
    win.querySelector('[data-company=mounts]').assignActor=a=>{
      guard();
      check(GCCCreatures.allowed()&&!henchLocked(),'GM access outside combat and travel is required.');
      check(a.source==='independent'||a.source==='mount','Drop a mount or an independent riding creature here.');
      check(!a.pc||a.pc===String(c._id),'Unassign this mount from its current company first.');
      check(!owned.some(m=>String(m.id)===a.member),'This actor already owns that mount.');
      if(a.source==='independent'){
        const animal=GCCSidebar.actorIndex()?.get(a.id)?.record;
        check(animal?.hp>0&&!animal.placement,'Choose a living creature that is not placed on a scene.');
      }
      mountEditor({...ctx,rows},'assign',a.source==='independent'?'@pool:'+a.member:a.member);
    };
  }};
}
  return {open,companyTab,henchTab,ownedMounts,ownerField,validateOwner};
})();
