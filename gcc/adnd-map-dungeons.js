// GM tools for the Greyhawk subhex map. Deliberately separate from travel.
window.MapDungeons=(()=>{
  'use strict';
  const E=DungeonEntrances, D=OSRICDungeon;
  const kinds={dungeon:'Dungeon',cave:'Cave',mine:'Mine',ruin:'Ruins',tomb:'Tomb',tower:'Tower'};
  const dlg=document.createElement('dialog'),hint=document.createElement('div');
  dlg.id='md-editor';dlg.setAttribute('aria-labelledby','md-title');
  hint.id='md-pick';hint.hidden=true;
  hint.innerHTML='Select a 3-mile hex for the entrance <button>Cancel</button>';
  document.body.append(dlg,hint);
  const el=id=>dlg.querySelector('#md-'+id);
  const same=(a,b)=>a&&b&&a.Q===b.Q&&a.R===b.R;
  const where=c=>c?hexIdStr(c.col,c.row)+' · subhex '+c.Q+', '+c.R:'Unplaced';
  const preview=()=>window.GCCFog?.isPreview?.()||window.GHKnowledge?.preview;
  const at=(x,y)=>{const m=screenToMap(x,y);return E.cell(GCCSubhexData.svgToAxial(m.x,m.y));};
  const error=e=>e.code==='permission-denied'?'Access denied. Check campaign permissions and the PT9.3 Firestore rules.':e.message;
  let rows=[],owner=null,selected=null,picking=null,busy=false,epoch=0;
  const valid=()=>owner&&owner===ADNDParty.me()&&!preview();
  const shortcut=document.getElementById('md-owner');
  shortcut.onclick=()=>open();
  // Only server-confirmed public records are consumed by player maps.
  // Ignore the local Firestore cache until membership has been verified.
  let stop=null,viewer=null,published=new Map();
  const keyOf=c=>c.Q+','+c.R;
  const pins=c=>c&&viewer===ADNDParty.me()?published.get(keyOf(c))||[]:[];
  function watch(uid,camp){
    viewer=uid;
    const current=()=>viewer===uid&&ADNDParty.me()===uid&&ADNDWhere.camp()===camp;
    const update=docs=>{
      if(!current())return;
      const next=new Map();
      for(const doc of docs){
        const {cell,label,kind}=doc.data(),key=keyOf(cell);
        if(!next.has(key))next.set(key,[]);
        next.get(key).push({site:doc.id,cell,label,kind});
      }
      const card=el('visit');
      if(card&&dlg.open){
        const k=card.dataset.cell;
        if(JSON.stringify(next.get(k))!==JSON.stringify(published.get(k))){
          dlg.close();showToast('The dungeon marker changed. Select it again.');
        }
      }
      published=next;
      if(subhexShown)scheduleSubhexLayer();
      if(partyCardOn||subhexDest)drawSubhexDest();
    };
    stop=firebase.firestore().collection('campaigns').doc(camp).collection('dungeonMarkers')
      .onSnapshot({includeMetadataChanges:true},snap=>{
        if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)update(snap.docs);
      },()=>update([]));
  }
  function reset(){
    stop?.();stop=null;viewer=null;published.clear();
    shortcut.hidden=true;
    epoch++;owner=null;rows=[];selected=null;picking=null;busy=false;
    hint.hidden=true;dlg.close();dlg.replaceChildren();
    document.querySelectorAll('.md-pin').forEach(p=>p.remove());
  }
  // The map toolbar identifies platform GMs only. Verify campaign owners
  // separately without granting them the rest of the GM menu.
  async function sync(){
    reset();
    const uid=ADNDParty.me(),camp=ADNDWhere.camp(),request=epoch;
    if(!uid||!camp)return;
    try{
      if(!await ADNDParty.ready()||request!==epoch||uid!==ADNDParty.me())return;
      watch(uid,camp);
      if(!await ADNDParty.isCampaignGM(camp))return;
      if(request!==epoch||uid!==ADNDParty.me())return;
      shortcut.hidden=false;
      const entries=await E.list();
      if(request!==epoch||uid!==ADNDParty.me())return;
      owner=uid;
      rows=entries.map(entry=>({entry,data:{name:'Dungeon entrance'}}));
      if(subhexShown)scheduleSubhexLayer();
    }catch{ /* Opening the editor shows the server error and allows retry. */ }
  }
  GCCAuth.onAuthChange(sync);
  function frame(title,body){
    dlg.innerHTML='<header><h2 id="md-title"></h2><button aria-label="Close" id="md-close">×</button></header>'+
      '<main>'+body+'<div id="md-error" role="alert"></div></main>';
    el('title').textContent=title;
    el('close').onclick=()=>dlg.close();
    if(!dlg.open)dlg.showModal();
    dlg.scrollTop=0;
  }
  dlg.oncancel=e=>{if(busy)e.preventDefault();};
  dlg.onkeydown=e=>e.stopPropagation();
  async function open(point=null,message=''){
    if(busy)return;
    if(preview()||state.imgAlignMode||document.body.classList.contains('he-editing'))
      return showToast('Close player preview and map editing tools first.');
    if(!ADNDWhere.camp())return showToast('Open the map from a campaign first.');
    if(!subhexShown)GHMapHost.setScale('local');
    picking=null;hint.hidden=true;
    const request=++epoch;
    selected=point;
    frame('Campaign dungeons','Loading campaign…');
    try{
      const {sites,uid}=await CampaignDungeons.context();
      const [snap,records]=await Promise.all([sites.orderBy('name').get({source:'server'}),E.list()]);
      if(request!==epoch||uid!==ADNDParty.me())return;
      owner=uid;
      const entries=new Map(records.map(r=>[r.site,r]));
      rows=snap.docs.map(doc=>({id:doc.id,data:doc.data(),entry:entries.get(doc.id)||{revision:0,cell:null}}));
      scheduleSubhexLayer();
      if(dlg.open)list(message);
    }catch(e){
      if(request!==epoch)return;
      rows=[];owner=null;scheduleSubhexLayer();
      if(dlg.open)el('error').textContent=error(e);
    }
  }
  // Consult the resolved map, including scenes the GM moved, rather than
  // assuming a fixed position for a particular dungeon or a particular name.
  function occupants(c,except){
    if(!c)return '';
    const scene=siteAtCell(c.Q,c.R);
    const names=rows.filter(r=>r.id!==except&&same(r.entry.cell,c))
      .map(r=>r.entry.details?.label||r.data.name);
    if(scene)names.unshift(scene.name||scene.scene||'a mapped site');
    return names.join(', ');
  }
  function list(message=''){
    frame('Campaign dungeons','<p id="md-spot"></p><div class="md-actions"><button class="md-main" id="md-new">+ New dungeon</button>'+
      '<button id="md-refresh">Refresh</button></div><p id="md-notice" role="status"></p><div id="md-list"></div>');
    el('spot').textContent=selected?'Selected · '+where(selected):'Choose a dungeon or create one, then select its entrance on the map.';
    el('notice').textContent=message;
    el('refresh').onclick=()=>open(selected);
    el('new').onclick=()=>form(null,selected);
    if(!rows.length)el('list').textContent='No campaign dungeons yet.';
    const here=r=>!!same(r.entry.cell,selected);
    for(const row of [...rows].sort((a,b)=>Number(here(b))-Number(here(a)))){
      const {data,entry}=row;
      const line=document.createElement('section');
      line.innerHTML='<div><strong></strong><small></small></div><button></button>';
      line.querySelector('strong').textContent=entry.details?.label||data.name;
      line.querySelector('small').textContent=(here(row)?'Here · ':'')+where(entry.cell)+(entry.cell?(entry.shared?' · Player maps':' · GM only'):'')+' · '+data.depth+' level'+(data.depth===1?'':'s');
      const sharedWith=occupants(entry.cell,row.id);
      if(sharedWith)line.querySelector('small').textContent+=' · Shares hex with '+sharedWith;
      const btn=line.querySelector('button');
      btn.textContent=entry.cell?'Edit':'Place';
      btn.onclick=()=>form(row,entry.cell||selected);
      el('list').append(line);
    }
  }
  function choose(done){
    if(!valid())return reset();
    if(!subhexShown)GHMapHost.setScale('local');
    dlg.close();hint.hidden=false;picking=done;
  }
  function finish(point){
    if(!picking)return;
    const done=picking;picking=null;hint.hidden=true;
    if(!valid())return reset();
    done(point);dlg.showModal();
  }
  hint.querySelector('button').onclick=()=>finish(null);
  document.addEventListener('keydown',e=>{
    if(picking&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();finish(null);}
  },true);
  function pick(e){
    if(!picking)return false;
    if(!subhexShown){GHMapHost.setScale('local');showToast('Select a 3-mile hex.');return true;}
    try{finish(at(e.clientX,e.clientY));}catch(err){showToast(err.message);}
    return true;
  }
  function contextMenu(menu,x,y){
    if(picking||preview()||!ADNDWhere.camp())return;
    let point;
    try{point=at(x,y);}catch{return;}
    const add=()=>{
      const btn=document.createElement('button');
      btn.className='hex-ctx-item md-context';
      btn.textContent='Campaign dungeons here';
      btn.onclick=()=>{closeHexContextMenu();open(point);};
      menu.append(btn);
      if(menu.isConnected)menu.style.top=Math.max(2,Math.min(y,innerHeight-menu.offsetHeight-4))+'px';
    };
    if(document.body.classList.contains('gh-gm')||valid())add();
    else if(ADNDParty.me())ADNDParty.ready().then(ok=>ok&&ADNDParty.isCampaignGM(ADNDWhere.camp()))
      .then(ok=>{if(ok&&menu.isConnected)add();}).catch(()=>{});
  }
  function form(row,point){
    const entry=row?.entry,info=entry?.details;
    const create=!row;
    frame(create?'New campaign dungeon':'Edit entrance',
      '<form id="md-form"><fieldset><div id="md-location"><strong></strong><div class="md-actions">'+
      '<button type="button" id="md-choose">Choose on map</button><button type="button" id="md-here">Use selected hex</button></div></div><p id="md-overlap" role="status" hidden></p>'+
      (create?'<label>Dungeon name<input id="md-name" required maxlength="60" pattern=".*\\S.*" placeholder="The Old Burial Grounds"></label>'+
      '<label>Dungeon size<select id="md-size"></select></label><div class="md-pair">'+
      '<label>Levels<input id="md-depth" type="number"></label><label>Rooms per level<input id="md-rooms" type="number"></label></div>'+
      '<small id="md-plan"></small><details><summary>Generation seed</summary><label>Seed<input id="md-seed" required maxlength="64" pattern="[a-zA-Z0-9_\\-]+"></label></details>':
      '<p id="md-recipe"></p><label>Entrance label<input id="md-label" maxlength="60"></label>')+
      '<label>Entrance type<select id="md-kind"></select></label><label class="md-share"><input type="checkbox" id="md-share"> Show on player maps</label><small>Shares the label (or dungeon name), entrance type and location with campaign members, including in unexplored country.</small><label>GM notes<textarea id="md-notes" maxlength="1000" rows="3"></textarea></label>'+
      '<div class="md-actions"><button class="md-main" id="md-save"></button><button type="button" id="md-back">Back</button>'+
      (entry?.cell?'<button type="button" id="md-clear">Remove entrance</button>':'')+'</div></fieldset></form>');
    const f=el('form');
    const location=c=>{
      if(c)point=c;
      el('location').querySelector('strong').textContent=where(point);
      const others=occupants(point,row?.id);
      el('overlap').hidden=!others;
      el('overlap').textContent=others?'This hex already contains '+others+'. Choose another hex to keep the entrances separate.':'';
      el('here').hidden=!selected||!!same(selected,point);
      el('save').textContent=!point?'Choose location':create?'Create & place':entry.cell&&!same(entry.cell,point)?'Move & save':'Save entrance';
    };
    location(point);
    el('choose').onclick=()=>choose(location);
    el('here').onclick=()=>location(selected);
    el('back').onclick=()=>list();
    for(const [k,v] of Object.entries(kinds))el('kind').add(new Option(v,k));
    el('kind').value=info?.kind||'dungeon';
    el('share').checked=!!entry?.shared;
    el('notes').value=info?.notes||'';
    if(create){
      for(const [k,v] of Object.entries(D.sizes))el('size').add(new Option(v.name,k));
      el('size').value='caves';
      el('seed').value=crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
      const update=()=>{
        try{
          const p=D.plan(el('seed').value,el('size').value,el('rooms').value,el('depth').value);
          el('plan').textContent='Room targets by level · '+p.targets.join(' / ')+' · Leave blank to roll within range.';
        }catch{el('plan').textContent='Choose values within the preset ranges.';}
      };
      el('size').onchange=()=>{
        for(const key of ['depth','rooms']){
          const input=el(key),[low,high]=D.sizes[el('size').value][key];
          input.min=low;input.max=high;input.placeholder=low+'–'+high;
          input.value=low===high?low:'';input.readOnly=low===high;
        }
        update();
      };
      el('size').onchange();f.oninput=update;el('name').focus();
    }else{
      const d=row.data;
      el('recipe').textContent=[d.name,D.sizes[d.size]?.name,d.depth+' levels',d.rooms?d.rooms+' rooms per level':'Rolled rooms','Seed '+d.seed].join(' · ');
      el('label').value=info?.label||'';el('label').placeholder=d.name;
    }
    async function save(remove){
      if(busy)return;
      if(!valid())return reset();
      if(!point&&!remove)return choose(location);
      if(!remove&&!same(entry?.cell,point)){
        const others=occupants(point,row?.id);
        if(others&&!confirm('This hex already contains '+others+'. Place both here?'))return;
      }
      const data={...point,shared:el('share').checked,details:{label:el('label')?.value||'',kind:el('kind').value,notes:el('notes').value}};
      const request=epoch;
      busy=true;f.querySelector('fieldset').disabled=true;el('close').disabled=true;
      el('error').textContent='Saving…';
      try{
        if(remove)await E.clear(row.id,entry.revision);
        else if(create)await CampaignDungeons.create(el('name').value,el('seed').value.trim(),el('size').value,el('rooms').value,el('depth').value,data);
        else await E.place(row.id,data,entry.revision);
      }catch(e){
        if(request===epoch)el('error').textContent=error(e);
        return;
      }finally{
        if(request===epoch){busy=false;f.querySelector('fieldset').disabled=false;el('close').disabled=false;}
      }
      if(request===epoch)open(remove?null:point,remove?'Entrance removed. Dungeon and floors retained.':'Entrance saved.');
    }
    f.onsubmit=e=>{e.preventDefault();save(false);};
    if(el('clear'))el('clear').onclick=()=>{
      if(confirm('Remove the entrance to '+row.data.name+'? The dungeon, notes and saved floors will remain.'))save(true);
    };
  }
  function facts(c,party=false){
    if(!subhexShown)return '';
    const list=pins(c);
    return list.length?'<div class="md-facts">'+list.map(m=>rcEsc(m.label)+' · '+kinds[m.kind]).join('<br>')+
      (party?'<br><button type="button" data-rc="dungeons">View entrances</button>':'')+'</div>':'';
  }
  async function enter(m,button){
    if(unfitTraveller())return;
    const id=activePcId();
    const ready=()=>id&&activePcId()===id&&pins(m.cell).includes(m)&&same(partySub(),m.cell)&&
      !journeyBusy()&&mapPlayFree()&&!preview()&&dlg.open;
    if(!ready())return showToast('Stop at this entrance with your character first.');
    const loc=ADNDWhere.get(id),c=m.cell;
    if(loc?.kind!=='world'||loc.col!==c.col||loc.row!==c.row||(loc.sub&&loc.sub!==keyOf(c))){
      el('status').textContent='Travel to this entrance with your active character first.';return;
    }
    button.disabled=true;
    try{
      // Older travel saves may still use the displayed default cell.
      if(!loc.sub)ADNDWhere.setWorld(id,c.col,c.row,loc.hex,undefined,keyOf(c));
      if(window.GCCMapOwner)return GCCMapOwner.dungeon(m.site);
      await window.GHSave?.flush?.();
      await window.GCCSync?.flushPendingSaves?.();
      if(window.GHSave?.warning?.()||window.GHSave?.conflict?.())throw Error("Travel save pending");
      if(!ready())return;
      location.replace(ADNDWhere.link('adnd-game.html?enter=1&dungeonSite='+encodeURIComponent(m.site),id));
    }catch(e){el('status').textContent='Unable to save travel. Please retry.';button.disabled=false;}
  }
  function activate(e){
    if(!subhexShown||!mapPlayFree()||journeyBusy()||e.shiftKey||picking||window.GHKnowledge?.preview)return false;
    const target=document.elementsFromPoint(e.clientX,e.clientY).find(n=>n.dataset?.dungeonCell);
    if(!target)return false;
    const list=published.get(target.dataset.dungeonCell);
    if(!list?.length||viewer!==ADNDParty.me())return false;
    return visit(list[0].cell);
  }
  function visit(point){
    const list=pins(point);
    if(!list.length||!subhexShown||preview()||!mapPlayFree()||journeyBusy())return false;
    const c=list[0].cell,here=same(partySub(),c);
    frame(list.length===1?'Dungeon entrance':'Dungeon entrances',
      '<div id="md-visit"><p></p><div id="md-sites"></div><p id="md-status"></p>'+
      '<div class="md-actions"><button id="md-route" class="md-main">Plan route</button>'+
      '<button id="md-done">Close</button></div></div>');
    el('visit').dataset.cell=keyOf(c);
    el('visit').querySelector('p').textContent=where(c);
    for(const m of list){
      const line=document.createElement('section');
      const name=document.createElement('strong'),type=document.createElement('small');
      name.textContent=m.label;type.textContent=kinds[m.kind];line.append(name,type);
      if(here&&activePcId()){
        const button=document.createElement('button');
        button.type='button';button.className='md-main';button.textContent='Enter dungeon';
        button.onclick=()=>enter(m,button);
        line.append(button);
      }
      el('sites').append(line);
    }
    el('status').textContent=here?'Your party is at this entrance.':!onFoot()?'Switch to foot travel to plan a route.':'Review the route before starting your journey.';
    el('route').hidden=!here&&!onFoot();
    if(here)el('route').textContent='Party & location';
    el('done').onclick=()=>dlg.close();
    el('route').onclick=()=>{
      dlg.close();
      if(!pins(c).length||journeyBusy()||!mapPlayFree())return;
      if(same(partySub(),c))return openPartyCard();
      if(here||!onFoot())return;
      const share=subhexDest?.share;
      if(!openDestAt(0,0,false,c))return showToast('No route available from this location.');
      if(share&&subhexDest){subhexDest.share=share;shareWalk(subhexDest);}
    };
    return true;
  }
  function paint(group,r,box,occupied){
    const cells=new Map();
    if(viewer===ADNDParty.me())for(const [key,list] of published)cells.set(key,list[0]);
    if(valid())for(const {entry,data} of rows){
      const c=entry.cell;
      if(c&&!cells.has(keyOf(c)))cells.set(keyOf(c),{cell:c,label:entry.details?.label||data.name,kind:entry.details?.kind});
    }
    for(const [key,{cell:c,label,kind='dungeon'}] of cells){
      const list=pins(c);
      const xy=GCCSubhexData.subhexSvgCenter(c.Q,c.R);
      if(xy.x<box.minX||xy.x>box.maxX||xy.y<box.minY||xy.y>box.maxY)continue;
      const p=mapToStage(xy.x,xy.y);
      const pin=document.createElementNS(group.namespaceURI,'g');
      pin.setAttribute('class','md-pin');
      pin.setAttribute('transform','translate('+p.x+' '+p.y+') scale('+(r*.075)+')');
      pin.innerHTML='<title></title><circle r="9" fill="#392715" stroke="#ffe495"/><path fill="#ffdb87" d="M-5 5V0a5 5 0 0 1 10 0v5H2V0a2 2 0 0 0-4 0v5Z"/>';
      const glyph={cave:'M-7 4L-3 -4L2 -6L7 4H3L1 -1H-1L-3 4Z',
        mine:'M-6 -5H6V-3H5V6H3V-3H-3V6H-5V-3H-6Z',
        tower:'M-5 -6H-3V-4H-1V-6H1V-4H3V-6H5V-2H4V5H1V2H-1V5H-4V-2H-5Z',
        ruin:'M-6 5V-4H-3V-1H0V2H2V-5H6V5Z',
        tomb:'M-6 5V3H-4V-2A4 4 0 0 1 4 -2V3H6V5Z'}[kind];
      if(glyph)pin.querySelector('path').setAttribute('d',glyph);
      pin.querySelector('title').textContent=label;
      const mark=document.createElementNS(group.namespaceURI,'g');
      mark.setAttribute('class','md-pin');
      if(list.length){
        mark.dataset.dungeonCell=key;
        const caption=list.length>1?label+' +'+(list.length-1):label;
        subhexLabel(mark,p.x,p.y,r,caption,occupied);
        for(const node of [pin,mark.querySelector('text')])if(node)node.dataset.dungeonCell=key;
        if(list.length>1){
          const count=document.createElementNS(group.namespaceURI,'text');
          count.textContent=list.length;
          count.setAttribute('x',5);count.setAttribute('y',-4);
          count.setAttribute('style','font:bold 10px Georgia;fill:white;stroke:#231607;stroke-width:2;paint-order:stroke');
          pin.append(count);
        }
      }
      mark.append(pin);group.append(mark);
    }
  }
  return {open,contextMenu,pick,paint,sync,activate,facts,visit,get choosing(){return !!picking;}};
})();
