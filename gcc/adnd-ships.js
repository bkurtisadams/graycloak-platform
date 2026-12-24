// Campaign Ships — shared by the scene and map sidebars. Only GMs and explicitly authorized owners read checkpoints.
(function(root){
  'use strict';
  const fleet=root.GCCFleet;
  let actors=[];
  const templates=GCCSeafaring.SHIP_TEMPLATES;
  const vessel=id=>templates.find(t=>t.id===id);
  const ports=()=>root.GCCVoyage?.ports?.()||GCCPorts.list();
  const waterName=id=>({river:'River',lake:'Lake',openWater:'Open water',coastal:'Coastal'})[id]||'Coastal';
  const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const opt=(v,label,selected)=>'<option value="'+esc(v)+'"'+(selected?' selected':'')+'>'+esc(label)+'</option>';
  const btn=(key,label,primary=false)=>'<button type="button" data-ship-action="'+key+'" class="'+(primary?'ship-primary':'ship-secondary')+'">'+label+'</button>';
  function fresh(id,name,kind,port,capt,complement,ownerIds){
    const t=vessel(kind);
    if (!t||!name.trim()||!port||!id) throw Error('Choose a ship name, type and starting port.');
    const clock={sday:1,smonth:0,syear:576,stime:'08:00'};
    const at=root.GCCSession?.minute?.();
    if(Number.isSafeInteger(at)&&at>=0&&root.GHWeatherTables){
      let day=Math.floor(at/1440)%364,month=0;
      while(day>=GHWeatherTables.months[month].days)day-=GHWeatherTables.months[month++].days;
      Object.assign(clock,{sday:day+1,smonth:month,syear:Math.floor(at/(364*1440)),
        stime:[Math.floor(at%1440/60),at%60].map(n=>String(n).padStart(2,'0')).join(':')});
    }
    return {revision:0,ownerIds,routeLegs:[],voyage:null,
      asset:{type:'ship',id,name:name.trim(),captain:capt,location:port,conditionPct:100,
        linkedVentureId:id==='asset_surprise'?'venture_surprise':'venture_'+id},
      setup:{capt,ship:kind,hull:t.hull,speed:t.dailySail,complement,crew:'average',quality:'average',
        nav:12,sail:12,smuggle:4,windexp:'reduced',...clock}};
  }
  let host,key,store,manager,ships,pcs,selected,epoch=0,accounts=[],assigned=null;
  const maySail=s=>manager||fleet.operates(s,ADNDParty.me(),assigned);
  function convertSloop(data){
    const c=data.asset.voyageCondition,m=data.economy?.manifest;
    if(data.voyage||data.previousPassage||c?.shipSank||data.asset.conditionPct===0)
      throw Error('Complete or restore the existing passage before converting a sound ship in port.');
    if(m?.contracts?.length)throw Error('Complete outstanding contracts before conversion.');
    if((m?.cargo||[]).reduce((n,l)=>n+Number(l.loads),0)>16)
      throw Error('Unload excess cargo before converting. The sloop holds 16 loads.');
    const damage=c?.hullMax!=null?c.hullMax-c.hullCurrent:Math.round(24*(100-data.asset.conditionPct)/100);
    if(!Number.isFinite(damage)||damage<0||damage>=24)throw Error('Repair the hull before converting.');
    const t=vessel('sloop');
    Object.assign(data.setup,{ship:t.id,hull:t.hull,speed:t.dailySail,capt:'Beldan',complement:c?.crewRequired||data.setup.complement||20});
    data.asset.captain='Beldan';
    if(data.roster && data.roster.members[0]?.name!=='Beldan')
      data.roster.members[0]={role:'Captain',name:'Beldan',job:'Fighter',level:6,status:'Aboard',skills:[]};
    data.officers={...data.officers,captainClass:'Fighter',captainLevel:6};
    if(c)Object.assign(c,{hullMax:24,hullCurrent:24-damage});
    data.asset.conditionPct=Math.round(100*(24-damage)/24);
    if(m)m.holdCapacityLoads=16;
    return data;
  }
  const identity=()=>JSON.stringify([fleet.identity(),GCCSession.active()]);
  const ownerName=id=>pcs.find(p=>p.charId===id)?.name||id;
  function show(html){
    host.innerHTML='<div class="ship-index">'+html+'<small role="status"></small></div>';
    host.scrollTop=0;
  }
  function notice(text){host.querySelector('[role=status]').textContent=text;}
  function directory(){
    selected=null;
    const pc=String(GCCSession.active()||'');
    const rows=ships.map((s,i)=>{
      const mine=s.ownerIds.includes(manager?pc:assigned);
      return '<button type="button" class="person" data-ship-action="view" data-index="'+i+'"><span class="seal">⚓</span><span><b>'+esc(s.name)+'</b>'+
        (mine?' · Yours':'')+'<small>'+esc(s.card?[s.card.port,s.card.status].join(' · '):'Registered')+'</small></span></button>';
    });
    const surprise=ships.some(s=>s.shipId==='asset_surprise'||s.name.trim().toLowerCase()==='surprise');
    show('<div class="ship-line"><section>Campaign ships</section>'+btn('refresh','Refresh')+'</div>'+
      (rows.join('')||'<p>No ships registered yet.</p>')+btn('ports','Browse ports')+
      (manager?(!surprise?btn('surprise','Set up Surprise',true):'')+btn('new','New ship')+
        '<small>Fresh registration leaves local voyages untouched. Use Voyage Simulator → Setup to import an existing voyage.</small>':
        '<small>Ask the campaign owner or GM to register or change a ship.</small>'));
  }
  const line=(label,value)=>'<dt>'+label+'</dt><dd>'+esc(value)+'</dd>';
  function docked(name){
    return ships.map((s,index)=>({s,index})).filter(({s})=>s.card?.port===name && s.card.status!=='Lost');
  }
  function portDirectory(){
    selected=null;
    const rows=ports().map(p=>{
      const n=docked(p.name).length;
      return '<button type="button" class="port-row" data-ship-action="port" data-port="'+esc(p.name)+'"><b>'+esc(p.name)+'</b>'+
        '<small>'+esc(p.hex)+' · '+waterName(p.water)+(n?' · '+n+' docked':'')+'</small></button>';
    });
    show('<div data-port-view>'+btn('back','‹ All ships')+'<section>Mapped ports</section>'+
      (rows.join('')||'<small>No mapped ports on this device.</small>')+'</div>');
  }
  function portSheet(name){
    const p=ports().find(row=>row.name===name);
    if(!p)return portDirectory();
    selected=null;
    const m=p.market;
    const rows=docked(name).map(({s,index})=>'<button type="button" class="port-row" data-ship-action="view" data-index="'+index+'"><b>⚓ '+esc(s.name)+'</b><small>'+esc(s.card.captain)+' · '+esc(s.card.status)+'</small></button>');
    show('<div data-port-view="'+esc(name)+'">'+btn('ports','‹ All ports')+'<h3>'+esc(name)+'</h3><dl>'+
      line('World hex',p.hex)+line('Waters',waterName(p.water))+line('Market',m?.rank||'No market data')+
      (m?line('Base customs',m.customsPct+'%'):'')+'</dl>'+
      (m?'<p>'+esc(m.moorageNote)+'</p><small>The rate rolled on arrival takes precedence.</small>':'')+
      (p.source==='placed'?'<small>Placed on this device.</small>':'')+
      '<section>Campaign ships here</section>'+(rows.join('')||'<small>No reported arrivals.</small>')+'</div>');
  }
  function routePicker(data){
    if(!data||data.voyage||data.asset.voyageCondition?.shipSank||data.asset.conditionPct===0)return '';
    if(data.routeLegs?.length && data.routeLegs[0].from!==data.asset.location)
      return '<small>The saved plan starts at another port. Open Voyage → Route and clear the old plan to sail from '+esc(data.asset.location)+'.</small>';
    const stops=ports(), from=data.routeLegs?.at(-1)?.to||data.asset.location;
    if(!stops.some(p=>p.name===from))return '<small>Locate '+esc(from)+' in Voyage → Route → Port setup first.</small>';
    const choices=stops.filter(p=>p.name!==from);
    if(!choices.length)return '';
    return '<div class="ship-stop"><label>Next stop from '+esc(from)+'<select aria-label="Next port">'+
      choices.map(p=>opt(p.name,p.name,from==='Verbobonc'?p.name==='Dyvers':from==='Dyvers'&&p.name==='City of Greyhawk')).join('')+
      '</select></label>'+btn('plan','Preview route',true)+'<small>Review the distance on the map before adding this leg.</small></div>';
  }
  function report(r){
    return '<details open><summary>Latest captain’s report</summary><p>'+esc(r.route)+'</p><dl>'+
      line('Captain',r.captain)+line('Dates',r.start+' – '+r.end)+line('Final port',r.port)+
      line('Passage',r.days+' days · '+Math.round(r.miles)+' mi')+line('Hull',r.hull+'/'+r.maximum)+
      line('Treasury',r.balance+' gp')+line('Accounts',r.posted+' posted · '+r.pending+' pending')+'</dl>'+
      (r.accounts?.length?'<details><summary>Accounts & contracts</summary>'+r.accounts.map(line=>'<p>'+esc(line)+'</p>').join('')+'</details>':'')+'</details>';
  }
  function sheet(s,data){
    selected={s,data};
    const c=data?fleet.card(data):s.card;
    const books=data?.economy;
    const lots=books?.manifest?.cargo||[];
    const loads=(books?.manifest?.contracts||[]).reduce((n,c)=>n+c.loads,0)+lots.reduce((sum,l)=>sum+l.loads,0);
    const contact=data?.voyage?.pendingEncounter;
    const condition=data?.voyage||data?.asset.voyageCondition;
    const stores=condition?.stores;
    const lost=c?.status==='Lost'||condition?.shipSank||data?.asset.conditionPct===0;
    const launchLabel=lost?(data?.voyage?.recovery&&data.voyage.recovery.phase!=='closed'?'Recover survivors':
      data?.voyage?.recovery?'Survivor report':'View loss & ledger'):
      contact?'Resolve encounter':data?.voyage?'Resume voyage':'Open Voyage';
    const names=s.ownerIds.map(ownerName).join(', ')||'Campaign';
    const readers=Object.values(data?.journalReaders||data?.operators||{});
    const missing=s.ownerIds.filter(id=>!readers.includes(id)).map(ownerName);
    show(btn('back','‹ All ships')+'<h3>'+esc(s.name)+'</h3>'+
      '<dl>'+line('Owners',names)+(c?line('Status',c.status)+line('Location',c.port)+
      line('Vessel',vessel(c.vessel)?.name||c.vessel||'Unspecified')+line('Captain',c.captain)+
      line('Hull',c.hull)+line('Crew',c.crew)+
      (contact?line('Contact',contact.name+(contact.range!=null?' · '+contact.range+' yd':'')):'')+
      (data?.survivorReport?line('Survivors',data.survivorReport):'')+
      (condition?.crewLost?line('Total lost',condition.crewLost):'')+
      (stores?line('Rations',stores.rations+' · '+(condition.crewAboard?Math.floor(stores.rations/condition.crewAboard):0)+' full days')+
        line('Pay due',Math.floor(stores.earned/30)+' gp'):'')+
      (condition?.brokenMast?line('Mast','Broken'):'')+(condition?.leaking?line('Beams','Leaking'):'')+
      (lost?'':(c.vessel==='sloop'?line('Sail','5 mph · 7 max')+line('Watches',GCCSeafaring.sloopWatch(condition?.crewAboard??data?.setup.complement??parseInt(c.crew)).label):line('Sail rating',c.speed||'Unknown'))):'')+'</dl>'+
      (c&&ports().some(p=>p.name===c.port)?'<button type="button" class="ship-secondary" data-ship-action="port" data-port="'+esc(c.port)+'">View port · '+esc(c.port)+'</button>':'')+
      (data?'<dl>'+line('Treasury',books?books.treasuryGp.toLocaleString()+' gp':'Open trade to set up')+
        line('Hold',books?loads+' loads':'—')+line('Ledger',books?books.transactions.length+' entries':'—')+'</dl>'+
        (contact||lost?'':btn('trade','Trade &amp; ledger')):'')+
      (manager&&missing.length?'<p>Missing journal access for '+esc(missing.join(', '))+'. Link their accounts under Edit ship &amp; owners before completing the voyage.</p>':'')+
      (manager||(assigned&&s.journalReaders?.[ADNDParty.me()]===assigned)||maySail(s)?btn('reports','Private voyage journal'):'')+
      (data?.lastReport?report(data.lastReport):'')+
      (manager&&!lost&&!contact?btn('officers','Manage officers'):'')+
      (data?.roster?'<details><summary>Officers · '+(data.roster.enabled?'Roster checks':'Manual checks')+'</summary>'+
        '<div class="off-review">'+esc(GCCOfficers.commandText(data.roster,data.setup.ship,condition?.crewAboard??data.setup.complement))+'</div><dl>'+
        data.roster.members.map(o=>line(o.role,[o.name,o.job,o.level,o.status,...o.skills.map(k=>GCCOfficers.skills[k]?.[0])].filter(Boolean).join(' · '))).join('')+
        line('Sailors',data.officers?.sailors||'Names unrecorded')+'</dl></details>':data?.officers?'<details><summary>Officers & crew</summary><dl>'+
        line('Captain',[data.asset.captain,data.officers.captainClass,data.officers.captainLevel].filter(Boolean).join(' '))+
        line('First mate',data.officers.mate||'Unrecorded')+line('Other officer',data.officers.other||'Unrecorded')+
        line('Sailors',data.officers.sailors||'Names unrecorded')+'</dl></details>':'')+
      routePicker(data)+
      (data?btn('launch',launchLabel,!!data.voyage):s.ownerIds.includes(assigned)?'<small>Ask the GM to enable operating access for your account.</small>':'')+
      (manager&&!lost&&!data.voyage&&!data.previousPassage&&data.setup.ship!=='sloop'&&(s.shipId==='asset_surprise'||s.name.trim().toLowerCase()==='surprise')?btn('convert','Convert Surprise to sloop'):'')+
      (!c?'<small>A GM can publish the ship details by saving the sheet.</small>':'')+
      (manager?(lost?'':btn('edit','Edit ship & owners'))+
        (data.voyage&&!data.voyage.shipSank&&!data.previousPassage?btn('restart','Set a new starting port'):'')+
        (!lost&&data.previousPassage&&!data.voyage?btn('undo','Restore previous voyage'):''):'')+
      '<small>Revision '+s.revision+'</small>');
  }
  function form(mode){
    const data=selected?.data,asset=data?.asset,setup=data?.setup;
    const initial=mode==='surprise',restart=mode==='restart',create=!data;
    const ids=data?.ownerIds||[];
    const options=pcs.slice();
    for(const id of ids) if(!pcs.some(p=>p.charId===id))options.push({charId:id,name:'Unavailable PC · '+id});
    const choices=options.map(p=>'<label class="ship-check"><input type="checkbox" name="owner" value="'+esc(p.charId)+'"'+(ids.includes(p.charId)?' checked':'')+'> '+esc(p.name)+'</label>').join('');
    const officers=data?.officers||{};
    const field=(key,label,def='')=>'<label>'+label+'<input name="'+key+'" maxlength="100" value="'+esc(officers[key]??def)+'"></label>';
    const grants=accounts.map((u,i)=>'<label class="ship-check"><input type="checkbox" name="grant" value="'+i+'" '+
      (data?.operators?.[u.uid]===u.pc?'checked':'')+'><span>'+esc(ownerName(u.pc))+' · '+esc(u.name)+'<br><small style="overflow-wrap:anywhere">'+esc(u.uid)+'</small></span></label>').join('');
    const readers=accounts.map((u,i)=>'<label class="ship-check"><input type="checkbox" name="reader" value="'+i+'" '+
      (data?.journalReaders?.[u.uid]===u.pc?'checked':'')+'><span>'+esc(ownerName(u.pc))+' · '+esc(u.name)+'<br><small style="overflow-wrap:anywhere">'+esc(u.uid)+'</small></span></label>').join('');
    const list=ports().map(p=>p.name);
    const port=asset?.location||'Verbobonc';
    if (asset && !restart && !list.includes(port)) list.unshift(port);
    show(btn('cancel','‹ Back')+'<section>'+(create?'Register ship':restart?'New starting port':'Edit ship')+'</section>'+
      '<form data-mode="'+mode+'">'+
      (restart?'<p>This stops the current voyage and clears its route. Hull damage and crew losses remain. Starting another voyage will discard this recovery copy.</p>':
        '<label>Ship name<input name="shipName" required maxlength="120" value="'+esc(asset?.name||(initial?'Surprise':''))+'"></label>'+
        (create?'<label>Vessel<select name="kind">'+templates.map(t=>opt(t.id,t.name,t.id===(initial?'sloop':'merchantman'))).join('')+'</select></label>':'')+
        '<label>Captain<input '+(data?.roster?'readonly ':'')+'name="capt" maxlength="40" required value="'+esc(data?.voyage?.captain||setup?.capt||asset?.captain||(initial?'Beldan':'Hired Captain'))+'"></label>'+
        (create?'<label>Full crew<input name="crew" type="number" min="1" max="10000" value="'+(initial?'20':'')+'" placeholder="Optional"></label>':''))+
      (restart?'':'<details '+(initial?'open':'')+'><summary>Officers & crew</summary>'+
        (data?.roster?'<small>Use Manage officers to edit the command roster.</small>':field('captainClass','Captain class',initial?'Fighter':'')+field('captainLevel','Captain level',initial?'6':'')+
        field('mate','First mate · name and level')+field('other','Other officer · role, name and level'))+
        '<label>Sailor names · one per line<textarea style="box-sizing:border-box;width:100%" name="sailors" rows="3" maxlength="5000">'+esc(officers.sailors||'')+'</textarea></label>'+
        '<small>Sailors count toward watches. Officers are separate. The sloop needs 10 for day sailing or 20 for day and night.</small></details>')+
      (create||restart||(!data.voyage&&!data.asset.voyageCondition?.shipSank)?'<label>Starting port<select name="port">'+list.map(n=>opt(n,n,n===port)).join('')+'</select></label>':'')+
      (restart?'':'<fieldset><legend>PC owners</legend>'+ (choices||'<small>No campaign PCs found. Add PCs to this campaign, then refresh Ships.</small>')+
        '<small>Leave blank for campaign ownership.</small></fieldset><fieldset><legend>Operating access</legend><small>Verify the account ID and select the PC above. Grants control of sailing, cargo, treasury and ship records.</small>'+(grants||'<p>No assigned player accounts.</p>')+'</fieldset>'+
        '<fieldset><legend>Private voyage journal</legend><small>Operators receive reports automatically. Select other owners here to receive reports and collect their own dividends without operating the ship. New access applies to future voyages.</small>'+(readers||'<p>No assigned player accounts.</p>')+'</fieldset>')+
      (create?'<small>Starts in port with a full hull. Any local voyage, cargo and accounts stay separate.</small>':'')+
      (!restart&&data?.deckHealth?.length&&!data.voyage?.pendingEncounter?
        '<fieldset><legend>Voyage HP</legend><small>Confirm healing here. Lower HP on the character sheet takes precedence.</small>'+
        data.deckHealth.map((h,i)=>'<label>'+esc(h.name)+'<input required name="deckHp'+i+'" type="number" min="0" max="999" value="'+Number(h.hp)+'"></label>').join('')+'</fieldset>':'')+
      '<button class="ship-primary" type="submit">'+(create?'Register ship':restart?'Confirm new port':'Save ship')+'</button></form>');
  }
  function launch(id,to,trade=false){
    if (GCCSession.map) return fleet.launch(id,to,trade);
    const url=new URL(ADNDWhere.link('greyhawk-map.html',''),location.href);
    if(trade)url.searchParams.set('trade','1');
    url.searchParams.set('ship',id);if(to)url.searchParams.set('stop',to);url.hash='voyage';
    const at=GCCSession.minute?.();
    if(Number.isSafeInteger(at))url.searchParams.set('voyageAt',String(at));
    root.open(url.href,'_blank','noopener');
  }
  async function save(formEl){
    const f=new FormData(formEl),mode=formEl.dataset.mode;
    if(mode==='officers'){
      const data=structuredClone(selected.data);
      try{
        const roster=GCCOfficers.read(formEl,true),cap=roster.members[0];
        if(data.voyage?.pendingEncounter)throw Error('Resolve the encounter first.');
        data.roster=roster;
        data.asset.captain=data.setup.capt=cap.name;
        data.officers={...data.officers,captainClass:cap.job,captainLevel:cap.level};
        for(const v of [data.voyage,data.previousPassage?.voyage]){
          if(!v||v.pendingEncounter)continue;
          v.captain=cap.name;v.roster=structuredClone(roster);
        }
        return await commit(data);
      }catch(err){formEl.querySelector('[data-error]').textContent=err.message;throw err;}
    }
    const ids=f.getAll('owner'),port=f.get('port'),name=f.get('shipName')?.trim(),capt=f.get('capt')?.trim();
    if((!selected||mode==='restart'||(port&&port!==selected.data.asset.location))&&!ports().some(p=>p.name===port))
      throw Error('Choose a mapped starting port.');
    if(mode!=='restart'&&(!name||!capt)) throw Error('Enter a name and captain.');
    let data;
    if(!selected){
      const id=mode==='surprise'?'asset_surprise':'ship_'+crypto.randomUUID();
      data=fresh(id,name,f.get('kind'),port,capt,f.get('crew'),ids);
    }else{
      data=structuredClone(selected.data);
      if(mode==='restart'){
        data.previousPassage={voyage:data.voyage,routeLegs:data.routeLegs,location:data.asset.location};
        data.voyage=null;data.routeLegs=[];
      }else{
        data.asset.name=name;data.ownerIds=ids;
        data.deckHealth?.forEach((h,i)=>{
          if(f.has('deckHp'+i))h.hp=Number(f.get('deckHp'+i));
        });
        data.setup.capt=data.asset.captain=capt;
        if(data.voyage)data.voyage.captain=capt;
        if(data.previousPassage?.voyage)data.previousPassage.voyage.captain=capt;
      }
      if(port && port!==data.asset.location){data.asset.location=port;data.routeLegs=[];}
    }
    if(mode!=='restart'){
      if(data.roster)data.officers={...data.officers,sailors:String(f.get('sailors')||'').trim()};
      else data.officers=Object.fromEntries(['captainClass','captainLevel','mate','other','sailors'].map(k=>[k,String(f.get(k)||'').trim()]));
      if(!selected&&data.setup.ship==='sloop'&&!Number(data.setup.complement))throw Error('Enter the number of sailors aboard.');
      const chosen=f.getAll('grant').map(i=>accounts[Number(i)]);
      if(chosen.some(u=>!ids.includes(u.pc)))throw Error('Select the matching PC owner for each operating account.');
      const recipients=f.getAll('reader').map(i=>accounts[Number(i)]);
      if(recipients.some(u=>!ids.includes(u.pc)))throw Error('Select the matching PC owner for each journal account.');
      data.journalReaders=Object.fromEntries([...recipients,...chosen].map(u=>[u.uid,u.pc]));
      data.operators=Object.fromEntries(chosen.map(u=>[u.uid,u.pc]));
    }
    await commit(data);
  }
  async function commit(data){
    if (fleet.active?.asset.id===data.asset.id && (root.GCCVoyage?.state.active || fleet.blocked() || !await fleet.flush()))
      throw Error('Close the Voyage panel before editing this ship.');
    const token=epoch;
    const revision=await store.write(data);
    if(token!==epoch||identity()!==key)return;
    data.revision=revision;
    fleet.syncSheet(data);
    const s={shipId:data.asset.id,name:data.asset.name,operators:data.operators,journalReaders:data.journalReaders,ownerIds:data.ownerIds,revision,card:fleet.card(data)};
    ships=ships.filter(x=>x.shipId!==s.shipId).concat(s);
    sheet(s,data);notice('Saved to campaign.');
  }
  async function run(work){
    const token=++epoch;
    host.inert=true;
    try{await work(token);}
    catch(e){if(token===epoch)notice(fleet.message(e));}
    finally{if(token===epoch)host.inert=false;}
  }
  function refresh(){
    key=identity();selected=null;manager=false;ships=[];pcs=[];store=null;
    show(btn('refresh','Refresh ships'));
    run(async token=>{
      const c=GCCSession.campaign(),uid=ADNDParty.me(),pin=key;
      if(!c)throw Error('Open Play / Character Select from your campaign to see its ships.');
      if(!uid)throw Error('Sign in to see campaign ships.');
      notice('Loading campaign ships…');
      if(!await ADNDParty.ready())throw Error('Firestore unavailable. Refresh to retry.');
      const db=firebase.firestore();
      const repo=fleet.repository(db,c,uid,()=>firebase.firestore.FieldValue.serverTimestamp(),()=>identity()===pin);
      const gm=await ADNDParty.isCampaignGM(c);
      const players=gm?await db.collection('campaigns').doc(c).collection('players').get():null;
      const records=gm?(await db.collection('campaigns').doc(c).get()).data()?.characters||[]:[];
      const pc=gm?null:(await ADNDParty.myPlayer(c)).charId;
      const [list,owners]=await Promise.all([repo.list(),fleet.ownersFor(db,c,gm)]);
      if(token!==epoch||identity()!==pin)return;
      accounts=(players?.docs||[]).map(d=>({uid:d.id,pc:d.data().charId,name:d.data().displayName||d.data().name||'Account'})).filter(u=>u.pc);
      actors=records.map(rec=>({...rec?._ref,...rec})).filter(x=>x._id&&!x.isMount&&!x.isTeam)
        .map(x=>({...x,id:String(x._id),name:x.characterName||x.name||String(x._id),hp:x.hpCurrent??x.hp,thaco:x.thac0??x.thaco}));
      assigned=pc;
      store=repo;manager=gm;ships=list;pcs=owners;directory();
    });
  }
  function click(e){
    const b=e.target.closest('[data-ship-action]');
    if(!b)return;
    if(identity()!==key)return refresh();
    const a=b.dataset.shipAction;
    if(a==='refresh'||a==='back')return refresh();
    if(a==='reports')return root.GCCSidebar?.select('journal');
    if(a==='ports')return portDirectory();
    if(a==='port')return portSheet(b.dataset.port);
    if(a==='view')return run(async token=>{
      const s=ships[Number(b.dataset.index)];
      const data=maySail(s)?await store.read(s.shipId):null;
      if(token===epoch)sheet(data?{...s,revision:data.revision,name:data.asset.name,ownerIds:data.ownerIds}:s,data);
    });
    if(['plan','trade','launch'].includes(a)&&(!selected?.data||!maySail(selected.s)))return;
    if(a==='plan')return launch(selected.s.shipId,host.querySelector('.ship-stop select').value);
    if(a==='trade')return launch(selected.s.shipId,null,true);
    if(a==='launch')return launch(selected.s.shipId);
    if(!manager)return;
    if(a==='cancel')return selected?sheet(selected.s,selected.data):directory();
    if(a==='officers'&&selected?.data){
      show(btn('cancel','‹ Back to ship')+'<h3>'+esc(selected.s.name)+' · Officers</h3><form data-mode="officers"></form>');
      GCCOfficers.editor(host.querySelector('form'),selected.data,actors);
      return;
    }
    if(a==='convert'&&confirm('Convert to a 24 HP sloop with a 16-load hold and Captain Beldan (Fighter 6)? Existing crew count, damage, accounts and history remain.'))return run(()=>commit(convertSloop(structuredClone(selected.data))));
    if(a==='undo')return run(async()=>{
      const data=structuredClone(selected.data);
      const {voyage,routeLegs,location}=data.previousPassage;
      data.voyage=voyage;data.routeLegs=routeLegs;data.asset.location=location;
      delete data.previousPassage;
      await commit(data);
    });
    if(['new','surprise','edit','restart'].includes(a))form(a);
  }
  function mount(node){
    if(host===node && key===identity())return;
    if(!host && typeof GCCAuth!=='undefined')GCCAuth.onAuthChange(()=>{if(host&&key!==identity())refresh();});
    host=node;host.onclick=click;
    host.onsubmit=e=>{
      e.preventDefault();
      if(key!==identity())return refresh();
      if(manager)run(()=>save(e.target));
    };
    refresh();
  }
  // Refresh only visible read views, never replace an unfinished form.
  function update(){
    if(!host || !host.getClientRects().length || host.inert || host.querySelector('form') || key!==identity())return;
    const portView=host.querySelector('[data-port-view]');
    if(portView)return run(async token=>{
      const list=await store.list();
      if(token!==epoch)return;
      ships=list;
      const y=host.scrollTop;
      if(portView.dataset.portView)portSheet(portView.dataset.portView);
      else portDirectory();
      host.scrollTop=y;
    });
    if(!selected)return refresh();
    const id=selected.s.shipId,stop=host.querySelector('.ship-stop select')?.value;
    run(async token=>{
      const list=await store.list();
      const s=list.find(row=>row.shipId===id);
      if(token!==epoch||!s)return;
      const data=maySail(s)?await store.read(id):null;
      if(token===epoch){
        ships=list;sheet(data?{...s,name:data.asset.name,ownerIds:data.ownerIds,revision:data.revision}:s,data);
        const pick=host.querySelector('.ship-stop select');
        if(pick&&[...pick.options].some(o=>o.value===stop))pick.value=stop;
      }
    });
  }
  root.addEventListener?.('focus',update);
  root.addEventListener?.('gcc:ship-saved',update);
  root.GCCShips={mount,fresh,update,convertSloop};
})(globalThis);
