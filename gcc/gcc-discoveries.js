// Published discovery definitions live on cells. Progress belongs to the character map.
window.GHDiscoveries=(()=>{
  'use strict';
  const D=GCCSubhexData, key=c=>c.Q+','+c.R;
  const modes={always:'Always visible',arrival:'On arrival',search:'Search required',clue:'Rumor or clue required',gm:'GM reveal only'};
  const ranks=['Unknown','Rumored','Discovered','Visited','Explored'];
  const newId=()=> 'site-'+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
  const defs=c=>D.peekOverride(c.Q,c.R)?.discoveries || [];
  let catalog;
  for(const event of ['gcc-subhex-changed','gcc-map-undo'])
    window.addEventListener(event,()=>{catalog=null;});
  const all=()=>catalog ||= D.allAuthored().flatMap(c=>(c.discoveries||[]).map(x=>({...x,Q:c.Q,R:c.R})));
  const finds=()=>window.GHKnowledge?.finds() || {};
  const rank=x=>Math.max(x.mode==='always'?2:0,finds()[x.id]?.rank||0);
  const local=c=>defs(c).filter(x=>rank(x)>=2);
  const shared=()=>document.body.classList.contains('phud');
  const now=()=> (shared()?window.GHPartyHUD?.departureAbs():null) ?? pcClockAbs() ?? ghAbsOf({year:569,monthIdx:15,day:11},'morning');
  const stamp=()=>ghDateLabel(ghDateFromAbs(now()).date);
  function entrance(Q,R){
    const x=local({Q,R}).find(x=>x.scene && ADNDLocations.scenes(ADNDWhere.camp())[x.scene]);
    return x?{name:x.name,scene:x.scene}:null;
  }
  function arrive(cells,date,searched=false){
    if(!activePcId() || !window.GHKnowledge || GHKnowledge.preview || document.body.classList.contains('he-editing'))return [];
    const found=[], day=date?ghDateLabel(date):stamp();
    for(const c of cells){
      for(const x of defs(c)){
        const n=rank(x);
        if(n<2 && x.mode!=='arrival' && !(searched && x.mode==='search') && !(n===1 && x.mode==='clue'))continue;
        if(n<2)found.push(x.name);
        GHKnowledge.found(x.id,{rank:searched?4:3,date:day});
      }
      const f=D.getCellFeature(c.Q,c.R), site=nativeSite(c.Q,c.R);
      const id=site ? 'scene-'+site.scene : f?.siteId;
      if(id) GHKnowledge.found(id,{rank:searched?4:3,date:day});
    }
    if(found.length && !searched)showToast('Discovered '+found.join(' · '));
    return found;
  }
  function markers(){
    return all().filter(x=>rank(x)>=2).map(x=>({at:key(x),label:x.name,known:true}));
  }
  function here(c){
    return local(c).map(x=>'<div class="site-facts"><strong>'+rcEsc(x.name)+'</strong> · '+ranks[rank(x)]+'<div>'+rcEsc(x.text)+'</div></div>').join('');
  }
  const minutes=()=>['rugged','very_rugged'].includes(TERRAIN[partyGround().cell?.t]?.difficulty)?120:60;
  let busy=false;
  async function search(){
    if(busy || !activePcId() || journeyBusy() || GHKnowledge.preview)return;
    const group=shared(), c=partySub(), h=window.GHPartyHUD;
    if(!c || (group && (!h.cardInfo()?.leader || h.cardInfo().journey)))return;
    busy=true;
    try{
      const start=now(), end=start+minutes(), hit=campChecks(start,end,'search'), until=hit?.abs??end;
      if(group)await h.searchUntil(until);
      const k=ADNDWhere.clockKey(activePcId()), prev=JSON.parse(localStorage.getItem(k)||'{}')||{};
      const day=Math.floor(until/1440);
      localStorage.setItem(k,JSON.stringify({...prev,year:Math.floor(day/364),doy:day%364,min:until%1440}));
      if(hit){
        if(!GHMapHost.stageCamp(hit))showToast('Search interrupted by '+(hit.result.monster?.name||'an encounter'));
        return;
      }
      if(key(c)!==key(partySub()))return showToast('Search interrupted by movement.');
      const pc=GHMapHost.activePC(), ranger=/ranger/i.test(pc?.characterClass||'') ||
        (group && h.cardInfo()?.members?.some(m=>/ranger/i.test(m.characterClass||m.cls||'')));
      const roll=1+Math.floor(Math.random()*6), target=(minutes()===120?2:3)+(ranger?1:0);
      const date=ghDateFromAbs(end).date;
      const found=arrive([c],date,roll<=target);
      const msg=(found.length?'Discovered '+found.join(', '):'Nothing new found')+' · d6 '+roll+' vs '+target+' or less'+(ranger?' · ranger':'');
      if(group)h.recordTravel(msg);
      GHMapHost.refreshPartyCard(); scheduleSubhexLayer(); showToast(msg);
    }catch(e){console.warn(e);showToast('Could not complete the search. Check the clock and party connection.');}
    finally{busy=false;}
  }
  function editor(card,c,refresh){
    const area=document.createElement('details');
    area.innerHTML='<summary class="hs-lbl">Discoveries · '+defs(c).length+'</summary>'+
      '<label class="hs-field">Edit<select data-disc="pick"><option value="">New discovery</option></select></label>'+
      '<label class="hs-field">Name<input data-disc="name" maxlength="90"></label>'+
      '<label class="hs-field">Visibility<select data-disc="mode"></select></label>'+
      '<label class="hs-field">Rumor shown before discovery<input data-disc="hint" maxlength="180"></label>'+
      '<label class="hs-field">Description<textarea data-disc="text" maxlength="600"></textarea></label>'+
      '<label class="hs-field">Optional entrance<select data-disc="scene"><option value="">None</option></select></label>'+
      '<small>Discovery text is published map data. Keep confidential notes separate. Only one entrance per cell.</small>'+
      '<button type="button" class="hs-btn" data-disc="save">Save discovery</button>'+
      '<button type="button" class="hs-btn" data-disc="delete">Remove</button>'+
      '<label class="hs-field">Relocate an existing discovery<select data-disc="move"><option value="">Choose…</option></select></label>'+
      '<button type="button" class="hs-btn" data-disc="relocate">Move here</button>';
    card.append(area);
    const el=k=>area.querySelector('[data-disc="'+k+'"]');
    for(const x of defs(c))el('pick').add(new Option(x.name,x.id));
    for(const x of all())if(key(x)!==key(c))el('move').add(new Option(x.name+' · '+key(x),x.id));
    for(const [id,name] of Object.entries(modes))el('mode').add(new Option(name,id));
    for(const [id,s] of Object.entries(ADNDLocations.scenes(ADNDWhere.camp())))el('scene').add(new Option(s.name,id));
    el('pick').onchange=()=>{
      const x=defs(c).find(x=>x.id===el('pick').value)||{mode:'arrival'};
      for(const k of ['name','mode','hint','text','scene'])el(k).value=x[k]||'';
      el('delete').disabled=!x.id;
    };
    el('pick').onchange();
    const write=(cell,list)=>D.setSubhexOverride(cell.Q,cell.R,{discoveries:list});
    function put(x,from){
      const others=defs(c).filter(o=>o.id!==x.id);
      if(x.scene && (others.some(o=>o.scene)||nativeSite(c.Q,c.R)||D.getCellFeature(c.Q,c.R)?.sceneId))return showToast('This cell already has an entrance.');
      window.GCCMapLayers?.label('Edit discovery');
      write(c,[...others,x]);
      if(from)write(from,defs(from).filter(o=>o.id!==x.id));
      refresh();showToast('Discovery saved locally. Publish map edits to share.');
    }
    el('save').onclick=()=>{
      const x={id:el('pick').value||newId()};
      for(const k of ['name','mode','hint','text','scene'])x[k]=el(k).value.trim();
      if(!x.name)return showToast('Name the discovery first.');
      put(x);
    };
    el('delete').onclick=()=>{
      if(el('pick').value && confirm('Remove this discovery?')){
        window.GCCMapLayers?.label('Remove discovery');
        write(c,defs(c).filter(x=>x.id!==el('pick').value)); refresh();
      }
    };
    el('relocate').onclick=()=>{
      const from=all().find(x=>x.id===el('move').value);
      if(from){const {Q,R,...x}=from; put(x,from);}
    };
  }
  function journal(dialog,b){
    const rows=[], progress=finds();
    dialog.querySelector('[data-journal]').onkeydown=e=>{if(e.key==='Enter')e.preventDefault();};
    for(const x of all()){
      const n=rank(x);
      if(n)rows.push({name:x.name,state:ranks[n],date:progress[x.id]?.date,c:x,text:n===1?x.hint:x.text});
    }
    function addSite(c,id,name){
      const v=progress[id];
      if(!v && (subhexFogged(c.Q,c.R)||GHKnowledge.level(c.Q,c.R)<2))return;
      rows.push({name,state:ranks[v?.rank||2],date:v?.date,c});
    }
    for(const st of GH_SITES){
      const c=siteCell(st);
      if(c)addSite(c,'scene-'+st.scene,D.getCellFeature(c.Q,c.R)?.name || st.name);
    }
    for(const c of D.allAuthored()){
      const f=c.feature;
      if(f?.siteId && !nativeSite(c.Q,c.R) && (f.name||f.sceneId))addSite(c,f.siteId,f.name||ADNDLocations.get(f.sceneId)?.name||'Site');
    }
    for(const s of b.sites||[]){
      const [Q,R]=s.at.split(',').map(Number);
      if(!rows.some(x=>x.name===s.label && key(x.c)===s.at))
        rows.push({name:s.label,state:'Visited',date:s.date,c:{Q,R}});
    }
    const section=dialog.querySelector('section'), input=dialog.querySelector('[data-journal]'), filter=dialog.querySelector('[data-status]');
    function render(){
      section.replaceChildren();
      for(const [i,x] of rows.entries()){
        if(filter.value && x.state!==filter.value)continue;
        if(![x.name,x.text,x.state,key(x.c)].join(' ').toLowerCase().includes(input.value.toLowerCase()))continue;
        const row=document.createElement('article');
        row.innerHTML='<button type="button" data-pin="'+i+'">'+rcEsc(x.name)+'<small>'+x.state+' · '+rcEsc(x.date||'No visit recorded')+' · '+key(x.c)+'</small></button>'+
          (x.text?'<div>'+rcEsc(x.text)+'</div>':'');
        row.querySelector('button').onclick=()=>{
          const xy=D.subhexSvgCenter(x.c.Q,x.c.R), point=mapToStage(xy.x,xy.y);
          const wrap=document.getElementById('map-wrap');
          dialog.close();clearSubhexDest();GHMapHost.setScale('local',true);
          state.panX=wrap.clientWidth/2-point.x*state.zoom;
          state.panY=wrap.clientHeight/2-point.y*state.zoom;
          clampPan();applyTransform();scheduleSubhexLayer();showToast(x.name);
        };
        if(!journeyBusy() && onFoot() && partySub() && key(partySub())!==key(x.c)){
          const go=document.createElement('button');
          go.type='button';go.textContent='Plan route';
          go.onclick=()=>{dialog.close();openDestAt(0,0,false,{Q:x.c.Q,R:x.c.R});};
          row.append(go);
        }
        section.append(row);
      }
      if(!section.children.length)section.textContent='No matching entries.';
    }
    input.oninput=filter.onchange=render;render();
  }
  return {newId,all,markers,arrive,entrance,here,minutes,search,editor,journal};
})();
