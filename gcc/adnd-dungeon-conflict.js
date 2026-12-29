// RD6.1. GM adjudication for named dungeon floors. A meeting is a GM
// observation, not inferred from rooms, dates, or a party's reputation.
window.DungeonConflict=(()=>{
  'use strict';
  const F=DungeonFactions;
  function orcMeeting(a,b,controlled,random=Math.random){
    if(a.kind!=='orc'||b.kind!=='orc'||!a.key||!b.key||a.key===b.key)
      throw Error('Choose two different orc tribes.');
    if(controlled)return {result:'Under common control'};
    const roll=1+Math.floor(random()*100);
    return {roll,result:roll<=75?'Fight':'No fight'};
  }
  const available=f=>f&&!f.actorId&&!f.dead&&!f.fled&&!f.surrendered&&!f.reassigned&&f.hp>0;
  function sides(){
    const rooms=ADNDDungeon.levels[Number(LV.slice(1))].rooms;
    const list=[];
    for(const g of ENC.groups){
      if(g.level!==LV||!F.banner(g)||g.placed||g.wandering)continue;
      const {key,kind,room}=g.faction;
      const p=rooms.find(v=>v.p.id===room)?.p,m=p?.stock;
      if(!m||m.start||m.stairs||m.quest||m.scripted||m.boss||m.unique||
        m.monster?.unique||p.item?.sealed||ADNDBestiary.get(kind)?.unique)continue;
      const members=FOES.filter(f=>f.gid===g.id&&available(f));
      if(members.length)list.push({id:g.id,room,kind,key,members,
        name:'Room '+room+' · '+key+' · '+g.name+' ('+members.length+')'});
    }
    return list;
  }
  function panel(){
    const s=CampaignDungeons.active,r=s.renewal[LV],on=s.renewal.L1.autoWar===true;
    const rows=sides(),multiple=new Set(rows.map(a=>a.key)).size>1;
    const reports=(r.factions.meetings||[]).map(w=>
      '<div class="row"><span class="nm">'+ESC('Week '+w.week+' · '+w.a+' ('+w.from+') / '+w.b+' ('+w.to+')')+
      '<br><small>'+ESC((w.roll?'d100 '+w.roll+' · ':'')+w.result+(w.note?' · '+w.note:''))+'</small></span></div>').join('');
    const disabled=CB?' disabled':'';
    return '<div id="dg-conflict" class="cat">Territorial conflicts</div>'+
      '<div class="row"><span class="nm">Automatic warfare · house rule<br><small>One chance in three per week away on each floor. Adjacent tribes without a pact can attack using the RD6 combat formula.</small></span>'+
      '<button class="buy" id="dg-war-auto" aria-pressed="'+on+'"'+disabled+'>'+(on?'On':'Off')+'</button></div>'+
      (multiple?'<details id="dg-meeting"><summary style="cursor:pointer">Resolve a meeting or manage hostilities</summary>'+
        '<p>Choose the two groups involved. A passage alone does not establish contact. Use Move residents to occupy a cleared room.</p>'+
        ['a','b'].map(k=>'<select style="width:100%;margin-bottom:5px" class="gm-in" aria-label="Group '+k.toUpperCase()+'" id="dg-side-'+k+'"></select>').join('')+
        '<div id="dg-actions"></div></details>':'<small>Two distinct resident tribes are required for a meeting.</small>')+
      '<div id="dg-war-status" role="status"></div>'+
      (reports?'<details open id="dg-meetings"><summary>GM conflict history</summary>'+reports+'</details>':'');
  }
  function roster(side){
    return '<details><summary>'+ESC(side.name)+'</summary>'+side.members.map(f=>
      '<div class="row"><span class="nm">'+ESC(f.name+' #'+(f.i+1)+' · '+f.hp+'/'+f.hpMax+' HP'+(f.patrol?' · patrol':''))+'</span>'+
      '<input type="number" aria-label="Remaining HP" style="width:65px" class="gm-in" min="0" max="'+f.hp+'" value="'+f.hp+'" data-war-hp>'+
      '<label><input type="checkbox" data-war-flee> Fled</label></div>').join('')+'</details>';
  }
  function bind(W){
    const first=W('dg-side-a'),second=W('dg-side-b'),rows=sides(),status=W('dg-war-status');
    let busy=false;
    async function submit(action,changes=[],note=''){
      if(busy)return;
      busy=true;status.textContent='Saving…';
      try{
        await resolve(action,first?.value,second?.value,changes,note);
        if(status.isConnected)gmWin('world');
      }catch(err){status.textContent=err.message;}finally{busy=false;}
    }
    W('dg-war-auto').onclick=()=>submit('toggle');
    if(!first)return;
    const selected=el=>rows.find(x=>x.id===el.value);
    function render(){
      const a=selected(first),b=selected(second),r=CampaignDungeons.active.renewal[LV];
      const pact=F.treaty(r,a.key,b.key),hostile=F.hostile(r,a.key,b.key);
      const orcs=a.kind==='orc'&&b.kind==='orc';
      const disabled=CB?' disabled':'';
      const button=(action,label)=>'<button type="button" class="buy" data-conflict="'+action+'"'+disabled+'>'+label+'</button>';
      const box=W('dg-actions');
      box.innerHTML='<div class="row"><span class="nm">'+(pact?ESC(pact.kind):hostile?'Hostile':'No declared hostility')+'</span>'+
        (pact?'':hostile?button('peace','End hostility'):button('hostile','Mark hostile'))+'</div>'+
        (orcs?'<small>OSRIC describes rival hordes. For an actual meeting, AD&amp;D 1e gives a 75% chance of fighting unless a powerful leader is present with enough force to control both tribes.</small>'+
          '<div class="row">'+button('orc','Roll orc meeting')+button('control','Under common control')+'</div>':'')+
        '<small>Record the result you adjudicated. Enter 0 HP for a death. A meeting does not change standing hostilities.</small>'+
        roster(a)+roster(b)+'<input class="gm-in" style="width:100%" id="dg-war-note" maxlength="180" placeholder="GM note (optional)">'+
        '<div class="row">'+button('battle','Save battle result')+button('contact','No fighting')+'</div>';
      box.querySelectorAll('[data-conflict]').forEach(btn=>btn.onclick=()=>{
        const action=btn.dataset.conflict;
        const hp=box.querySelectorAll('[data-war-hp]'),fled=box.querySelectorAll('[data-war-flee]');
        const changes=[...a.members,...b.members].flatMap((f,i)=>
          hp[i].valueAsNumber===f.hp&&!fled[i].checked?[]:
          [{id:f.gid,index:f.i,before:f.hp,hp:hp[i].valueAsNumber,fled:fled[i].checked}]);
        if(changes.length&&action!=='battle'){status.textContent='Save or reset the casualty edits first.';return;}
        if(changes.length&&!window.confirm('Apply changes to '+changes.length+' residents? This updates the shared dungeon.'))return;
        submit(action,changes,W('dg-war-note').value);
      });
    }
    first.replaceChildren(...rows.map(x=>new Option(x.name,x.id)));
    first.onchange=()=>{
      second.replaceChildren(...rows.filter(x=>x.key!==selected(first).key).map(x=>new Option(x.name,x.id)));
      render();
    };
    second.onchange=render;first.onchange();
  }
  function validate(a,b,changes){
    const seen=new Set();
    return changes.map(c=>{
      const side=c.id===a.id?a:c.id===b.id?b:null;
      const f=side?.members.find(f=>f.i===c.index);
      if(!available(f)||seen.has(f)||f.hp!==c.before||!Number.isInteger(c.hp)||c.hp<0||c.hp>f.hp||
          typeof c.fled!=='boolean'||(!c.hp&&c.fled))throw Error('Check the selected residents, HP and flight. A dead monster cannot flee.');
      seen.add(f);
      return {f,hp:c.hp,fled:c.fled};
    });
  }
  async function resolve(action,from,to,changes=[],note=''){
    const s=CampaignDungeons.active,level=LV;
    if(!s||!isGM()||!await ADNDParty.isCampaignGM(s.camp))throw Error('Campaign GM access required.');
    if(s!==CampaignDungeons.active||SC!=='dungeon'||level!==LV||CB||!isGM()||CUR!==s.pc)
      throw Error('Return to the same dungeon floor outside combat.');
    const r=s.renewal[level];
    if(action==='toggle'){
      const cfg=s.renewal.L1;
      cfg.autoWar=cfg.autoWar!==true;
      for(const floor of Object.values(s.renewal))floor.skipWar=floor.due;
    }else{
      const rows=sides(),a=rows.find(x=>x.id===from),b=rows.find(x=>x.id===to);
      if(!a||!b||a.key===b.key)throw Error('Choose two distinct resident tribes.');
      if(changes.length&&action!=='battle')throw Error('Only a battle result can change HP.');
      const report={week:r.serial,a:a.key,b:b.key,from:a.room,to:b.room,note:String(note).trim().slice(0,180)};
      if(action==='orc'||action==='control')Object.assign(report,orcMeeting(a,b,action==='control'));
      else if(action==='hostile'||action==='peace'){
        F.setHostile(r,a.key,b.key,action==='hostile');
        report.result=action==='hostile'?'Hostilities declared':'Hostilities ended';
      }else if(action==='contact')report.result='No fighting';
      else if(action==='battle'){
        const edits=validate(a,b,changes);
        report.result='Battle · '+edits.filter(x=>!x.hp).length+' dead · '+edits.filter(x=>x.fled).length+
          ' fled · '+edits.filter(x=>x.hp&&!x.fled&&x.hp<x.f.hp).length+' wounded';
        for(const {f,hp,fled} of edits){
          f.hp=hp;
          if(!hp||fled)Object.assign(f,{dead:!hp,fled,warLoss:true,xpPaid:true,patrol:null,sense:null});
        }
        // Only suppress a replacement cache if this battle finished the group.
        // A later PC victory over surviving residents still follows RD3.
        for(const side of [a,b]){
          if(!side.members.some(available))side.members[0].warCleared=true;
        }
        if(edits.length){saveFoes();draw();}
      }else throw Error('Unknown conflict action.');
      const history=r.factions.meetings??=[];
      history.unshift(report);history.length=Math.min(history.length,12);
    }
    CampaignDungeons.savePolitics();
    await CampaignDungeons.flush();
  }
  return {panel,bind,resolve,orcMeeting,validate};
})();
