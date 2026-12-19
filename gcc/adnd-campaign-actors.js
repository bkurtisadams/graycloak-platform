// Campaign identity, player control and service are separate facts keyed by actor ID.
const CampaignActors = (() => {
  const id = r => String(r?._id || r?._ref?._id || '');
  const serving = r => !!(r?.henchman || r?.henchmanOf || r?.pendingService);
  function role(r,sheet) {
    if (serving(r)) return 'npc';
    if (r?.role==='npc'||r?.role==='pc') return r.role;
    if(sheet?.actorType)return sheet.actorType==='npc'?'npc':'pc';
    return sheet?.charType==='npc'||(sheet?.characterType&&sheet.characterType!=='player')?'npc':'pc';
  }
  function eligible(r,sheet) {
    return !!id(r) && !r.isTeam && role(r,sheet)==='pc';
  }
  function inspect({camp,players=[],docs=[],companies=[],sheets=[],gm=''}) {
    const nodes=new Map(), issues=[], fixes=[];
    function node(k) {
      const key=String(k||'');
      if (!nodes.has(key)) nodes.set(key,{key,refs:[],players:[],docs:[],links:[],sources:[]});
      return nodes.get(key);
    }
    for(const r of camp.characters||[])node(id(r)).refs.push(r);
    for(const p of players)if(p.charId)node(p.charId).players.push(p);
    for(const d of docs)node(d.id).docs.push(d);
    for(const {owner,members} of companies)for(const m of members||[]){
      if(m.kind!=='henchman'||String(m.campaignId)!==String(camp.id))continue;
      node(m.id).links.push({owner,m});
    }
    for(const n of nodes.values()){
      const r=n.refs[0], p=n.players[0], d=n.docs[0];
      n.sheet=sheets.find(s=>id(s)===n.key);
      n.name=r?.name||n.sheet?.characterName||d?.name||n.links[0]?.m.name||p?.charSnapshot?.characterName||p?.charSnapshot?.name||n.key||'Missing ID';
      n.role=role(r,n.sheet||p?.charSnapshot);
      if(r?.henchmanOf)n.sources.push(['Roster',String(r.henchmanOf)]);
      if(d?.of)n.sources.push(['Published',String(d.of)]);
      for(const l of n.links)n.sources.push(['Company',String(l.owner)]);
      n.service=serving(r)||!!d||!!n.links.length;
    }
    const label=k=>nodes.get(k)?.name||k;
    for(const n of nodes.values()){
      const {key,name,refs,links,sources}=n, r=refs[0], p=n.players[0], d=n.docs[0];
      const issue=text=>issues.push({key,name,text});
      const fix=(text,fields)=>fixes.push({key,name,text,fields});
      if(!key||refs.length>1||n.players.length>1||links.length>1||n.docs.length>1){
        issue(n.players.length>1?'Multiple players assigned. Resolve on Players.':'Missing ID or duplicate records. Review manually.');continue;
      }
      if(sheets.filter(s=>id(s)===key).length>1){issue('Multiple saved sheets share this ID. Review manually.');continue}
      if(p&&p.charSnapshot?._id&&String(p.charSnapshot._id)!==key){issue('Player snapshot has a different ID. Check the assignment.');continue}
      if(n.service){
        if(p){issue('Directly assigned to '+(p.displayName||p.uid)+' and also in service. Resolve on Players first.');continue}
        if((d?.sheet?._id&&id(d.sheet)!==key)||links.some(l=>id(l.m.ch)&&id(l.m.ch)!==key)){
          issue('Linked sheet has a different ID. Check both sheets.');continue;
        }
        if(d&&!d.of){issue('Published service has no employer ID. Review manually.');continue}
        const owners=new Set(sources.map(s=>s[1]));
        if(owners.size!==1){issue(owners.size?'Conflicting employers. '+sources.map(([src,k])=>src+' → '+label(k)).join(' · '):'No employer recorded. Verify service manually.');continue}
        const owner=[...owners][0], employer=nodes.get(owner);
        if(owner===key||!employer||employer.service||employer.refs.length!==1||
           !eligible(employer.refs[0],employer.sheet)||employer.players.length>1){
          issue('Employer '+label(owner)+' must be an independent roster PC. Resolve that actor first.');continue;
        }
        if(!r&&n.sheet?.ownerUid&&n.sheet.ownerUid!==gm){issue('A player-owned sheet is missing its campaign reference. Verify ownership first.');continue}
        if(!r&&!d&&!links[0]?.m.linked){issue('Company-only recruit. Verify identity before adding to the roster.');continue}
        if(!r&&(camp.deletedCharacters||[]).some(t=>id(t)===key)){issue('Previously removed actor still in service. Confirm membership manually.');continue}
        if(!r||!r.henchman||String(r.henchmanOf)!==owner||r.role!=='npc'||r.reserve||r.isTeam){
          fix((r?'Set':'Add')+' NPC henchman of '+label(owner)+' · '+sources.map(x=>x[0]).join(' + '),
            {role:'npc',henchman:true,henchmanOf:owner});
        }
        if(!d)issue(r?.pendingService?'Publication pending.':'No published service record found. Verify before publishing.');
        else {
          const controller=employer.players[0]?.uid||gm;
          if(controller&&controller!==d.uid)issue('Published controller differs from '+label(owner)+'’s controller. Review player access.');
        }
        continue;
      }
      if(!p)continue;
      if(n.role==='npc'){issue('NPC directly assigned to '+(p.displayName||p.uid)+'. Unassign or promote explicitly.');continue}
      if(n.sheet?.ownerUid&&n.sheet.ownerUid!==p.uid&&!p.gmAssigned){issue('Sheet owner and assigned player differ. Check Players.');continue}
      if(!r){
        if((camp.deletedCharacters||[]).some(t=>id(t)===key)){issue('Removed actor still assigned to a player. Verify on Players.');continue}
        if(!n.sheet&&!p.charSnapshot){issue('Player assignment has no available sheet. Check Players.');continue}
        fix('Add PC assigned to '+(p.displayName||p.uid),{role:'pc',reserve:!!camp.playerReserve?.[p.uid]});
      } else if(r.role!=='pc')fix('Mark assigned actor as PC',{role:'pc'});
    }
    return {issues,fixes};
  }
  function apply(rows,fixes){
    const next=rows.map(r=>({...r}));
    for(const {key,name,fields} of fixes){
      let r=next.find(x=>id(x)===key);
      if(!r){r={_id:key,name,storageKey:'gcc-add1e-chars'};next.push(r)}
      Object.assign(r,fields,{_id:key});
      delete r.isTeam;
      if(fields.role==='npc')delete r.reserve;
    }
    return next;
  }
  async function read(cp){
    if(_isPlayerMode)throw Error('GM access required.');
    const gm=GCCAuth.getUser()?.uid;
    if(!gm||!await ADNDParty.ready()||!await ADNDParty.isCampaignGM(cp))
      throw Error('Sign in as campaign GM to verify player and service records.');
    const [players,docs]=await Promise.all([GCCInvite.getPlayers(cp,true),ADNDHenchmen.all(cp)]);
    await Promise.all(players.filter(p=>p.charId&&!p.charSnapshot).map(async p=>{
      const ch=await GCCInvite.getPlayerCharacterWithFallback(cp,p.uid,p.listKey,p.charId);
      if(ch)p.charSnapshot=ch;
    }));
    const camp=GCC.getCampaign(cp);
    if(!camp||camp.system!=='add1e'||gm!==GCCAuth.getUser()?.uid||_isPlayerMode)throw Error('Campaign or account changed.');
    const sheets=JSON.parse(localStorage.getItem('gcc-add1e-chars')||'[]');
    const owners=new Set([...(camp.characters||[]).map(id),...players.map(p=>p.charId),...docs.map(d=>d.of),...sheets.map(id)]);
    const companies=[...owners].filter(Boolean).map(owner=>({owner,members:JSON.parse(localStorage.getItem('gcc-retinue-'+owner)||'{}').members||[]}));
    const report=inspect({camp,players,docs,companies,sheets,gm});
    const stamp=JSON.stringify([gm,camp.characters,camp.deletedCharacters,camp.playerReserve,
      players.map(p=>[p.uid,p.charId,p.displayName]),docs.map(d=>[d.id,d.of,d.uid,d.rev,d.updatedAt]),report]);
    return {report,stamp,camp};
  }
  async function open(cp,refresh){
    if(_isPlayerMode)return;
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(620px,92vw);max-height:85vh;background:var(--bg-card);color:var(--tx);padding:20px;border:1px solid var(--brd);border-radius:9px;overflow:auto';
    dialog.innerHTML='<strong>Actor relationships</strong><p role="status"></p><div data-findings></div><footer style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px"><button class="btn-add">Close</button><button class="btn-add">Rescan</button><button class="btn-add" disabled>Apply selected</button></footer>';
    document.body.append(dialog);
    const [close,scan,commit]=dialog.querySelectorAll('button');
    const status=dialog.querySelector('p'),body=dialog.querySelector('[data-findings]');
    close.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();
    let snapshot;
    function line(parent,tag,text){const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
    scan.onclick=async()=>{
      body.replaceChildren();scan.disabled=commit.disabled=true;status.textContent='Checking roster, players, companies and published service…';
      try{
        snapshot=await read(cp);
        const {issues,fixes}=snapshot.report;
        status.textContent=fixes.length+' proposed repairs · '+issues.length+' notices. Only selected campaign references will change. Sheets and player access stay unchanged.';
        if(fixes.length)line(body,'h4','Roster repairs');
        fixes.forEach((f,i)=>{
          const label=line(body,'label','');label.style.cssText='display:block;padding:8px 0;cursor:pointer';
          const input=document.createElement('input');input.type='checkbox';input.value=i;
          label.append(input,' '+f.name+' · '+f.text);line(label,'small',' ('+f.key+')');
        });
        if(issues.length)line(body,'h4','Review manually');
        for(const x of issues)line(body,'p',x.name+' ('+x.key+') · '+x.text);
      }catch(e){status.textContent='Scan unavailable. '+e.message}
      finally{scan.disabled=false}
    };
    body.onchange=()=>{commit.disabled=!body.querySelector(':checked')};
    commit.onclick=async()=>{
      const selected=[...body.querySelectorAll(':checked')].map(x=>snapshot.report.fixes[+x.value]);
      if(!selected.length)return;
      scan.disabled=commit.disabled=true;
      body.querySelectorAll('input').forEach(x=>x.disabled=true);
      try{
        const current=await read(cp);
        if(!dialog.open)return;
        if(current.stamp!==snapshot.stamp)throw Error('Records changed. Rescan before applying.');
        const characters=apply(current.camp.characters||[],selected);
        GCC.updateCampaign(cp,{characters,players:characters.length});
        const saved=GCC.getCampaign(cp);
        if(JSON.stringify(saved?.characters)!==JSON.stringify(characters))throw Error('Could not verify the local save. Check storage and rescan.');
        body.replaceChildren();status.textContent='Saved '+selected.length+' roster repairs. Rescan to review remaining issues.';
        refresh();
      }catch(e){status.textContent=e.message}
      finally{scan.disabled=false}
    };
    scan.click();
  }
  return {role,eligible,serving,inspect,apply,open};
})();
if(typeof module!=='undefined')module.exports=CampaignActors;
