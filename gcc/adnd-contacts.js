// Contact data lives on a template or its independent actor. Only peaceful
// placements are projected as conversation partners, never encounter members.
window.GCCContacts=(()=>{
  const attitudes={hostile:'Hostile',neutral:'Neutral',friendly:'Friendly'};
  const shops={'':'None',general:'General trader',blacksmith:'Blacksmith'};
  const quests={'':'None',trader:'Trader',wench:'Innkeeper',druid:'Druid'};
  const disposition=m=>m?.contact?.disposition||m?.template?.contact?.disposition||'hostile';
  const peaceful=m=>['neutral','friendly'].includes(disposition(m));
  function editor(form,model,anchor){
    const data=model?.contact||model?.template?.contact||{};
    const group=document.createElement('details');
    group.style.cssText='padding:7px;background:#251c14;border:1px solid #634b31;border-radius:4px';
    const title=document.createElement('summary');title.style.cssText='color:#e6bb6d;cursor:pointer';group.append(title);
    const body=document.createElement('div');body.style.cssText='display:grid;gap:8px;margin-top:8px';group.append(body);
    anchor.before(group);
    const controls={};
    function field(key,label,choices){
      const wrap=document.createElement('label'),el=document.createElement(choices?'select':'textarea');
      wrap.textContent=label;wrap.append(el);body.append(wrap);
      el.className='gr-in';el.style.cssText='display:block;width:100%;box-sizing:border-box;font-size:14px;padding:5px';
      el.name='contact-'+key;
      if(choices)for(const [v,t] of Object.entries(choices))el.add(new Option(t,v));
      else{el.rows=2;el.maxLength=800}
      el.value=data[key]??(key==='disposition'?'hostile':'');controls[key]=el;
      return el;
    }
    const stance=field('disposition','Disposition',attitudes);
    field('greeting','Greeting');field('news','Reply to “Any news?”');
    field('shop','Merchant · settlements only',shops);
    field('quest','Hommlet quest contact · shares existing quests',quests);
    field('job','Custom quest · once per character per actor',{'':'None',talk:'Speak to someone in Hommlet',kill:'Defeat creatures'});
    field('title','Quest title');field('offer','Offer');
    field('recipient','Speak to',{wench:'Innkeeper',smith:'Smith',trader:'Trader',druid:'Druid'});
    field('creature','Creature name · exact match, blank for any');
    field('number','Number to defeat');field('gold','Gold reward');field('experience','XP reward');
    field('thanks','Completion dialogue');
    for(const key of ['title','creature','number','gold','experience']){
      controls[key].rows=1;controls[key].maxLength=80;
    }
    const note=document.createElement('small');body.append(note);
    function update(){
      const hostile=stance.value==='hostile';
      title.textContent='Interaction · '+attitudes[stance.value];
      note.textContent=hostile?'Hostile creatures enter combat. Conversation settings are kept until peaceful.':
        'Peaceful contacts can speak and trade. Friendly contacts do not join the party.';
      for(const [key,el] of Object.entries(controls))if(key!=='disposition')el.parentElement.hidden=hostile;
      const kind=controls.job.value;
      for(const key of ['title','offer','recipient','creature','number','gold','experience','thanks']){
        controls[key].parentElement.hidden=hostile||!kind||(key==='recipient'&&kind!=='talk')||
          (['creature','number'].includes(key)&&kind!=='kill');
      }
    }
    controls.job.onchange=update;
    stance.onchange=update;update();
    return ()=>{
      const c=Object.fromEntries(Object.entries(controls).map(([k,el])=>[k,el.value.trim()]));
      if(c.job){
        if(!c.title)throw Error('Enter a quest title.');
        if(c.job==='kill'&&!/^[1-9]\d{0,3}$/.test(c.number))throw Error('Enter a count from 1 to 9999.');
        if(![c.gold,c.experience].every(v=>/^\d{0,7}$/.test(v)))throw Error('Use whole rewards from 0 to 9999999.');
      }
      return c;
    };
  }
  function place(m){
    const p=m.placement,c=m.contact||m.template?.contact||{};
    return {job:c.job?c:null,contactId:m.id,id:SC==='hommlet'&&Object.hasOwn(quests,c.quest)&&c.quest||'contact-'+m.id,
      x:p.x,y:p.y,_room:bldgAt(p.x,p.y),npc:m.name,name:m.name,kind:'contact',
      stance:disposition(m),shop:Object.hasOwn(shops,c.shop)?c.shop:'',greet:c.greeting||'',news:c.news||''};
  }
  function near(p){
    return !CB&&Math.hypot(p.x-tok.x,p.y-tok.y)<=4&&canSee(p.x,p.y)&&clearLine(tok,p);
  }
  function valid(p){
    return near(p)&&GCCCreatureScenes.contacts().includes(p);
  }
  function open(p,reply=false){
    if(!valid(p)){toast('This contact is no longer in reach.');return}
    openPlace=p;
    const Q=window.ADNDQuests;
    if(!reply)Q?.talked(p.id);
    const greeting=p.greet||(p.stance==='friendly'?'Good to see you, friend.':'What brings you here?');
    const speech=reply?p.news:greeting;
    const custom=Q?.contactWork(p);
    const work=Q?.hasWork(p.id);
    const trade=p.shop&&inSettlement();
    const body='<p style="white-space:pre-wrap;overflow-wrap:anywhere">'+ESC(speech)+'</p>'+
      '<div class="row">'+(p.news?'<button class="btn" data-news>'+(reply?'Back':'Any news?')+'</button>':'')+
      (trade?'<button class="buy" data-trade>Trade</button>':'')+'</div>'+
      (work?'<div class="cat">Work · '+ESC(quests[p.id]||'')+'</div>'+Q.workBody(p):'')+(custom?.html||'');
    winShell(p.name,attitudes[p.stance]+(trade?' · '+shops[p.shop]:''),body,
      '<div class="win-f"><button class="btn" data-close>Leave</button></div>','',415);
    bindClose();
    if(work||custom)Q.bindWork(win,()=>open(p,reply),custom?.quest);
    const news=win.querySelector('[data-news]'),shop=win.querySelector('[data-trade]');
    if(news)news.onclick=()=>open(p,!reply);
    if(shop)shop.onclick=()=>openPlaceWin({...p,contact:p,id:'shop-'+p.contactId,kind:'shop',greet:greeting});
    watch(p);
  }
  function active(){return win.querySelector('.win-b')?._contact}
  function watch(p){
    win.querySelector('.win-b')._contact=p;
    win.addEventListener('click',guard,true);
  }
  // A conversation or merchant window may outlive the actor's disposition.
  function guard(e){
    const p=active();
    if(!p?.contactId||!e.target.closest('button')||valid(p))return;
    e.stopImmediatePropagation();closeWin();toast('This contact is no longer available.');
  }
  function talk(p){
    if(near(p))return open(p);
    if(CB)return;
    const route=findPath(ci(tok.x),ci(tok.y),ci(p.x),ci(p.y));
    const stop=route?.at(-2);
    if(stop&&clearLine({x:cc(stop[0]),y:cc(stop[1])},p))
      return walkTo(cc(stop[0]),cc(stop[1]),()=>open(p));
    walkTo(p.x,p.y,()=>open(p));
  }
  function closest(){
    return GCCCreatureScenes.contacts().filter(near).sort((a,b)=>Math.hypot(a.x-tok.x,a.y-tok.y)-Math.hypot(b.x-tok.x,b.y-tok.y))[0];
  }
  return {active,watch,editor,disposition,peaceful,place,open,talk,closest,valid,label:m=>attitudes[disposition(m)]};
})();
