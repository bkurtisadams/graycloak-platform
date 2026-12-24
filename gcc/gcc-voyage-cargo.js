// gcc-voyage-cargo.js v0.3.2 - Port Markets + Cargo Manifest for GCC Voyage
// v0.2.2: per-sale customs uses the port call's rolled 2d10% rate
//   (GCCVoyage.customsRatePct) when one is active at this port; the
//   per-port customsPct is the fallback outside a voyage port call.
// v0.2.1: customsGp consults GCCVoyage.customsStatus(port) — a successful
//   Smuggling check in the port-call flow waives per-sale customs here.
// v0.2.0: replace the wide market/manifest tables (min-width 720/820px)
//   with stacked lot cards so the Voyage tab fits the panel's new 500px
//   default width without horizontal scrolling. Summary tiles and the hold
//   row respond to panel width via container queries (2x2 tiles narrow,
//   4-across when the panel is resized wider).
// Campaign stock is checked in the ship transaction.
//
// Rules model notes from Oops, I'm at Sea / 1e AD&D seafaring trade:
// - One cargo load is 10,000 cn.
// - Speculation trade can use generic cargo base types rather than tracking
//   exact commodities: Primitive (50 gp), Consumer (150 gp), Comfort (250 gp),
//   Fine (400 gp), and Precious (2,000 gp) per load.
// - Customs are normally assessed when unloading/selling cargo.
//
// This slice keeps the bookkeeping practical: buy and sell are explicit
// actions, each posts to Finance, and the manifest is keyed to the selected
// Finance ship/asset.

(function(){
  if (typeof window === 'undefined') return;

  const VERSION = '0.3.2';
  let STORAGE_KEY = 'gcc.voyage.cargo.v1';
  const LOAD_CN = 10000;
  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => Array.from(root.querySelectorAll(sel));
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const gp = n => `${Math.round(Number(n || 0)).toLocaleString()} gp`;
  const pct = n => `${Number(n || 0).toLocaleString()}%`;
  const uid = (prefix='id') => `${prefix}_${Math.random().toString(36).slice(2,8)}_${Date.now().toString(36)}`;
  const clone = obj => obj == null ? obj : JSON.parse(JSON.stringify(obj));

  const CARGO_TYPES = {
    primitive: { name:'Primitive Goods', baseGp:50, desc:'Raw, coarse, bulky, or frontier goods.' },
    consumer:  { name:'Consumer Goods',  baseGp:150, desc:'Common finished goods for settled ports.' },
    comfort:   { name:'Comfort Goods',   baseGp:250, desc:'Better goods, household comforts, and urban staples.' },
    fine:      { name:'Fine Goods',      baseGp:400, desc:'High-quality wares, craft goods, cloth, wine, tools.' },
    precious:  { name:'Precious Goods',  baseGp:2000, desc:'Rare, compact, luxury, magical, or high-risk cargo.' }
  };

  const PORT_MARKETS = GCCPorts.markets;
  const DEFAULT_PORT = 'City of Greyhawk';
  const DEFAULT_HOLD_LOADS = 20;
  const SHIP_HOLD_LOADS = {
    sailing_boat:2,
    rowboat:0,
    outrigger:1,
    keelboat:6,
    longship:20,
    cog:40,
    sailing_ship:20,
    sloop:16,
    merchantman:40,
    caravel:10,
    galley_large:30,
    galley_war:6,
    dromond:30,
    old_pirate_ship:20
  };

  let store = loadStore();
  let renderQueued = false;
  let observer = null;

  function loadStore(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      const next = Object.assign({ version:1, manifests:{} }, parsed || {});
      next.manifests = (next.manifests && typeof next.manifests === 'object' && !Array.isArray(next.manifests)) ? next.manifests : {};
      Object.values(next.manifests).forEach(migrateManifest);
      return next;
    } catch (err){
      console.warn('[voyage-cargo] failed to load cargo store', err);
      return { version:1, manifests:{} };
    }
  }

  function saveStore(){
    try { if(!window.GCCFleet?.active)localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); }
    catch (err){ console.warn('[voyage-cargo] failed to save cargo store', err); }
    try { document.dispatchEvent(new CustomEvent('gcc:voyage-cargo:changed', { detail:{ state:clone(store) } })); }
    catch (err){ /* ignore */ }
  }

  function migrateManifest(m){
    if (!m) return m;
    m.holdCapacityLoads = Math.max(0, Math.round(Number(m.holdCapacityLoads ?? DEFAULT_HOLD_LOADS)));
    m.cargo = Array.isArray(m.cargo) ? m.cargo : [];
    m.cargo.forEach(lot => {
      lot.id = lot.id || uid('cargo');
      lot.cargoId = CARGO_TYPES[lot.cargoId] ? lot.cargoId : 'consumer';
      lot.loads = Math.max(0, Math.round(Number(lot.loads || lot.remainingLoads || 0)));
      lot.purchaseUnitGp = Math.round(Number(lot.purchaseUnitGp || lot.unitGp || CARGO_TYPES[lot.cargoId].baseGp));
      lot.purchasePort = lot.purchasePort || lot.boughtAt || '';
      lot.purchaseDate = lot.purchaseDate || lot.createdAt || new Date().toISOString();
      lot.purchaseTxnId = lot.purchaseTxnId || '';
      lot.voyageId = lot.voyageId || '';
      lot.notes = lot.notes || '';
    });
    m.cargo = m.cargo.filter(lot => lot.loads > 0);
    return m;
  }

  function financeApi(){ return window.GCCFinance || null; }
  function financeState(){
    try { return financeApi()?.getState?.() || null; }
    catch (err){ console.warn('[voyage-cargo] finance state unavailable', err); return null; }
  }
  function cargoLink(){
    try { return window.GCCVoyageFinance?.getLink?.() || {}; }
    catch (err){ return {}; }
  }
  function voyageApi(){ return window.GCCVoyage || null; }
  function activeVoyage(){ return voyageApi()?.state?.voyage || null; }
  function voyageSummary(){
    try { return voyageApi()?.getSummary?.() || null; }
    catch (err){ return null; }
  }
  function selectedVenture(){
    const fs = financeState();
    const link = cargoLink();
    return fs?.ventures?.find(v => v.id === link.ventureId) || null;
  }
  function selectedAsset(){
    const fs = financeState();
    const link = cargoLink();
    return fs?.assets?.find(a => a.id === link.assetId) || null;
  }
  function selectedAccount(){
    const link = cargoLink();
    const [type, ...rest] = String(link.account || '').split(':');
    return { type, id:rest.join(':') };
  }

  function activeVoyageId(){
    const v = activeVoyage();
    return v?.finance?.voyageId || voyageSummary()?.voyageId || '';
  }

  function manifestKey(){
    const link = cargoLink();
    if (link.assetId) return `asset:${link.assetId}`;
    if (link.ventureId) return `venture:${link.ventureId}`;
    return 'unlinked';
  }

  function defaultHoldLoads(){
    const v = activeVoyage();
    const asset = selectedAsset();
    const shipId = v?.shipId || window.GCCFleet?.active?.setup.ship || '';
    if (SHIP_HOLD_LOADS[shipId] != null) return SHIP_HOLD_LOADS[shipId];
    const name = `${asset?.name || ''} ${asset?.type || ''} ${asset?.notes || ''}`.toLowerCase();
    if (name.includes('old pirate')) return SHIP_HOLD_LOADS.old_pirate_ship;
    if (name.includes('cog') || name.includes('large sailing')) return SHIP_HOLD_LOADS.cog;
    if (name.includes('galley')) return SHIP_HOLD_LOADS.galley_large;
    if (name.includes('longship')) return SHIP_HOLD_LOADS.longship;
    if (name.includes('rowboat') || name.includes('skiff')) return SHIP_HOLD_LOADS.rowboat;
    return DEFAULT_HOLD_LOADS;
  }

  function currentManifest(){
    const key = manifestKey();
    let m = store.manifests[key];
    const link = cargoLink();
    if (!m){
      m = {
        id:key,
        createdAt:new Date().toISOString(),
        updatedAt:new Date().toISOString(),
        assetId: link.assetId || '',
        ventureId: link.ventureId || '',
        holdCapacityLoads: defaultHoldLoads(),
        cargo: []
      };
      store.manifests[key] = m;
      saveStore();
    }
    m.assetId = link.assetId || m.assetId || '';
    m.ventureId = link.ventureId || m.ventureId || '';
    migrateManifest(m);
    return m;
  }

  // V20.3 · Seafaring pp. 45–47. Keep entrusted loads separate from
  // purchased inventory so an ordinary sale cannot credit the guild's share.
  function occupancy(m){
    const list=m.contracts||[];
    const reserved=list.reduce((n,c)=>n+c.loads,0);
    const aboard=list.reduce((n,c)=>n+c.people,0);
    const capacity=m.holdCapacityLoads||0;
    const type=activeVoyage()?.shipId||window.GCCFleet?.active?.setup?.ship;
    const berths=type==='sloop'?10:Math.floor(capacity/2);
    return {reserved,aboard,berths,exclusive:list.some(c=>c.kind==='charter')};
  }
  function stops(port){
    const state=voyageApi()?.state,v=state?.voyage;
    if(v?.finished||v?.returning)return [];
    const legs=v?v.legs?.slice(v.currentLegIdx||0):state?.routeLegs;
    let from=port,miles=0;
    const out=[];
    for(const leg of legs||[]){
      if(leg.from!==from||!(leg.distance>0))break;
      miles+=Number(leg.distance);
      from=leg.to;
      if(from!==port&&knownPort(from)&&!out.some(s=>s.to===from))out.push({to:from,miles});
    }
    return out;
  }
  function contractsDue(port){
    if(!window.GCCFleet?.active||!port)return 0;
    return (currentManifest().contracts||[]).filter(c=>c.to===port).length;
  }
  function offers(){
    const {port,underway}=tradePortInfo();
    if(!window.GCCFleet?.active||underway||!knownPort(port))return [];
    const m=currentManifest(),occ=occupancy(m),destinations=stops(port);
    if(!destinations.length||occ.exclusive)return [];
    // A visit survives saving, rerendering, rest days and starting the trip.
    const visit=JSON.stringify([cargoLink().assetId,port,tradeMiles()]);
    let seed=stableHash(visit);
    const die=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return 1+Math.floor(seed/4294967296*n);};
    const special=die(100)<=5,range=(die(20)+die(20))*100;
    const grade=three(die)+(marketFor(port).sizeMod||0),rate=10*die(4);
    const cargoId=grade>=16?"precious":grade>=13?"fine":grade>=9?"comfort":grade>=6?"consumer":"primitive";
    const demand=die(4)+die(4)-die(4)+(marketFor(port).sizeMod||0);
    const party=die(4);
    const far=destinations.filter(d=>d.miles<=range).at(-1);
    const rows=[];
    for(const {to,miles} of destinations){
      const bands=Math.ceil(miles/500);
      const add=(kind,max,extra)=>{
        const key=kind==='passage'?kind+':'+to:kind;
        if(m.bookingVisit===visit&&m.booked?.includes(key))return;
        if(max<1)return;
        rows.push({kind,key,visit,from:port,to,miles,max,loads:0,people:0,...extra});
      };
      add('consignment',freeLoads(m),{cargoId,rate});
      add('passage',Math.min(occ.berths-occ.aboard,demand+(marketFor(to).sizeMod||0)),{fare:20*bands});
      if(special&&to===far?.to&&!usedLoads(m)&&!occ.aboard&&occ.berths>=party){
        add('charter',1,{loads:m.holdCapacityLoads,people:party,fare:Math.max(100,20*m.holdCapacityLoads*bands)});
      }
    }
    return rows;
  }
  function changeContracts(m,message){
    m.updatedAt=new Date().toISOString();
    saveStore();
    GCCFleet.economyChanged();
    toast(message);
    queueRender();
  }
  function book(kind,to,qty){
    GCCShipEconomy.ready();
    const offer=offers().find(c=>c.kind===kind&&c.to===to);
    if(!offer||!financeReady())throw Error('Offer unavailable. Review the current port and route.');
    if(!Number.isSafeInteger(qty)||qty<1||qty>offer.max)throw Error('Select 1 to '+offer.max+' whole units.');
    const m=currentManifest();
    if(m.bookingVisit!==offer.visit){m.bookingVisit=offer.visit;m.booked=[];}
    m.booked.push(offer.key);
    const c={...offer,id:uid('booking'),date:currentGameDate(),boughtAtMiles:tradeMiles()};
    if(kind==='consignment')c.loads=qty;
    if(kind==='passage')c.people=qty;
    (m.contracts||=[]).push(c);
    changeContracts(m,'Booked '+description(c)+'. Payment due at destination.');
    return c.id;
  }
  function description(c){
    const label=c.kind==='consignment'?c.loads+' loads of '+CARGO_TYPES[c.cargoId].name+' · '+c.rate+'% commission':
      (c.kind==='charter'?'Private charter':'Passage')+' · '+c.people+' aboard · '+gp(c.kind==='charter'?c.fare:c.fare*c.people);
    return c.from+' → '+c.to+' · '+label;
  }
  function settlement(c){
    if(c.kind!=='consignment'){
      // A longer diversion cannot raise the agreed price. A shorter
      // replacement route only earns the distance actually travelled.
      const miles=Math.min(c.miles,Math.max(0,tradeMiles()-c.boughtAtMiles));
      const bands=Math.ceil(miles/500);
      const fare=c.kind==='charter'?Math.max(100,20*c.loads*bands):20*bands;
      return {fare,netGp:c.kind==='charter'?fare:c.people*fare};
    }
    const q=tradeQuote(c.to,c.cargoId,'sell',c);
    const grossGp=q.unit*c.loads,commissionGp=Math.round(grossGp*c.rate/100);
    const customs=customsGp(c.to,grossGp);
    return {unitGp:q.unit,grossGp,commissionGp,customsGp:customs,netGp:commissionGp-customs,checks:q.notes};
  }
  function receipt(c){
    return description(c)+(c.kind==='consignment'?' · gross '+gp(c.grossGp)+' · commission '+gp(c.commissionGp)+
      ' − customs '+gp(c.customsGp)+' · ship net '+gp(c.netGp):'');
  }
  function finishContract(id,cancel=false){
    GCCShipEconomy.ready();
    const m=currentManifest(),c=m.contracts?.find(c=>c.id===id);
    const info=tradePortInfo();
    if(!window.GCCFleet?.active||!c||info.underway||!financeReady())throw Error('No active booking in port.');
    if(cancel){
      if(c.from!==info.port||c.boughtAtMiles!==tradeMiles())throw Error('Cancellation is only available before sailing.');
      m.booked=m.booked.filter(k=>k!==c.key);
    }else{
      if(!activeVoyage()||info.port!==c.to||tradeMiles()<=c.boughtAtMiles)throw Error('Deliver at '+c.to+'.');
      const result={...c,...settlement(c),delivered:currentGameDate()};
      const net=result.netGp;
      if(net)postCargoTransaction({category:c.kind,direction:net>0?'income':'expense',amountGp:Math.abs(net),
        port:c.to,memo:receipt(result),eventType:c.kind,eventMeta:result});
      (activeVoyage().contractLog||=[]).push(result);
    }
    m.contracts=m.contracts.filter(item=>item.id!==id);
    changeContracts(m,cancel?'Booking cancelled.':receipt(activeVoyage().contractLog.at(-1))+' · settled');
  }
  function contractReport(v){
    if(!window.GCCFleet?.active)return [];
    const lines=(v.contractLog||[]).map(c=>c.delivered+' · '+receipt(c));
    for(const c of currentManifest().contracts||[])lines.push((v.shipSank?'Unfulfilled at loss':'Outstanding')+' · '+description(c));
    return lines;
  }
  function contractsHtml(m,info,blocked){
    if(!window.GCCFleet?.active)return '';
    const occ=occupancy(m),list=m.contracts||[];
    const active=list.map(c=>{
      const due=!blocked&&c.to===info.port;
      const canCancel=!blocked&&c.from===info.port&&tradeMiles()===c.boughtAtMiles;
      const q=due?settlement(c):null;
      return '<div class="vc-lot"><div class="vc-lot-main">'+esc(q?receipt({...c,...q}):description(c))+
        (q?.checks?.length?explain({unit:q.unitGp,notes:q.checks}):'')+'</div>'+
        (due||canCancel?'<button class="ve-btn" data-contract-action="'+(due?'settle':'cancel')+'" data-id="'+esc(c.id)+'">'+
        (due?(q.netGp<0?'Pay '+gp(-q.netGp):'Settle · '+gp(q.netGp)):'Cancel')+'</button>':'')+'</div>';
    }).join('');
    const deals=blocked?[]:offers();
    const rows=deals.map(c=>{
      const guild=c.kind==='consignment',charter=c.kind==='charter';
      const warning=guild&&c.rate<20?'<div class="vc-warning">Risk of loss · customs can reach 20% of the full sale. The ship pays any shortfall.</div>':'';
      const label=guild?CARGO_TYPES[c.cargoId].name+' · '+c.rate+'% of sale less customs · no purchase cost':
        charter?'Private charter · '+c.people+' passengers · full hold · '+gp(c.fare):'Passage · '+gp(c.fare)+' each · '+c.max+' available';
      return '<div class="vc-lot"><div class="vc-lot-main"><b>'+esc(c.to)+' · '+esc(c.miles)+' mi</b><br>'+esc(label)+warning+'</div>'+
        '<div class="vc-lot-act">'+(charter?'':'<label>'+(guild?'Loads':'People')+' <input class="ve-input" style="width:62px" type="number" min="1" max="'+c.max+'" value="'+c.max+'"></label>')+
        '<button class="ve-btn" data-book="'+c.kind+'" data-to="'+esc(c.to)+'">'+(guild?'Accept':charter?'Charter':'Board')+'</button></div></div>';
    }).join('');
    return '<details class="vc-section" open><summary>Contracts · '+occ.aboard+'/'+occ.berths+' passengers · '+occ.reserved+' loads reserved</summary>'+
      active+(blocked?'':rows?'<div class="vc-muted">Choose a destination. One guild cargo per visit. Settle in Market on arrival. Fares use each started 500 mi.</div>'+rows:
      '<div class="vc-muted">'+(stops(info.port).length?'No further offers fit this ship.':'Plan a route to see offers for upcoming stops.')+'</div>')+'</details>';
  }

  function usedLoads(m=currentManifest()){
    return occupancy(m).reserved+(m.cargo || []).reduce((sum, lot) => sum + Number(lot.loads || 0), 0);
  }

  function freeLoads(m=currentManifest()){
    return Math.max(0, Number(m.holdCapacityLoads || 0) - usedLoads(m));
  }

  function marketFor(port){ return knownPort(port) ? PORT_MARKETS[port] : PORT_MARKETS[DEFAULT_PORT]; }
  function knownPort(port){ return Object.hasOwn(PORT_MARKETS,port); }

  function shipLost(){
    return window.GCCVoyage?.state?.voyage?.shipSank||selectedAsset()?.voyageCondition?.shipSank||
      window.GCCFleet?.active?.asset.conditionPct===0;
  }
  function tradePortInfo(){
    if(shipLost())return {port:'',label:'Lost at sea',underway:true,reason:'Ship lost.'};
    const vloc = voyageApi()?.currentLocation?.();
    if (vloc?.mode === 'underway' || vloc?.mode === 'sunk'){
      return { port:'', label:vloc.label || 'Underway', underway:true, reason:vloc.label || 'Ship is underway.' };
    }
    if (vloc?.port) return { port:vloc.port, label:vloc.label || vloc.port, underway:false };
    const asset = selectedAsset();
    const venture = selectedVenture();
    if (asset?.voyageCondition?.shipSank) return { port:'', label:'Lost at sea', underway:true, reason:'Ship lost.' };
    const port = asset?.location || venture?.currentPort || DEFAULT_PORT;
    return { port, label:port, underway:false };
  }

  function price(port, cargoId, side){
    const type = CARGO_TYPES[cargoId] || CARGO_TYPES.consumer;
    const market = marketFor(port);
    const mult = Number(market?.[side]?.[cargoId] || 1);
    return Math.max(1, Math.round(type.baseGp * mult));
  }

  // Seafaring pp. 46–49. One repeatable set of checks per game day,
  // port, ship, side and commodity. Neither quantity nor lot ID rerolls it.
  function tradeRoster(){
    const roster=activeVoyage()?.roster??window.GCCFleet?.active?.roster;
    return roster?.enabled && window.GCCOfficers ? roster : null;
  }
  function tradeMiles(){
    return (window.GCCFleet?.active?.tradeMiles||0)+(activeVoyage()?.distanceCovered||0);
  }
  function diceFor(port,side,id){
    let seed=stableHash(JSON.stringify([cargoLink().assetId,currentGameDate(),port,side,id]));
    return sides=>{
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      return 1+Math.floor(seed/4294967296*sides);
    };
  }
  function negotiator(roster,key){
    const api=window.GCCOfficers;
    let best=null;
    for(const o of roster.members){
      if(!api.available(o))continue;
      const target=api.score(o,key);
      if(target!=null&&(!best||target>best.target))best={name:o.name,target};
    }
    return best;
  }
  function check(roster,key,die,notes){
    const best=negotiator(roster,key);
    if(!best)return null;
    const roll=die(20),ok=roll!==20&&roll<=best.target;
    notes.push(best.name+' · '+window.GCCOfficers.skills[key][0]+' d20 '+roll+' vs '+best.target+(ok?' passed':' failed'));
    return {ok,margin:ok?best.target-roll:0};
  }
  const three=(die,n=6)=>die(n)+die(n)+die(n);
  const demand=[-5,-4,-4,-3,-2,-1,-1,0,0,1,1,2,3,4,4,5];
  function salePct(n,die,notes){
    if(n<3||n>20){
      const extra=three(die);
      notes.push('Outside table · extra 3d6 '+extra);
      return n<3?30-salePct(extra):400+salePct(extra);
    }
    return n<=16?n*10:[180,200,300,400][n-17];
  }
  function merchantOffer(port,die=diceFor(port,'merchant','')){
    const roster=tradeRoster();
    if(!roster)return null;
    const notes=[],size=marketFor(port).sizeMod||0,raw=three(die);
    const appraisal=check(roster,'appraisal',die,notes);
    const quality=raw+size+(appraisal?.ok?1:0);
    // The printed ranges overlap at 16. Use 16+ for precious.
    const id=quality>=16?'precious':quality>=13?'fine':quality>=9?'comfort':quality>=6?'consumer':'primitive';
    const qty=three(die,8),limit=Math.max(1,qty+size-raw);
    notes.push('Quality 3d6 '+raw+' · port '+size+(appraisal?.ok?' · Appraisal +1':'')+' → '+quality,
      'Supply 3d8 '+qty+' · port '+size+' − '+raw+' → '+limit+' loads before stock limits');
    const used=store.purchases?.[stockKey(port,id)]||0;
    return {id,notes,loads:Math.min(availableLoads(port,id),Math.max(0,limit-used))};
  }
  function tradeQuote(port,id,side,lot,die=diceFor(port,side,id)){
    const roster=tradeRoster(),notes=[];
    const buying=side!=='sell',merchant=side==='merchant';
    const base=CARGO_TYPES[id]?.baseGp||0;
    const market=price(port,id,buying?'buy':'sell');
    if(!roster||!knownPort(port)||!base)return {unit:market,notes};
    let amount=merchant?base:market;
    if(merchant)notes.push(...merchantOffer(port).notes);
    const bargain=check(roster,'bargaining',die,notes);
    const pct=Math.min(25,5*(bargain?.margin||0));
    if(!buying){
      const appraisal=check(roster,'appraisal',die,notes),trade=check(roster,'trade',die,notes);
      const raw=three(die),mod=demand[Math.min(18,raw+(trade?.ok?4:0))-3];
      const miles=Math.max(0,tradeMiles()-(lot?.boughtAtMiles??0));
      const distance=miles<80?-1:miles<=250?0:miles<=500?2:4;
      const rare=id==='precious'&&die(10)===1;
      const roll=three(die),untrained=!bargain&&!appraisal&&!trade;
      const total=roll+mod+distance+(rare?4:0)+(bargain?.ok?1:0)+(appraisal?.ok?1:0)-(untrained?2:0);
      notes.push('Demand 3d6 '+raw+(trade?.ok?' +4 Trade':'')+' → '+mod,
        'Sale 3d6 '+roll+' · demand '+mod+' · '+miles+' mi ('+distance+')'+
        (untrained?' · untrained −2':'')+(rare?' · extraordinary +4':'')+
        (bargain?.ok?' · Bargaining +1':'')+(appraisal?.ok?' · Appraisal +1':'')+' → '+total);
      const factor=salePct(total,die,notes);
      notes.push(factor+'% of '+gp(base)+' base');
      amount=base*factor/100;
    }
    notes.push((buying?gp(amount)+' asking price · −':'+')+pct+'% bargaining');
    let unit=Math.max(1,Math.round(amount*(100+(buying?-pct:pct))/100));
    if(amount<=0)notes.push('Minimum offer 1 gp');
    if(!buying&&lot?.purchasePort===port&&lot.purchaseUnitGp>0&&unit>lot.purchaseUnitGp){
      unit=lot.purchaseUnitGp;
      notes.push('Origin buyback limited to cost');
    }
    return {unit,notes};
  }
  function explain(q){
    return q.notes.length?'<details class="vc-checks"><summary>Price breakdown · '+gp(q.unit)+'/load</summary>'+
      q.notes.map(n=>'<div>'+esc(n)+'</div>').join('')+'</details>':'';
  }

  function effectiveCustoms(port){
    // v0.2.1: the voyage port-call customs step can waive per-sale customs
    // at this port (successful Smuggling check per the Seafaring rules).
    let rate = Number(marketFor(port).customsPct || 0);
    try {
      if (window.GCCVoyage?.customsStatus?.(port) === 'waived') return 0;
      const rolled = window.GCCVoyage?.customsRatePct?.(port);
      if (rolled != null && Number.isFinite(Number(rolled))) rate = Number(rolled);
    } catch (err){ /* voyage absent */ }
    return rate;
  }
  function customsGp(port,gross){
    return Math.max(0,Math.round(Number(gross||0)*effectiveCustoms(port)/100));
  }

  // Keep sales separate. Selling a lot or changing the selected ship cannot
  // replenish the same port's supply during the same game day.
  function stockKey(port, cargoId){
    return JSON.stringify([currentGameDate(), port, cargoId]);
  }

  function supply(port,cargoId){
    if(!knownPort(port)||!Object.hasOwn(CARGO_TYPES,cargoId))return 0;
    const market = marketFor(port);
    const size = Number(market.sizeMod || 0);
    const typeIndex = Object.keys(CARGO_TYPES).indexOf(cargoId) + 1;
    const seed = stableHash(`${port}:${cargoId}`);
    const supply = Math.max(1, ((seed % 12) + 4 + (size * 2)) - Math.max(0, typeIndex - 2));
    return supply;
  }
  function availableLoads(port,cargoId){
    const key=stockKey(port,cargoId);
    return Math.max(0,supply(port,cargoId)-(store.purchases?.[key]||0)-(window.GCCFleet?.otherPurchases?.(key)||0));
  }

  function stableHash(text){
    let h = 2166136261;
    for (let i=0; i<text.length; i++){
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h >>> 0);
  }

  function currentGameDate(){
    const summary = voyageSummary();
    return summary?.currentDate || financeApi()?.currentGameDate?.() || '';
  }

  function routeLabel(){
    return voyageApi()?.routeLabel?.() || voyageSummary()?.route || '';
  }

  function financeReady(){
    const api = financeApi();
    const link = cargoLink();
    const account = selectedAccount();
    return !!(api?.addTransaction && link.ventureId && account.type && account.id);
  }

  function postCargoTransaction({ category, direction, amountGp, port, memo, eventType, eventMeta }){
    const amount = Math.abs(Number(amountGp || 0));
    if (!amount) throw new Error('Enter an amount greater than zero.');
    if (!financeReady()) throw new Error('Choose a Finance venture, ship/asset, and ledger account first.');

    if (window.GCCVoyageFinance?.postVoyageTransaction){
      return window.GCCVoyageFinance.postVoyageTransaction({
        category,
        direction,
        amountGp: amount,
        port,
        memo,
        settlementType:'cargo_manifest',
        eventType: eventType || category,
        eventMeta: eventMeta || {}
      });
    }

    const finance = financeApi();
    const link = cargoLink();
    const account = selectedAccount();
    const signed = direction === 'expense' ? -amount : amount;
    const links = [{ type:'venture', id:link.ventureId }];
    if (link.assetId) links.push({ type:'asset', id:link.assetId });
    const voyageId = activeVoyageId();
    if (voyageId) links.push({ type:'voyage', id:voyageId });
    const entry = finance.addTransaction({
      accountType: account.type,
      accountId: account.id,
      amountGp: signed,
      category,
      memo,
      gameDate: currentGameDate(),
      source:'voyage',
      links,
      meta:{
        source:'voyage',
        postKind:category,
        settlementType:'cargo_manifest',
        voyageId,
        ventureId:link.ventureId,
        assetId:link.assetId || '',
        port:port || '',
        route:routeLabel(),
        eventType:eventType || category,
        eventMeta:eventMeta || {}
      }
    });
    return entry;
  }

  function buyCargo(cargoId, qty, merchant=false){
    const info = tradePortInfo();
    if (info.underway || !info.port) throw new Error('Cargo can only be bought in port.');
    if (!knownPort(info.port)) throw new Error(`No market data for ${info.port}.`);
    const type = Object.hasOwn(CARGO_TYPES,cargoId)&&CARGO_TYPES[cargoId];
    if (!type) throw new Error('Unknown cargo type.');
    const loads=Number(qty);
    if(!Number.isSafeInteger(loads)||loads<1)throw Error('Buy whole loads.');
    if (!loads) throw new Error('Enter cargo loads to buy.');
    const manifest = currentManifest();
    if (loads > freeLoads(manifest)) throw new Error(`Not enough hold space. Free space: ${freeLoads(manifest)} load(s).`);
    const offer=merchant?merchantOffer(info.port):null;
    if(merchant&&offer?.id!==cargoId)throw Error('Merchant offer changed. Review the market.');
    const avail=offer?offer.loads:availableLoads(info.port,cargoId);
    if (loads > avail) throw new Error(`Only ${avail} load(s) are available from this port market today.`);
    const deal=tradeQuote(info.port,cargoId,merchant?'merchant':'buy'),unit=deal.unit;
    const total = unit * loads;
    const account = selectedAccount();
    const balance = financeApi()?.getBalance?.(account.type, account.id);
    if (Number.isFinite(balance) && total > balance) throw new Error('Insufficient funds for this purchase.');
    const key = stockKey(info.port, cargoId);
    const entry = postCargoTransaction({
      category:'cargo_purchase',
      direction:'expense',
      amountGp:total,
      port:info.port,
      memo:`Bought ${loads} load(s) ${type.name} at ${info.port} (${gp(unit)}/load).`,
      eventType:'cargo_purchase',
      eventMeta:{ checks:deal.notes, cargoId, cargoName:type.name, loads, unitGp:unit, grossGp:total, loadCn:LOAD_CN, manifestId:manifest.id }
    });

    store.purchases ||= {};
    store.purchases[key] = (store.purchases[key] || 0) + loads;
    manifest.cargo.unshift({
      id:window.crypto?.randomUUID?.()??uid('cargo'),
      cargoId,
      loads,
      boughtAtMiles:tradeMiles(), purchasePort:info.port,
      purchaseDate:new Date().toISOString(),
      purchaseGameDate:currentGameDate(),
      purchaseUnitGp:unit,
      purchaseTotalGp:total,
      purchaseTxnId:entry?.id || '',
      voyageId:activeVoyageId(),
      route:routeLabel(),
      notes:''
    });
    manifest.updatedAt = new Date().toISOString();
    saveStore();
    if(window.GCCFleet?.active) GCCFleet.economyChanged();
    toast(`Bought ${loads} load${loads===1?'':'s'} of ${type.name} for ${gp(total)}.`);
    queueRender();
  }

  function sellCargo(lotId, qty){
    const info = tradePortInfo();
    if (info.underway || !info.port) throw new Error('Cargo can only be sold in port.');
    if (!knownPort(info.port)) throw new Error(`No market data for ${info.port}.`);
    const manifest = currentManifest();
    const lot = (manifest.cargo || []).find(c => c.id === lotId);
    if (!lot) throw new Error('Cargo lot not found.');
    const type = CARGO_TYPES[lot.cargoId] || CARGO_TYPES.consumer;
    const loads=Number(qty??lot.loads);
    if(!Number.isSafeInteger(loads)||loads<1||loads>lot.loads)throw Error('Choose whole loads within the remaining lot.');
    if (!loads) throw new Error('Enter cargo loads to sell.');
    const deal=tradeQuote(info.port,lot.cargoId,'sell',lot),unit=deal.unit;
    const gross = unit * loads;
    const customs = customsGp(info.port, gross);
    const net = gross - customs;
    const basis = Number(lot.purchaseUnitGp || 0) * loads;
    const profit = net - basis;
    const entry = postCargoTransaction({
      category:'cargo_sale',
      direction:'income',
      amountGp:net,
      port:info.port,
      memo:`Sold ${loads} load(s) ${type.name} at ${info.port} (${gp(unit)}/load, ${gp(customs)} customs, ${profit >= 0 ? '+' : ''}${gp(profit)} profit).`,
      eventType:'cargo_sale',
      eventMeta:{
        checks:deal.notes, cargoId:lot.cargoId,
        cargoName:type.name,
        loads,
        unitGp:unit,
        grossGp:gross,
        customsGp:customs,
        netGp:net,
        purchaseUnitGp:Number(lot.purchaseUnitGp || 0),
        purchasePort:lot.purchasePort || '',
        profitGp:profit,
        loadCn:LOAD_CN,
        manifestId:manifest.id,
        purchaseTxnId:lot.purchaseTxnId || ''
      }
    });

    lot.loads -= loads;
    lot.purchaseTotalGp=lot.purchaseUnitGp*lot.loads;
    lot.lastSaleTxnId = entry?.id || lot.lastSaleTxnId || '';
    lot.lastSalePort = info.port;
    lot.lastSaleDate = new Date().toISOString();
    if (lot.loads <= 0){
      manifest.cargo = manifest.cargo.filter(c => c.id !== lotId);
    }
    manifest.updatedAt = new Date().toISOString();
    saveStore();
    if(window.GCCFleet?.active) GCCFleet.economyChanged();
    toast(`Sold ${loads} load${loads===1?'':'s'} of ${type.name} for ${gp(net)} after customs.`);
    queueRender();
  }

  function mayResize(){
    return !window.GCCFleet?.active || !!window.GCCFleet.canManage;
  }
  function setHoldCapacity(loads){
    if(!mayResize())throw Error('Only a GM can change hold capacity.');
    if(shipLost())throw Error('A lost ship has no usable hold.');
    const m = currentManifest();
    window.GCCShipEconomy?.ready();
    const next=Number(loads);
    if(!Number.isSafeInteger(next)||next<0||loads==='')throw Error('Use a whole number of loads.');
    if(m.contracts?.length && next!==m.holdCapacityLoads)
      throw Error('Finish or cancel contracts before changing capacity.');
    if (next < usedLoads(m)) throw new Error(`Hold capacity cannot be below current cargo (${usedLoads(m)} load(s)).`);
    m.holdCapacityLoads = next;
    m.updatedAt = new Date().toISOString();
    saveStore();
    if(window.GCCFleet?.active) GCCFleet.economyChanged();
    toast(`Cargo hold capacity saved: ${next} load(s).`);
    queueRender();
  }

  function marketRowsHtml(info, manifest){
    const port = info.port || DEFAULT_PORT;
    const disabled = info.underway || !knownPort(port) || !financeReady() ? ' disabled' : '';
    const offer=!disabled&&merchantOffer(port);
    const rows=Object.entries(CARGO_TYPES);
    if(offer)rows.unshift([offer.id,CARGO_TYPES[offer.id],true]);
    return rows.map(([id,type,merchant=false]) => {
      const deal=tradeQuote(port,id,merchant?'merchant':'buy'),buy=deal.unit;
      const avail=merchant?offer.loads:availableLoads(port,id);
      return `<div class="vc-lot">
        <div class="vc-lot-main">
          <div class="vc-lot-title"><b>${merchant?'Daily merchant · ':''}${esc(type.name)}</b><span class="vc-lot-price">${gp(buy)}/load</span></div>
          <div class="vc-lot-sub">${esc(type.desc)}</div>
          <div class="vc-lot-meta"><span>base ${gp(type.baseGp)}</span>${tradeRoster()?'':'<span>sells here ~'+gp(price(port,id,"sell"))+'</span>'}<span>${avail} load${avail===1?'':'s'} avail</span></div>${explain(deal)}
        </div>
        <div class="vc-lot-act">
          <input class="ve-input vc-qty" aria-label="Loads of ${esc(type.name)} to buy" ${merchant?'data-merchant':''} data-vc-buy-qty="${esc(id)}" type="number" min="1" max="${esc(avail)}" value="1">
          <button class="ve-btn vc-inline" ${merchant?'data-vc-merchant':'data-vc-buy'}="${esc(id)}"${avail ? disabled : ' disabled'}>Buy &amp; Post</button>
        </div>
      </div>`;
    }).join('');
  }

  function cargoRowsHtml(info, manifest){
    if (!manifest.cargo.length) return `<div class="vc-empty-row">No cargo aboard.</div>`;
    const port = info.port || DEFAULT_PORT;
    const disabled = info.underway || !knownPort(port) || !financeReady() ? ' disabled' : '';
    return manifest.cargo.map(lot => {
      const type = CARGO_TYPES[lot.cargoId] || CARGO_TYPES.consumer;
      const deal=tradeQuote(port,lot.cargoId,'sell',lot),unit=deal.unit;
      const gross = unit * Number(lot.loads || 0);
      const customs = customsGp(port, gross);
      const net = gross - customs;
      const basis = Number(lot.purchaseUnitGp || 0) * Number(lot.loads || 0);
      const profit = net - basis;
      return `<div class="vc-lot">
        <div class="vc-lot-main">
          <div class="vc-lot-title"><b>${esc(type.name)}</b><span class="${profit >= 0 ? 'vc-profit' : 'vc-loss'}">${profit >= 0 ? '+' : ''}${gp(profit)} profit</span></div>
          <div class="vc-lot-sub">${Number(lot.loads || 0)} load(s) · bought ${esc(lot.purchasePort || 'unknown port')} @ ${gp(lot.purchaseUnitGp)}/load</div>
          <div class="vc-lot-meta"><span>sell ${gp(unit)}/load</span><span>customs ${gp(customs)}</span><span>net ${gp(net)}</span></div>${explain(deal)}
        </div>
        <div class="vc-lot-act">
          <input class="ve-input vc-qty" aria-label="Loads of ${esc(type.name)} to sell" data-vc-sell-qty="${esc(lot.id)}" type="number" min="1" max="${Number(lot.loads || 0)}" value="${Number(lot.loads || 0)}">
          <button class="ve-btn vc-inline" data-vc-sell="${esc(lot.id)}"${disabled}>Sell &amp; Post</button>
        </div>
      </div>`;
    }).join('');
  }

  function manifestValueHtml(info, manifest){
    const port = info.port || DEFAULT_PORT;
    const netValue = (manifest.cargo || []).reduce((sum, lot) => {
      const gross = tradeQuote(port,lot.cargoId,'sell',lot).unit * Number(lot.loads || 0);
      return sum + gross - customsGp(port, gross);
    }, 0);
    const costBasis = (manifest.cargo || []).reduce((sum, lot) => sum + Number(lot.purchaseUnitGp || 0) * Number(lot.loads || 0), 0);
    const profit = netValue - costBasis;
    return { netValue, costBasis, profit };
  }

  function cardHtml(){
    const finance = financeApi();
    if (!finance) return `<div class="vc-head"><b>📦 Cargo Manifest</b><span class="vc-pill">waiting for Finance</span></div><p class="vc-muted">Finance is not loaded yet.</p>`;

    const link = cargoLink();
    const asset = selectedAsset();
    const venture = selectedVenture();
    if (!link.ventureId || !link.assetId){
      return `<div class="vc-head"><b>📦 Port Markets + Cargo Manifest</b><span class="vc-pill">${window.GCCFleet?.active?'Campaign':'Local'}</span></div><p class="vc-muted">Choose a Venture and Ship / Asset in the Finance Link card before managing cargo.</p>`;
    }

    const info = tradePortInfo();
    const manifest = currentManifest();
    if(shipLost()){
      const lots=manifest.cargo.map(l=>'<div>'+esc(l.cargoName||CARGO_TYPES[l.cargoId]?.name||l.cargoId)+' × '+esc(l.loads)+'</div>').join('');
      return '<div class="vc-head"><b>Final cargo manifest</b>Lost at sea</div>'+
        '<div class="vc-muted">Hold closed. Last recorded cargo before loss.</div>'+(lots||'No cargo aboard.');
    }
    const market = info.port ? marketFor(info.port) : null;
    const values = manifestValueHtml(info, manifest);
    const holdUsed = usedLoads(manifest);
    const holdFree = freeLoads(manifest);
    const account = selectedAccount();
    const accountLabel = account.type && account.id && finance.accountLabel ? finance.accountLabel(account.type, account.id) : link.account || 'No account';
    const blocked = info.underway
      ? `<div class="vc-warning">${esc(info.reason || 'Ship is underway.')} Cargo is tracked, but buying and selling are locked until arrival.</div>`
      : !knownPort(info.port)
        ? `<div class="vc-warning">No market data for ${esc(info.port || 'this location')} yet.</div>`
        : !financeReady()
          ? `<div class="vc-warning">Select a Finance ledger account before posting cargo transactions.</div>`
          : '';

    return `
      <div class="ship-line"><b>${esc(info.port||info.label)} · ${holdUsed} / ${manifest.holdCapacityLoads} loads</b>
        <button class="ve-btn" data-vf-treasury>Treasury</button></div>
      <div class="vc-muted">${holdFree} free · ${gp(finance.getBalance(account.type,account.id))} available${market?' · '+pct(effectiveCustoms(info.port))+' customs on sales':''}</div>
      <div class="vc-muted">Buy and Sell update the treasury immediately.</div>
      <div class="vc-warning" role="status" hidden></div>
      ${blocked}
      ${contractsHtml(manifest,info,blocked)}
      ${!blocked&&tradeRoster()?'<div class="vc-muted">Officer checks · daily quotes · merchant and market share stock. Origin buybacks cannot exceed cost.</div>':''}
      <details class="vc-section" ${mayResize()?'':'hidden'}>
        <summary>Hold settings</summary>
        <div class="vc-hold-row">
          <label class="ve-lbl">Hold Capacity (loads)<input class="ve-input" id="vc-hold-capacity" type="number" min="${holdUsed}" value="${Number(manifest.holdCapacityLoads || 0)}"></label>
          <div class="vc-muted vc-hold-note">Used ${holdUsed}, free ${holdFree}. One load is ${LOAD_CN.toLocaleString()} cn. Capacity defaults to the vessel type.</div>
          <button class="ve-btn vc-inline" data-vc-save-hold>Save Hold</button>
        </div>
      </details>
      <details class="vc-section" ${blocked?'hidden':'open'}>
        <summary>Buy cargo at ${esc(info.port || 'port')}</summary>
        ${market ? `<div class="vc-muted">${esc(market.moorageNote || '')}</div>` : ''}
        <div class="vc-lots">${marketRowsHtml(info, manifest)}</div>
      </details>
      <details class="vc-section" open>
        <summary>Cargo aboard</summary>
        <div class="vc-muted">Cost basis: <b>${gp(values.costBasis)}</b> · Estimated net if sold here: <b>${gp(values.netValue)}</b> · Estimated profit: <b class="${values.profit >= 0 ? 'vc-profit' : 'vc-loss'}">${values.profit >= 0 ? '+' : ''}${gp(values.profit)}</b>. Profit is shown, not double-posted.</div>
        <div class="vc-lots">${cargoRowsHtml(info, manifest)}</div>
      </details>`;
  }

  function injectStyles(){
    if ($('#gcc-voyage-cargo-style')) return;
    const style = document.createElement('style');
    style.id = 'gcc-voyage-cargo-style';
    style.textContent = `
      #voyage-panel .vc-card{margin-top:10px;padding:10px;background:#15100a;border:1px solid #73582f;border-radius:9px;color:#f4e4b8;font-family:Georgia,serif;font-size:11px;}
      #voyage-panel .vc-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;color:#e8b840;font-family:'Cinzel',serif;letter-spacing:.04em;}
      #voyage-panel .vc-pill{border:1px solid #6b5129;border-radius:999px;padding:1px 6px;color:#c8a96e;background:#21170d;font-family:system-ui,sans-serif;font-size:10px;letter-spacing:0;}
      #voyage-panel .vc-muted{color:#c8a96e;font-size:10px;line-height:1.35;margin-top:5px;}
      #voyage-panel .vc-warning{margin:8px 0;padding:6px 8px;background:rgba(120,58,18,.22);border:1px solid #8a4f23;border-radius:7px;color:#ffc27a;font-size:10px;line-height:1.35;}
      #voyage-panel .vc-summary-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin:8px 0;}
      #voyage-panel .vc-summary-grid>div{background:#0d0600;border:1px solid #4a3518;border-radius:7px;padding:6px;text-align:center;min-width:0;}
      #voyage-panel .vc-summary-grid b{display:block;color:#f4e4b8;font-size:11px;font-family:Georgia,serif;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      #voyage-panel .vc-summary-grid span{display:block;color:#c8a96e;font-size:9px;text-transform:uppercase;letter-spacing:.08em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
      #voyage-panel .vc-section{margin-top:8px;border-top:1px solid #4a3518;padding-top:6px;}
      #voyage-panel .vc-section summary{cursor:pointer;color:#d9b76f;font-family:'Cinzel',serif;letter-spacing:.04em;font-size:10px;}
      #voyage-panel .vc-hold-row{display:grid;grid-template-columns:1fr;gap:8px;align-items:end;}
      #voyage-panel .vc-hold-note{margin-bottom:0;}
      /* Stacked lot cards — replaces the old min-width:720px+ tables so the
         Voyage tab fits the 500px default panel without sideways scrolling. */
      #voyage-panel .vc-lots{display:flex;flex-direction:column;margin-top:6px;}
      #voyage-panel .vc-lot{display:flex;gap:6px 10px;align-items:center;flex-wrap:wrap;padding:6px 2px;border-bottom:1px solid #3c2a14;}
      #voyage-panel .vc-lot:last-child{border-bottom:0;}
      #voyage-panel .vc-lot-main{flex:1 1 240px;min-width:0;}
      #voyage-panel .vc-lot-title{display:flex;justify-content:space-between;align-items:baseline;gap:8px;}
      #voyage-panel .vc-lot-title b{color:#f4e4b8;font-size:11px;}
      #voyage-panel .vc-checks{font-size:13px;line-height:1.5;overflow-wrap:anywhere;color:#dccba7} #voyage-panel .vc-checks summary{cursor:pointer;color:#f3c46f}
      #voyage-panel .vc-lot-price{color:#e8b840;font-size:11px;white-space:nowrap;}
      #voyage-panel .vc-lot-sub{color:#9f8454;font-size:9px;line-height:1.3;margin-top:1px;}
      #voyage-panel .vc-lot-meta{display:flex;flex-wrap:wrap;gap:2px 10px;color:#c8a96e;font-size:9px;margin-top:2px;}
      #voyage-panel .vc-lot-meta span{white-space:nowrap;}
      #voyage-panel .vc-lot-act{display:flex;gap:5px;align-items:center;flex:0 0 auto;margin-left:auto;}
      #voyage-panel .vc-qty{width:52px;min-width:52px;padding:3px 5px;font-size:10px;}
      #voyage-panel .ve-btn.vc-inline{width:auto;margin-top:0;padding:4px 8px;font-size:9px;white-space:nowrap;}
      #voyage-panel .vc-empty-row{color:#9f8454;font-style:italic;text-align:center;padding:8px 0;}
      #voyage-panel .vc-profit{color:#9ce28a;font-size:10px;white-space:nowrap;}
      #voyage-panel .vc-loss{color:#ff9d7a;font-size:10px;white-space:nowrap;}
      /* Wider panel → let the summary tiles and hold row spread back out. */
      @container voyage-panel (min-width: 620px){
        #voyage-panel .vc-summary-grid{grid-template-columns:repeat(4,1fr);}
        #voyage-panel .vc-hold-row{grid-template-columns:minmax(140px,.55fr) minmax(220px,1fr) auto;gap:10px;}
        #voyage-panel .vc-hold-note{margin-bottom:7px;}
      }
    `;
    document.head.appendChild(style);
  }

  function queueRender(){
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(() => { renderQueued = false; render(); }, 0);
  }

  function quote(input){
    const buying=input.hasAttribute('data-vc-buy-qty');
    const button=input.nextElementSibling;
    const info=tradePortInfo(), m=currentManifest(), account=selectedAccount();
    const balance=financeApi().getBalance(account.type,account.id);
    const lot=buying?null:m.cargo.find(l=>l.id===input.dataset.vcSellQty);
    const id=buying?input.dataset.vcBuyQty:lot?.cargoId;
    const qty=Number(input.value), total=tradeQuote(info.port,id,buying?(input.hasAttribute('data-merchant')?'merchant':'buy'):'sell',lot).unit*qty;
    const net=buying?-total:total-customsGp(info.port,total);
    const error=info.underway||!knownPort(info.port)||!financeReady()?'Trade locked':
      !Number.isSafeInteger(qty)||qty<1?'Whole loads only':
      qty>Number(input.max)?(Number(input.max)?'Max '+input.max:'Sold out'):
      buying&&qty>freeLoads(m)?'Needs hold space':
      buying&&total>balance?'Needs '+gp(total-balance)+' more':'';
    if(lot&&!error){
      const row=input.closest('.vc-lot');
      const profit=net-Number(lot.purchaseUnitGp||0)*qty;
      const label=row.querySelector('.vc-profit,.vc-loss');
      label.className=profit>=0?'vc-profit':'vc-loss';
      label.textContent=(profit>=0?'+':'')+gp(profit)+' profit';
      row.querySelector('.vc-lot-meta').textContent=qty+' × '+gp(total/qty)+' · customs '+gp(total-net)+' · net '+gp(net);
    }
    button.disabled=!!error;
    button.textContent=error||((buying?'Buy · ':'Sell · ')+gp(Math.abs(net)));
    button.title=error||'Balance after trade · '+gp(balance+net);
  }

  function render(){
    injectStyles();
    const panel = $('#voyage-panel');
    if (!panel) return;
    const voyagePane = $('#ve-pane-voyage', panel);
    if (!voyagePane) return;
    let card = $('#gcc-voyage-cargo-card', voyagePane);
    const anchor = $('#gcc-voyage-finance-settlement', voyagePane) || $('#gcc-voyage-finance-voyage', voyagePane) || $('#ve-voyage-body', voyagePane);
    if (!card){
      card = document.createElement('div');
      card.id = 'gcc-voyage-cargo-card';
      card.className = 'vc-card';
      if (anchor) anchor.insertAdjacentElement('afterend', card);
      else voyagePane.appendChild(card);
    } else if (anchor && card.previousElementSibling !== anchor){
      anchor.insertAdjacentElement('afterend', card);
    }
    const html = cardHtml();
    if (card.__vcHtml !== html){
      card.__vcHtml = html;
      const open=Array.from(card.querySelectorAll('details.vc-section')).map(d=>d.open);
      card.innerHTML = html;
      card.querySelectorAll('details.vc-section').forEach((d,i)=>{if(!d.hidden && !d.querySelector("[data-contract-action],[data-book],[data-vc-buy]") && open[i]!=null)d.open=open[i];});
      card.querySelectorAll('.vc-qty').forEach(quote);
      window.GCCVoyage?.refreshShip?.();
    }
  }

  function handleClick(ev){
    const btn=ev.target.closest?.('#gcc-voyage-cargo-card [data-book],#gcc-voyage-cargo-card [data-contract-action]');
    if(btn){
      ev.preventDefault();
      try{
        if(btn.dataset.book)book(btn.dataset.book,btn.dataset.to,Number(btn.parentElement.querySelector('input')?.value??1));
        else finishContract(btn.dataset.id,btn.dataset.contractAction==='cancel');
      }catch(e){toast(e.message);}
      return;
    }
    const hold = ev.target.closest?.('[data-vc-save-hold]');
    if (hold){
      ev.preventDefault();
      try { setHoldCapacity($('#vc-hold-capacity')?.value); }
      catch (err){ toast(err.message || String(err)); }
      return;
    }

    const buy = ev.target.closest?.('[data-vc-buy],[data-vc-merchant]');
    if (buy){
      ev.preventDefault();
      const cargoId=buy.dataset.vcBuy||buy.dataset.vcMerchant;
      const qty = buy.previousElementSibling.value;
      try { buyCargo(cargoId, qty,!!buy.dataset.vcMerchant); }
      catch (err){ toast(err.message || String(err)); }
      return;
    }

    const sell = ev.target.closest?.('[data-vc-sell]');
    if (sell){
      ev.preventDefault();
      const lotId = sell.dataset.vcSell;
      const qty = document.querySelector(`[data-vc-sell-qty="${cssEscape(lotId)}"]`)?.value;
      try { sellCargo(lotId, qty); }
      catch (err){ toast(err.message || String(err)); }
    }
  }

  function cssEscape(value){
    if (window.CSS?.escape) return window.CSS.escape(value);
    return String(value).replace(/(["\\\]])/g, '\\$1');
  }

  function toast(msg){
    if(voyageApi()?.state?.active && voyageApi().notice)return voyageApi().notice(msg);
    if (typeof window.showToast === 'function') window.showToast(msg);
    else {
      const node=document.querySelector('#gcc-voyage-cargo-card [role=status]');
      if(node){node.hidden=false;node.textContent=msg;}
      else console.log('[voyage-cargo]',msg);
    }
  }

  function init(){
    document.addEventListener('input',e=>{if(e.target.matches?.('#voyage-panel .vc-qty'))quote(e.target);});
    injectStyles();
    document.addEventListener('click', handleClick, true);
    document.addEventListener('gcc:finance:changed', queueRender);
    document.addEventListener('gcc:voyage:changed', queueRender);
    document.addEventListener('gcc:voyage-cargo:changed', queueRender);
    observer = new MutationObserver(queueRender);
    observer.observe(document.body, { childList:true, subtree:true });
    queueRender();
    console.log(`[voyage-cargo] gcc-voyage-cargo.js v${VERSION} loaded`);
  }

  function shipScope(scope,economy){
    STORAGE_KEY='gcc.voyage.cargo.v1';
    store=scope?{version:1,manifests:{},purchases:clone(economy?.purchases||{})}:loadStore();
    if(scope&&economy?.manifest)store.manifests[economy.manifest.id]=clone(economy.manifest);
    queueRender();
  }
  window.GCCVoyageCargo = {
    occupancy,offers,book,finishContract,contractsDue,contractReport,shipScope,supply,availableLoads,tradeQuote,merchantOffer,
    VERSION,
    cargoTypes: clone(CARGO_TYPES),
    markets: clone(PORT_MARKETS),
    getStore: () => clone(store),
    getCurrentManifest: () => clone(currentManifest()),
    setHoldCapacity,
    buyCargo,
    sellCargo,
    render
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
