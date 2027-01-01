// RD7.1. OSRIC PG 1.6.2.8a and 1.1.7a. A reaction informs adjudication.
// Agreements, their scope and the narrative consequences are GM decisions.
window.DungeonCouncil=(()=>{
  'use strict';
  const F=DungeonFactions;
  const data=r=>r.factions.council??={parties:[],pacts:[],history:[]};
  const floor=()=>CampaignDungeons.active?.renewal[LV];
  const names=c=>c.characterName||c.name||String(c._id);
  const signed=n=>n>0?'+'+n:String(n);
  function roster(){
    return [CUR,...party().filter(m=>m.personalPC&&m.ch).map(m=>m.ch)];
  }
  function identity(chars){
    return JSON.stringify(chars.map(c=>[String(c.ownerUid||CampaignDungeons.active.uid),String(c._id)]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
  }
  function record(r,create=false){
    const chars=roster(),id=identity(chars),list=data(r).parties;
    let p=list.find(x=>x.id===id);
    if(!p&&create){
      p={id,names:chars.map(names).join(', '),contacts:[]};
      list.push(p);
    }
    return p;
  }
  function entry(r,key,create=false){
    const p=record(r,create);
    let e=p?.contacts.find(x=>x.key===key);
    if(!e&&create){e={key};p.contacts.push(e);}
    return e;
  }
  function player(r){
    const get=k=>entry(r,k);
    return {
      known:()=>record(r)?.contacts.map(e=>e.key)||[],
      meet:k=>entry(r,k,true),
      terms:k=>get(k)?.passage?'Agreed passage':'No passage agreement',
      safe:k=>!!get(k)?.passage,
      betray:k=>{
        const e=get(k);
        if(e?.passage){
          e.passage=false;
          e.incident='The party attacked after agreeing to passage.';
        }
      }
    };
  }
  function speakers(){
    const pcs=party().filter(m=>m.personalPC&&m.ch&&!m.dead&&!m.carried&&!m.stay&&!actionReason(m)&&
      (!CB||CB.allies.includes(m)&&allyUp(m))).map(m=>m.ch);
    if(!actionReason())pcs.unshift(CUR);
    return pcs;
  }
  function reaction(c,modifier=0,random=Math.random){
    if(!Number.isSafeInteger(modifier))throw Error('Use a whole-number adjustment.');
    const roll=1+Math.floor(random()*100),cha=ADNDChargen.getChaReactionAdj(c.cha);
    const total=roll+cha+modifier;
    return {speaker:names(c),roll,cha,modifier,total,band:ADNDChargen.reactionBand(total)};
  }
  const describe=x=>x.speaker+' · d100 '+x.roll+' · CHA '+signed(x.cha)+
    (x.modifier?' · GM '+signed(x.modifier):'')+' = '+x.total+' · '+x.band;
  const guidance={
    'Very hostile':'Expect an attack or outright refusal.',
    'Hostile':'An attack is likely unless the group is clearly outmatched.',
    'Unfavourable':'An attack is likely. Subsequent actions lean against the speaker (55%).',
    'Neutral':'They may listen, unless they expect an easy victory.',
    'Favourable':'They listen to the offer. Subsequent actions lean toward the speaker (55%).',
    'Friendly':'They may help if they stand to gain.',
    'Very friendly':'They may offer help without expecting a profit.'
  };
  const near=f=>f&&FOES.includes(f)&&active(f)&&personalSight(f)&&ftApart(ME0,f)<=60&&
    (CB?CB.foes.includes(f)&&F.canTalk():sightValid(f));
  function journal(f){
    const r=floor(),fight=CB,level=LV,person=identity(roster());
    if(!r||fight&&!near(f))return;
    if(!fight){stopDungeonWalk();path=[];clearSighting();}
    const k=near(f)&&F.banner(grp(f.gid)),chars=speakers();
    const e=k&&entry(r,k,true),prior=e?.check?.gid===f?.gid?e?.check:null;
    const current=()=>level===LV&&floor()===r&&CB===fight&&identity(roster())===person;
    const rows=(record(r)?.contacts||[]).map(t=>'<div class="row"><span class="nm"><b>'+ESC(t.key)+'</b> · '+ESC(player(r).terms(t.key))+
      [t.note,t.incident,t.offer&&'Proposal · '+t.offer,t.check&&describe(t.check)].filter(Boolean).map(line=>'<br><small>'+ESC(line)+'</small>').join('')+'</span></div>').join('');
    const body=(e?'<div class="cat">Parley · '+ESC(k)+'</div>'+
      '<small>Choose a speaker who can communicate. The GM decides the response and any terms. Roll only if the reaction is uncertain.</small>'+
      (prior?'<p>'+ESC(describe(prior))+'<br>'+ESC(guidance[prior.band])+'</p>':
      '<div class="row"><select id="dg-speaker" aria-label="Speaker" class="gm-in">'+chars.map((c,i)=>'<option value="'+i+'">'+ESC(names(c)+' · CHA '+c.cha+' ('+signed(ADNDChargen.getChaReactionAdj(c.cha))+')')+'</option>').join('')+
      '</select><button class="buy" id="dg-roll"'+(!chars.length?' disabled':'')+'>Roll reaction</button></div>')+
      '<div class="row"><input class="gm-in" style="min-width:0;flex:1" id="dg-proposal" aria-label="Offer" maxlength="200" placeholder="Offer or request" value="'+ESC(e.offer||'')+'"><button class="buy" id="dg-propose">Record offer</button></div>':'')+
      '<div class="cat">Party dealings · '+ESC(level)+'</div><p>'+ESC(roster().map(names).join(', '))+'</p>'+
      (rows||'<p>No tribes encountered yet.</p>')+
      (!fight?DungeonBargains.board(record(r),e,f):'')+
      (!fight?DungeonMissions.board(record(r),e):'')+
      (isGM()?gmControls(r,e):'')+'<div id="dg-message" role="status"></div>';
    winShell('Faction diplomacy',ADNDDungeon.on.name,body,'<div class="win-f"><button class="btn" data-close>Close</button></div>','',490);
    bindClose();
    if(fight)win.style.zIndex='10000';
    const refresh=async()=>{
      CampaignDungeons.savePolitics();await CampaignDungeons.flush();
      if(!current()||!win.querySelector('#dg-message')||!win.classList.contains('on'))return;
      if(fight&&player(r).safe(k)){
        closeWin();CB.round=0;endCombat();nar(k+' agrees to passage.');selBar();return;
      }
      journal(f);
    };
    const bind=(id,fn)=>{
      const button=$(id);
      if(button)button.onclick=async()=>{
        if(!current()||button.disabled)return;
        button.disabled=true;
        try{await fn();await refresh();}
        catch(err){if($('dg-message'))$('dg-message').textContent=err.message;button.disabled=false;}
      };
    };
    bind('dg-roll',async()=>{
      if(!near(f)||e.check?.gid===f.gid)throw Error('Reopen the encounter.');
      const c=chars[+$('dg-speaker').value];
      if(!speakers().includes(c))throw Error('That speaker is unavailable.');
      const mod=$('dg-adjust')?.valueAsNumber||0;
      if(mod)await authorize(r);
      if(!current()||!near(f)||e.check?.gid===f.gid)throw Error('Reopen the encounter.');
      e.check={gid:f.gid,...reaction(c,mod)};
      logl(ESC(k+' · '+describe(e.check)));
    });
    bind('dg-propose',()=>{
      if(!near(f))throw Error('The group is no longer within reach.');
      e.offer=$('dg-proposal').value.trim().slice(0,200);
    });
    if(!fight&&e)DungeonBargains.bind(win,r,record(r),e,f,()=>current()&&near(f)&&F.banner(grp(f.gid))===k,()=>journal(f));
    if(!fight)DungeonMissions.bind(win,r,record(r),e,()=>current()&&(!e||near(f)),()=>journal(f));
    if(isGM())bindRulings(r,e,bind);
  }
  async function authorize(r){
    const s=CampaignDungeons.active,combat=CB;
    if(!s||!isGM()||!await ADNDParty.isCampaignGM(s.camp))throw Error('Campaign GM access required.');
    if(s!==CampaignDungeons.active||s.pc!==CUR||SC!=='dungeon'||floor()!==r||!isGM()||combat!==CB)
      throw Error('Reopen diplomacy on this floor.');
  }
  function gmControls(r,e){
    if(!e)return '';
    return '<div class="cat">GM ruling</div>'+
      (!e.check?'<label>Applicable reaction adjustments <input id="dg-adjust" type="number" class="gm-in" style="width:72px" value="0"></label>':'')+
      '<input id="dg-ruling" class="gm-in" maxlength="240" style="width:100%" placeholder="Reputation, promises or conditions" value="'+ESC(e.note||'')+'">'+
      '<div class="row"><button class="buy" id="dg-record">Save note</button><button class="buy" id="dg-grant">'+
      (e.passage?'Revoke passage':'Grant passage')+'</button>'+(e.check?'<button class="buy" id="dg-reset">New meeting</button>':'')+'</div>';
  }
  function adjudicate(e,action,note){
    if(action==='reset'){delete e.check;return;}
    e.note=String(note).trim().slice(0,240);
    if(action==='grant')e.passage=!e.passage;
    if(action==='grant'||action==='record')delete e.offer;
  }
  function bindRulings(r,e,bind){
    for(const action of ['record','grant','reset'])bind('dg-'+action,async()=>{
      const note=$('dg-ruling').value;
      await authorize(r);
      if(entry(r,e.key)!==e)throw Error('Reopen this meeting.');
      adjudicate(e,action,note);
    });
  }
  function pact(r,a,b,kind,note){
    if(!a||!b||a===b||!['alliance','truce','end'].includes(kind))throw Error('Select two different tribes.');
    const d=data(r);
    d.pacts=d.pacts.filter(t=>!(t.a===a&&t.b===b||t.a===b&&t.b===a));
    const term={a,b,kind,note:String(note||'').trim().slice(0,200),week:r.serial};
    if(kind!=='end'){F.setHostile(r,a,b,false);d.pacts.push(term);}
    d.history.unshift(term);d.history.length=Math.min(12,d.history.length);
  }
  function tribes(){
    return [...new Set(FOES.filter(f=>active(f)&&f.hp>0).map(f=>F.banner(grp(f.gid))).filter(Boolean))];
  }
  function panel(){
    const r=floor(),d=data(r),keys=tribes();
    const row=t=>'<div class="row"><span class="nm">'+ESC(t.a+' / '+t.b+' · '+(t.kind==='end'?'agreement ended':t.kind)+(t.note?' · '+t.note:''))+'</span></div>';
    const records=d.parties.flatMap(p=>p.contacts.map(e=>({p,e})));
    return '<div id="dg-council" class="cat">Diplomacy</div>'+archiveStatus(r)+
      ('<small>GM agreements remain in force until ended. An alliance between tribes grants no player passage.</small>'+
      d.pacts.map(row).join('')+
      (keys.length>=2?'<details><summary>Tribal agreements</summary>'+
      ['a','b'].map(i=>'<select class="gm-in" id="dg-tribe-'+i+'" aria-label="Tribe '+i+'" style="width:49%">'+keys.map((k,j)=>'<option '+(j===1&&i==='b'?'selected':'')+'>'+ESC(k)+'</option>').join('')+'</select>').join('')+
      '<input id="dg-conditions" class="gm-in" style="width:100%" placeholder="Negotiated terms" maxlength="200">'+
      '<div class="row"><select id="dg-pact" class="gm-in" aria-label="Agreement"><option value="truce">Truce</option><option value="alliance">Alliance</option><option value="end">End agreement</option></select>'+
      '<button class="buy" id="dg-sign">Record decision</button></div></details>':'')+
      (records.length?'<details><summary>Party dealings and offers ('+records.length+')</summary>'+
        '<select class="gm-in" id="dg-dealing" style="width:100%" aria-label="Party and tribe">'+records.map(({p,e},i)=>'<option value="'+i+'">'+ESC(e.key+' · '+p.names+(e.offer?' · offer':''))+'</option>').join('')+'</select>'+
        '<div id="dg-review"></div></details>':'')+
      (d.history.length?'<details><summary>Agreement history</summary>'+d.history.map(row).join('')+'</details>':''))+
      '<div id="dg-council-status" role="status"></div>';
  }
  function bind(W){
    const r=floor(),d=data(r),status=W('dg-council-status');
    let busy=false;
    function button(id,fn){
      if(!W(id))return;
      W(id).disabled=!!CB;
      W(id).onclick=async()=>{
        if(busy||CB)return;
        busy=true;
        try{
          await authorize(r);
          if(!status.isConnected||CB)return;
          fn();CampaignDungeons.savePolitics();await CampaignDungeons.flush();
          if(status.isConnected)gmWin('world');
        }catch(err){status.textContent=err.message;}finally{busy=false;}
      };
    }
    button('dg-sign',()=>{
      const a=W('dg-tribe-a').value,b=W('dg-tribe-b').value;
      if(![a,b].every(k=>tribes().includes(k)))throw Error('Reopen the current floor.');
      pact(r,a,b,W('dg-pact').value,W('dg-conditions').value);
    });
    if(W('dg-dealing')){
      const records=d.parties.flatMap(p=>p.contacts);
      const render=()=>{
        const e=records[+W('dg-dealing').value];
        W('dg-review').innerHTML=[e.offer&&'Offer · '+e.offer,e.check&&describe(e.check),e.incident].filter(Boolean).map(line=>'<div>'+ESC(line)+'</div>').join('')+gmControls(r,e)+DungeonMissions.gm(e)+DungeonBargains.review(e);
        DungeonBargains.bind(W('dg-review'),r,null,e,null,()=>records[+W('dg-dealing').value]===e,render);
        DungeonMissions.bind(W('dg-review'),r,null,e,()=>records[+W('dg-dealing').value]===e,render);
        for(const action of ['record','grant','reset'])button('dg-'+action,()=>adjudicate(e,action,W('dg-ruling').value));
      };
      W('dg-dealing').onchange=render;render();
    }
  }
  function archiveStatus(r){
    const old=r.factions.diplomacyArchive||[];
    if(!old.length)return '';
    const jobs=old.flatMap(a=>a.ledger.players||[]).filter(p=>p.mission).length;
    return '<p>Former reputation and treaty records archived. '+jobs+' archived missions.</p>'+DungeonMissions.archive(r);
  }
  return {record,authorize,panel,bind,player,journal,pact,identity,reaction,adjudicate};
})();
