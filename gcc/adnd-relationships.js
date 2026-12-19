// A service link is campaign-specific. The actor and its personal inventory survive release.
window.ADNDRelationships=(()=>{
  const campaigns='gcc-campaigns', chars='gcc-add1e-chars', ret=id=>'gcc-retinue-'+id;
  const idOf=c=>String(c?._id||''), label=c=>c.name||c.characterName||idOf(c);
  const eligible=c=>idOf(c)&&!c.henchman&&!c.isTeam&&(!c.role||c.role==='pc');
  const ownedMounts=(company,owner,actor)=>(company.mounts||[]).filter(m=>String(m.ownerId||owner)===String(actor));
  function ownerChoices(pc,company){
    return [[idOf(pc),pc.characterName||'PC'],...(company.members||[])
      .filter(h=>h.kind==='henchman'&&h.ch&&h.id&&!h.dead&&!h.away&&!h.leftBehind)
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
    check(!['active','moving','running'].includes(window.GHMapHost?.journey?.()?.status),'Pause travel before changing service.');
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
    if(entry.local||entry.role==='npc')ch.actorType='npc';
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
  function open({cp=(typeof ADNDWhere==='undefined'?'':ADNDWhere.camp()),owner='',actor='',assign=false,release=false,recruitOnly=false,done}={}){
    try{
      guard();
      const ctx=context(String(cp||''),String(owner));
      ctx.recruitOnly=recruitOnly;
      const d=document.createElement('dialog');
      d.style.cssText='background:#281f16;color:#ebdec5;border:1px solid #ad8851;border-radius:8px;width:min(360px,85vw);padding:18px;font:16px/1.4 Georgia';
      d.innerHTML='<strong>Henchman service</strong><p>Actor<select aria-label="Actor"></select></p><p>Serves<select aria-label="Serves"></select></p><div></div><p role="alert" style="color:#ffb298"></p><button>Cancel</button> <button style="background:#deb658;color:#241706">Apply</button>';
      const [who,master]=d.querySelectorAll('select'),[cancel,apply]=d.querySelectorAll('button');
      for(const s of [who,master])s.style.cssText='display:block;width:100%;padding:7px;color:#fff;background:#392e21';
      for(const s of [cancel,apply])s.style.cssText+=';padding:7px 14px;cursor:pointer';
      const candidates=ctx.entries.filter(c=>{
        if(actor)return idOf(c)===String(actor);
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
        if(release)master.value='';else if(owner&&!actor)master.value=owner;else if(old)master.value=old;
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
        try{await change(ctx,who.value,master.value);d.close();if(done)done();else {
          if(typeof GCCSync!=='undefined')await GCCSync.flushPendingSaves?.();
          location.reload();
        }}
        catch(e){d.querySelector('[role=alert]').textContent=e.message;cancel.disabled=false;d.oncancel=null}
      };
      document.body.append(d);d.showModal();
    }catch(e){alert(e.message)}
  }
  // Shared by the scene character window and the detached/map sheet runtime.
  function henchTab({c,people,gm,travel,win,ESC,aHp,aMax,aStat,clsLine,limit}){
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
        '<div style="margin:4px 0 8px;color:var(--tx3)">'+ESC([clsLine(ch),status,m.pendingService?'Pending sync':''].filter(Boolean).join(' · '))+'</div>'+
        '<div style="display:flex;gap:6px;flex-wrap:wrap">'+button('Sheet',sheet('sheet'))+button('Gear',sheet('inv'))+
        (gm?button('Reassign',()=>service(false),!!lock):'')+
        (gm||(!m.linked&&!m.campaign)?button('Release',()=>service(true),!!lock):'')+'</div></article>';
    }
    return {html:html+'</div>',bind:()=>win.querySelectorAll('[data-company-action]').forEach(b=>b.onclick=actions[b.dataset.companyAction])};
  }
  return {open,henchTab,ownedMounts,ownerField,validateOwner};
})();
