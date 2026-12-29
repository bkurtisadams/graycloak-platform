// RD8.1. Each commission belongs to one party's dealings with one tribe.
// Only the referee determines completion and optional mission XP (OSRIC GG 2.1.4).
window.DungeonMissions=(()=>{
  'use strict';
  const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const button=(action,label)=>'<button class="buy" data-job="'+action+'">'+label+'</button>';
  const field=(key,label,numeric=false)=>'<label style="display:block">'+label+
    ' <input class="gm-in" style="width:'+(numeric?'90px':'100%')+'" data-field="'+key+'" '+
    (numeric?'type="number" min="0" step="1" value="0"':'maxlength="300"')+'></label>';
  function archive(r,uid){
    const rows=(r?.factions?.diplomacyArchive||[]).flatMap(a=>a.ledger.players||[])
      .filter(p=>p.mission&&(uid===undefined||p.uid===uid)).map(p=>{
        const m=p.mission;
        return '<p>'+esc([uid===undefined?p.uid:'',m.giver,m.type,m.target,m.ready?'Ready':'',
          m.seen?.length?'Visited '+m.seen.join(', '):'',m.claim?'Check payment for '+m.claim.pc+' before reissuing':''].filter(Boolean).join(' · '))+'</p>';
      });
    return rows.length?'<details><summary>Legacy missions paused · read only</summary>'+rows.join('')+'</details>':'';
  }
  function summary(e,m){
    return '<p><b>'+esc(e.key)+'</b> · '+esc(m.status)+'<br>'+esc(m.task)+'<br>Terms · '+esc(m.terms||'—')+
      ' · '+esc(m.gp)+' gp'+(m.xp?' · '+esc(m.xp)+' party XP':'')+'</p>'+
      (m.notes||[]).map(n=>'<div>'+esc(n)+'</div>').join('');
  }
  function journal(){
    if(typeof SC==='undefined'||SC!=='dungeon')return '';
    const s=CampaignDungeons.active,r=s?.renewal[LV];
    if(!r?.factions)return '';
    const p=r.factions.council&&DungeonCouncil.record(r);
    return (p?.contacts||[]).flatMap(e=>(e.jobs||[]).map(m=>summary(e,m))).join('')+archive(r,s.uid);
  }
  function controls(e,here,gm,player){
    return (e.jobs||[]).map((m,i)=>{
      let html=summary(e,m);
      if(player&&here){
        if(m.status==='offered')html+=button('accept','Accept')+button('decline','Decline');
        if(m.status==='accepted')html+=field('report','Report to the tribe')+button('report','Submit for review');
        if(m.status==='approved')html+='<p>Gold goes to the leader. XP uses the company split.</p>'+button('collect',m.claim?'Resume collection':'Collect reward');
      }else if(player&&['offered','accepted','approved'].includes(m.status))html+='<small>Parley with this tribe to continue.</small>';
      if(gm&&!m.claim&&['offered','accepted','reported','approved'].includes(m.status)){
        html+='<details><summary>GM review</summary>'+field('note','Ruling or other rewards delivered');
        if(['accepted','reported'].includes(m.status)){
          html+=field('xp','Optional party XP',true)+button('approve','Approve');
          if(m.status==='reported')html+=button('return','Request more work');
        }
        html+=button('close','Close without payment')+'</details>';
      }
      return '<section data-index="'+i+'" style="overflow-wrap:anywhere">'+html+'</section>';
    }).join('');
  }
  const offer=()=>'<details data-index="-1"><summary>Offer a mission</summary>'+field('task','Objective and evidence required')+
    field('terms','Conditions and other rewards (GM delivers manually)')+field('gp','Promised gold',true)+button('issue','Make offer')+'</details>';
  const gm=e=>'<div class="cat">Faction missions</div>'+controls(e,false,true,false)+offer();
  function board(p,e){
    const list=(p?.contacts||[]).map(t=>controls(t,t===e,isGM()&&t===e,true)).join('');
    return list||e&&isGM()?'<div class="cat">Faction missions</div>'+list+(e&&isGM()?offer():''):'';
  }
  function amount(n){
    if(!Number.isSafeInteger(n)||n<0)throw Error('Enter a nonnegative whole number.');
    return n;
  }
  async function save(){
    CampaignDungeons.savePolitics();
    await CampaignDungeons.flush(true);
  }
  async function collect(m,valid){
    const pc=CUR,key='rd81:'+m.id,received=()=>pc.dungeonReceipts?.[key]===true;
    const device='gcc-rd81-client';
    if(!localStorage.getItem(device))localStorage.setItem(device,crypto.randomUUID());
    const client=localStorage.getItem(device);
    if(!client)throw Error('Local storage unavailable.');
    m.claim??={pc:pc._id,client};
    if(m.claim.pc!==pc._id||(!received()&&m.claim.client!==client))throw Error('Resume with the original leader and browser.');
    // Reserve in the shared ledger before committing any local balances.
    await save();
    if(!valid()||m.status!=='approved')throw Error('Reopen parley to resume.');
    if(!received()&&!SceneEconomy.run(()=>{
      const coins=purse(pc);
      coins.gp=amount(coins.gp+amount(m.gp));
      setPurse(pc,coins);
      (pc.dungeonReceipts??={})[key]=true;
      if(amount(m.xp))shareXP(m.xp);
      saveChar(pc);
      return true;
    }))throw Error('Payment pending. Retry with this leader and browser.');
    m.status='paid';
  }
  let busy=false;
  function bind(root,r,p,e,current,refresh){
    if(!e)return;
    const s=CampaignDungeons.active,pc=CUR,level=LV;
    for(const b of root.querySelectorAll('[data-job]')){
      const box=b.closest('[data-index]'),i=Number(box.dataset.index),m=e.jobs?.[i],action=b.dataset.job;
      const valid=()=>b.isConnected&&!CB&&SC==='dungeon'&&LV===level&&CUR===pc&&CampaignDungeons.active===s&&
        s?.pc===pc&&s.renewal[level]===r&&current()&&(!p||DungeonCouncil.record(r)===p&&p.contacts.includes(e))&&
        (i===-1||e.jobs?.[i]===m);
      const input=k=>box.querySelector('[data-field="'+k+'"]');
      const value=k=>input(k).value.trim().slice(0,300);
      const number=k=>amount(input(k).valueAsNumber);
      // A failed final flush leaves a staged change. Retry only the save,
      // never issue another offer or repeat a local award.
      let staged=false;
      const persist=async()=>{
        staged=true;
        await save();
        if(valid())refresh();
      };
      b.onclick=async()=>{
        if(busy||!valid())return;
        busy=true;
        b.disabled=true;
        try{
          const player=['accept','decline','report','collect'].includes(action);
          if(!player)await DungeonCouncil.authorize(r);
          if(!valid()||player&&!p)return;
          if(staged){await persist();return;}
          if(action==='issue'){
            const task=value('task');
            if(!task)throw Error('Enter an objective.');
            (e.jobs??=[]).push({id:crypto.randomUUID(),task,terms:value('terms'),gp:number('gp'),status:'offered',notes:[]});
          }else if(action==='collect'&&m.status==='approved')await collect(m,valid);
          else if(action==='report'&&m.status==='accepted'){
            const report=value('report');
            if(!report)throw Error('Describe the outcome.');
            m.notes.push('Party · '+report);
            m.status='reported';
          }else if(m.status==='offered'&&['accept','decline'].includes(action))m.status=action==='accept'?'accepted':'declined';
          else if(!player&&!m.claim){
            const note=value('note');
            if(action==='approve'&&['reported','accepted'].includes(m.status)){
              m.xp=number('xp');
              m.status=m.gp||m.xp?'approved':'completed';
            }else if(action==='return'&&m.status==='reported')m.status='accepted';
            else if(action==='close'&&['approved','offered','accepted','reported'].includes(m.status))m.status='closed';
            else return;
            if(note)m.notes.push('GM · '+note);
          }else return;
          await persist();
        }catch(err){
          if(staged)b.textContent='Retry save';
          let msg=box.querySelector('[role=status]');
          if(!msg){msg=document.createElement('div');msg.role='status';box.append(msg);}
          msg.textContent=err.message;
        }finally{busy=false;b.disabled=false;}
      };
    }
  }
  return {journal,archive,gm,board,bind};
})();
