// RD8. A contract follows the signed-in player on a named floor. Its
// objective uses real movement, conversations or newly resolved combat.
window.DungeonMissions=(()=>{
  'use strict';
  const jobs={
    survey:{title:'Beyond the watch',gp:4,xp:20,rep:1},
    envoy:{title:'Under a white flag',gp:8,xp:40,rep:2},
    raid:{title:'Break the raiders',gp:10,xp:60,rep:1},
    chief:{title:'Cut off the head',gp:15,xp:100,rep:2}
  };
  const F=DungeonFactions;
  let paying=false;
  function context(){
    if(typeof SC==='undefined'||SC!=='dungeon')return;
    const s=CampaignDungeons.active,r=s?.renewal[LV];
    if(!r?.factions||s.pc!==CUR)return;
    const p=F.registry(r).players.find(x=>x.uid===s.uid);
    if(!p)return;
    return {s,r,p,standing:F.player(),floor:LV,depth:Number(LV.slice(1)),pc:CUR};
  }
  const pay=(m,depth)=>{
    const j=jobs[m.type];
    return {gp:j.gp*depth,xp:j.xp*depth,rep:j.rep};
  };
  function reward(m,depth){
    const b=pay(m,depth);
    return b.gp+' gp · '+b.xp+' XP · +'+b.rep+' standing';
  }
  function task(m){
    if(m.type==='survey')return 'Enter two distinct rooms beyond this post. Landings and stairs are excluded. '+m.seen.length+'/2 surveyed.';
    if(m.type==='envoy')return 'Parley with '+m.target+' and deliver the sealed letter to establish a three-week truce.';
    if(m.type==='chief')return 'Overcome the current leader of '+m.target+' in a victorious encounter.';
    return 'Overcome a member of '+m.target+' in a victorious encounter.';
  }
  function roomAt(depth){
    return ADNDDungeon.levels[depth]?.rooms.find(({poly})=>ADNDDungeon.pip(tok.x,tok.y,poly))?.p;
  }
  function residents(){
    const out=new Map();
    for(const f of FOES){
      if(!active(f)||f.hp<=0)continue;
      const g=grp(f.gid),k=F.banner(g);
      if(k)out.set(k,!!out.get(k)||g.faction.chief===f.i);
    }
    return out;
  }
  function offers(c,k){
    if(!k||c.p.mission||c.standing.rep(k)<1||c.p.nextWork?.[k]>c.r.serial)return [];
    const choices=[],start=roomAt(c.depth)?.id;
    const rooms=ADNDDungeon.levels[c.depth].rooms;
    if(rooms.filter(({p})=>p.id!==start&&!p.stock.start&&!p.stock.stairs).length>=2)
      choices.push({type:'survey',origin:start??null,seen:[]});
    const others=[...residents()].filter(([b])=>b!==k&&!F.treaty(c.r,k,b));
    const courier=others.find(([b])=>c.standing.rep(b)>=0);
    if(courier)choices.push({type:'envoy',target:courier[0]});
    const border=others.filter(([b])=>!c.standing.safe(b)&&F.rivals(k,b));
    if(border.length)choices.push({type:'raid',target:border[0][0]});
    const chief=border.find(([,leader])=>leader);
    if(chief&&c.standing.rep(k)>=3)choices.push({type:'chief',target:chief[0]});
    return choices;
  }
  function speak(text){
    logl(ESC(text));toast(text);
  }
  function persist(text){
    CampaignDungeons.savePolitics();
    if(text)speak(text);
  }
  function finish(c,result){
    const {p,r}=c,m=p.mission;
    const history=p.workLog??=[];
    history.unshift({week:r.serial,type:m.type,giver:m.giver,result});
    history.length=Math.min(6,history.length);
    if(result==='Paid'){
      (p.nextWork??={})[m.giver]=r.serial+2;
      c.standing.missionReward(m.giver,pay(m,c.depth).rep);
    }
    delete p.mission;
    persist(jobs[m.type].title+' · '+result+(result==='Paid'?' · '+reward(m,c.depth):''));
  }
  function check(c){
    const m=c?.p.mission;
    if(!m||m.claim)return m;
    let reason;
    if(c.standing.rep(m.giver)<0)reason='Sponsor turned hostile';
    else if(!m.ready){
      const present=residents();
      if(c.r.serial>=m.deadline)reason='Expired';
      else if(!present.has(m.giver))reason='Sponsor lost its last holding';
      else if(m.target&&!present.has(m.target))reason='Target gone';
      else if(m.target&&F.treaty(c.r,m.giver,m.target))reason='Treaty changed';
      else if(m.type==='envoy'&&c.standing.rep(m.target)<0)reason='Envoy refused';
      else if(m.type==='chief'&&!present.get(m.target))reason='Leader gone';
    }
    if(reason){finish(c,reason);return;}
    return m;
  }
  function ready(m){
    m.ready=true;
    persist(jobs[m.type].title+' complete. Return to '+m.giver+' for payment.');
  }
  function step(){
    const c=context(),m=c?.p.mission;
    if(!m||m.ready||m.type!=='survey')return;
    const room=roomAt(c.depth);
    if(!room||room.stock.start||room.stock.stairs||room.id===m.origin||m.seen.includes(room.id))return;
    if(!check(c))return;
    m.seen.push(room.id);
    if(m.seen.length===2)ready(m);else persist('Survey · 1 of 2 rooms recorded.');
  }
  function victory(foes){
    const c=context(),m=c?.p.mission;
    if(!m||m.ready)return;
    // Check the freshly overcome members before testing for an extinct target.
    if((m.type==='raid'||m.type==='chief')&&c.r.serial<m.deadline&&c.standing.rep(m.giver)>=0&&
       !F.treaty(c.r,m.giver,m.target)&&foes.some(f=>{
         const g=grp(f.gid);
         return F.banner(g)===m.target&&(m.type==='raid'||g.faction.chief===f.i);
       }))ready(m);
    else check(c);
  }

  // Persist a reservation under the existing expedition lease before touching
  // the local economy. The lead's receipt commits alongside the party payment.
  // A failed final floor save can then be retried without paying twice.
  function device(){
    const key='gcc-rd8-client';
    if(!localStorage.getItem(key))localStorage.setItem(key,crypto.randomUUID());
    return localStorage.getItem(key);
  }
  async function collect(c,m){
    if(paying||!m.ready||c.p.mission!==m||CB)return;
    paying=true;
    try{
      const scope=JSON.stringify([c.s.camp,c.s.ref.id,c.floor,c.s.uid]);
      const received=()=>c.pc.dungeonReceipts?.[scope]===m.id;
      if(!m.claim)m.claim={pc:c.pc._id,client:device()};
      if(m.claim.pc!==c.pc._id||(!received()&&m.claim.client!==device()))
        throw Error('Resume payment with the original leader and browser.');
      persist();
      await CampaignDungeons.flush(true);
      if(CB||CampaignDungeons.active!==c.s||CUR!==c.pc||LV!==c.floor||c.p.mission!==m)return;
      if(!received()){
        const b=pay(m,c.depth);
        const ok=SceneEconomy.run(()=>{
          const coins=purse(CUR);coins.gp+=b.gp;setPurse(CUR,coins);
          (CUR.dungeonReceipts??={})[scope]=m.id;
          saveChar(CUR);
          if(personalMembers.length)shareXP(b.xp);else awardXP(b.xp);
          return true;
        });
        if(!ok)throw Error('Payment pending. Retry in Factions with this leader.');
      }
      finish(c,'Paid');
      hud();draw();
      await CampaignDungeons.flush();
    }catch(e){
      toast('Mission save · '+e.message);
    }finally{paying=false;}
  }
  function summary(c,m){
    const detail=m.claim?'Payment pending. Retry with the original leader.':m.ready?
      'Ready for payment. Return to '+m.giver+'.':task(m)+' '+(m.deadline-c.r.serial)+' weeks away remaining.';
    return '<div class="cat">'+ESC(jobs[m.type].title+' · '+m.giver)+'</div><div>'+ESC(detail)+'</div><small>'+reward(m,c.depth)+'</small>';
  }
  function journal(){
    const c=context(),m=c?.p.mission;
    if(!m)return '';
    return '<div class="row"><span class="nm">'+summary(c,m)+'<br><small>Open Factions to manage this mission.</small></span></div>';
  }
  function board(k){
    const c=context();
    if(!c)return '';
    const m=check(c);
    let html='';
    if(m){
      html=summary(c,m);
      if(m.ready&&(m.claim||k===m.giver||!residents().has(m.giver)))
        html+='<div><button class="buy" id="dg-pay">'+(m.claim?'Retry payment':'Collect reward')+'</button></div>';
      if(!m.ready&&m.type==='envoy'&&k===m.target)
        html+='<div><button class="buy" id="dg-letter">Deliver truce letter</button></div>';
      if(!m.claim)html+=' <button class="btn" id="dg-abandon">Give up mission</button>';
    }else if(k){
      const list=offers(c,k);
      const delay=(c.p.nextWork?.[k]||0)-c.r.serial;
      html='<div class="cat">Faction work</div>'+(list.length?list.map(o=>
        '<div class="row"><span class="nm"><b>'+jobs[o.type].title+'</b><br>'+ESC(task(o))+'<br><small>'+reward(o,c.depth)+'</small></span>'+
        '<button class="buy" data-mission="'+o.type+'">Accept</button></div>').join(''):
        '<small>'+(delay>0?'New work in '+delay+' weeks away.':'Earn +1 standing to request work.')+'</small>');
    }
    if(c.p.workLog?.length)html+='<details><summary>Mission history</summary>'+c.p.workLog.map(h=>
      '<div><small>'+ESC('Week '+h.week+' · '+h.giver+' · '+jobs[h.type].title+' · '+h.result)+'</small></div>').join('')+'</details>';
    return html;
  }
  function bind(f,k,near){
    const c=context();
    if(!c)return;
    const valid=()=>!CB&&context()?.p===c.p&&CUR===c.pc;
    const refresh=()=>{if(valid())F.journal(f);};
    win.querySelectorAll('[data-mission]').forEach(btn=>btn.onclick=()=>{
      if(!valid()||!near())return;
      const offer=offers(c,k).find(o=>o.type===btn.dataset.mission);
      if(!offer)return refresh();
      c.p.mission={...offer,giver:k,id:crypto.randomUUID(),deadline:c.r.serial+6};
      persist('Accepted '+jobs[offer.type].title+' for '+k+'.');refresh();
    });
    const m=c.p.mission;
    if(!m)return;
    const current=()=>valid()&&check(c)===m;
    if($('dg-letter'))$('dg-letter').onclick=()=>{
      if(!current()||!near()||m.ready||m.type!=='envoy'||k!==m.target)return;
      if(c.standing.deliver(m.giver,k))ready(m);
      refresh();
    };
    if($('dg-abandon'))$('dg-abandon').onclick=()=>{
      if(current()&&!m.claim&&window.confirm('Give up '+jobs[m.type].title+' without payment?')){
        finish(c,'Abandoned');refresh();
      }
    };
    if($('dg-pay'))$('dg-pay').onclick=async()=>{
      if(!current()||paying||(!m.claim&&residents().has(m.giver)&&!(k===m.giver&&near())))return;
      const panel=win.querySelector('#dg-pay');
      panel.disabled=true;
      await collect(c,m);
      if(panel.isConnected&&win.classList.contains('on'))refresh();
    };
  }
  return {step,victory,board,bind,journal,checkCurrent:()=>check(context())};
})();
