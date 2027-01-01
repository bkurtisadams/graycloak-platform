// v0.9.1 Compact Details tab
// v0.9.0 · Advancement previews and GM corrections for PCs and henchmen
// adnd-charwin.js v0.8.1 — 2026-12-13 (a ring of protection or bracers of armour can be put on and taken off in the Gear tab; the saves note the ring's bonus)
// adnd-charwin.js v0.8.0 — 2026-12-13 (Spells tab as a table, from the GM-approved mockup of 13 Dec 2026: search, Ready only and Castable now, the target named once; a band a class and level with TIME / RANGE / TARGET / SAVE / READY; one row a spell; the name opens the spell card; no picker — a spell goes to the targeted token)
// adnd-charwin.js v0.7.0 — 2026-12-13 (Effects tab, from the GM-approved mockup of 13 Dec 2026 in the ARS pattern: Temporary, Passive, Inactive and Suppressed groups; a row is name and what it does, source, duration, and for the GM a switch, edit and remove; the company strip counts effects in force)
// adnd-charwin.js v0.6.0 — 2026-12-12 (Level tab: experience and next level by class, level limits, training, and the record of hit points gained at each level, which the GM can edit; the Sheet's experience line is by class)
// adnd-charwin.js v0.5.0 — 2026-12-11 (coins are simply carried: the coin strip shows what is on you, its weight and worth; a magic container has a coin line and a Move coins window; the "nowhere to carry" band is plain loose gear)
// adnd-charwin.js v0.4.3 — 2026-12-11 (weapon specialisation on the Sheet: the specialised weapon's to-hit, damage and rate of fire, and a line naming it)
// adnd-charwin.js v0.4.2 — 2026-12-10 (a declared spell may have no target yet: it is chosen when cast)
// v0.4.1 — 2026-12-10 (the Spells tab in a fight: the declared spell is cast from it on its caster's turn; the rest read "not declared this round")
// v0.4.0 — 2026-12-10 (one window for anyone: the company strip on every tab, a follower's Sheet, and a Spells tab that casts on the marked target; mockup "Character window for anyone in the company", boards 1, 3 and 4)
// v0.3.0 — 2026-12-10 (the company strip: porters, henchmen and mounts carry things; a follower's own page; from the mockup "Company inventories and the map's company panel")
// v0.2.1 — 2026-12-10 (the Carried pill opens Equipped / Carried / Not carried; rows and containers drag onto bands or back onto you)
// v0.2.0 — 2026-12-10 (Gear tab in the ARS pattern: carried, magic and known columns, container bands, tick boxes, item window; no paper doll)
// The Character window of adnd-game.html: a Sheet tab (abilities, each weapon's own to-hit, OSRIC saving throws, class and
// ancestry, details) and a Gear tab built from the GM-approved mockup "Gear tab in the ARS pattern" (10 Dec 2026).
// Loaded after the game's script; replaces its charWin.

const CW_CLASS={
  fighter:['any armour, shield and weapon'],
  paladin:['any armour, shield and weapon'],
  ranger:['any armour, shield and weapon'],
  cleric:['any armour and shield; club, flail, hammer, mace, staff'],
  druid:['leather and wooden shield; club, dagger, dart, hammer, scimitar, sling, spear, staff'],
  'magic-user':['no armour; dagger, dart, staff'],
  illusionist:['no armour; dagger, dart, staff'],
  thief:['leather, padded or studded, no shield; club, dagger, dart, sling, one-handed swords'],
  assassin:['leather or studded and shield; any weapon'],
  monk:['no armour; club, crossbow, dagger, hand axe, javelin, pole arm, spear, staff'],
};
const CW_RACE={human:'no special abilities, no level limit',dwarf:'infravision 60 ft; stone-kenning; sturdy against magic and poison',elf:'infravision 60 ft; +1 with bows and swords; resists sleep and charm',gnome:'infravision 60 ft; stone-kenning; sturdy against magic and poison','half-elf':'infravision 60 ft; finds secret doors; resists sleep and charm',halfling:'infravision 60 ft; +3 with bow and sling; sturdy against magic and poison','half-orc':'infravision 60 ft'};
function cwOrd(n){return n+(n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th');}
function cwKv(k,v){return '<div class="cw-kv"><span>'+k+'</span><span>'+v+'</span></div>';}
function cwFoot(c){return '<div class="win-f"><span style="font-size:14px">Purse <b>'+ESC(ADNDEquipment.priceText(ADNDPurse.toGP(purse(c))))+'</b></span><button class="btn" style="margin-left:auto;min-height:44px;padding:8px 16px" data-close>Close</button></div>';}

// The company stores mounts together. Ownership controls this list, riding controls travel.
function companyTab(c,who,tab){
  if(tab==='henchmen'&&c===CUR&&RET&&!CB&&inSettlement()){
    processArrivals();
    if(party().some(m=>m.kind==='soldier'&&!m.quest&&m.paidUntil<=nowAbs()))payDue();
  }
  return ADNDRelationships.companyTab({orders:ORDERS,notify:()=>henchSoon(),since:m=>dateText(fromAbs(m.hiredAbs)),
    loyalty:m=>R9.loyalty(c,m,nowAbs()),weaponFor:(m,k)=>{
      if(!['shoot','guard','melee'].includes(k))return null;
      const i=hWeapons(m).findIndex((w,i)=>!!hWeapon(m,i).ranged===(k==='shoot'));
      return i<0?null:i;
    },canTrain,c,who,tab,RET,win,ESC,holderList,holderById,loadInfo,holdW,lbText,
    mountBeast,rideLock,setTravelRide,aHp,aMax,aStat,clsLine,maxHench,henchLocked,newMount,mountDef,MOUNT_BEAST,
    canCreate:()=>isGM()||campGm(),refresh:()=>{hud();draw();charWin(tab)}});
}
function rideLock(c,H){
  if(H&&!ADNDRiding.available(H.m))return 'This companion is unavailable.';
  if(window.GCCLocalPilot?.moving)return 'Finish or stop the journey before changing mounts.';
  if(CB||window.GCCSidebar?.gearLocked?.())return 'Finish combat before changing mounts.';
  const travel=window.GCCLocalPilot?.travel();
  if((travel||window.GHTravel)&&String(c._id)!==(travel?.pc??ADNDWhere.pc))return 'Open the map as this character to change mounts.';
  return '';
}
function setTravelRide(c,H,id,tab){
  const member=H?.id||'',locked=rideLock(c,id?H:null);
  if(locked)return toast(locked);
  const fresh=H?loadInfo(holdW(member),H.m.ch):loadInfo();
  if(id&&!ADNDRiding.mounts(H?c:{...c,_load:fresh.w},RET,member,fresh.w).some(m=>m.id===id&&!m.taken&&m.move))return toast('Mount unavailable. Reopen Move.');
  const map=window.GCCLocalPilot?.travel()||window.GHTravel;
  if(map){if(!map.choose(id,member,fresh.w))return;}
  else{
    if(!ADNDRiding.write(c._id,id,member)){toast('Could not save travel mount.');return;}
    window.dispatchEvent(new Event('gcc-ride'));
  }
  charWin(tab);
}
function charWin(tab){
  if(tab)CW_TAB=tab;const c=CUR;if(!c)return;if(!GEAR.who)gearSetup(c);
  const WHO=GEAR.who?holderById(GEAR.who):null;if(!WHO)GEAR.who='';
  if(WHO?.m.kind==='henchman'){
    WHO.snapshot=JSON.stringify(WHO.m.ch);
  }
  const hench=WHO?.m.kind==='henchman'?WHO.m.ch:null;
  const subject=hench||c;
  const pct=xpPct(subject);
  let bonus=false;try{const k=clsList(subject);bonus=k.length===1&&ADNDChargen.classXPBonus(k[0],{str:+subject.str,int:+subject.int,wis:+subject.wis,dex:+subject.dex,con:+subject.con,cha:+subject.cha},100)>0;}catch(e){}
  const xpBox=CW_TAB==='sheet'&&(!WHO||hench)?'<div style="width:min(180px,22%);min-width:0"><div class="cw-bar" style="height:5px"><div style="width:'+pct+'%;background:var(--gold2)"></div></div><div style="font-size:12px;color:var(--tx3);text-align:right;margin-top:3px">XP '+ESC(xpLine(subject))+(bonus?' · 10% bonus':'')+'</div></div>':'';
  const gearOwner=JSON.stringify([c._id,GEAR.who||'']);
  if(GEAR.owner!==gearOwner){GEAR.owner=gearOwner;GEAR.tick.clear();GEAR.find='';}
  const SW=WHO?(WHO.mount?null:WHO.m):ME0,spOk=!!SW&&(isCaster(SW)||!!(wChar(SW)&&turnLevelOf(wChar(SW))));if(CW_TAB==='spells'&&!spOk)CW_TAB='sheet';if(CW_TAB==='fx'&&!SW)CW_TAB='sheet';const fxN=SW?effectsCount(SW):0;
  const title=WHO&&!hench?WHO.name:subject.characterName||WHO?.name||'Character';
  const subtitle=WHO&&!hench?(WHO.mount?WHO.role:roleOf(WHO.m))+' · with '+c.characterName:
    [[cap(subject.race||''),subject.characterClass,subject.level].filter(Boolean).join(' '),subject.alignment,
      hench?'Henchman of '+c.characterName:''].filter(Boolean).join(' · ');
  const head='<div class="win-h" style="align-items:center;gap:12px"><div class="port" style="width:44px;height:44px;font-size:20px">'+
    (WHO&&!hench?ESC(WHO.first.charAt(0).toUpperCase()):portHtml(subject))+'</div>'+
    '<div style="flex:1;min-width:0"><b style="font-size:19px">'+ESC(title)+'</b><i style="display:block">'+ESC(subtitle)+'</i></div>'+xpBox+
    '<button class="win-x" aria-label="Close" style="min-width:44px;min-height:44px">×</button></div>';
  const canOwn=!WHO||(WHO&&!WHO.mount&&WHO.m.kind==='henchman'&&WHO.m.ch);
  if((WHO&&CW_TAB==='henchmen')||(!canOwn&&CW_TAB==='mounts'))CW_TAB='sheet';
  if(CW_TAB==='service'&&(!WHO||!canOwn))CW_TAB='sheet';
  const company=['henchmen','mounts','service'].includes(CW_TAB)?companyTab(c,WHO,CW_TAB):null;
  const tabs='<div class="win-tabs" style="padding:0 6px;flex-wrap:wrap">'+[['sheet','Sheet'],['inv','Gear'],['level','Details']].concat(spOk?[['spells','Spells']]:[]).concat(SW?[['fx','Effects'+(fxN?' '+fxN:'')]]:[]).concat(!WHO?[['henchmen','Henchmen']]:[]).concat(WHO&&canOwn?[['service','Service']]:[]).concat(canOwn?[['mounts','Mounts']]:[]).map(([k,l])=>'<button data-cwtab="'+k+'" style="min-height:44px;padding:11px 14px"'+(k===CW_TAB?' class="on"':'')+'>'+l+'</button>').join('')+'</div>';
  const keep=win.querySelector('.cw-pack'),top=keep?keep.scrollTop:0;
  // The frame owns resizing. Detached sheets fill their shadow host.
  if(!win.classList.contains('actor-frame')){
    const detached=!!win.getRootNode().host;
    win.style.width=detached?'100%':'min(850px, 96vw)';
    win.style.height=detached?'100%':'min(660px, 92dvh)';
  }
  win.innerHTML=head+tabs+(WHO?.mount&&CW_TAB==='level'?mountDetails(c,WHO):company?company.html:CW_TAB==='fx'?'<div class="win-b" style="padding:10px 16px">'+fxBody(SW)+'</div>':CW_TAB==='level'?(WHO?(!WHO.mount&&WHO.m.kind==='henchman'&&WHO.m.ch?'<div class="win-b" style="padding:10px 16px">'+levelBody(WHO.m.ch)+'</div>':'<div class="win-b" style="padding:16px"><div class="cw-empty">'+ESC(WHO.first)+' has no class levels to show.</div></div>'):'<div class="win-b" style="padding:10px 16px">'+levelBody(c)+'</div>'):CW_TAB==='spells'?spellsTab(c,SW):CW_TAB==='sheet'?(WHO?whoSheet(c,WHO):'<div class="win-b" style="padding:10px 16px">'+sheetBody(c)+'</div>'+cwFoot(c)):(WHO?holderBody(c,WHO):gearBody(c))+'<div class="win-f" style="font-size:14px;color:var(--tx3)">'+(WHO?(holdRows(WHO.id).length?'<button class="btn" id="gr-allback" style="min-height:44px;padding:8px 16px">Take everything back</button>':'')+(WHO.mount?'':'<button class="btn" id="gr-sheet" style="min-height:44px;padding:8px 16px">'+ESC(WHO.first)+'’s sheet</button>'):'<span>Drag to an actor or container. Shift-drag to split. Select items for Transfer.</span>')+'<button class="btn" style="margin-left:auto;min-height:44px;padding:8px 16px" data-close>Close</button></div>');win.classList.add('on');
  win.querySelector('.win-x').onclick=closeWin;bindClose();
  if(window.ADNDRelationships&&(isGM()||campGm())&&(!WHO&&CW_TAB==="sheet"&&c.actorType!=="npc")){
    const btn=document.createElement('button'),x=win.querySelector('.win-x');
    btn.className='btn';btn.dataset.service='';btn.textContent='Assign henchman';
    btn.onclick=()=>ADNDRelationships.open({owner:c._id,assign:!WHO,actor:WHO?WHO.m.id:''});
    x.before(btn);
  }
  if(win.querySelector('[data-move-box]'))bindRide(c,WHO);
  window.ADNDWeaponBreakdown.bind(win);
  if(win.querySelector('[data-ability]'))window.ADNDAbilities.bind(win,WHO?.m?.ch||c,d,logl,ESC,protectionOf);
  win.querySelectorAll('[data-cwtab]').forEach(b=>b.onclick=()=>charWin(b.dataset.cwtab));
  if(company){company.bind();return;}
  if(WHO?.mount)bindMount(c,WHO);
  GearTransfer.bind(win,{c,member:GEAR.who||'',toast,label:gShown,sorted:()=>!!GEAR.sort,container:isCont,clear:()=>GEAR.tick.clear(),ground:r=>{dropRow(r);charWin('inv');}});
  if(CW_TAB==='inv'){gearBind();if(WHO?.m.kind==='henchman')bindHenchKit(WHO);const p=win.querySelector('.cw-pack');if(p)p.scrollTop=top;}
  else{win.querySelectorAll('[data-who]').forEach(b=>b.onclick=()=>{GEAR.who=b.dataset.who;charWin();});if(CW_TAB==='level'){if(!WHO)levelBind(c);else if(!WHO.mount&&WHO.m.kind==='henchman'&&WHO.m.ch)levelBind(WHO.m.ch);}else if(CW_TAB==='fx')fxBind(SW);else if(CW_TAB==='spells')spellsBind(SW);else if(WHO)whoBind(WHO);}
}
// ── Effects tab: what is acting on this character, in the ARS groups ──
const FX_UI={open:{temp:true,passive:true,off:false,supp:true},edit:'',add:false,card:''};
function fxBody(w){
  const R=effectsOf(w),gm=isGM(),who=w===ME0?String(CUR.characterName||'You').split(' ')[0]:aFirst(w);
  const G=[['temp','Temporary',true],['passive','Passive',false],['off','Inactive',false],['supp','Suppressed',false]];
  const btn=(a,id,ch,tip)=>'<button type="button" data-fx="'+a+'" data-id="'+ESC(id)+'" title="'+tip+'" aria-label="'+tip+'" style="min-width:34px;min-height:34px;background:none;border:1px solid var(--brd3);border-radius:6px;color:var(--tx1);font-size:16px;cursor:pointer">'+ch+'</button>';
  const row=e=>{const ed=FX_UI.edit===e.id&&e.rec&&gm;
    return '<div style="display:grid;grid-template-columns:minmax(0,1fr) 150px 150px 118px;gap:10px;align-items:start;padding:8px 6px;border-top:1px solid var(--brd3)">'+
      '<div><span aria-hidden="true" style="color:'+(e.on===false?'var(--tx3)':'var(--gold2)')+'">'+(e.on===false?'○':'●')+'</span> '+(e.k&&FX_SPELL[e.k]&&spellRefByKey('',FX_SPELL[e.k])?'<button type="button" data-fx="card" data-id="'+ESC(e.id)+'" title="Open the spell card" style="background:none;border:0;padding:0;color:var(--tx1);font:inherit;font-size:16px;font-weight:700;cursor:pointer">'+ESC(e.name)+'</button>':'<b style="font-size:16px">'+ESC(e.name)+'</b>')+(e.does?'<div style="font-size:14px;color:var(--tx2);padding-left:18px">'+ESC(e.does)+'</div>':'')+'</div>'+
      '<div style="font-size:15px;color:var(--tx2)">'+ESC(e.src)+'</div>'+
      '<div style="font-size:15px">'+(ed?'<input type="number" id="fx-min" min="1" value="'+e.mins+'" style="width:64px;min-height:34px"> min <button type="button" class="buy" data-fx="save" data-id="'+ESC(e.id)+'" style="min-height:34px;padding:2px 10px">Save</button>':ESC(e.dur))+'</div>'+
      '<div style="display:flex;gap:6px;justify-content:flex-end">'+(gm&&e.diagnosis?btn('resolve',e.id,'✓','Resolve disease'):gm&&e.rec?btn('toggle',e.id,e.on?'◉':'○',e.on?'Switch off':'Switch on')+btn('edit',e.id,'✎','Change the time left')+btn('del',e.id,'🗑','Remove'):'')+'</div></div>';};
  const add=FX_UI.add&&gm?'<div style="display:flex;gap:8px;align-items:center;padding:8px 6px;border-top:1px solid var(--brd3)"><select id="fx-new" style="min-height:36px">'+Object.keys(FX_DEF).map(k=>'<option value="'+k+'">'+ESC(FX_DEF[k][0])+'</option>').join('')+'</select><input type="number" id="fx-newmin" min="1" value="10" style="width:70px;min-height:36px"> min <button type="button" class="buy" data-fx="addgo" data-id="" style="min-height:36px;padding:4px 14px">Add</button></div>':'';
  const body=G.map(([k,label,first])=>{const L=R.filter(e=>e.grp===k),open=FX_UI.open[k];
    return '<div style="margin-bottom:8px"><div style="display:grid;grid-template-columns:minmax(0,1fr) 150px 150px 118px;gap:10px;align-items:center;padding:6px;background:var(--bg3,rgba(255,255,255,.04));border-radius:6px">'+
      '<button type="button" data-fx="fold" data-id="'+k+'" style="background:none;border:0;color:var(--tx1);font:inherit;font-weight:700;text-align:left;cursor:pointer;min-height:34px">'+(open?'▼':'▶')+' '+label+(open&&L.length?'':' ('+L.length+')')+'</button>'+
      '<span style="font-size:13px;color:var(--tx3)">Source</span><span style="font-size:13px;color:var(--tx3)">'+(k==='temp'?'Duration':'')+'</span>'+
      '<span style="text-align:right">'+(first&&gm?'<button type="button" class="buy" data-fx="add" data-id="" style="min-height:34px;padding:2px 12px">+ Add</button>':'')+'</span></div>'+
      (open?(k==='temp'?add:'')+L.map(row).join(''):'')+'</div>';}).join('');
  let card='';if(FX_UI.card&&FX_SPELL[FX_UI.card]){const k=FX_SPELL[FX_UI.card],R2=spellRefByKey('',k);if(R2)card=spellCard({name:k.replace(/(^|\s)\S/g,x=>x.toUpperCase()),cls:'',lv:0,meta:null},R2);}
  const actor=w===ME0?CUR:w.ch;
  let equipment='';
  if(actor?.items?.length){
    const weapon=w===ME0?curWeapon():hWeapon(w);
    const up=w===ME0?shieldUp():!(weapon.twoHand||actor.shieldSlung);
    equipment=window.ADNDProtection.panel(actor,{minute:nowAbs(),weapon,shieldUp:up,target:CB?.target,magicOf,isWeapon:isWeaponRow,gm},ESC,gName);
  }
  return equipment+body+(equipment||R.length?'':'<div style="font-size:15px;color:var(--tx3);padding:6px">Nothing is acting on '+ESC(who)+'.</div>')+card;
}
function fxBind(w){
  const actor=w===ME0?CUR:w.ch;
  win.querySelectorAll('[data-magic-item]').forEach(b=>{
    const item=actor.items[+b.dataset.magicItem];
    b.onclick=()=>{if(actor.items.includes(item))gearInfo(actor,item);else charWin('fx');};
  });
  win.querySelectorAll('[data-fx]').forEach(b=>b.onclick=()=>{const a=b.dataset.fx,id=b.dataset.id,k=id.indexOf('fx:')===0?id.slice(3):'';
    if(a==='fold')FX_UI.open[id]=!FX_UI.open[id];
    else if(a==='card')FX_UI.card=FX_UI.card===k?'':k;
    else if(!isGM())return;
    else if(a==='resolve'){if(GHHealth.resolve(fxHolder(w),id)){if(w===ME0)saveChar(CUR);else saveRet();}}
    else if(a==='toggle')fxToggle(w,k);
    else if(a==='del')fxDrop(w,k);
    else if(a==='edit')FX_UI.edit=FX_UI.edit===id?'':id;
    else if(a==='save'){fxSetMins(w,k,($('fx-min')||{}).value);FX_UI.edit='';}
    else if(a==='add')FX_UI.add=!FX_UI.add;
    else if(a==='addgo'){addFx(w,$('fx-new').value,Math.max(1,+$('fx-newmin').value||10),'the GM');FX_UI.add=false;hud();draw();}
    charWin();});
  {const x=$('sp-card-x');if(x)x.onclick=()=>{FX_UI.card='';charWin();};const body=win.querySelector('.win-b');if(body)body.style.position='relative';}
}
// ── Level tab: experience by class, and the record of levels gained and the hit points each brought ──
// A detached sheet may outlive its owner, campaign or persisted record.
function sheetRevision(c){
  const owner=CUR,scope=()=>window.ADNDWhere?.camp?.()||'';
  const cp=scope();
  const read=()=>c===owner
    ? JSON.stringify(allChars().find(x=>String(x._id)===String(owner._id)))
    : localStorage.getItem(retKey(owner));
  const saved=read();
  return ()=>CUR===owner&&scope()===cp&&read()===saved;
}
function levelGM(c){
  if(!isGM()||CB||!CUR)return false;
  const cp=typeof ADNDWhere!=='undefined'?ADNDWhere.camp():null;
  if(cp && !(CAMP_GM===true && String(CAMP_GM_FOR)===String(cp))&&!campGm())return false;
  if(c!==CUR&&henchLocked())return false;
  return c===CUR||party().some(m=>m.kind==='henchman'&&m.ch===c);
}
function levelSave(c,note){
  gmSave({m:c!==CUR});
  gmLog(ESC(c.characterName||'Character')+' · '+ESC(note));
  charWin('level');
}
// OSRIC Player Guide 1.3. The mode describes support in the game, not ownership.
function classBenefits(c,k,n){
  const rows=[],add=(at,name,mode='GM',note='')=>rows.push({at,name,mode,note});
  const spells=(at,name)=>add(at,name,'Action','Prepare and cast from Spells');
  if(['fighter','paladin','ranger'].includes(k)){
    const ranger=k==='ranger',second=ranger?15:13;
    add(1,'Weapon specialization',specLvl(c)&&c.specWeapon?'Automatic':'GM',specLvl(c)&&c.specWeapon?'Applies when using '+c.specWeapon:'Optional at creation · see Weapon proficiencies');
    add(2,'Heroic Assault','Action','Melee against eligible weak foes in combat');
    if(n<second)add(ranger?8:7,'Melee combination','Automatic','3 attacks over 2 rounds before specialization');
    add(8,'Mighty Blow','Automatic','Extra melee damage when the adjusted target number falls below zero');
    add(second,'Melee combination','Automatic','2 attacks per round before specialization');
  }
  if(k==='paladin'||k==='cleric'){
    const at=k==='paladin'?3:1;
    add(at,'Turn undead','Action','Combat · effective cleric level '+Math.max(1,n-at+1));
  }
  switch(k){
    case 'fighter':add(9,'Stronghold and title');break;
    case 'paladin':
      add(1,'Lay on hands','Action',2*n+' HP · '+(c.layDay===layDay()?'Used today':'Available from Spells'));
      add(1,'Detect evil and protection from evil');add(1,'Disease immunity and curing','GM','Curing Touch · '+(n>=10?3:n>=5?2:1)+' per week');
      add(4,'Holy steed');spells(9,'Cleric spells');break;
    case 'ranger':
      add(1,'Tracking');add(1,'Alert and stealthy','Action','Sneak grants +15 to the campaign quiet approach chance. A concealed opening improves surprise.');
      add(1,'Fell Handed','GM','+'+n+' melee damage against evil humanoids or giants');
      spells(8,'Druid spells');spells(9,'Magic-user spells');break;
    case 'cleric':
      spells(1,'Cleric spells');add(7,'Divine craft');add(9,'High priesthood');add(16,'Divine power');break;
    case 'druid':
      spells(1,'Druid spells');add(1,'Fire and lightning saves','GM','+2 to saves');
      add(3,'Druid’s knowledge and wilderness movement');add(7,'Immunity to fey charm');
      add(7,'Shapeshift','GM','Three changes per day');add(7,'Druidic craft');add(13,'Druidic power');break;
    case 'magic-user':
      spells(1,'Magic-user spells');add(7,'Eldritch craft');add(12,'Eldritch power');break;
    case 'illusionist':
      spells(1,'Illusionist spells');add(7,'Phantasmal craft');add(14,'Phantasmal power');break;
    case 'assassin':
      add(1,'Assassination and disguise');add(4,'Hire assassins');add(8,'Hire thieves');
      if(+c.int>=15)add(9,'Special languages','GM','Up to '+(+c.int-14));add(9,'Brew poison');add(12,'Hire any henchmen and read scrolls');
      add(14,'Guildmaster');add(15,'Lord of Assassins');break;
    case 'thief':add(10,'Read scrolls and establish a guild');break;
    case 'monk':
      add(1,'Unarmed strikes, missile defense and thieving skills');
      add(2,'Weapon damage','GM','+'+Math.max(0,Math.floor(n/2)-Number(+c.str<15))+' damage');
      add(+c.wis>=15?3:5,'Speak with animals');add(4,'Controlled fall and mind shield');
      add(+c.con>=11?5:6,'Disease immunity');add(5,'Control bodily time');add(6,'Suspended animation');
      add(7,'Heal self','GM','Once per day · 1d4 + '+Math.max(1,n-6)+' HP');
      add(+c.wis>=15?8:9,'Speak with plants');
      add(9,'Mind control resistance','GM',((+c.wis>=15?50:40)+5*(n-9))+'%');
      add(11,+c.con>=11?'Poison immunity':'+2 to poison saves');
      add(12,'Geas and quest immunity');if(+c.wis>=15)add(13,'Harmonic touch');break;
  }
  if(k==='thief'||k==='assassin'){
    const mult=RULES?.getBackstab?.(n)?.multiplier;
    add(1,'Backstab','GM',mult?'+4 to hit · ×'+mult+' damage from behind an unaware target':'Requires an unaware target');
    const tier=[5,9,13,17].find(l=>l>n&&(k==='thief'||l<=15));
    if(tier&&mult)add(tier,'Backstab ×'+RULES.getBackstab(tier).multiplier);
    add(k==='thief'?1:3,'Thief skills','Action','Sneak uses Move Quietly and may use Hide in darkness. Use Search for traps. Other checks may require the GM.');
  }
  return rows.sort((a,b)=>a.at-b.at);
}
function classPanel(c,r){
  const k=r.cls.replace('_','-'),n=r.trained,rows=classBenefits(c,k,n);
  if(!rows.length)return '';
  const current=rows.filter(x=>x.at<=n),up=rows.filter(x=>x.at>n&&(r.cap==null||x.at<=r.cap));
  let skills='';
  if(k==='thief'&&RULES?.getThiefSkillProfile){
    const race=ADNDChargen.ancestry(c)||'human';
    try{
      const p=RULES.getThiefSkillProfile({level:n,dexterity:+c.dex||10,race});
      const labels={climb:'Climb',hide:'Hide',listen:'Listen','pick-locks':'Pick locks','pick-pockets':'Pick pockets','read-languages':'Read languages','move-quietly':'Move quietly',traps:'Traps'};
      skills='<details data-skills style="overflow-x:auto"><summary>Skill breakdown · '+p.totals.traps+'% traps</summary><table style="width:100%;font-variant-numeric:tabular-nums"><thead><tr><th>Skill</th><th>Base</th><th>Dex</th><th>Race</th><th>Total</th></tr></thead><tbody>'+
        Object.keys(labels).map(id=>'<tr><th scope="row">'+labels[id]+'</th><td>'+p.base[id]+'</td><td>'+sgn0(p.dexterityAdjustments[id])+'</td><td>'+sgn0(p.ancestryAdjustments[id])+'</td><td>'+p.totals[id]+'%</td></tr>').join('')+'</tbody></table></details>';
    }catch{skills='<div class="adv-note">Check ancestry and level for skill totals.</div>'}
  }
  const next=up.length?'Next · Level '+up[0].at+' · '+up.filter(x=>x.at===up[0].at).map(x=>x.name).join(', '):'';
  return '<section data-benefits="'+spAttr(k)+'" style="padding:6px 10px;overflow-wrap:anywhere"><b style="color:var(--gold)">'+ESC(CLS_LABEL[k]||cap(k))+' · Level '+n+'</b>'+
    '<div class="adv-info" style="grid-template-columns:6em minmax(0,1fr)">'+current.map(x=>'<b>'+x.mode+'</b><span>'+ESC(x.name)+(x.note?' · '+ESC(x.note):'')+'</span>').join('')+'</div>'+skills+
    (next?'<div class="adv-note">'+ESC(next)+'</div>':'')+'</section>';
}
function levelFeatures(c,k,n){
  const next=[];
  const slots=l=>{
    const s=RULES?.getSpellSlots?.(k,l,+c.wis||0);
    if(!s)return '';
    const fmt=a=>a?.join('/')?.replace(/(\/0)+$/,'')||'';
    return s.levels?'Spell slots '+fmt(s.levels):'Druid '+fmt(s.druid)+' · Magic-user '+fmt(s.mu);
  };
  try{
    const a=slots(n),b=slots(n+1);
    // Current capacity is shown once in the spell slots table.
    if(b&&a!==b)next.push(b);
  }catch{}
  if(k==='thief'&&RULES?.getThiefSkillBase){



    const a=RULES.getThiefSkillBase(n),b=RULES.getThiefSkillBase(n+1);
    const gains=Object.keys(a).filter(id=>b[id]>a[id]).map(id=>id.replace(/-/g,' ').replace(/([A-Z])/g,' $1').toLowerCase()+' +'+(b[id]-a[id])+'%');
    if(gains.length)next.push(gains.join(', '));
  }
  try{
    const a=RULES.getHitDiceAtLevel(k,n),b=RULES.getHitDiceAtLevel(k,n+1);
    const hp=b.dice>a.dice?(b.dice-a.dice)+'d'+RULES.HIT_DIE_PROGRESSION[k].dieSize:String(b.flatBonus-a.flatBonus);
    next.push('Base HP +'+hp+(clsList(c).length>1?' before class split':''));
  }catch{}
  return next.join(' · ')||'No change';
}
// Follow creation's best-class allowance. Only trained levels unlock slots.
function proficiencyInfo(c){
  const cg=window.ADNDChargen,E=window.ADNDEquipment,cs=clsList(c),lv=trainedLevels(c);
  const base=Math.max(0,...cs.map((k,i)=>cg.getProficiencySlots(k,lv[i])));
  const total=Math.max(0,base+(Number(c.wpAdjustment)||0)),free=cg.elfWeapons(c);
  const penalty=Math.max(...cs.map(k=>cg.getNonProfPenalty(k)));
  const next=cs.flatMap((k,i)=>{
    const n=cg.WEAPON_PROFICIENCY[k]?.at.find(n=>n>lv[i]&&cg.getProficiencySlots(k,n)>base);
    return n?[cap(k.replace('-',' '))+' '+n]:[];
  });
  const names=[],seen=new Set();
  for(const n of [...(Array.isArray(c.proficiencies)?c.proficiencies:[]),specLvl(c)&&c.specWeapon]){
    if(!n||seen.has(wKey(n)))continue;
    seen.add(wKey(n));names.push(String(n));
  }
  const refunded=names.filter(n=>cg.innateWeapon(c,n)).length;
  for(const n of free)if(!seen.has(wKey(n)))names.push(n);
  const spec=names.find(n=>specOf(c,{name:n}))||'',def=spec&&E.findWeapon(spec);
  const dbl=!!(spec&&c.specDouble&&specDoubleOK(spec));
  const cost=spec?(cg.specialisationCost(def,dbl)||2)-Number(cg.innateWeapon(c,spec)):0;
  const used=names.length-free.length+(spec?(cg.specialisationCost(def,dbl)||2)-1:0);
  // Imported sheets can spend earned increases and refunded slots. Missing
  // starting choices require GM review. Persist the reserve on first save.
  const initial=Math.max(0,...cs.map(k=>cg.getProficiencySlots(k,1)));
  const reserved=c.wpReserved??Math.max(0,initial-used-refunded);
  const available=Math.max(0,total-used-reserved);
  return {free,base,reserved,available,names,total,penalty,used,next,spec,dbl,def,cost};
}
function proficiencySummary(c){
  const {available,reserved,free,names,total,used,penalty,next,spec,dbl,def,cost}=proficiencyInfo(c);
  const rate=def?(def.ranged?specRofText(c,def):def.hurled?'':specRateText(c)):'';
  const special=spec?'<div class="adv-note">'+ESC(spec)+' · '+(dbl?'Double specialization · +3 hit / +3 damage':'Specialization · +1 hit / +2 damage')+' · '+cost+' slots'+(rate?' · '+ESC(rate):'')+'</div>':'';
  const open=spellHostReady()&&(c===CUR||!henchLocked());
  return `<div class="adv-note wp-budget"><b>${used} / ${total} slots</b> ${used>total?'<span style="color:var(--foe)">Over by '+(used-total)+'</span>':''}
    <span>Non-proficient ${sgn0(penalty)} to hit</span>
    ${open&&(levelGM(c)||available>0)?'<button id="wp-open">'+(levelGM(c)?'Manage · GM':'Learn weapon')+'</button>':''}</div>
    <div class="adv-note">${available} available${reserved?' · '+reserved+' missing starting slots require GM review':''}</div>
    ${free.length?'<div class="adv-note">Elf · Free · +1 to hit</div><div class="adv-profs">'+free.map(n=>'<span>'+ESC(n)+'</span>').join('')+'</div>':''}
    <div class="adv-profs">${names.filter(n=>!ADNDChargen.innateWeapon(c,n)).map(n=>'<span>'+ESC(n)+'</span>').join('')||'No learned weapons'}</div>
    ${special}${next.length?'<div class="adv-note">Next slot · '+ESC(next.join(' or '))+'</div>':''}`;
}
function proficiencyEditor(c){
  const gm=levelGM(c),original=JSON.stringify(c),start=proficiencyInfo(c),E=window.ADNDEquipment;
  const draft={...c,wpReserved:gm?0:start.reserved,proficiencies:start.names.slice(),specWeapon:start.spec,specDouble:start.dbl};
  const allowed=[...Object.values(E.WEAPONS),...Object.values(E.RANGED_WEAPONS)]
    .filter(d=>gm||clsList(c).some(k=>E.canUseItem(k,d))).map(d=>d.name).sort();
  const unchanged=sheetRevision(c);
  const valid=()=>spellHostReady()&&unchanged()&&(!gm||levelGM(c))&&JSON.stringify(c)===original&&
    (c===CUR||(!henchLocked()&&holderById(GEAR.who)?.m.ch===c));
  winShell('Weapon proficiencies',c.characterName||'', '<div class="adv" id="wp-body"></div><div role="alert" id="wp-error" style="color:var(--foe)"></div>',
    '<div class="win-f"><button class="buy" id="wp-save">'+(gm?'Save changes':'Learn selected weapons')+'</button><button class="btn" id="wp-cancel">Cancel</button></div>',null,530);
  const body=$('wp-body'),save=$('wp-save'),error=$('wp-error');
  $('wp-cancel').onclick=()=>charWin('level');
  function render(){
    const {available,names,total,used,spec,dbl}=proficiencyInfo(draft);
    save.textContent=gm?'Save changes':'Review choices';
    const choices=allowed.filter(n=>!names.some(p=>wKey(n)===wKey(p)));
    const canSpec=gm&&ADNDChargen.canSpecialise(clsList(c));
    const list=names.map((n,i)=>{
      const def=E.findWeapon(n),active=n===spec,gratis=ADNDChargen.innateWeapon(c,n);
      const select=canSpec&&def&&(active||!spec)&&allowed.includes(def.name);
      const option=(degree,label)=>'<option value="'+degree+'" '+(degree===(active?(dbl?2:1):0)?'selected':'')+'>'+label+'</option>';
      return `<div class="wp-budget adv-note"><b>${ESC(n)}${gratis?" · Elf (free)":""}</b>
        ${select?'<select aria-label="Training for '+spAttr(n)+'" data-wp-rank="'+i+'">'+option(0,gratis?'Free':'Proficient · 1')+option(1,'Specialized · '+(ADNDChargen.specialisationCost(def,false)-Number(gratis)))+(specDoubleOK(n)?option(2,'Double · '+(3-Number(gratis))):'')+'</select>':active?'Specialized':''}
        ${!gratis&&(gm||i>=start.names.length)?'<button data-wp-remove="'+i+'">Remove</button>':''}</div>`;
    }).join('');
    body.innerHTML='<div class="adv-block"><div class="adv-band">'+used+' / '+total+' slots used</div>'+(gm?'<label class="wp-budget adv-note">Total slots (base '+start.base+') <input type="number" id="wp-total" min="0" max="99" style="width:5em" value="'+total+'"></label>':'')+list+
      (choices.length&&available>0?'<div class="wp-budget adv-note"><select id="wp-choice" aria-label="Weapon"></select><button id="wp-add">Add</button></div>':'')+'</div>'+
      (gm?'GM corrections can override class restrictions and release unused slots. Specialization is normally chosen at creation.':'Once saved, only the GM can change these choices.');
    const picker=$('wp-choice');
    if(picker)E.weaponOptions(picker,choices,true);
    const hint=document.createElement('small');
    hint.textContent=!available?'No unused proficiency slots.':!choices.length?'All eligible weapons are already learned.':
      gm?'Learned weapons appear above. Crossbows are under Missile weapons.':
      'Only unlearned weapons allowed by your classes are listed.';
    body.append(hint);
    error.textContent=used>total?'Remove '+(used-total)+' excess slot(s) before saving.':'';
    save.disabled=used>total||(!gm&&names.length===start.names.length);
    if(gm)$('wp-total').onchange=e=>{
      const v=e.target.valueAsNumber;
      if(Number.isInteger(v)&&v>=0&&v<=99)draft.wpAdjustment=v-start.base;
      render();
    };
    if($('wp-add'))$('wp-add').onclick=()=>{const n=$('wp-choice').value;if(choices.includes(n)){draft.proficiencies.push(n);render()}};
    body.querySelectorAll('[data-wp-remove]').forEach(b=>b.onclick=()=>{
      const i=+b.dataset.wpRemove;
      if(!gm&&i<start.names.length)return;
      if(names[i]===spec){draft.specWeapon='';draft.specDouble=false}
      draft.proficiencies.splice(i,1);render();
    });
    body.querySelectorAll('[data-wp-rank]').forEach(b=>b.onchange=()=>{
      const n=names[+b.dataset.wpRank];
      draft.specWeapon=+b.value?n:'';draft.specDouble=b.value==='2'&&specDoubleOK(n);render();
    });
  }
  save.onclick=()=>{
    if(!body.isConnected||!valid())return error.textContent='Actor or access changed. Reopen Details.';
    const info=proficiencyInfo(draft);
    if(save.disabled||info.used>info.total)return;
    if(!gm){
      const added=info.names.slice(start.names.length);
      if(!added.length||added.length>start.available||added.some(n=>!allowed.includes(n))||start.names.some((n,i)=>info.names[i]!==n))return;
      if(save.textContent==='Review choices'){
        error.textContent='Learn '+added.join(', ')+'? Only the GM can undo this.';
        save.textContent='Confirm and learn';return;
      }
    }
    const changes={wpReserved:draft.wpReserved,proficiencies:info.names.filter(n=>!ADNDChargen.innateWeapon(c,n)||(c.proficiencies||[]).includes(n)),profNumber:info.total,nonProfPenalty:info.penalty,proficienciesSet:true};
    if(gm)Object.assign(changes,{wpAdjustment:info.total-info.base,specWeapon:info.spec,specDouble:info.dbl});
    const note=ESC(c.characterName||'Character')+' · '+(gm?'weapon proficiencies corrected':'learned '+ESC(info.names.slice(start.names.length).join(', ')));
    if(c!==CUR){
      const h=holderById(GEAR.who);h.snapshot=original;
      if(!saveHenchChange(h,changes,'level'))return error.textContent='Could not save. Reopen this henchman.';
    }else{Object.assign(c,changes);saveChar(c);hud();charWin('level')}
    if(gm)gmLog(note);else logl(note);
  };
  render();
}
// Read-only breakdowns. Use the same matrix and prepared entries as play.
function detailRolls(c,rows,th){
  if(rows.some(r=>!RULES.getAttackMatrixClass?.(r.cls.replace('_','-'))))
    return '<div class="adv-note">No OSRIC matrix for this class combination.</div>';
  const bands=rows.map(r=>{
    const id=r.cls.replace('_','-'),n=r.trained;
    return {name:r.name+' '+n,hit:RULES.getClassLinearThac0(id,n),saves:RULES.getSavingThrows(id,n)};
  });
  if(!bands.length)return '';
  const table=(title,heads,body)=>'<div class="adv-scroll"><table aria-label="'+title+'" style="font-variant-numeric:tabular-nums;white-space:nowrap"><thead><tr>'+heads.map(x=>'<th scope="col" style="padding:5px">'+ESC(String(x))+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>';
  const row=(label,values,strong=false)=>'<tr'+(strong?' style="color:var(--gold);font-weight:bold"':'')+'><th scope="row" style="padding:5px">'+ESC(label)+'</th>'+values.map(x=>'<td style="text-align:center;padding:5px">'+ESC(String(x))+'</td>').join('')+'</tr>';
  const matrix=[10,-1].map(first=>{
    const ac=Array.from({length:first===10?11:10},(_,i)=>first-i);
    const targets=v=>ac.map(a=>{
      const t=campaignTarget(v,a);
      return String(t.need)+(t.natural?'★':'');
    });
    const compare=bands.length>1||bands[0].hit!==th;
    return table('Attack targets for AC '+first+' through '+ac.at(-1),['AC',...ac],
      (compare?bands.map(b=>row(b.name,targets(b.hit))).join(''):'')+row('To hit',targets(th),true));
  }).join('');
  const fields=['savePPD','savePP','saveRSW','saveBW','saveSpell'];
  const best=fields.map((_,i)=>Math.min(...bands.map(b=>b.saves[i])));
  const recorded=fields.map(f=>c[f]==null||c[f]===''?'—':c[f]);
  const changed=recorded.some((v,i)=>+v!==best[i]);
  const saves=table('Saving throws',['Source','Poison¹','Petrify²','Items³','Breath','Spells'],
    (bands.length>1?bands.map(b=>row(b.name,b.saves)).join(''):'')+
    (changed?row('Class best',best):'')+row('Sheet',recorded,true));
  const bonus=ADNDChargen.stalwartBonus(c),ring=window.ADNDProtection.note(protectionOf(c));
  return '<details data-attack-matrix><summary class="adv-band">Attack matrix</summary>'+matrix+
    '<div class="adv-note">Base d20 targets before weapon and situational modifiers. ★ Natural 20 required. The modified total must also reach the number shown (DMG p. 82).</div></details>'+
    '<details data-save-matrix><summary class="adv-band">Saving throws'+(changed?' · Sheet differs':'')+'</summary>'+saves+
    '<div class="adv-note">¹ Includes paralysis and death · ² Includes polymorph · ³ Rods, staves and wands</div>'+
    (changed?'<div class="adv-note">A saved value differs or is missing. Review the class best with the GM.</div>':'')+
    (bonus?'<div class="adv-note">Stalwart +'+bonus+' to rolls against poison, aimed magic items and spells.</div>':'')+
    (ring?'<div class="adv-note">'+ESC(window.ADNDProtection.note(protectionOf(c)))+'</div>':'')+'</details>';
}
function detailSlots(c,x,max){
  const title=CLS_LABEL[x.cls]||x.cls;
  const wisdom=['cleric','druid'].includes(x.cls)&&clsList(c).includes(x.cls);
  const base=wisdom?(RULES.getSpellSlots(x.cls,trainedLevels(c)[clsList(c).indexOf(x.cls)],0)?.levels||x.slots):x.slots;
  const mem=memList(c).filter(e=>spellCls(c,e)===x.cls);
  const values=x.slots.map((total,i)=>{
    const entries=mem.filter(e=>+e.level===i+1);
    const prepared=entries.reduce((sum,e)=>sum+(+e.qty||0),0);
    return {total,base:base[i]||0,bonus:total-(base[i]||0),prepared,ready:entries.reduce((sum,e)=>sum+left(e),0)};
  });
  const line=(label,key)=>'<tr><th scope="row">'+label+'</th>'+Array.from({length:max},(_,i)=>{
    const v=values[i];
    if(!v?.total&&!v?.prepared)return '<td>—</td>';
    return '<td'+(key==='prepared'&&v.prepared>v.total?' style="color:var(--foe)"':'')+'>'+v[key]+'</td>';
  }).join('')+'</tr>';
  const extra=values.some(v=>v.bonus);
  return '<details data-slot-detail><summary class="adv-band">'+ESC(title)+' · Caster level '+x.lvl+'</summary><div class="adv-scroll"><table class="adv-slots"><thead><tr><th>Spell level</th>'+
    Array.from({length:max},(_,i)=>'<th scope="col">'+(i+1)+'</th>').join('')+'</tr></thead><tbody>'+
    (extra?line('Base','base')+line('Wisdom','bonus'):'')+line('Capacity','total')+line('Memorized','prepared')+line('Ready','ready')+'</tbody></table></div></details>';
}
function levelBody(c){
  const R=xpRows(c),gm=levelGM(c),L=Array.isArray(c.levelLog)?c.levelLog:[],sum=L.reduce((s,e)=>s+(+e.hp||0),0),mx=+(c.hpMax||0),rest=mx-sum,ready=canTrain(c);
  const cls=R.map((r,index)=>{
    const n=r.trained,k=r.cls.replace('_','-'),limit=r.cap!=null&&n>=r.cap;
    const next=levelFeatures(c,k,n);
    const low=RULES?.getExperienceThreshold?.(k,n)??0;
    const goal=RULES?.getExperienceThreshold?.(k,n+1)??r.next;
    const pct=limit||r.ready>n?100:goal>low?Math.min(100,Math.max(0,100*(r.xp-low)/(goal-low))):0;
    const name=ESC(cap(k.replace('-', '‑')));
    const training=limit?(n>r.cap?'Above limit':'At limit'):r.ready>n?'Ready':goal?(1500*n).toLocaleString()+' gp':'—';
    return `<div class="cd-class"><details class="adv-class">
      <summary class="adv-grid"><strong>${name}</strong><span class="adv-lvl">${n}</span>
      <span class="adv-xp">${r.xp.toLocaleString()}${goal&&!limit?' / '+goal.toLocaleString():''}
      <span class="adv-line"><i style="width:${pct}%"></i></span></span>
      <span class="adv-cost ${r.ready>n&&!limit?'adv-ready':''}">${training}</span></summary>
      <div class="adv-info"><b>XP bonus</b><span>${r.bonus?'+10%':'None'}${r.prime?' · '+ESC(r.prime):''}</span>
      <b>Racial limit</b><span>${r.cap??'None'}</span>

      ${limit||!goal?'':`<b>Level ${n+1}</b><span>${ESC(next)}</span>
      <b>Training</b><span>${r.ready>n?(1500*n).toLocaleString()+' gp':Math.max(0,goal-r.xp).toLocaleString()+' XP needed'} · 1d3 weeks · Village or larger</span>`}</div></details><button data-classhp="${index}" aria-label="${name} class details">HP / XP</button></div>`;
  }).join('');
  const train=ready?'<div class="adv-note">'+(window.ADNDService?ADNDService.training(c):'Return to a settlement to train.')+'</div>':'';
  const rows=L.map((e,i)=>`<tr><td>${ESC(e.label||'—')}</td><td>${ESC(e.roll||'—')}</td><td>${+e.hp||0}</td><td>${ESC(e.when||'')}</td>
    ${gm?`<td><button data-lvedit="${i}" aria-label="Edit ${ESC(e.label||'record')}">Edit</button></td>`:''}</tr>`).join('');
  const member=c===CUR?null:party().find(m=>m.ch===c);
  const stats=member?aStat(member):null;
  const ac=stats?stats.ac:acNow(),shieldless=c.acShieldless==null||c.acShieldless===''?ac:c.acShieldless;
  const rear=c.acRear==null||c.acRear===''?shieldless:c.acRear;
  const combat=[['AC',ac],['Shieldless',shieldless],['Rear',rear],['Base THAC0',stats?stats.thac0:classThac0()]];
  const casters=casterClasses(c).filter(x=>x.slots.some(Boolean));
  const max= Math.max(0,...casters.map(x=>x.slots.reduce((last,n,i)=>n?i+1:last,0)));
  const slots=casters.map(x=>detailSlots(c,x,max)).join('');
  const benefits=R.map(r=>classPanel(c,r)).join('');
  const ancestry=ADNDChargen.ancestryNotes(c);
  return `<div class="adv">
    ${ancestry.length?`<details class="adv-block"><summary class="adv-band">Racial abilities · ${ESC(cap(c.race))}</summary><div class="adv-info" data-ancestry style="grid-template-columns:minmax(80px,1fr) 3fr">${ancestry.map(([name,value])=>'<b>'+ESC(name)+'</b><span>'+ESC(value)+'</span>').join('')}</div></details>`:''}
    <div class="adv-block"><div class="adv-band">Experience by class${gm?'<button id="lv-edit">Edit XP &amp; HP · GM</button>':''}</div>
    <div class="adv-grid adv-labels"><span>Class</span><span>Level</span><span>Earned / Next</span><span>Training</span></div>${cls}${train}</div>
    ${benefits?'<details class="adv-block" data-class-abilities><summary class="adv-band">Class abilities</summary>'+benefits+'</details>':''}
    <details class="adv-block" open><summary class="adv-band">Combat</summary>
      <div class="adv-combat">${combat.map(([label,v])=>`<div>${label}<b>${ESC(String(v??'—'))}</b></div>`).join('')}</div>
      ${RULES?.getClassLinearThac0&&RULES?.getSavingThrows?detailRolls(c,R,stats?stats.thac0:classThac0()):''}
      <details class="adv-log" ${L.length&&L.length<=3?'open':''}>
      <summary>Hit points by level <span>${c.hpCurrent==null||c.hpCurrent===''?mx:+c.hpCurrent} / ${mx} HP</span></summary>
      ${L.length?`<table><thead><tr><th>Level</th><th>Roll</th><th>HP</th><th>When</th>${gm?'<th></th>':''}</tr></thead><tbody>${rows}</tbody></table>`:''}
      ${rest||!L.length?`<div class="adv-note">${rest<0?'Recorded gains exceed maximum HP by '+(-rest)+'.':rest+' HP earned before records began.'}</div>`:''}
      ${gm?'<button id="lv-add">+ Add record</button>':''}
    </details></details>
    <details class="adv-block" open><summary class="adv-band">Weapon proficiencies</summary>
      ${proficiencySummary(c)}</details>
    ${max?`<details class="adv-block" open><summary class="adv-band">Spell slots by level</summary>
      ${slots}</details>`:''}
    </div>`;
}
function classDetails(c,index){
  const rows=xpRows(c),r=rows[index],gm=levelGM(c)&&spellHostReady();
  if(!r)return;
  const k=r.cls.replace('_','-'),label=cap(k.replace('-',' ')),norm=s=>String(s).toLowerCase().replace(/[ _-]/g,'');
  const log=Array.isArray(c.levelLog)?c.levelLog:[],before=JSON.stringify(c),unchanged=sheetRevision(c);
  const max=+c.hpMax||0,hp=c.hpCurrent==null||c.hpCurrent===''?max:+c.hpCurrent;
  const profile=conProf(c),con=Number((/^(fighter|paladin|ranger)$/.test(k)?profile.fighterHitPointAdjustment:null)??profile.hitPointAdjustment)||0;
  const shared=log.find(e=>rows.length>1&&String(e.label).includes(',')&&String(e.label).split(',').some(x=>norm(x)===norm(label+' 1')));
  const levels=[];
  const input=(id,title,v,min,top)=>gm?`<input id="cd-${id}" aria-label="${title}" type="number" min="${min}" ${top==null?'':'max="'+top+'"'} step="1" value="${v}" placeholder="—">`:v===''?'—':v;
  for(let n=1;n<=r.trained;n++){
    const hits=log.filter(e=>norm(e.label)===norm(label+' '+n));
    const e=hits[0],locked=hits.length>1||n===1&&shared;
    let dice=0,size=0,flat=0;
    try{
      const a=n===1?{dice:0,flatBonus:0}:RULES.getHitDiceAtLevel(k,n-1),b=RULES.getHitDiceAtLevel(k,n);
      size=RULES.HIT_DIE_PROGRESSION[k].dieSize;
      dice=b.dice-a.dice;flat=b.flatBonus-a.flatBonus;
    }catch{}
    const parsed=String(e?.roll||'').match(/^d(\d+) (\d+)(?:\s*([+−-]\s*\d+) Con)?(?:, divided by \d+)?$/i);
    const roll=dice&&+parsed?.[1]===size?+parsed[2]:'';
    const adj=dice?(parsed?Number((parsed[3]||'0').replace('−','-').replace(/\s/g,'')):con*dice):0;
    levels.push({n,e,locked,dice,size,flat,roll,adj});
  }
  const body=levels.map(({n,e,locked,dice,size,flat,roll,adj})=>{
    if(locked)return `<tr><td>${n}</td><td colspan="4">${n===1&&shared?'Shared creation · '+Number(shared.hp)+' HP across all classes':'Multiple records · review HP history'}</td></tr>`;
    const die=dice?(dice>1?dice:'')+'d'+size:flat?'+'+flat:'—';
    return `<tr><td>${n}</td><td>${die}</td><td>${dice?input('roll'+n,'Level '+n+' roll',roll,dice,dice*size):'—'}</td><td>${dice?sgn0(adj)||'0':'—'}</td><td>${input('gain'+n,'Level '+n+' HP gained',e?Number(e.hp):'',0)}</td></tr>`;
  }).join('');
  winShell(label+' · Level '+r.trained,c.characterName||'',
    `<div class="adv cd-panel"><div class="adv-block"><div class="adv-band">Class experience</div>
    <div class="cd-xp"><label>XP earned ${input('xp','XP earned',r.xp,0)}</label><span>Bonus ${r.bonus?'+10%':'—'}</span><span>Limit ${r.cap??'None'}</span></div></div>
    <div class="adv-block"><div class="adv-band">Hit points by level</div>
    <table><thead><tr><th>Level</th><th>Die</th><th>Roll</th><th>CON</th><th>HP gained</th></tr></thead><tbody>${body}</tbody></table></div>
    <div class="adv-note">Blank rolls are unknown. ${rows.length>1?'Gains include the split across '+rows.length+' classes. Round to nearest, halves up, minimum 1 HP. ':''}${gm?'Changing a roll recalculates its gain. New entries record history only.':''}</div>
    ${gm?'<label><input type="checkbox" id="cd-apply" checked> Adjust HP for changes to existing gains</label>':''}
    <p id="cd-preview" aria-live="polite"></p><div role="alert" id="cd-error"></div></div>`,
    '<div class="win-f">'+(gm?'<button class="buy" id="cd-save">Save changes</button>':'')+'<button class="btn" id="cd-back">'+(gm?'Cancel':'Back')+'</button></div>',null,540);
  const el=id=>win.querySelector('#cd-'+id);
  el('back').onclick=()=>charWin('level');
  el('preview').textContent=hp+' / '+max+' HP';
  if(!gm)return;
  const error=msg=>el('error').textContent=msg;
  function review(save){
    error('');
    const xp=el('xp').valueAsNumber;
    let delta=0;
    const next=log.slice();
    const fail=msg=>{el('preview').textContent='';error(msg)};
    if(!Number.isSafeInteger(xp)||xp<0)return fail('Enter whole, nonnegative XP.');
    for(const {n,e,locked,dice,size,roll,adj} of levels){
      if(locked)continue;
      const a=el('roll'+n),b=el('gain'+n);
      if(a&&(!a.validity.valid||roll!==''&&!a.value))return fail('Level '+n+' needs a roll from '+dice+' to '+dice*size+'.');
      if(!b.validity.valid||(!b.value&&(e||a?.value)))return fail('Enter a whole HP gain of zero or more for level '+n+'.');
      if(!b.value)continue;
      const gain=b.valueAsNumber;
      if(!Number.isSafeInteger(gain))return fail('Invalid HP gain.');
      const changed=a?.value&&a.valueAsNumber!==roll;
      if(e&&!changed&&gain===+e.hp)continue;
      const record=e?{...e}:{label:label+' '+n,when:'',roll:''};
      if(changed)record.roll='d'+size+' '+a.value+(adj?' '+sgn0(adj)+' Con':'')+(rows.length>1?', divided by '+rows.length:'');
      record.hp=gain;
      if(e){next[log.indexOf(e)]=record;delta+=gain-Number(e.hp)}
      else next.push(record);
    }
    if(!el('apply').checked)delta=0;
    if(!Number.isSafeInteger(max+delta)||max+delta<1||!Number.isSafeInteger(hp+delta)||hp>max)return fail('Check HP totals before saving.');
    el('preview').textContent='After save · '+(hp+delta)+' / '+(max+delta)+' HP';
    if(!save)return;
    if(!win.isConnected||!el('save')||!levelGM(c)||!spellHostReady()||!unchanged()||JSON.stringify(c)!==before)return fail('Access or character changed. Reopen class details.');
    const changes={levelLog:next,hpMax:max+delta,hpCurrent:hp+delta};
    if(xp!==r.xp){
      const ready=readyLevels(c);ready[index]=r.trained;
      const draft={...c,[XP_F[index]]:xp,levelReady:ready.join('/')};
      syncReady(draft);
      changes[XP_F[index]]=xp;changes.levelReady=draft.levelReady;
      xpRows(draft).forEach((x,j)=>changes['xpNextLevel'+(j?j+1:'')]=x.capped?'':RULES.getExperienceThreshold(x.cls.replace('_','-'),x.ready+1)??'');
    }
    const note=label+' XP and HP history corrected';
    if(c===CUR){Object.assign(c,changes);levelSave(c,note)}
    else{
      const h=holderById(GEAR.who);
      if(h)h.snapshot=before;
      if(h?.m.ch!==c||!saveHenchChange(h,changes,'level'))return fail('Could not save. Reopen this henchman.');
      gmLog(ESC(c.characterName)+' · '+ESC(note));
    }
  }
  for(const {n,dice,adj,flat,e} of levels){
    const a=el('roll'+n);
    if(a)a.oninput=()=>{
      el('gain'+n).value=a.value&&a.validity.valid?ADNDChargen.classHpGain((dice===1&&!e?window.ADNDAbilities.hitDie(a.valueAsNumber,+c.con):a.valueAsNumber)+adj+flat,rows.length):e?.hp??'';
    };
  }
  win.querySelector('.cd-panel').oninput=()=>review(false);
  el('save').onclick=()=>review(true);review(false);
}
function levelBind(c){
  if($('wp-open'))$('wp-open').onclick=()=>proficiencyEditor(c);
  win.querySelectorAll('[data-classhp]').forEach(b=>b.onclick=()=>classDetails(c,+b.dataset.classhp));
  window.ADNDService?.bindTraining(win,c,()=>charWin('level'));
  if(!levelGM(c))return;
  win.querySelector('#lv-edit').onclick=()=>levelEditWin(c);
  win.querySelector('#lv-add').onclick=()=>levelEditWin(c,-1);
  win.querySelectorAll('[data-lvedit]').forEach(b=>b.onclick=()=>levelEditWin(c,+b.dataset.lvedit));
}
function levelEditWin(c,i){
  const before=JSON.stringify(c),unchanged=sheetRevision(c);
  if(!levelGM(c))return;
  const totals=i===undefined,rows=xpRows(c),L=c.levelLog||[],e=L[i]||{label:'',roll:'',hp:0,when:''};
  const mx=+c.hpMax,hp=c.hpCurrent==null||c.hpCurrent===''?mx:+c.hpCurrent;
  const field=(id,label,value,num=false)=>`<label class="gr-f"><span>${ESC(label)}</span><input class="gr-in" id="lv-${id}" ${num?'type="number" step="1"':''} value="${ESC(String(value))}" style="width:100%;box-sizing:border-box"></label>`;
  const content=totals?rows.map((r,j)=>field('xp'+j,r.name+' XP',r.xp,true)).join('')+
    '<div style="display:flex;gap:12px">'+field('current','Current HP',hp,true)+field('max','Maximum HP',mx,true)+'</div>Enter final XP totals. Training eligibility updates without changing trained levels. HP totals do not rewrite the roll history.':
    field('label','Class and level',e.label)+field('roll','Roll and modifiers (description)',e.roll)+field('hp','HP gained after modifiers and class split',e.hp,true)+field('when','When',e.when)+
    '<label><input type="checkbox" id="lv-apply" '+(i>=0?'checked':'')+'> Adjust maximum and current HP by the difference</label><div id="lv-preview"></div>';
  winShell(totals?'Edit XP and hit points':i<0?'Add a level record':'Correct a level record',c.characterName||'',
    '<div style="display:grid;gap:12px;font-size:14px">'+content+'<div role="alert" id="lv-error" style="color:var(--foe)"></div></div>',
    '<div class="win-f">'+(i>=0?'<button class="btn" id="lv-del">Delete</button>':'')+'<button class="buy" id="lv-ok" style="margin-left:auto">Save</button><button class="btn" id="lv-back">Cancel</button></div>',null,480);
  const el=k=>win.querySelector('#lv-'+k),val=k=>el(k).value.trim(),num=k=>el(k).valueAsNumber;
  const error=s=>el('error').textContent=s;
  el('back').onclick=()=>charWin('level');
  const delta=del=>el('apply').checked?(del?0:num('hp'))-Number(e.hp||0):0;
  if(!totals){
    const preview=()=>{const d=delta(false);el('preview').textContent=Number.isSafeInteger(d)?'After save · '+(hp+d)+' / '+(mx+d)+' HP':'';};
    el('hp').oninput=el('apply').onchange=preview;preview();
  }
  function commit(del){
    if(!levelGM(c))return error('GM access outside combat is required.');
    if(+c.hpMax!==mx||+(c.hpCurrent===''?mx:c.hpCurrent??mx)!==hp)return error('HP changed. Reopen the editor.');
    if(!spellHostReady()||!win.isConnected||!unchanged()||JSON.stringify(c)!==before)
      return error('Character changed. Reload the sheet before saving.');
    const changes={};
    if(totals){
      const values=rows.map((_,j)=>num('xp'+j));
      if(values.some(x=>!Number.isSafeInteger(x)||x<0))return error('XP must be a nonnegative whole number.');
      const ready=readyLevels(c);
      values.forEach((x,j)=>{if(x!==rows[j].xp){changes[XP_F[j]]=x;ready[j]=rows[j].trained;}});
      if(Object.keys(changes).length){
        const draft={...c,...changes,levelReady:ready.join('/')};
        syncReady(draft);
        changes.levelReady=draft.levelReady;
        xpRows(draft).forEach((r,j)=>changes['xpNextLevel'+(j?j+1:'')]=r.capped?'':RULES.getExperienceThreshold(r.cls.replace('_','-'),r.ready+1)??'');
      }
      changes.hpMax=num('max');changes.hpCurrent=num('current');
    }else{
      if(!del&&(!val('label')||!Number.isSafeInteger(num('hp'))||num('hp')<0))return error('Enter a level and whole HP gained (zero or more).');
      const d=delta(del);
      changes.hpMax=mx+d;changes.hpCurrent=hp+d;
      const log=L.slice();
      if(del)log.splice(i,1);
      else{
        const item={...e,label:val('label'),roll:val('roll'),hp:num('hp'),when:val('when')};
        if(i<0)log.unshift(item);else log[i]=item;
      }
      changes.levelLog=log;
    }
    const {hpMax, hpCurrent}=changes;
    if(!Number.isSafeInteger(hpMax)||hpMax<1||!Number.isSafeInteger(hpCurrent)||hpCurrent>hpMax)return error('Maximum HP must be positive and at least current HP. Use whole numbers.');
    const note=totals?'XP and HP corrected':del?'Level record deleted':'Level record saved';
    if(c!==CUR){
      const h=holderById(GEAR.who);
      if(h)h.snapshot=before;
      if(h?.m.ch!==c||!saveHenchChange(h,changes,'level'))return error('Could not save this henchman. Check storage and reopen the sheet.');
      gmLog(ESC(c.characterName)+' · '+ESC(note));
    }else{
      Object.assign(c,changes);
      levelSave(c,note);
    }
    if(!totals&&win.querySelector('.adv-log'))win.querySelector('.adv-log').open=true;
  }
  el('ok').onclick=()=>commit(false);
  if(el('del'))el('del').onclick=async()=>{
    const button=el('del');
    if(await GCCDialog.confirm('Delete this level record?',delta(true)?'Subtract '+e.hp+' from current and maximum HP.':'HP totals will stay the same.')&&button.isConnected)commit(true);
  };
}


// ── anyone's Sheet: a follower or a mount ──
// A mount belongs to one actor but may carry another member of the company.
function mountRiders(c,H){
  const people=[null,...holderList().filter(p=>!p.mount&&p.m.kind==='henchman'&&p.m.ch)];
  return people.map(p=>{
    const member=p?.id||'',current=ADNDRiding.read(c._id,member);
    const load=p?loadInfo(holdW(member),p.m.ch):loadInfo();
    const option=ADNDRiding.mounts(p?c:{...c,_load:load.w},RET,member,load.w).find(x=>x.id===H.id);
    return {p,member,name:p?.name||c.characterName,current,option};
  });
}
function mountSheet(c,H){
  const m=H.m,B=mountBeast(m.type),war=MOUNT_WAR.has(m.type),panic=mountPanic(m.type);
  const riders=mountRiders(c,H),rider=riders.find(x=>x.current===H.id),ride=rider?.option;
  const cargo=holdW(H.id)/10,total=ride?.total??cargo,limit=H.cap/10,easy=H.easy/10;
  const weight=n=>Math.round(n*10)/10+' lb',speed=n=>n?n+'″':'—';
  const move=B?.move/10,unavailable=!ADNDRiding.available(m);
  const ground=unavailable||total>limit?0:ride?ride.move:total>easy?Math.floor(move/2):move;
  const hd=B?.hd?mountHd(m.type):null;
  const attack=war&&B?.attacks?.length?B.attacks.map(a=>ESC((a.name==='attack'?'':a.name+' ')+a.dmg)).join(' · '):'—';
  const stat=(k,v)=>cwKv(k,ESC(v));
  const locked=rideLock(c,null)||(henchLocked()?'Finish or stop travel first.':'');
  const rows=riders.map((x,i)=>{
    const o=x.option,active=x===rider;
    const reason=active?'':rider?'Already ridden':unavailable?'Unavailable':!o?'Cannot ride':o.taken?'Already ridden':!o.move?'Over capacity':'';
    const previous=RET.mounts.find(t=>String(t.id)===x.current);
    const description=active?'Riding':previous?'Riding '+previous.name:'On foot';
    return '<div class="mount-rider"><div><b>'+ESC(x.name)+'</b><small>'+ESC(description)+'</small></div>'+
      '<span>'+ESC(reason||(o?weight(o.total)+' · '+speed(o.move):'—'))+'</span>'+
      '<button class="btn" data-rider="'+i+'" '+(locked||reason?'disabled':'')+'>'+ (active?'Dismount':previous?'Switch mount':'Assign')+'</button></div>';
  }).join('');
  const status=unavailable?'Unavailable':total>limit?'Over capacity':total>easy?'Half speed':B?'Full speed':'Pack animal';
  return '<div class="win-b" data-mount-sheet style="padding:12px 16px;overflow:auto">'+
    '<div class="cw-g4">'+cwBox('HIT POINTS',(+m.hp||0)+' / '+(+m.hpMax||0),hd?hd.n+(hd.plus?'+'+hd.plus:'')+' HD':'')+
    cwBox('ARMOUR CLASS',B?.ac??'—',ESC(B?.size||''))+
    cwBox('GROUND',ground?speed(ground):B?'0″':'—',status)+
    cwBox(B?.fly?'FLIGHT':'BASE MOVE',speed(B?.fly?(unavailable?0:ADNDRiding.loadedFlight(B.fly/10,total,easy,limit)):move),B?.fly?'At current load':'Unloaded')+'</div>'+
    '<div class="mount-columns"><div><div class="cat">LOAD</div>'+
    stat('Cargo',weight(cargo))+stat('Rider',ride?weight(ride.rider)+(ride.estimated?' (estimated)':''):'—')+
    stat('Rider’s gear',ride?weight(ride.gear):'—')+
    stat('Total',weight(total)+' / '+weight(limit))+
    '<div class="gear-meter" style="margin:8px 0"><i style="width:'+(limit?Math.min(100,total/limit*100):0)+'%;background:var(--'+(total>limit?'foe':total>easy?'gold':'good')+')"></i><em style="left:'+(limit?easy/limit*100:0)+'%"></em></div>'+
    stat('Full speed through',weight(easy))+stat(total>limit?'Excess':'Room left',weight(Math.abs(limit-total)))+'</div>'+
    '<div><div class="cat">COMBAT</div>'+stat('Role',war?'Combat mount':'Noncombatant')+
    stat('To hit AC 0',war&&B?.hd&&RULES?monThac0(B):'—')+cwKv('Attacks',attack)+
    stat('Panic',panic?panic+'%':'None')+stat('Morale',war?'No check':'—')+
    (panic?'<small>Checks for fire, sudden movement, loud noise or strange smells.</small>':'')+'</div></div>'+
    '<div class="cat">TRAVEL RIDER</div>'+stat('Owner',ADNDRiding.owner(c,RET,m))+
    (locked?'<small>'+ESC(locked)+'</small>':'')+rows+
    (m.notes?'<div class="cat">NOTES</div><div style="white-space:pre-wrap;overflow-wrap:anywhere">'+ESC(m.notes)+'</div>':'')+'</div>';
}
function mountDetails(c,H){
  const m=H.m,gm=isGM()||campGm(),locked=henchLocked();
  const field=(id,label,value,number=false)=>'<label class="gr-f">'+label+'<input class="gr-in" data-mount-'+id+' '+(number?'type="number" step="1"':'maxlength="60"')+' value="'+ESC(String(value??'')).replaceAll('"','&quot;')+'"></label>';
  return '<div class="win-b" style="padding:14px 16px"><form data-mount-form>'+
    '<fieldset style="border:0;margin:0;padding:0;display:grid;gap:12px;min-width:0" '+(locked?'disabled':'')+'>'+
    field('name','Name',m.name)+ADNDRelationships.ownerField(c, RET, m)+
    (gm?'<div class="mount-columns">'+field('hp','Current HP · GM',m.hp,true)+field('max','Maximum HP · GM',m.hpMax,true)+'</div>':'')+
    '<label class="gr-f">Notes<textarea class="gr-in" data-mount-notes rows="4" maxlength="2000">'+ESC(m.notes||'')+'</textarea></label>'+
    '<div role="alert" style="color:var(--foe)">'+(locked?'Finish combat or travel before editing.':'')+'</div>'+
    '<button class="buy" style="justify-self:start">Save details</button></fieldset></form></div>';
}
function bindMount(c,H){
  const m=H.m;
  const buttons=win.querySelectorAll('[data-rider]');
  if(buttons.length){
    const riders=mountRiders(c,H);
    buttons.forEach(b=>b.onclick=()=>{
      const x=riders[+b.dataset.rider],active=x.current===H.id;
      if(henchLocked()||rideLock(c,null))return;
      if(x.current!==ADNDRiding.read(c._id,x.member))return charWin('sheet');
      if(!active&&(!ADNDRiding.available(m)||rideLock(c,x.p)))return toast('This mount or rider is unavailable.');
      setTravelRide(c,x.p,active?'':H.id,'sheet');
    });
  }
  const form=win.querySelector('[data-mount-form]');
  if(!form)return;
  const snapshot=JSON.stringify(m);
  form.onsubmit=e=>{
    e.preventDefault();
    const error=text=>form.querySelector('[role=alert]').textContent=text;
    if(henchLocked())return error('Finish combat or travel before editing.');
    const input=k=>form.querySelector('[data-mount-'+k+']');
    const changes={name:input('name').value.trim(),notes:input('notes').value.trim()};
    if(!changes.name)return error('Enter a name.');
    if(input('hp')){
      if(!isGM()&&!campGm())return error('GM access required.');
      const hp=input('hp').valueAsNumber,max=input('max').valueAsNumber;
      if(!Number.isSafeInteger(hp)||!Number.isSafeInteger(max)||max<1||hp>max)return error('Use whole HP and a positive maximum at least as high as current HP.');
      if(hp<=0&&mountRiders(c,H).some(x=>x.current===H.id))return error('Dismount the rider before marking this mount down.');
      changes.hp=hp;changes.hpMax=max;
    }
    try{
      const key=retKey(c),stored=JSON.parse(localStorage.getItem(key)||'null');
      const saved=stored?.mounts?.find(x=>String(x.id)===H.id);
      if(!saved||JSON.stringify(saved)!==snapshot||JSON.stringify(m)!==snapshot)return error('Mount changed. Reload before editing.');
      const ownerId = input("owner").value;
      ADNDRelationships.validateOwner(c, stored, saved, ownerId);
      if (ownerId !== String(saved.ownerId || c._id)) changes.ownerId = ownerId;
      Object.assign(saved,changes);localStorage.setItem(key,JSON.stringify(stored));
    }catch(e){return error(e.message)}
    Object.assign(m,changes);hud();draw();
    window.dispatchEvent(new CustomEvent('gcc-mount-change',{detail:{id:String(c._id),source:win}}));
    charWin('sheet');
  };
}
function whoSheet(c,H){
  if(H.mount)return mountSheet(c,H);
  if(!H.mount&&H.m.kind==='henchman'&&H.m.ch){
    const ch=H.m.ch;
    return '<div class="win-b" data-hench-sheet style="padding:10px 16px">'+sheetBody(ch,H)+'</div>'+cwFoot(ch);
  }
  const m=H.m,tile=(l,v)=>'<div class="gr-tile"><span>'+l+'</span><b>'+v+'</b></div>',kv=rows=>'<div class="kv">'+rows.filter(Boolean).map(r=>'<span>'+r[0]+'</span><b>'+r[1]+'</b>').join('')+'</div>',w=holdW(H.id);
  let tiles,body;
  {const L=R9.loyalty(c,m,nowAbs()),st=aStat(m),h=m.ch,she=m.sex==='female';
    tiles=tile('Hit points',aHp(m)+' / '+aMax(m))+tile('Armour class',st.ac)+(m.kind==='henchman'?rideBox(c,loadInfo(w,m.ch),'On foot',H):tile('Move',Math.round(st.move/10)+'″'))+tile('Loyalty',L.score+' · '+ESC(L.word.name))+tile('Pay',m.kind==='henchman'?'A half share':m.kind==='soldier'?(m.quest?'Nothing':R9.wageOf(m)+' sp a month'):R9.STANDARD[m.kind].daily+' sp a day');
    body=(h?'<div class="ab-grid" style="margin-bottom:10px">'+[['STR',strText(h)],['INT',h.int],['WIS',h.wis],['DEX',h.dex],['CON',h.con],['CHA',h.cha]].map(([l,v])=>'<div class="ab"><div class="l">'+l+'</div><div class="v">'+ESC(v||'—')+'</div></div>').join('')+'</div>':'')+
      kv([['Fights with',ESC(st.melee.name)+' '+ESC(st.melee.dmg)+(st.ranged?' · '+ESC(st.ranged.name)+' '+ESC(st.ranged.dmg)+' ('+aAmmo(m)+' shots left)':'')+(st.noncombatant?' · will not fight unless cornered':'')],
        ['Alignment',ESC(h?h.alignment||'—':R9.ALIGN_NAME[m.align]||m.align||'—')],h?['Experience',ESC(xpLine(h))]:['Fights won',+m.battles||0],
        ['Carrying',H.cap?lbText(w,'0')+' of '+lbText(H.cap,'0')+' lb for you':(she?'Her':'His')+' own gear only'],['In your service since',ESC(dateText(fromAbs(m.hiredAbs)))]])+
      '<div class="cat" style="margin-top:10px">LOYALTY — '+ESC(L.word.name.toUpperCase())+' ('+L.score+')</div><div style="font-size:14px;color:var(--tx2)">'+L.parts.map(p=>ESC(p[0])+' '+(p[1]>0&&p[0]!=='Base'?'+':'')+p[1]).join(' · ')+'. Checked as morale in a fight.</div>'+
      (isCaster(m)||(h&&turnLevelOf(h))?'':'<div class="cat" style="margin-top:10px">SPELLS AND ABILITIES</div><div style="font-size:14px;color:var(--tx3)">None. '+ESC(H.first)+' has no Spells tab.</div>');}
  return '<div style="margin:8px 16px 0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px">'+tiles+'</div><div class="win-b" style="padding:12px 16px"><div data-ride-panel hidden style="margin-bottom:10px"></div>'+body+'</div>'+
    '<div class="win-f">'+(H.mount?'':'<button class="btn" id="who-more" style="min-height:44px;padding:8px 16px">Orders and pay</button>')+'<button class="btn" style="margin-left:auto;min-height:44px;padding:8px 16px" data-close>Close</button></div>';
}
function whoBind(H){
  win.querySelectorAll('[data-h-wield]').forEach(b=>b.onclick=()=>{
    if(henchLocked())return;
    const next=+b.dataset.hWield;
    if(hWeapons(H.m)[next])saveHenchChange(H,{wieldIdx:next},'sheet');
  });
  const b=$('who-more');if(b)b.onclick=()=>memberWin(H.m,()=>charWin('sheet'));}
// ── Spells: what this one has ready, and what can be done with it here ──
const SP_UI={q:'',view:'prepared',shut:{},card:null};
// the spell card (opened from a name on the Spells tab or the Effects tab)
function spellCard(I,R){
  R=R||spellRef(I);const sch=I.meta&&I.meta.school?' · '+I.meta.school:'',ln=(a,v)=>'<div style="display:grid;grid-template-columns:110px 1fr;gap:8px;font-size:15px;padding:2px 0"><span style="color:var(--tx3)">'+a+'</span><span>'+ESC(v)+'</span></div>';
  return '<div id="sp-card" role="dialog" aria-label="'+ESC(I.name)+'" style="position:absolute;right:18px;top:118px;width:340px;max-width:calc(100% - 36px);z-index:5;background:var(--bg2,#241c14);border:1px solid var(--gold2);border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.6);padding:14px 16px">'+
    '<div style="display:flex;align-items:start;gap:8px"><div style="flex:1"><b style="font-size:18px">'+ESC(I.name)+'</b><div style="font-size:13px;color:var(--tx3)">'+ESC((CLS_LABEL[I.cls]||'')+(I.lv?' '+['','1st','2nd','3rd','4th','5th','6th','7th','8th','9th'][I.lv]+' level':'')+sch)+'</div></div><button type="button" id="sp-card-x" aria-label="Close the card" style="min-width:36px;min-height:36px;background:none;border:0;color:var(--tx2);font-size:18px;cursor:pointer">✕</button></div>'+
    '<div style="margin:10px 0">'+ln('Casting time',R.t==='Fast'?'Fast (1 segment)':R.t.replace(' seg',' segments'))+ln('Range',R.r)+ln('Target',R.tg)+ln('Components',R.c)+ln('Duration',R.d)+ln('Saving throw',R.sv)+'</div>'+
    (R.does?'<div style="font-size:15px;line-height:1.4">'+ESC(R.does)+'</div>':'<div style="font-size:14px;color:var(--tx3)">Not in the game yet: it can be memorized but does nothing.</div>')+
    '<div style="font-size:12px;color:var(--tx3);margin-top:10px">'+(R.osric?'OSRIC 3.0 Player Guide p. '+R.pg:'Figures from the spell catalogue, not yet checked against OSRIC 3.0')+'</div></div>';
}
// The live actor is untouched until Save. Each sheet owns a separate draft.
const SP_ORD=['','1st','2nd','3rd','4th','5th','6th','7th','8th','9th'];
const spAttr=v=>ESC(v).replaceAll('"','&quot;');
// The same availability checks run in the world-map sheet and the game.
function prepMode(name){
  const key=nkey(name);
  if(!Object.hasOwn(IMPL,key))return 'Reference only · ask the GM';
  return ['magic missile','shield','sleep','bless','hold person','protection from evil'].includes(key)||Object.hasOwn(CURES,key)?'Shared + solo':'Solo only';
}
function prepAllowed(p,name){
  return Object.hasOwn(IMPL,nkey(name))&&(!p.shared||prepMode(name)==='Shared + solo');
}
function prepBlock(p){
  const rows=memList(p.draft);
  if(!rows.length&&!p.plan&&!p.override)return 'Select at least one spell.';
  if(rows.some(e=>!Object.hasOwn(IMPL,nkey(e.name))))return 'Remove reference-only spells before saving.';
  if(p.shared&&rows.some(e=>!prepAllowed(p,e.name)))return 'Remove solo spells or turn off Shared only.';
  return '';
}
function prepLabel(name){
  return '<small class="sp-use" data-shared="'+(prepMode(name)==='Shared + solo')+'">'+ESC(prepMode(name))+'</small>';
}
function prepStamp(c){return JSON.stringify([c.spells,c._bookPick,c._memBase,c.canPrepare,c._spellPlan,casterClasses(c)]);}
function startPrep(ch){
  const cc=casterClasses(ch);
  const levels=cc.flatMap(x=>x.slots.map((n,i)=>({cls:x.cls,lv:i+1,n})).filter(x=>x.n));
  if(!levels.length)return;
  SP_UI.prep={ch,unchanged:sheetRevision(ch),stamp:prepStamp(ch),draft:{...ch,spells:structuredClone(ch.spells||[]),_bookPick:{...ch._bookPick}},levels,idx:0,q:'',book:false};
}
// A plan records selections only. Never restore cast counts or spellbook data from it.
function loadSpellPlan(p){
  const c=p.ch,rows=c._spellPlan;
  if(!Array.isArray(rows)||!rows.length)return;
  const d={...p.draft,spells:structuredClone(c.spells||[])};
  d.spells=d.spells.filter(e=>!e?.memorized||BOOK_CLS.has(spellCls(d,e)));
  for(const e of memList(d)){e.qty=0;e.cast=0;e.memorized=false}
  for(const row of rows){
    const level=p.levels.find(x=>x.cls===row?.cls&&x.lv===row?.level);
    if(!Object.hasOwn(IMPL,nkey(row?.name))){
      p.warning='Saved plan contains a reference-only spell. Current selections kept. Edit the plan to replace it.';
      return;
    }
    if(!level||!Number.isInteger(row.qty)||row.qty<1||memUsed(d,row.cls,row.level)+row.qty>level.n||
       !knownSpells(d,row.cls,row.level).includes(row.name)){
      p.warning='Saved plan no longer fits this caster. Showing current spells instead.';
      return;
    }
    setMem(d,row.cls,row.level,row.name,row.qty);
  }
  p.draft=d;p.loaded=true;
}
function prepMinutes(d){
  const now=memSnap(d),was=d._memBase||{};
  return Object.keys(now).reduce((n,k)=>n+Math.max(0,now[k]-(was[k]||0))*Number(k.split('|')[1])*MEM_MIN,0);
}
function prepTab(p){
  const d=p.draft,{cls,lv,n}=p.levels[p.idx],used=memUsed(d,cls,lv),picks=bookPicks(d,cls);
  const tabs=p.levels.map(({cls,lv,n},i)=>{
    const u=memUsed(d,cls,lv);
    return '<button data-lv="'+i+'" aria-pressed="'+(i===p.idx)+'">'+(p.levels[0].cls!==p.levels.at(-1).cls?ESC(CLS_LABEL[cls])+' ':'')+SP_ORD[lv]+' · '+u+'/'+n+'</button>';
  }).join('');
  const list=knownSpells(d,cls,lv),mem=memList(d).filter(e=>+e.level===lv&&spellCls(d,e)===cls);
  const choices=picks?bookChoices(d,casterClasses(d).find(x=>x.cls===cls)).find(x=>x.lv===lv)?.names||[]:[];
  const learn=p.book&&picks;
  const available=(learn?choices:list).filter(name=>name.toLowerCase().includes(p.q.toLowerCase().trim()));
  if(learn||p.shared||!BOOK_CLS.has(cls))available.sort((a,b)=>Number(prepAllowed(p,b))-Number(prepAllowed(p,a)));
  const block=prepBlock(p);
  const add=(name,op,label,disabled)=>'<button data-edit="'+op+'" data-name="'+spAttr(name)+'" aria-label="'+op+' '+spAttr(name)+'" '+(disabled?'disabled':'')+'>'+label+'</button>';
  if(p.manage){
    const left=bookPicks(d,cls);
    const renderNames=(names,learn)=>names.filter(n=>n.toLowerCase().includes(p.q.trim().toLowerCase())).map(name=>'<div class="sp-item"><span>'+ESC(name)+prepLabel(name)+'</span>'+(learn?add(name,'Learn','Learn',false):'')+'</div>').join('');
    return '<div class="win-b sp-page" id="sp-prep"><strong>Manage spellbook · '+ESC(CLS_LABEL[cls])+'</strong><div class="sp-levels">'+tabs+'</div>'+
      '<input type="search" id="sp-find" placeholder="Search spells…" aria-label="Search spells" value="'+spAttr(p.q)+'"><div class="sp-columns"><div><div class="sp-cat">In spellbook</div>'+ (renderNames(list,false)||'No spells here.')+'</div><div><div class="sp-cat">Learn spells · '+left+' left</div>'+
      (left?renderNames(choices,true)||'No matching choices.':'No spell choices remaining.')+'</div></div></div><div class="win-f sp-tools"><button id="sp-cancel">Cancel</button><button id="sp-done" class="buy">Save spellbook</button></div>';
  }
  const empty=p.plan&&!memList(d).length;
  const bad=p.levels.some(x=>memUsed(d,x.cls,x.lv)>x.n);
  return '<div class="win-b sp-page" id="sp-prep"><div class="sp-tools"><strong>'+ESC(CLS_LABEL[cls])+' · '+(p.plan?'Plan next rest':p.override?'GM · Edit memorized spells':p.loaded?'Review saved plan':'Prepare spells')+'</strong>'+
    (!p.plan&&!p.override&&picks?'<button id="sp-book">'+(learn?'Back to known spells':'Learn spells · '+picks+' left')+'</button>':'')+'</div>'+
    (!learn?'<div class="sp-tools"><label><input id="sp-shared" type="checkbox" '+(p.shared?'checked':'')+'> Shared only</label><span>Show spells usable in party expeditions. Only cures work outside combat.</span></div>':'')+
    (block?'<small role="status">'+ESC(block)+'</small>':'')+
    (p.warning?'<small role="alert">'+ESC(p.warning)+'</small>':'')+
    (p.plan?'<small>Saving replaces this caster’s plan. Review and apply it after resting.</small>':p.override?'<small>Correct selections without resting. Retained spells keep their spent uses.</small>':'')+
    '<div class="sp-levels">'+tabs+'</div><div class="sp-columns"><div><div class="sp-cat">'+(learn?'Add to spellbook':BOOK_CLS.has(cls)?'In spellbook':'Available spells')+'</div>'+
    '<input type="search" id="sp-find" placeholder="Search spells…" aria-label="Search available spells" value="'+spAttr(p.q)+'">'+
    (available.map(name=>'<div class="sp-item"><span>'+ESC(name)+prepLabel(name)+'</span>'+add(name,learn?'Learn':'Add',learn?'Learn':'+',!learn&&(used>=n||!prepAllowed(p,name)))+'</div>').join('')||'<p>No matching spells.</p>')+
    '</div><div><div class="sp-cat">'+(p.plan?'Planned':'Memorized')+' · '+used+' / '+n+'</div>'+
    (mem.map(e=>'<div class="sp-item"><span>'+ESC(e.name)+prepLabel(e.name)+'</span>'+add(e.name,'Remove','−',false)+'<b>'+e.qty+'</b>'+add(e.name,'Add','+',used>=n||!prepAllowed(p,e.name))+'</div>').join('')||'<p>No spells selected.</p>')+
    '</div></div></div><div class="win-f sp-tools"><button id="sp-reset">Use current spells</button><span>'+(bad?'Too many spells selected':p.plan?'No time spent':p.override?'GM · No time spent':'Study · '+prepMinutes(d)+' min')+'</span><button id="sp-cancel">Cancel</button><button class="buy" id="sp-done" '+(bad||block||empty&&!p.ch._spellPlan?.length?'disabled':'')+'>'+(empty?'Clear plan':p.plan?'Save plan':p.override?'Save correction':'Memorize')+'</button></div>';
}
function bindPrep(w,re){
  const p=SP_UI.prep,d=p.draft,c=p.ch,{cls,lv,n}=p.levels[p.idx];
  win.querySelectorAll('[data-lv]').forEach(b=>b.onclick=()=>{p.idx=+b.dataset.lv;p.q='';re()});
  const field=$('sp-find');
  field.oninput=()=>{p.q=field.value;const pos=field.selectionStart;re();const next=$('sp-find');if(next){next.focus();next.setSelectionRange(pos,pos)}};
  if($('sp-shared'))$('sp-shared').onchange=e=>{p.shared=e.target.checked;re()};
  if($('sp-book'))$('sp-book').onclick=()=>{p.book=!p.book;p.q='';re()};
  win.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{
    const {name,edit}=b.dataset;
    if(edit==='Learn'){
      const x=casterClasses(d).find(x=>x.cls===cls);
      if(!bookPicks(d,cls)||!bookChoices(d,x).find(x=>x.lv===lv)?.names.includes(name))return;
      d.spells.push({name,cls,level:lv,qty:0,cast:0,memorized:false});
      d._bookPick[cls]--;p.book=!!bookPicks(d,cls);p.q='';
    }else{
      if(!p.plan&&!p.override&&c.canPrepare===false)return;
      if(edit==='Add'&&(!prepAllowed(p,name)||memUsed(d,cls,lv)>=n||!knownSpells(d,cls,lv).includes(name)))return;
      setMem(d,cls,lv,name,edit==='Add'?1:-1);
    }
    re();
  });
  if($('sp-reset'))$('sp-reset').onclick=()=>{startPrep(c);Object.assign(SP_UI.prep,{idx:p.idx,plan:p.plan,override:p.override,shared:p.shared});re()};
  $('sp-cancel').onclick=()=>{SP_UI.prep=null;re()};
  $('sp-done').onclick=()=>{
    if(!spellHostReady()||!win.isConnected||!win.contains(field)||wChar(w)!==c||
       (p.override&&!spellGM(c))||(!p.manage&&!p.plan&&!p.override&&c.canPrepare===false)||
       !p.unchanged()||prepStamp(c)!==p.stamp||p!==SP_UI.prep){SP_UI.prep=null;toast('Caster changed. Open preparation again.');re();return}
    if(!p.manage&&(prepBlock(p)||p.levels.some(x=>memUsed(d,x.cls,x.lv)>x.n)))return;
    if(p.plan){
      const rows=memList(d).map(e=>({name:e.name,level:+e.level,cls:spellCls(d,e),qty:+e.qty}));
      if(rows.length)c._spellPlan=rows;
      else delete c._spellPlan;
      SP_UI.prep=null;wSave(w);re();toast((rows.length?'Plan saved for ':'Plan cleared for ')+nameOfW(w)+'.');return;
    }
    if(p.override){
      for(const e of memList(d)){
        const old=memList(c).find(x=>spellCls(c,x)===spellCls(d,e)&&+x.level===+e.level&&nkey(x.name)===nkey(e.name));
        e.cast=Math.min(+old?.cast||0,+e.qty);
      }
      c.spells=d.spells;
      if(c.canPrepare!==false)c._memBase=memSnap(c);
      SP_UI.prep=null;SP_UI.card=null;SP_UI.view='prepared';SP_UI.q='';
      wSave(w);logl('GM: corrected memorized spells for '+ESC(nameOfW(w))+'.');hud();re();return;
    }
    const mins=p.manage?0:prepMinutes(d);
    c.spells=d.spells;c._bookPick=d._bookPick;
    const bookOnly=p.manage||c.canPrepare===false;
    if(!bookOnly){c._memBase=memSnap(c);c.canPrepare=false}
    SP_UI.prep=null;SP_UI.card=null;SP_UI.q='';SP_UI.view=p.manage?'book':'prepared';
    if(mins)addMinutes(CUR,mins);
    wSave(w);logl(ESC(nameOfW(w))+(bookOnly?' updates the spellbook.':' prepares spells · '+mins+' min.'));
    hud();re();
  };
}
function spRange(I,R){
  if(/^(Caster|Self|0)$/i.test(R.r))return 'Self';
  const m=String(R.r).match(/^(\d+(?:\.\d+)?) ft(?: \+ (\d+)(?: ft)?\/level|(\/level))?$/);
  if(!m)return R.r;
  return ((m[3]?+m[1]*I.L:+m[1]+(+m[2]||0)*I.L)/10)+'″';
}
function spDetail(I,R){
  const extra={
    'magic missile':'At this level, '+Math.ceil(I.L/2)+(I.L<=2?' missile strikes':' missiles strike')+' the selected foe automatically. Each deals 1d4 + 1 damage.',
    'sleep':'The weakest eligible foes are affected first. Each hit die group is rolled separately. Undead, constructs, elementals and mindless foes are immune.',
    'shield':'The barrier protects only the caster and lasts '+(5*I.L)+' rounds at this level.'
  }[nkey(I.name)]||'';
  const desc=I.meta?.description||I.meta?.effect||I.meta?.text||R.does||'No effect description is recorded for this spell.';
  const time=R.t==='Fast'?'1 segment':R.t.replace(/^(\d+) seg$/,(_,n)=>n+' segment'+(n==='1'?'':'s'));
  return '<div class="sp-detail" id="sp-card" role="region" aria-label="'+spAttr(I.name)+'"><button id="sp-card-x" style="float:right">Close</button>'+
    '<b>'+ESC(I.name)+'</b> · '+ESC([I.meta?.school,R.c].filter(Boolean).join(' · '))+
    '<p class="sp-stats">'+ESC([time,R.r,'Save '+R.sv].join(' · '))+'</p><p>Target · '+ESC(R.tg)+' &nbsp; Duration · '+ESC(R.d)+'</p><p>'+ESC(desc+(extra?' '+extra:''))+'</p>'+
    '<small>'+(R.osric?'OSRIC 3.0 Player Guide p. '+R.pg:'Catalogue figures · unverified')+'</small></div>';
}
function spellHostReady(){return !CB}
function spellGM(ch){return levelGM(ch)&&spellHostReady()}
function bindSpellUses(w,ch,re){
  const stamp=prepStamp(ch),unchanged=sheetRevision(ch);
  win.querySelectorAll('[data-spuses]').forEach(btn=>{
    const bulk=btn.dataset.spuses==='all',e=bulk?null:ch.spells[+btn.dataset.spuses];
    const valid=()=>win.isConnected&&win.contains(btn)&&wChar(w)===ch&&spellGM(ch)&&
      unchanged()&&prepStamp(ch)===stamp&&(bulk||memList(ch).includes(e));
    function change(mode){
      if(!valid())return toast('Spell state or access changed. Reopen the sheet outside combat.');
      const rows=bulk?memList(ch):[e];
      let count=0;
      for(const row of rows){
        const used=Math.min(+row.qty,Math.max(0,+row.cast||0));
        const next=mode==='all'?0:mode==='one'?Math.max(0,used-1):Math.min(+row.qty,used+1);
        if(next===used)continue;
        count+=Math.abs(next-used);row.cast=next;
      }
      if(!count)return;
      wSave(w);
      logl('GM: '+ESC(nameOfW(w))+' · '+(mode==='spend'?'expended ':'restored ')+count+' use'+(count===1?'':'s')+' of '+(bulk?'memorized spells':ESC(e.name))+'.');
      hud();re();
    }
    btn.onclick=ev=>{
      ev.stopPropagation();
      if(!valid())return toast('Reopen the sheet outside combat with GM access.');
      invMenu(btn,bulk?[{label:'Edit memorized spells…',go:()=>{
          if(!valid())return toast('Reopen this sheet with GM access.');
          startPrep(ch);if(!SP_UI.prep)return;
          SP_UI.prep.override=true;SP_UI.entering=true;re(false);
        }},{label:'Restore all expended spells',off:memList(ch).some(x=>+x.cast>0)?'':'All uses ready',go:()=>change('all')}]:[
        {sub:ESC(e.name)+' · GM'},
        {label:'Restore one use',off:+e.cast>0?'':'All uses ready',go:()=>change('one')},
        {label:'Restore all uses',off:+e.cast>0?'':'All uses ready',go:()=>change('all')},
        {label:'Expend one use',off:left(e)?'':'No uses left',go:()=>change('spend')}
      ]);
    };
  });
}
function spellsTab(c,w){
  if(!SPB||!RULES)return '<div class="win-b">Loading spells…</div>';
  const ch=wChar(w);
  if(w===ME0)ensurePcBook(c);else ensureHenchSpells(w);
  if(SP_UI.owner!==ch)Object.assign(SP_UI,{owner:ch,q:'',view:'prepared',card:null,prep:null,shut:{}});
  if(SP_UI.prep&&(!win.classList.contains('on')||!$('sp-prep')&&!SP_UI.entering||CB))SP_UI.prep=null;
  SP_UI.entering=false;
  if(SP_UI.prep)return prepTab(SP_UI.prep);
  const cc=casterClasses(ch),t=tgtW(),why=CB?'':canCastOoc(w),reach=!t||inTouch(w,t);
  const dc=CB?declOf(w):null,options=sheetDeclarations(w);
  const q=SP_UI.q.trim().toLowerCase(),book=SP_UI.view==='book',now=SP_UI.view==='now';
  const hasBook=cc.some(x=>BOOK_CLS.has(x.cls));
  const gmUses=spellGM(ch);
  const canPrep=!CB&&cc.length&&ch.canPrepare!==false;
  let b='<div class="win-b sp-page">';
  if(cc.length){
    b+='<div class="sp-tools sp-modes">'+[['book',hasBook?'Spellbook':'Spell list'],['prepared','Memorized'],['now','Castable now']].map(([key,label])=>'<button data-spview="'+key+'" aria-pressed="'+(SP_UI.view===key)+'">'+label+'</button>').join('')+
      '<input type="search" id="sp-q" placeholder="Search…" aria-label="Search spells" value="'+spAttr(SP_UI.q)+'"></div>';
    if(CB){
      const target=dc?.k==='cast'?dc.tgt:null;
      const marked=target?.name||target?.characterName||(target===ME0?firstName():target?'Area':'');
      b+='<small>'+ESC(CB.phase==='declare'?'Declare before initiative. Commit Actions locks the choice.':dc?.k==='cast'?'Declared · '+dc.I.name+(marked?' · '+marked:''):'No spell declared this round.')+'</small>';
    }else if(why)b+='<small>'+ESC(why)+'</small>';
    else if(t||memList(ch).some(e=>{const a=spellInfo(ch,e).impl;return left(e)&&a?.ooc&&a.aim==='ally'}))b+='<small id="sp-tgt">Target: '+(t?ESC(nameOfW(t))+' · '+(t===ME0?curHp()+' / '+c.hpMax:aHp(t)+' / '+aMax(t))+' HP'+(reach?'':' · out of reach'):'none — target a token first')+'</small>';
  }
  let shown=0;
  for(const x of cc){
    let sections='',levels='',available='',first=true;
    x.slots.forEach((n,i)=>{
      if(!n)return;
      const lv=i+1,key=x.cls+lv;
      const mem=memList(ch).filter(e=>+e.level===lv&&spellCls(ch,e)===x.cls);
      const remaining=mem.reduce((sum,e)=>sum+left(e),0);
      levels+='<th scope="col">'+lv+'</th>';
      available+='<td title="'+remaining+' ready of '+n+' slots">'+remaining+'/'+n+'</td>';
      const entries=mem.slice();
      if(book)for(const name of knownSpells(ch,x.cls,lv)){
        if(!mem.some(e=>nkey(e.name)===nkey(name)))entries.push({name,cls:x.cls,level:lv,qty:0});
      }
      let rows='';
      for(const [idx,e] of entries.entries()){
        const I=spellInfo(ch,e),k=e.qty?ch.spells.indexOf(e):key+'-'+idx,R=spellRef(I),nl=left(e);
        const mine=dc?.k==='cast'&&dc.e===e,choices=options.filter(o=>o.e===e&&o.ok);
        let act='',can=false;
        if(mine&&dc.lost)act='Lost';
        else if(mine&&dc.begun)act=CB.pending?.some(p=>p.w===w&&p.e===e&&!p.lost)?'Casting…':'Cast';
        else if(!nl)act='—';
        else if(!I.impl)act='Reference only';
        else if(CB){
          if(CB.phase==='declare'&&choices.length){
            can=true;
            act='<button class="buy" data-declare="'+k+'">'+(mine?'Declared':'Declare')+'</button>';
          }else if(mine&&actorNow()===w){can=true;act='<button class="buy" id="sp-decl">Cast</button>'}
          else act=mine?'Pending':'—';
        }else if(!I.impl.ooc)act='Combat';
        else{
          const ally=I.impl.aim==='ally',no=why||(ally&&!t?'Target a token first':ally&&!reach?'Out of reach':'');
          can=!no;
          act='<button class="buy" data-spgo="'+k+'" '+(no?'disabled title="'+spAttr(no)+'"':'')+'>Cast</button>';
        }
        if(q&&!I.name.toLowerCase().includes(q)||now&&!can)continue;
        shown++;
        const expanded=SP_UI.card===String(k);
        rows+='<div class="sp-line"><div><button data-spcard="'+k+'" aria-expanded="'+expanded+'">'+ESC(I.name)+'</button>'+prepLabel(I.name)+'</div>'+
          '<span class="sp-ready'+(!nl?' sp-empty':'')+'">'+(e.qty?nl+'/'+e.qty:'—')+'</span><span>'+ESC(R.t==='Fast'?'1 seg':R.t)+'</span><span title="'+spAttr(R.r)+'">'+ESC(spRange(I,R))+'</span><span class="sp-act">'+act+(gmUses&&e.qty?'<button data-spuses="'+k+'" aria-label="GM uses for '+spAttr(I.name)+'">⋮</button>':'')+'</span></div>';
        if(choices.length>1)rows+='<div class="sp-tools"><select data-variant="'+k+'" aria-label="'+spAttr(I.name)+' options">'+choices.map((o,j)=>'<option value="'+j+'" '+(mine&&dc.word===o.word?'selected':'')+'>'+ESC(o.label.replace(I.name+': ',''))+'</option>').join('')+'</select></div>';
        if(expanded)rows+=spDetail(I,R);
      }
      if((q||now)&&!rows)return;
      const open=SP_UI.shut[key]===undefined?!!(q||now||first&&rows):!SP_UI.shut[key];
      if(rows)first=false;
      sections+='<button data-spfold="'+key+'" aria-expanded="'+open+'"><b>Level '+lv+'</b></button>'+
        (open?(rows?'<div class="sp-line sp-head"><span>Spell</span><span>Ready</span><span>Cast time</span><span>Range</span><span></span></div>'+rows:'<small>No spells at this level.</small>'):'');
    });
    b+=(cc.length>1?'<div class="sp-cat">'+ESC(CLS_LABEL[x.cls])+'</div>':'')+
      '<div class="sp-track"><table><thead><tr><th>Spell level</th>'+levels+'</tr></thead><tbody><tr><th scope="row">Available</th>'+available+'</tr></tbody></table></div>'+sections;
  }
  if((q||now)&&!shown)b+='<p>No matching spells.</p>';
  if(!CB&&cc.length&&ch.canPrepare===false)b+='<p class="sp-dim">Rest 4 hours to change memorized spells.</p>';
  const tl=turnLevelOf(ch),ll=layLevel(ch);
  if(tl||ll)b+='<details><summary>Class abilities</summary>'+
    (tl?'<p>Turn undead · Cleric '+tl+' · Combat only</p>':'')+
    (ll?'<p>Lay on hands · '+(2*ll)+' HP '+(ch.layDay===layDay()?'Used today':'<button id="sp-tend">Tend the wounded</button>')+'</p>':'')+'</details>';
  const actions=(canPrep?'<button class="buy" id="sp-choose">'+(ch._spellPlan?.length?'Review plan':'Prepare spells')+'</button>':'')+(!CB&&hasBook?'<button id="sp-manage">Manage spellbook</button>':'')+
    (!CB&&cc.length?'<button id="sp-plan">'+(ch._spellPlan?.length?'Edit plan':'Plan next rest')+'</button>':'')+
    (gmUses&&cc.length?'<button data-spuses="all">GM ▾</button>':'');
  return b+'</div>'+(actions?'<div class="win-f sp-tools">'+actions+'</div>':'');
}
function spellsBind(w){
  const ch=wChar(w);
  const re=(keep=true)=>{
    const y=win.querySelector('.sp-page')?.scrollTop||0;
    charWin('spells');
    if(keep&&win.querySelector('.sp-page'))win.querySelector('.sp-page').scrollTop=y;
  };
  if($('sp-prep'))return bindPrep(w,re);
  if(win.querySelector('[data-spuses]'))bindSpellUses(w,ch,re);
  win.querySelectorAll('[data-spgo]').forEach(b=>b.onclick=()=>{
    const e=ch.spells[+b.dataset.spgo];
    if(!CB&&!b.disabled&&e&&left(e)>0)castFrom(w,{e,I:spellInfo(ch,e)});
    hud();re();
  });
  win.querySelectorAll('[data-declare]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.declare,variant=win.querySelector('[data-variant="'+k+'"]');
    if(sheetDeclare(w,ch.spells[+k],+(variant?.value||0)))closeWin();else re();
  });
  win.querySelectorAll('[data-spfold]').forEach(b=>b.onclick=()=>{const key=b.dataset.spfold;SP_UI.shut[key]=b.getAttribute('aria-expanded')==='true';re()});
  win.querySelectorAll('[data-spcard]').forEach(b=>b.onclick=()=>{const k=b.dataset.spcard;SP_UI.card=SP_UI.card===k?null:k;re();$('sp-card')?.scrollIntoView({block:'nearest'})});
  if($('sp-card-x'))$('sp-card-x').onclick=()=>{SP_UI.card=null;re()};
  const i=$('sp-q');
  if(i)i.oninput=()=>{SP_UI.q=i.value;SP_UI.card=null;SP_UI.shut={};const pos=i.selectionStart;re(false);$('sp-q').focus();$('sp-q').setSelectionRange(pos,pos)};
  win.querySelectorAll('[data-spview]').forEach(b=>b.onclick=()=>{
    SP_UI.view=b.dataset.spview;SP_UI.shut={};SP_UI.card=null;re(false);
  });
  for(const id of ['sp-choose','sp-manage','sp-plan']){
    const btn=$(id);if(!btn)continue;
    btn.onclick=()=>{
      if(CB)return;
      startPrep(ch);const p=SP_UI.prep;if(!p)return;
      if(id==='sp-plan')p.plan=true;
      if(id!=='sp-manage')loadSpellPlan(p);
      if(id==='sp-manage'){p.manage=true;p.levels=p.levels.filter(x=>BOOK_CLS.has(x.cls));}
      SP_UI.entering=true;re(false);
    };
  }
  if($('sp-decl'))$('sp-decl').onclick=()=>{if(CB&&actorNow()===w){closeWin();castDeclared(w)}else re()};
  if($('sp-tend'))$('sp-tend').onclick=()=>tendWin();
}
// ── Sheet ──
function sheetAbil(c,L,m,fallback){
  const fighter=/fighter|paladin|ranger/i.test(c.characterClass||'');
  const [str,pct]=strEff(m||ME0,c.str,c.strPct,fighter);
  return window.ADNDAbilities.render(c,L,RULES,str,pct,fallback,
    m?null:party().filter(member=>member.kind==='henchman').length);
}
function rideBox(c,L,sub,H){
  const ride=H?ADNDRiding.selected(c,RET,H.id,L.w):ADNDRiding.selected({...c,_load:L.w},RET);
  const mounted=ride&&!CB;
  const label=ride?(mounted?'Riding ':'Travel · ')+ESC(ride.name)+(mounted?'':' '+ride.move+'″'):'On foot';
  const value=mounted?(ride.move?ride.move+'″':'Overloaded'):L.move+'″';
  return '<button type="button" data-move-box aria-expanded="false" title="Choose wilderness travel mount" style="background:transparent;color:inherit;font:inherit;padding:0;border:0;cursor:pointer;min-width:0">'+
    cwBox((CB?'COMBAT':mounted?'TRAVEL':'MOVE')+' ▾',value,mounted?'On foot '+L.move+'″':sub,'<div style="color:var(--gold);font-size:14px;overflow-wrap:anywhere">'+label+'</div>')+'</button>';
}
function bindRide(c,H){
  const member=H?.id||'';
  const btn=win.querySelector('[data-move-box]'),panel=win.querySelector('[data-ride-panel]');
  btn.onclick=()=>{
    panel.hidden=!panel.hidden;
    btn.setAttribute('aria-expanded',String(!panel.hidden));
    if(panel.hidden)return;
    const L=H?loadInfo(holdW(member),H.m.ch):loadInfo(),choices=ADNDRiding.mounts(H?c:{...c,_load:L.w},RET,member,L.w);
    const selected=ADNDRiding.read(c._id,member),map=window.GCCLocalPilot?.travel()||window.GHTravel;
    const locked=rideLock(c,H);
    const option=(id,name,detail,disabled)=>'<button type="button" class="btn" style="width:100%;text-align:left;margin-top:4px;white-space:normal" data-travel-choice="'+ESC(id)+'" aria-pressed="'+(selected===id)+'" '+(disabled||locked?'disabled':'')+'>'+(selected===id?'✓ ':'')+ESC(name)+'<small style="display:block">'+ESC(detail)+'</small></button>';
    const match=choices.find(m=>m.id===selected),personal=match?match.move:L.move;
    const group=map&&String(c._id)===(map.pc??ADNDWhere.pc)?map.pace():null;
    const limit=group&&group.move<personal?' · limited by '+ESC(group.who.join(', ')):'';
    panel.innerHTML=movementDetails(H?H.m.ch:c,L)+(group?'<p>Party travel · '+group.move+'″'+limit+'</p>':'')+'<b>Wilderness travel</b> · '+(locked||'Ground speed only. Combat uses your foot speed.')+
      option('','On foot · '+L.move+'″',lbText(L.w,'0')+' lb carried',false)+choices.map(m=>option(m.id,m.name+' · '+(m.move?m.move+'″':'Overloaded')+' · '+(Math.round(m.total*10)/10)+' / '+m.limit+' lb',
      m.taken?'Ridden by '+m.taken:'Rider '+m.rider+(m.estimated?' (estimated)':'')+' + gear '+(Math.round(m.gear*10)/10)+' + cargo '+(Math.round(m.cargo*10)/10)+' lb',!!m.taken||!m.move)).join('');
    panel.querySelectorAll('[data-travel-choice]').forEach(b=>b.onclick=()=>setTravelRide(c,H,b.dataset.travelChoice,'sheet'));
  };
}
function sheetBody(c,H=null){
  const m=H?.m,stats=m?aStat(m):null;
  const L=m?loadInfo(holdW(H.id),c):loadInfo();
  const hp=+(c.hpCurrent!==''&&c.hpCurrent!=null?c.hpCurrent:c.hpMax)||0,mx=+c.hpMax||0;
  const ac=m?stats.ac:acNow();
  const acS=c.acShieldless!==''&&c.acShieldless!=null?c.acShieldless:ac,acR=c.acRear!==''&&c.acRear!=null?c.acRear:acS;
  const th=m?stats.thac0:classThac0(),sp=m?{hitAdjustment:stats.hitAdj,damageAdjustment:stats.dmgAdj}:strProf(),dxm=m?stats.missAdj:window.ADNDEquipment&&ADNDEquipment.dexMissileBonus?+ADNDEquipment.dexMissileBonus(+c.dex||10)||0:0;
  const hd=(window.ADNDClassData&&ADNDClassData.HD_INFO||{})[clsKey(c)],capd=armourCap(c);
  const mvSub=L.cat==='overloaded'?'too heavy to move':lbText(L.w,'0')+' lb · '+(L.capped?'armour holds you to '+capd+'″':{normal:'full move',heavy:'¾ move',loaded:'½ move',maximum:'¼ move'}[L.cat]||'');
  const combat='<div class="cw-g4">'+
    cwBox('HIT POINTS',hp+' <span style="font-size:13px;color:var(--tx3);font-weight:400">of '+mx+'</span>',hd?'d'+hd.hdType+' a level':'')+
    cwBox('ARMOUR CLASS',ESC(ac),ESC(acS)+' shieldless · '+ESC(acR)+' rear')+
    cwBox('TO HIT AC 0',th,'before weapon and ability')+
    rideBox(m?CUR:c,L,mvSub,H)+'</div><div data-ride-panel hidden style="padding:8px;font-size:14px"></div>';
  const wi=m?hWieldIdx(m):wieldIdx(),wl=m?hWeapons(m):weaponList();
  const wrows=wl.map((w,i)=>{
    const W=m?hWeapon(m,i):curWeapon(i),D=weaponDef(w,c)||{};
    const ammo=W.ammo?'<small>· '+ammoFor(c,W.ammo).count+' '+(AMMO_WORD[W.ammo]||'shots')+'</small>':'';
    const name=(i===wi?'<span style="color:var(--gold)">●</span> ':'')+
      (m&&i!==wi&&!henchLocked()?'<button type="button" class="btn" style="padding:2px 7px" data-h-wield="'+i+'">'+ESC(w.name)+'</button>':ESC(w.name));
    const modes=[];
    if(!D.hurled)modes.push({label:W.ranged?'Missile':'Melee',calc:attackProfile(m||ME0,W,stats)});
    if(W.thrown){
      const shot={...W,hurl:true,ranged:true,thrownBase:D.id};
      modes.push({label:'Hurled',hurl:true,calc:attackProfile(m||ME0,shot,stats)});
    }
    const range=W.ranged?rangeInc(W.range)+' ft, '+specRofText(c,D):
      (D.hurled?'':'melee')+(W.thrown?(D.hurled?'':', ')+'throw '+W.thrown.inc+' ft':'');
    return window.ADNDWeaponBreakdown.row({w:W,def:D,name,ammo,modes,range,target:campaignTarget(th,0),
      trained:ADNDChargen.innateWeapon(c,D.name||w.name)?'Innate':c.proficienciesSet||c.proficiencies?.length?'Proficient':'Unrecorded',
      hidden:!!window.ADNDItemRules.owned(c,w)?.unid,escape:ESC});
  }).join('');
  const weapons='<div style="overflow-x:auto"><div class="cat" style="padding-top:2px">WEAPONS</div><table class="cw-t" style="font-size:14px"><thead><tr><th>Weapon</th><th>To hit</th><th>Damage S-M / L</th><th>Speed</th><th>Hands</th><th>Range</th></tr></thead><tbody>'+wrows+'</tbody></table></div>';
  const sv=[['saveRSW','Aimed magic items'],['saveBW','Breath weapons'],['savePPD','Death, paralysis, poison'],['savePP','Petrifaction, polymorph'],['saveSpell','Spells and the rest']];
  const fallback={};
  if(m&&window.ADNDClassData?.getSavingThrows){
    const levels=lvList(c.level,c);
    clsList(c).forEach((cls,i)=>{
      const values=ADNDClassData.getSavingThrows(cls,levels[i])||[];
      ['savePPD','savePP','saveRSW','saveBW','saveSpell'].forEach((key,j)=>{
        if(Number.isFinite(values[j]))fallback[key]=Math.min(fallback[key]??Infinity,values[j]);
      });
    });
  }
  const abil=sheetAbil(c,L,m,fallback);
  const stalwart=ADNDChargen.stalwartBonus(c);
  const saves='<div><div class="cat" style="padding-top:2px">SAVING THROWS</div><div class="cw-g5">'+sv.map(([f,l])=>'<div class="cw-ab" style="padding:4px"><div class="cw-v" style="font-size:16px">'+ESC(c[f]===''||c[f]==null?fallback[f]??'—':c[f])+'</div><div class="cw-s">'+l+'</div></div>').join('')+'</div>'+(stalwart?'<small>Stalwart +'+stalwart+' to rolls against poison, aimed magic items and spells.</small>':'')+(window.ADNDProtection.note(protectionOf(c))?'<div style="font-size:12px;color:var(--tx3);padding-top:4px">'+ESC(window.ADNDProtection.note(protectionOf(c)))+'</div>':'')+'</div>';
  let ca='';
  clsList(c).forEach(k=>{if(CW_CLASS[k])ca+=cwKv(cap(k),CW_CLASS[k][0]);});
  const rk=String(c.race||'human').toLowerCase();ca+=cwKv(cap(rk),CW_RACE[rk]||'');
  const hench=party().filter(m=>m.kind==='henchman').length;let hmax=0;try{hmax=window.ADNDAbilities.charisma(RULES,+c.cha||10).maximumHenchmen;}catch(e){}
  const pend=m?0:pendingValue(),sex=c.sex==='F'?'Female':c.sex==='M'?'Male':c.sex||'';
  const det=cwKv('Sex and age',ESC([sex,c.age].filter(Boolean).join(', ')||'—'))+cwKv('Languages',ESC(String(c.languages||'Common').replace(/\bAlignment\b/,c.alignment||'alignment').replace(/\s*\(\+(\d+) bonus\)/,'; $1 more to learn')))+
    (m?cwKv('Alignment',ESC(c.alignment||'—'))+cwKv('Experience',ESC(xpLine(c)))+cwKv('Serving',ESC(CUR.characterName)):
    cwKv('Henchmen',(hench||'none')+' of '+hmax)+cwKv('Treasure to bank',pend?pend.toLocaleString()+' gp':'none'));
  const two='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px"><div><div class="cat" style="padding-top:2px">CLASS AND ANCESTRY</div>'+ca+'</div><div><div class="cat" style="padding-top:2px">DETAILS</div>'+det+'</div></div>';
  return '<div style="display:flex;flex-direction:column;gap:9px">'+abil+combat+weapons+saves+two+'</div>';
}

// ── Gear: one list in the ARS pattern (GM-approved mockup, 10 Dec 2026) — columns for carried state, magic, known,
// quantity and weight; containers as coloured bands; tick boxes for moving several things; an item window. ──
const GEAR={tick:new Set(),find:'',sort:'',who:''};
(function(){const s=document.createElement('style');s.textContent=
'.gr-row{position:relative;display:grid;grid-template-columns:22px 1fr 112px 52px 60px 48px 56px 26px;align-items:center;gap:4px;min-height:30px;padding:0 10px;border-bottom:1px solid var(--brd3);font-size:15px}'+
'.gr-row.tk{background:rgba(226,180,92,.10)}.gr-row[draggable="true"]{cursor:grab}.gr-row .q{text-align:right;color:var(--tx3)}.gr-row .w{text-align:right}.gr-row .m,.gr-row .k{text-align:center;font-size:13px}'+
'.gr-hd{font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:12px;color:var(--tx3);min-height:0;padding:10px 10px 5px;border-bottom:1px solid var(--brd2)}'+
'.gr-direct{padding:5px 10px;color:var(--tx2);font-size:13px;border-bottom:1px dashed var(--brd2)}[data-drop].over{outline:2px solid var(--gold);outline-offset:-2px;background:rgba(226,180,92,.12)}.gr-row.insert-before{box-shadow:inset 0 2px var(--gold)}.gr-row.insert-after{box-shadow:inset 0 -2px var(--gold)}'+
'.gr-nm{background:none;border:0;padding:0;text-align:left;color:var(--tx);font:inherit;cursor:pointer;min-width:0}.gr-nm:hover{color:var(--gold)}.gr-nm.mg{color:#c7b3ee}.gr-nm small{color:var(--tx3);font-size:13px}'+
'.gr-pill{font:inherit;font-size:13px;border:1px solid;border-radius:10px;padding:1px 8px;justify-self:start;background:none;cursor:pointer;white-space:nowrap}'+
'.gr-pill.e{color:var(--good);background:rgba(143,208,143,.12)}.gr-pill.c{color:var(--tx2)}.gr-pill.n{color:var(--tx3)}'+
'.gr-t{width:16px;height:16px;accent-color:#e2b45c;margin:0}.gr-dots{background:none;border:0;color:var(--tx2);font-size:18px;line-height:1;padding:0;cursor:pointer}.gr-dots:hover{color:var(--gold)}'+
'.gr-band{display:grid;grid-template-columns:22px 1fr auto;align-items:center;gap:4px;padding:7px 10px;margin-top:10px;border-top:1px solid var(--bc);border-bottom:1px solid var(--bc);background:var(--bb)}.gr-band.over,[data-top].over{outline:2px solid var(--gold)}.gr-band[draggable="true"]{cursor:grab}'+
'.gr-k{font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:12px;color:var(--bc)}.gr-bn{background:none;border:0;padding:0;font:inherit;font-size:16px;font-weight:700;color:#f4ead2;cursor:pointer}.gr-bn:hover{color:var(--gold)}'+
'.gr-bar{height:5px;background:#0f0c09;border-radius:3px;width:260px;max-width:100%}.gr-bar i{display:block;height:5px;border-radius:3px;background:var(--bc)}'+
'.gr-coin{flex:1;background:var(--chip);border:1px solid var(--brd2);border-radius:3px;padding:5px 0;text-align:center}.gr-coin.on{border-color:var(--gold2)}.gr-coin span{display:block;font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:11px;color:var(--tx3)}.gr-coin b{font-size:17px}'+
'.gr-sc{font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:12px;color:#c9774f}.gr-in{font:inherit;font-size:14px;background:var(--chip);color:var(--tx);border:1px solid var(--brd);border-radius:3px;padding:5px 8px;min-height:32px;box-sizing:border-box}'+
'.gr-tb{margin:8px 16px 0;display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:8px 10px;background:var(--chip);border:1px solid var(--gold2);border-radius:3px;font-size:15px}'+
'.gr-gm{color:#d9c2f0;font-size:11px}.gr-f{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--tx3)}.gr-f input,.gr-f textarea,.gr-f select{font:inherit;font-size:15px;background:var(--chip);color:var(--tx);border:1px solid var(--brd);border-radius:3px;padding:6px 8px;min-height:34px;box-sizing:border-box}.gr-f input:disabled,.gr-f select:disabled{opacity:.6}'+
'.gr-face{font:inherit;display:flex;align-items:center;gap:8px;background:transparent;border:1px solid var(--brd2);border-radius:4px;padding:6px 10px;min-height:48px;color:var(--tx);cursor:pointer;text-align:left}.gr-face.on{background:var(--chip);border-color:var(--gold)}.gr-face.over{outline:2px solid var(--gold)}.gr-face i{width:32px;height:32px;border-radius:50%;border:2px solid #7fc4c0;background:#3a2c1a;display:flex;align-items:center;justify-content:center;font-family:Cinzel,serif;font-style:normal;font-size:15px;color:#7fc4c0;flex-shrink:0}.gr-face.on i,.gr-face.me i{border-color:var(--gold);color:var(--gold)}.gr-face b{display:block;font-size:15px}.gr-face small{display:block;font-size:12px;color:var(--tx3)}'+
'.gr-stick{position:sticky;top:0;z-index:3;background:#241c13;padding-bottom:6px}'+
'.gr-tile{background:var(--chip);border:1px solid var(--brd2);border-radius:3px;padding:6px 10px}.gr-tile span{display:block;font-family:"Alegreya SC",serif;letter-spacing:1.5px;font-size:11px;color:var(--tx3)}.gr-tile b{font-size:16px}'+
'.gr-ch{font:inherit;text-align:left;background:var(--chip);border:1px solid var(--brd);border-radius:3px;padding:10px 14px;color:var(--tx);display:flex;flex-direction:column;gap:2px;min-height:44px;cursor:pointer}.gr-ch b{font-size:16px}.gr-ch span{font-size:14px;color:var(--tx2)}.gr-ch.go{border-color:var(--gold)}.gr-ch.go b{color:var(--gold)}';
s.textContent+=`
.mount-columns{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr));gap:12px 24px;margin:10px 0}
.mount-rider{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 0;border-bottom:1px solid var(--brd3)}
.mount-rider>div{flex:1;min-width:100px;overflow-wrap:anywhere}
.mount-rider small,[data-mount-sheet] small{display:block;color:var(--tx3)}
.mount-rider .btn{min-width:98px}
[data-mount-sheet] .cat{margin:8px 0}
[data-mount-sheet] .gear-meter{height:7px}
[data-mount-form] input,[data-mount-form] textarea{box-sizing:border-box;width:100%;display:block}
.gear-targets,.gear-tools,.gear-load{display:flex;align-items:center;gap:6px 12px;padding:6px 16px;font-size:14px;flex-wrap:wrap}
.gear-targets{overflow-x:auto;flex-wrap:nowrap;flex-shrink:0;gap:6px;color:var(--tx3)}
.gear-targets .gr-face{min-height:32px;white-space:nowrap;padding:3px 9px}
.gear-targets .gr-face b{font-size:14px}
.gear-tools input{flex:1;min-width:105px}
.gear-load{background:var(--chip);justify-content:space-between;font-variant-numeric:tabular-nums}
.gear-meter{position:relative;flex-basis:100%;background:#100c09;height:5px}
.gear-meter i,.gear-meter em{display:block;height:100%}
.gear-meter em{position:absolute;top:0;width:2px;background:#f6e2bd}
.cw-pack{container-type:inline-size}
.cw-pack .gr-band{margin-top:4px;padding-block:2px;min-height:30px;grid-template-columns:20px minmax(0,1fr) auto}
.cw-pack .gr-bar,.cw-pack .gr-bar i{height:2px}
.cw-pack .gr-bar{width:100%}
.cw-pack .gr-bn{font-size:15px;overflow-wrap:anywhere}
.cw-pack .gr-band .gr-k:empty{display:none}
.cw-pack .gr-dots{width:24px;min-height:28px}
.cw-pack .gr-coin{display:flex;align-items:center;justify-content:center;gap:5px;flex-wrap:wrap;min-width:0;overflow-wrap:anywhere}
.cw-pack .gr-coin b{font-size:15px}
@container(max-width:620px){
 .cw-pack .gr-row{grid-template-columns:18px minmax(0,1fr) 82px 30px 40px 24px;font-size:13px;padding-right:1px}
 .cw-pack .gr-row>:nth-child(4),.cw-pack .gr-row>:nth-child(5){display:none}
 .cw-pack .gr-pill{font-size:12px;padding-inline:3px}
 .cw-pack .gr-nm{overflow-wrap:anywhere}
}
 .sp-track{overflow:auto;margin:8px 0}
.sp-track table{width:100%;border-collapse:collapse;text-align:center;font:14px system-ui;font-variant-numeric:tabular-nums}
.sp-track th,.sp-track td{padding:5px 8px;border:1px solid var(--brd3)}
.sp-track th:first-child{text-align:left;width:100px;white-space:nowrap}
.sp-track thead{background:#19130e;color:var(--tx2)}
.sp-track td,.sp-ready{color:var(--gold);font-weight:600}
.sp-ready.sp-empty{color:var(--tx4)}
.sp-act{display:flex;justify-content:flex-end;align-items:center;gap:3px;flex-wrap:wrap}
.sp-act button[data-spuses]{padding:3px 6px;font-size:18px;line-height:1.1}
.sp-line>:nth-child(2){text-align:center}
.sp-page{padding:8px 14px 14px;container-type:inline-size;overflow:auto;line-height:1.3}
.sp-page button,.sp-tools button{font:inherit;color:var(--tx);background:var(--chip);border:1px solid var(--brd);border-radius:4px;padding:5px 9px;cursor:pointer}
.sp-page button:hover,.sp-tools button:hover,.sp-page [aria-pressed=true]{color:var(--gold);border-color:var(--gold);background:#49351e}
.sp-page button:disabled,.sp-tools button:disabled{opacity:.45;cursor:default}
.sp-use{display:block;color:var(--tx3);font:12px/1.45 system-ui;text-transform:none;letter-spacing:normal}
.sp-use[data-shared=true]{color:#9ad8bf}
#sp-prep [role=status]{display:block;color:#efc481;padding:3px 0}
.sp-tools,.sp-levels,.sp-item,.sp-cat{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.sp-tools,.sp-levels{padding:6px 0;font-size:14px}
.win-f.sp-tools{padding:9px 14px}
.sp-tools>span,.sp-item>span,.sp-cat>span,.sp-tools>strong{flex:1}
.sp-tools input[type=search],#sp-find,.sp-page select{background:#160f09;color:var(--tx);border:1px solid var(--brd);border-radius:4px;padding:6px 9px;font:inherit;min-width:0;max-width:100%}
.sp-tools input[type=search]{flex:1;min-width:125px}
#sp-find{width:100%}
.sp-page .buy,.sp-tools .buy{color:#261804;background:#dfb765;font-weight:bold}
.sp-cat{color:var(--gold);padding:8px 4px;font-size:16px;font-weight:bold}
.sp-line{display:grid;grid-template-columns:minmax(100px,2fr) 58px 1fr 1fr 114px;gap:8px;align-items:center;min-height:36px;padding:2px 6px;border-bottom:1px solid var(--brd3);font-size:14px;color:var(--tx2)}
.sp-line>*{min-width:0;overflow-wrap:anywhere}
.sp-line>:last-child{text-align:right}
.sp-head{min-height:26px;font:600 11px system-ui;letter-spacing:.06em;position:sticky;top:-8px;background:#19130e;z-index:1}
.sp-line [data-spcard]{text-align:left;background:none;border:0;padding:4px 0;font-size:15px;font-weight:bold}
.sp-page [data-spfold]{display:flex;justify-content:space-between;width:100%;border:0;background:#403121;color:#f4dfbf;margin-top:5px;font-size:14px}
.sp-page [data-spfold] b::before{content:'';display:inline-block;border:5px solid transparent;border-left:7px solid currentColor;vertical-align:middle;margin:0 5px 2px 1px}
.sp-page [data-spfold][aria-expanded=true] b::before{transform:rotate(90deg);transform-origin:30% 50%}
.sp-page small,.sp-dim{color:var(--tx3);font-size:13px}
.sp-pips{color:var(--gold);font:14px system-ui;letter-spacing:1px}
.sp-detail{border-left:3px solid var(--gold);background:#19130e;padding:10px 14px;font-size:14px}
.sp-detail p{margin:6px 0}
.sp-columns{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.sp-item button[data-edit]{min-width:30px;min-height:28px;padding:2px 7px}
.sp-item b{min-width:1.3em;text-align:center;color:var(--gold)}
.sp-item{padding:4px;border-bottom:1px solid var(--brd3);font-size:15px}
.sp-item button{min-width:30px}
@container(max-width:620px){.sp-line{grid-template-columns:minmax(70px,2fr) 40px 1fr 1fr minmax(78px,1fr);gap:4px;padding:3px;font-size:12px}.sp-line button{max-width:100%;padding:4px;white-space:normal;overflow-wrap:anywhere}.sp-columns{grid-template-columns:1fr}.sp-tools{gap:6px}}
`;
document.head.appendChild(s);})();
const GM_TAG=' <span class="gr-gm">GM</span>';
const GC={magic:'--bc:#b79be0;--bb:rgba(122,90,154,.20)',cont:'--bc:#e2b45c;--bb:rgba(226,180,92,.10)',loose:'--bc:#e8826a;--bb:rgba(232,130,106,.12)',away:'--bc:#a8977a;--bb:rgba(168,151,122,.08)',carry:'--bc:#7fc4c0;--bb:rgba(127,196,192,.10)'};
function gName(r){return String(r.label||r.name||'').replace(/\s*\(1 day\)$/,'').replace(/ or purse$/,'');}
function gShown(r){return r.unid&&r.unidName&&!isGM()?r.unidName:gName(r);}
function gTops(c){return (c.items||[]).filter(t=>!t.in&&!t.away&&isCont(t)&&capOf(t));}
// treasure is kept in the containers you carry, magic ones first; coins are on the person, or in a magic container by choice
function coinPlan(c){
  const tops=gTops(c),rank=t=>isMagicCont(t)?-1:cDef(t).belt?0:/pack/i.test(t.name)?2:1;
  const free={},plan={};tops.forEach(t=>{const bc=bagCount(t);free[t._id]=Math.max(0,capOf(t)*10-heldW(c,t._id)-bc);plan[t._id]={coins:bc,tr:0,rows:[]};});
  const trs=(c.items||[]).filter(r=>r.treasure&&!r.in&&!r.away&&!r.keepLoose),byTr=tops.slice().sort((a,b)=>(isMagicCont(b)?1:0)-(isMagicCont(a)?1:0)||rank(b)-rank(a));
  let tr=trs.reduce((n,r)=>n+rowW(r),0);const f2=Object.assign({},free);
  byTr.forEach(t=>{const n=Math.min(tr,free[t._id]);plan[t._id].tr=n;free[t._id]-=n;tr-=n;});
  plan._loose=(c.items||[]).filter(r=>r.treasure&&!r.in&&!r.away&&r.keepLoose);trs.forEach(r=>{const w=rowW(r),t=byTr.find(t=>f2[t._id]+1e-6>=w)||byTr.filter(t=>plan[t._id].tr>0).sort((a,b)=>f2[b._id]-f2[a._id])[0];if(t&&(f2[t._id]>0||!w)){plan[t._id].rows.push(r);f2[t._id]-=w;}else plan._loose.push(r);});
  plan._spill=0;return plan;
}
// [pill class, carried state, note]
function gState(c,r){
  if(c!==CUR&&c===personalGearView)return kitState(c,r);
  {const a=awayOf(c,r);if(a&&a.hold){const H=holderById(a.hold);return ['n','With '+(H?H.first:a.name),''];}if(a)return ['n','Not carried',''];}
  const wl=weaponList(),wn=wl[wieldIdx()],oh=offHand(),d=gDef(r);
  if(isWeaponRow(r)&&!r.in&&wn&&(wn.itemId?wn.itemId===r._id:wn.name===r.name))return ['e','Equipped',oh.k==='both'?'both hands':'main hand'];
  if(r.st&&r.st.lit)return ['e','Equipped','off hand · '+(window.itemNote?itemNote(r):'lit')];
  if(r.notes==='shield'&&isWorn(c,r))return oh.k==='shield'?['e','Equipped','off hand']:['c','Carried','on the back'];
  if(r.notes==='armor'&&isWorn(c,r))return ['e','Equipped',d?'AC '+d.ac+(d.moveCap?' · move to '+armourCap(c)+'″':''):''];
  if(isWorn(c,r))return ['e','Equipped','worn'];
  if(r.treasure==='magic')return ['c','Carried',isGM()?'Click name to identify':'Awaiting GM identification'];
  if(r.treasure)return ['c','Carried',(r.treasure==='gem'?'gem · ':'')+(+r.value||0).toLocaleString()+' gp'+(r.pendingXP?', XP when banked':'')];
  if(isWeaponRow(r)&&!r.in)return ['c','Carried','slung'];
  return ['c','Carried',window.itemNote?itemNote(r)||'':''];
}
// the Carried pill: Equipped, Carried or Not carried, with what each needs here
function weaponChoices(c,r,H=null){
  if(!r||!isWeaponRow(r)||r.in||awayOf(c,r)||r.unid&&!isGM()||henchLocked())return [];
  const rules=window.ADNDItemRules,def=rules.weapon(c,r);
  if(!def)return [];
  const snapshot=JSON.stringify(c),options=[];
  function change(switching,grip){
    if(henchLocked()||JSON.stringify(c)!==snapshot||(!H&&CUR!==c))return toast('Reopen Gear before changing weapons.');
    const draft=JSON.parse(snapshot),item=rowById(draft,r._id);
    if(!item)return toast('Reopen Gear first.');
    if(switching)rules.switchForm(item);
    else{
      const doc=item.itemRules??={version:1,type:'weapon'};
      doc.grip=grip;
    }
    const next=rules.weapon(draft,item);
    if(ADNDEquipment.isTwoHanded(next,draft.str)&&
       (draft.items.some(x=>x.st?.lit&&!awayOf(draft,x))||(!H&&offHand().k==='light')))
      return toast('Put out the light before using two hands.');
    if(H)return commitKit(H,draft);
    if(commitPCGear(draft,snapshot)){hud();renderWield();charWin('inv');}
  }
  const alt=rules.baseWeapon({itemRules:r.itemRules?.alternate});
  if(alt)options.push({label:'Switch to '+ESC(alt.name),go:()=>change(true)});
  if(def.oneHandStr||def.versatile){
    const two=ADNDEquipment.isTwoHanded(def,c.str);
    const penalty=two&&def.oneHandStr&&+c.str<def.oneHandStr?' · STR below '+def.oneHandStr+' (penalty)':'';
    options.push({label:(two?'Use one hand':'Use two hands')+penalty,go:()=>change(false,two?1:2)});
  }
  return options;
}
function weaponNote(c,r,def){
  if(!def||r.unid)return '';
  const notes=[];
  if(r.itemRules?.alternate)notes.push(def.name);
  if(def.versatile||def.oneHandStr)notes.push(ADNDEquipment.isTwoHanded(def,c.str)?'2H':'1H');
  if(def.thrown)notes.push('Melee / throw');
  if(def.grip===1&&+c.str<def.oneHandStr)notes.push('Low STR '+nonProf(c,def));
  return notes.join(' · ');
}
function gStateMenu(btn,r){
  const c=CUR,st=gState(c,r)[0],gm=isGM(),re=()=>charWin('inv'),dot=k=>(st===k?'● ':'○ '),its=[];
  its.push(...weaponChoices(c,r));
  if(CB){invMenu(btn,[{label:'Not in the middle of a fight',off:'Change it after the fight.',go:()=>{}}]);return;}
  if(!r._nocarry&&st!=='e'&&(!awayOf(c,r)||holdOf(c,r)))its.push({label:'Transfer…',go:()=>GearTransfer.pick(win,[r._id])});
  const wl=weaponList(),wi=wl.findIndex(w=>w.itemId?w.itemId===r._id:w.name===r.name),light=/torch|lantern/i.test(r.name);
  const wear=ADNDEquipment.wearAction(c,r,st!=='e',{
    gm,classes:clsList(c),away:x=>awayOf(c,x),locked:()=>!!CB||CUR!==c,
    hand:offHand,extinguish:toggleTorch,
    commit(){deriveGear(c);saveChar(c);hud();renderWield();re();}
  });
  // Equipped
  if(st==='e')its.push({label:dot('e')+'Equipped',go:()=>{}});
  else if(awayOf(c,r))its.push({label:dot('e')+'Equipped',off:'Take it back first.',go:()=>{}});
  else if(wear)its.push(wear);
  else if(isWeaponRow(r)&&!r.in&&wi>=0)its.push({label:dot('e')+'Equipped <span '+CW_SM+'>wield it</span>',go:()=>{setWield(wi);re();}});
  else if(isProtRow(r)&&!r.in){
    const P=window.ADNDProtection;
    const check=()=>CB||c!==CUR||!c.items.includes(r)||r.in||awayOf(c,r)?'Reopen Gear outside combat.':P.conflict(c,r);
    its.push({label:dot('e')+'Equipped <span '+CW_SM+'>'+(check()||P.status(c,r)||'put it on')+'</span>',off:check(),go:()=>{
      const reason=check();if(reason)return toast(reason);
      r.worn=true;deriveGear(c);saveChar(c);hud();re();
    }});
  }
  else if(light&&!r.in)its.push({label:dot('e')+'Equipped <span '+CW_SM+'>light it</span>',go:()=>{c.useTorch=!/lantern/i.test(r.name);saveChar(c);if(!torchLit)toggleTorch();re();}});
  else its.push({label:dot('e')+'Equipped',off:r.in?'Take it out of what it is packed in first.':'Nothing to do with it but carry it.',go:()=>{}});
  // Carried
  if(st==='c'&&(r.in||r.treasure&&!r.keepLoose))its.push({label:'Carry directly',go:()=>GearTransfer.send(win,[r],'')});
  else if(st==='c')its.push({label:dot('c')+'Carried',off:'Already carried',go:()=>{}});
  else if(st==='e'&&wear)its.push(wear);
  else if(st==='e'&&window.isProtRow&&isProtRow(r))its.push({label:dot('c')+'Carried <span '+CW_SM+'>take it off</span>',go:()=>{r.worn=false;deriveGear(c);saveChar(c);hud();re();}});
  else if(st==='n'&&holdOf(c,r)){const H=holderById(holdOf(c,r));its.push({label:dot('c')+'Carried <span '+CW_SM+'>take it back</span>',off:H?holderHere(H):'',go:()=>{GearTransfer.send(win,[r],'');}});}
  else if(st==='n')its.push({label:dot('c')+'Carried <span '+CW_SM+'>take it back</span>',off:r.away&&(r.away.sc===SC||gm)?'':r.away?'It is at the '+r.away.name+'. Go there for it.':'It is inside something you left behind.',go:()=>{delete r.away;if(window.deriveGear)deriveGear(c);saveChar(c);hud();renderWield();re();}});
  else if(r.st&&r.st.lit)its.push({label:dot('c')+'Carried <span '+CW_SM+'>put it out</span>',go:()=>{toggleTorch();re();}});
  else its.push({label:dot('c')+'Carried',off:isWeaponRow(r)?'Wield another weapon to put this one by.':'This item is worn.',go:()=>{}});
  // Not carried
  if(st==='n')its.push({label:dot('n')+(holdOf(c,r)?gState(c,r)[1]:'Not carried'),go:()=>{}});
  else if(st==='e'||r.treasure||r._nocarry)its.push({label:dot('n')+'Not carried',off:st==='e'?'Put it by first.':'Coins and treasure stay with you.',go:()=>{}});
  else if(inSettlement())its.push({label:dot('n')+'Not carried <span '+CW_SM+'>leave it at the inn</span>',go:()=>{leaveAtInn([r]);re();}});
  else if(gm)its.push({label:dot('n')+'Not carried <span '+CW_SM+'>GM: kept elsewhere</span>',go:()=>{leaveAtInn([r],true);re();}});
  else its.push({label:dot('n')+'Not carried',off:'There is nowhere here to leave it. Drop here leaves it on the ground.',go:()=>{}});
  invMenu(btn,its);
}
function gSort(rows){const s=GEAR.sort;if(!s)return rows;return rows.slice().sort((a,b)=>s==='name'?gName(a).localeCompare(gName(b)):rowW(b)-rowW(a));}
function gHit(r){return !GEAR.find||gShown(r).toLowerCase().includes(GEAR.find.toLowerCase());}
function gRow(c,r,ind){
  if(!gHit(r))return '';
  const st=gState(c,r),on=GEAR.tick.has(r._id),fixed=r._nocarry,drag=!CB&&!fixed&&!isWorn(c,r)&&(!awayOf(c,r)||!!holdOf(c,r));
  const weapon=!r.unid&&r.name&&window.ADNDItemRules.weapon(c,r);
  const np=weapon&&nonProf(c,weapon),bonus=weapon&&ADNDChargen.ancestryHit(c,weapon);
  const training=weapon?(specOf(c,weapon)?'Specialized':ADNDChargen.innateWeapon(c,weapon.name)?'Elf · free':np?'Untrained '+np:(c.proficiencies?.length||c.proficienciesSet)?'Proficient':'Training unrecorded')+(bonus?' · +'+bonus+' to hit':''):'';
  const note=[r.unid?'not yet identified':'',st[2],weaponNote(c,r,weapon),training].filter(Boolean).join(' · '),nm=gShown(r);
  return '<div class="gr-row'+(on?' tk':'')+'" data-gid="'+r._id+'"'+(drag?' draggable="true"':'')+' style="padding-left:'+(10+(ind||0))+'px">'+
    (fixed?'<span></span>':'<input type="checkbox" class="gr-t" data-tick="'+r._id+'" aria-label="Select '+ESC(nm)+'"'+(on?' checked':'')+'>')+
    '<button type="button" class="gr-nm'+(r.magic&&!r.unid?' mg':'')+'" data-item="'+r._id+'">'+ESC(nm)+(note?' <small>'+ESC(note)+'</small>':'')+'</button>'+
    '<button type="button" class="gr-pill '+st[0]+'" data-state="'+r._id+'" aria-label="'+ESC(nm)+': '+st[1]+', change">'+st[1]+' ▾</button>'+
    '<span class="m">'+(r.magic&&(!r.unid||isGM())?'<span style="color:#b79be0" role="img" aria-label="Magic">✦</span>':r.unid?'<span style="color:var(--tx3)" role="img" aria-label="Not known">?</span>':'<span style="color:var(--brd)" role="img" aria-label="Not magic">–</span>')+'</span>'+
    '<span class="k">'+(r.unid?'<span style="color:var(--foe)">No</span>':'<span style="color:var(--good)">Yes</span>')+'</span>'+
    '<span class="q">'+(+r.qty||1).toLocaleString()+'</span><span class="w">'+(r.notes==='armor'?lbText(rowW(r)-(armourProfile(c).row===r?armourProfile(c).discount:0),'0'):lbText(rowW(r)))+'</span>'+
    '<button type="button" class="gr-dots" data-menu="'+r._id+'" aria-label="Menu for '+ESC(nm)+'">⋮</button></div>';
}
function gBandHtml(o){
  return '<div class="gr-band" style="'+o.col+(o.ind?';padding-left:'+(10+o.ind)+'px':'')+'"'+(o.drop?' data-drop="'+o.drop+'"':'')+(o.gid?' data-gid="'+o.gid+'"'+(o.drag?' draggable="true"':''):'')+'>'+
    (o.tickall&&!GEAR.find?'<input type="checkbox" class="gr-t" data-tickall="'+o.tickall+'" aria-label="Select everything in '+ESC(o.name)+'"'+(o.allOn?' checked':'')+'>':'<span></span>')+
    '<div style="display:flex;flex-direction:column;gap:3px;min-width:0"><div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap"><span class="gr-k">'+o.kind+'</span>'+
    (o.gid?'<button type="button" class="gr-bn" data-item="'+o.gid+'">'+ESC(o.name)+'</button>':'<b style="font-size:16px;color:#f4ead2">'+ESC(o.name)+'</b>')+'<span style="font-size:13px;color:var(--tx2)">'+(o.note||'')+'</span></div>'+
    (o.pct!=null?'<div class="gr-bar"><i style="width:'+o.pct+'%"></i></div>':'')+'</div>'+
    '<div style="display:flex;align-items:center;gap:10px;font-size:14px"><span'+(o.over?' style="color:var(--foe)"':'')+'>'+o.fill+'</span>'+
    (o.fold&&!GEAR.find?'<button type="button" class="gr-dots" style="color:var(--bc);font-size:14px" aria-expanded="'+!!o.open+'" data-fold="'+o.fold+'" aria-label="'+(o.open?'Fold':'Open')+' '+ESC(o.name)+'">'+(o.open?'▾':'▸')+'</button>':'')+
    (o.gid?'<button type="button" class="gr-dots" data-menu="'+o.gid+'" aria-label="Menu for '+ESC(o.name)+'">⋮</button>':'')+'</div></div>';
}
function gCont(c,r,plan,ind){
  ind=ind||0;const d=cDef(r),mg=isMagicCont(r),cap=capOf(r),k=kids(c,r._id),open=!(c._fold||{})[r._id]||!!GEAR.find,pl=plan[r._id]||{coins:bagCount(r),tr:0,rows:[]},aw=awayOf(c,r);
  let fill='',pct=null,over=false;
  if(cap&&!d.capQty){const h=(heldW(c,r._id)+pl.coins+pl.tr)/10;pct=Math.min(100,Math.round(h/cap*100));over=h>cap+1e-6;fill=lbText(h*10,'0')+' of '+cap+' lb';}
  else if(d.capQty){const n=k.reduce((s,x)=>s+(+x.qty||1),0);pct=Math.min(100,Math.round(n/d.capQty*100));fill=n+' of '+d.capQty;}
  else fill=ESC(d.holds||'');
  const note=mg?'Fixed '+(+r.fixW||0)+' lb':!k.length&&!pl.coins&&!pl.tr?'Empty':'';
  if(GEAR.find&&!gHit(r)&&!(pl.rows||[]).some(gHit)&&!k.some(function hit(x){return gHit(x)||isCont(x)&&kids(c,x._id).some(hit)}))return '';
  const ids=k.filter(x=>!x.treasure).map(x=>x._id),allOn=ids.length>0&&ids.every(i=>GEAR.tick.has(i));
  let h=gBandHtml({col:mg?GC.magic:GC.cont,ind,drop:aw&&!aw.hold?'':r._id,gid:r._id,drag:!CB&&(!aw||!!aw.hold),tickall:aw&&!aw.hold?'':r._id,allOn,name:gName(r),kind:mg?'✦':'',note,pct,fill,over,fold:r._id,open});
  if(!open)return h;
  const rows=gSort(k.filter(x=>!isCont(x))).map(x=>gRow(c,x,ind+18)).join('')+gSort(pl.rows||[]).map(x=>gRow(c,x,ind+18)).join('')+
    (cap&&!GEAR.find&&bagCount(r)?'<div style="display:flex;align-items:center;gap:10px;padding:5px 10px 5px '+(28+ind)+'px;font-size:14px;border-bottom:1px solid var(--brd3)"><span>Coins inside: '+(pl.coins?COIN_K.filter(x=>+(r.coins&&r.coins[x])).map(x=>(+r.coins[x]).toLocaleString()+' '+x).join(', ')+' <small style="color:var(--tx3);font-size:13px">· '+lbText(pl.coins)+' lb of its room'+(mg?', no weight on you':'')+'</small>':'<span style="color:var(--tx3)">none</span>')+'</span>'+(!CB&&coinAccessible(r)?'<button type="button" class="btn" style="margin-left:auto;padding:3px 10px;font-size:13px" data-bagcoins="'+ESC(r._id)+'">Move coins</button>':'')+'</div>':'')+
    k.filter(isCont).map(x=>gCont(c,x,plan,ind+18)).join('');
  return h+(rows?'<div data-drop="'+(aw&&!aw.hold?'':r._id)+'">'+rows+'</div>':'');
}
function gStrip(c){
  const holders=holderList();
  if(!holders.length)return '';
  const chip=h=>{
    const key=h?.id||'',why=h?holderHere(h):'',active=(GEAR.who||'')===key;
    const name=h?h.name:c.characterName||'Self';
    const weight=h?lbText(holdW(key),'0')+' lb':'';
    const target=!h?'loose':h.cap&&!why?'h:'+key:'';
    return '<button type="button" class="gr-face'+(active?' on':'')+'" data-who="'+ESC(key)+'" aria-pressed="'+active+'"'+
      (target?' data-drop="'+ESC(target)+'" data-face="1"':'')+' title="'+ESC(why||'Open gear').replaceAll('"','&quot;')+'">'+
      '<b>'+ESC(name)+'</b>'+(weight?'<small>'+weight+'</small>':'')+'</button>';
  };
  return '<div class="gear-targets" aria-label="Open gear or drop items"><span>Gear</span>'+[null,...holders].map(chip).join('')+'</div>';
}
function gearContainers(c,who){
  return (c.items||[]).filter(r=>isCont(r)&&String(holdOf(c,r)||'')===who);
}
function gearTools(c,who){
  const cs=gearContainers(c,who),folded=cs.length&&cs.every(r=>c._fold?.[r._id]);
  return '<div class="gear-tools"><input id="gr-find" type="search" aria-label="Find gear" class="gr-in" placeholder="Find gear…" value="'+ESC(GEAR.find).replaceAll('"','&quot;')+'">'+
    '<button class="btn" id="gr-sort">Sort'+(GEAR.sort?' · '+GEAR.sort:'')+' ▾</button>'+
    (cs.length?'<button class="btn" id="gr-foldall" '+(GEAR.find?'disabled':'')+'>'+(folded?'Expand all':'Fold all')+'</button>':'')+
    (!who&&isGM()&&!CB?'<button class="btn" id="gr-add">+ Add item'+GM_TAG+'</button>':'')+'</div>';
}
function gTickBar(c,plan,who){
  const all=c.items||[],tk=all.filter(r=>GEAR.tick.has(r._id)&&String(holdOf(c,r)||'')===who&&gHit(r));GEAR.tick=new Set(tk.map(r=>r._id));
  if(!tk.length||CB)return '';const gm=isGM();
  const ids=new Set(tk.map(r=>r._id));
  const roots=tk.filter(r=>{for(let i=0;r?.in&&i<8;i++){if(ids.has(r.in))return false;r=rowById(c,r.in)}return true});
  return '<div class="gr-tb"><b>'+tk.length+' selected · '+lbText(roots.reduce((n,r)=>n+fullW(c,r),0),'0')+' lb</b>'+
    '<button type="button" class="btn" id="gr-transfer">Transfer…</button>'+
    (!who?(inSettlement()?'<button class="btn" id="gr-inn">Leave at inn</button>':'')+'<button class="btn" id="gr-drop">Drop here</button>'+
    (gm?'<button class="btn" id="gr-del">Delete'+GM_TAG+'</button>':''):'')+'<button class="btn" id="gr-none">Clear</button></div>';
}
const G_HD='<div class="gr-row gr-hd"><span></span><span>Item</span><span>State</span><span>Magic</span><span>Known</span><span style="text-align:right">Qty</span><span style="text-align:right">Lb</span><span></span></div>';
function gearLoad(c,L,h){
  const ride=ADNDRiding.selected({...c,_load:L.w},RET,h?.id||'',L.w);
  const max=L.th?.maximum,free=L.th?.normal;
  const warning=L.cat==='overloaded';
  const pace=ride?(ride.move?ride.move+'″':'Overloaded')+' · '+ESC(ride.name):'';
  return '<div class="gear-load"><div><b>'+lbText(L.w,'0')+' lb</b> carried'+(!h&&porterCap()?' after porters':'')+
    (max?' / '+lbText(max)+' lb max':'')+'</div><span style="color:var(--'+(warning?'foe':L.cat==='normal'?'good':'gold')+')">'+
    ({normal:'Unencumbered',heavy:'Heavy',loaded:'Loaded',maximum:'Maximum load',overloaded:'Overloaded'}[L.cat]||'')+'</span>'+
    '<span>On foot <b>'+L.move+'″</b>'+(L.capped?' · armour cap':'')+'</span>'+(pace?'<span>Travel <b>'+pace+'</b></span>':'')+
    (max?'<div class="gear-meter" title="Full pace through '+lbText(free,'0')+' lb"><i style="width:'+Math.min(100,L.w/max*100)+'%;background:var(--'+(warning?'foe':L.cat==='normal'?'good':'gold')+')"></i>'+
    [free,L.th.heavy,L.th.loaded].map(v=>'<em style="left:'+v/max*100+'%"></em>').join('')+'</div>':'')+'</div>';
}
// Personal equipment belongs to the henchman's character. Cargo stays on the
// employer's inventory and continues to use the shared transfer controls.
function henchLocked(){
  return !!(CB||window.GCCSidebar?.gearLocked?.()||['active','paused'].includes(window.GHMapHost?.journey?.()?.status));
}
function saveHenchChange(H,changes,tab){
  if(henchLocked()||!party().includes(H.m))return false;
  try{
    ActorInventory.saveSheet({pc:CUR,member:H.m,ret:RET,key:retKey(CUR),snapshot:H.snapshot,changes,newId:newGid});
  }catch(e){toast(e.message);return false;}
  syncGearEffects(H.m);
  henchSoon();hud();draw();
  window.dispatchEvent(new CustomEvent('gcc-hench-change',{detail:{id:String(CUR._id),source:win}}));
  charWin(tab);return true;
}
function commitPCGear(draft,snapshot){
  try{
    gearSetup(draft);
    if(window.deriveGear)deriveGear(draft);
    if(!("_customBase" in draft))draft._customBase=undefined;
    const L=loadInfo(-porterCap(),draft);
    draft._load=L.w;draft._footPace=Math.max(L.cat==='overloaded'?0:1,L.move);
    ActorInventory.saveSheet({pc:CUR,ret:RET,key:CHARS_KEY,snapshot,changes:draft,newId:newGid,
      write:(key,list)=>GCC.save?GCC.save(key,list):sj(key,list)});
  }catch(e){toast(e.message);return false;}
  syncGearEffects();
  window.dispatchEvent(new CustomEvent('gcc-gear-change',{detail:{id:String(CUR._id),source:win}}));
  return true;
}
// Prepare a private working copy. Legacy IDs become permanent only on save.
let personalGearView;
function henchKit(H){
  const c=H.kit=personalGearView=JSON.parse(H.snapshot);
  c.items??=[];c.weapons??=[];
  for(const r of c.items)if(!r._id)r._id=newGid();
  for(const r of c.items)if(isWeaponRow(r)){
    const i=ActorInventory.weaponIndex(c,r);
    if(i>=0)c.weapons[i].itemId=r._id;
  }
  const root=document.createElement('div');
  const rows=gSort(c.items.filter(r=>!r.in)).sort((a,b)=>(b.gearTop||0)-(a.gearTop||0));
  root.innerHTML=rows.map(r=>isCont(r)?gCont(c,r,{},0):gRow(c,r,0)).join('');
  // Cargo uses the employer's transfer binding. Never send personal IDs to it.
  root.querySelectorAll('[data-tick],[data-tickall]').forEach(el=>el.replaceWith(document.createElement('span')));
  root.querySelectorAll('[data-bagcoins]').forEach(el=>el.remove());
  root.querySelectorAll('[data-drop],[draggable]').forEach(el=>{el.removeAttribute('data-drop');el.removeAttribute('draggable');});
  for(const [key,alias] of [['gid','item'],['item','info'],['state','state'],['menu','menu'],['fold','fold']]){
    root.querySelectorAll('[data-'+key+']').forEach(el=>{
      const i=c.items.findIndex(r=>r._id===el.dataset[key]);
      el.setAttribute('data-h-'+alias,i);el.removeAttribute('data-'+key);
    });
  }
  const legacy=[c.armorWorn,...c.weapons.map(w=>w.name)].filter(n=>n&&!c.items.some(r=>r.name===n));
  return '<div class="cat" data-personal-top title="Drop here to unpack and move to top">Personal equipment '+(levelGM(H.m.ch)&&!henchLocked()?'<button class="btn" data-h-edit="-1">+ Add item</button>':'')+'</div>'+
    (root.innerHTML||'<div class="cw-empty">No matching equipment.</div>')+
    (legacy.length?'<small>Recorded on Sheet only · '+legacy.map(ESC).join(', ')+'</small>':'');
}
function kitState(c,r){
  if(awayOf(c,r))return ['n','Not carried',awayOf(c,r).name];
  if(!r.in&&isWeaponRow(r)&&ActorInventory.weaponIndex(c,r)===Math.max(0,+c.wieldIdx||0))return ['e','Equipped','main hand'];
  if(!r.in&&(r.worn||isWorn(c,r)))return ['e','Equipped','worn'];
  return ['c','Carried',r.in?'packed':''];
}
function henchArmour(ch){
  const armour=ch.items.find(r=>r.notes==='armor'&&r.worn&&!r.in&&!r.away);
  const shield=ch.items.find(r=>r.notes==='shield'&&r.worn&&!r.in&&!r.away);
  if(ch.items.some(r=>r.notes==='armor')){
    ch.armorWorn=armour?.name||'';
    ch.acBase=armour?armour.itemRules?.combat?.ac??ADNDEquipment.findByName(armour.name,['ARMOR'])?.ac??ch.acBase??10:10;
  }
  if(ch.items.some(r=>r.notes==='shield'))ch.acShieldAdj=shield?-(ADNDEquipment.findByName(shield.name)?.acBonus||1):0;
  if(!protAC(ch)){ch.acMagAdj=0;recalcAC(ch);}
}
function commitKit(H,d){
  if(henchLocked()||holderById(GEAR.who)?.m!==H.m||JSON.stringify(H.m.ch)!==H.snapshot){
    toast('Reopen Gear outside combat or travel.');return false;
  }
  const before=H.kit,held=before.weapons[before.wieldIdx||0];
  // Keep combat-only legacy entries, including their original damage.
  d.weapons=d.weapons.filter(w=>!w.itemId||!rowById(before,w.itemId)||isWeaponRow(rowById(d,w.itemId)||{}));
  // Remove stored weapons from combat while retaining their legacy dice for retrieval.
  d.weapons=d.weapons.filter(w=>{
    const row=w.itemId&&rowById(d,w.itemId);
    if(!row||!awayOf(d,row))return true;
    row.storedWeapon=w;return false;
  });
  for(const r of d.items.filter(isWeaponRow)){
    if(awayOf(d,r))continue;
    if(r.storedWeapon){d.weapons.push({...r.storedWeapon,itemId:r._id});delete r.storedWeapon;}
    let w=d.weapons.find(x=>x.itemId===r._id);
    if(!w){w={itemId:r._id};d.weapons.push(w);}
    const def=window.ADNDItemRules.weapon(d,r),stats=r.itemRules?.combat;
    if(def&&(w.name!==r.name||rowById(before,r._id)?.itemRules?.baseWeapon!==r.itemRules?.baseWeapon)){
      if(def.damage)w.dmg=def.damage[0]+'d'+def.damage[1]+(def.damage[2]? (def.damage[2]>0?'+':'')+def.damage[2]:'');
      if(def.speedFactor!=null)w.speed=String(def.speedFactor);
    }
    w.name=r.name;
    if(stats?.damage)w.dmg=stats.damage;
    if(stats?.speed!=null)w.speed=String(stats.speed);
  }
  if(held?.itemId&&before.wieldIdx===d.wieldIdx)d.wieldIdx=Math.max(0,d.weapons.findIndex(w=>w.itemId===held.itemId));
  const defence=kit=>JSON.stringify(kit.items.filter(r=>r.worn||isWorn(kit,r)).map(r=>[r._id,r.name,r.notes,r.worn,r.itemRules?.combat,r.magic]));
  if(defence(before)!==defence(d))henchArmour(d);
  return saveHenchChange(H,d,'inv');
}
function kitCopy(H,r){
  if(!levelGM(H.m.ch)||r.treasure||r._nocarry)return false;
  const d=JSON.parse(JSON.stringify(H.kit)),copy={...r,_id:newGid(),worn:false};
  delete copy.no;delete copy.in;delete copy.away;delete copy.coins;delete copy.gearTop;
  if(copy.st)copy.st={...copy.st,lit:false};
  d.items.push(copy);
  const w=d.weapons.find(w=>w.itemId===r._id);
  if(w)d.weapons.push({...w,itemId:copy._id});
  return commitKit(H,d);
}
function kitRemove(H,r){
  if(!levelGM(H.m.ch)||r.treasure||r._nocarry||kitState(H.kit,r)[0]==='e'||r.st?.lit||bagCount(r)||kids(H.kit,r._id).length){
    toast('Unequip or empty the item first.');return false;
  }
  const d=JSON.parse(JSON.stringify(H.kit));
  d.items=d.items.filter(x=>x._id!==r._id);
  return commitKit(H,d);
}
function bindHenchKit(H){
  const c=H.kit,gm=levelGM(H.m.ch);
  if(!c)return;
  const bind=(key,fn)=>win.querySelectorAll('[data-h-'+key+']').forEach(b=>{
    const i=+b.getAttribute('data-h-'+key);
    b.onclick=e=>{e.stopPropagation();fn(b,c.items[i],i);};
  });
  function room(r,t){
    const def=cDef(t),limit=capOf(t);
    if(def.accepts&&!def.accepts.includes(cDef(r)?.id))return 'Wrong ammunition';
    const full=def.capQty?kids(c,t._id).reduce((n,k)=>n+(+k.qty||1),0)+(+r.qty||1)>def.capQty:
      limit&&heldW(c,t._id)+bagCount(t)+rowW(r)>10*limit;
    return full?'Full':'';
  }
  let dragging=null;
  function zone(el,t){
    if(!el)return;
    el.ondragover=e=>{if(dragging)e.preventDefault();};
    el.ondrop=e=>{
      if(!dragging)return;
      e.preventDefault();e.stopPropagation();
      const r=dragging;dragging=null;
      if(t&&t._id===r.in)return;
      const why=t&&room(r,t);if(why)return toast(why);
      const d=JSON.parse(JSON.stringify(c)),x=rowById(d,r._id);
      if(t){delete x.gearTop;x.in=t._id;}else{delete x.in;x.gearTop=Date.now();}
      commitKit(H,d);
    };
  }
  zone(win.querySelector('[data-personal-top]'),null);
  win.querySelectorAll('[data-h-item]').forEach(el=>{
    const r=c.items[+el.dataset.hItem];
    if(!r||awayOf(c,r)||r._nocarry||henchLocked())return;
    if(isCont(r)){zone(el,r);return;}
    if(kitState(c,r)[0]==='e')return;
    el.draggable=true;
    el.ondragstart=e=>{dragging=r;e.dataTransfer.setData('application/x-personal-item','local');};
    el.ondragend=()=>{dragging=null;};
  });
  bind('info',(b,r,i)=>gearInfo(H.m.ch,H.m.ch.items[i]));
  bind('fold',(b,r)=>{
    const d=JSON.parse(JSON.stringify(c));d._fold??={};d._fold[r._id]=!d._fold[r._id];commitKit(H,d);
  });
  bind('edit',()=>itemWin({_id:newGid(),_new:true,name:'New item',qty:1,weight:0,notes:''},null,H));
  const kitLocation=()=>SC;
  function storage(r){
    if(awayOf(c,r)&&!r.away)return null;
    const place=kitLocation(),inn=SCENES[place]?.settlement;
    const back=!!r.away;
    const reason=back?(r.away.sc===place||gm?'':'Return to '+r.away.name+'.'):
      kitState(c,r)[0]==='e'||r.st?.lit?'Unequip it first.':r._nocarry||r.treasure?'Keep this with you.':
      !inn&&!gm?'Return to an inn first.':'';
    return {label:back?'Carried · take back from '+ESC(r.away.name):'Not carried · '+(inn?'leave at the inn':'keep elsewhere'),
      off:reason,go:()=>{
        if(reason||henchLocked()||place!==kitLocation())return toast('Reopen Gear at your current location.');
        const d=JSON.parse(JSON.stringify(c)),x=rowById(d,r._id);
        if(back)delete x.away;
        else{delete x.in;delete x.gearTop;x.away=inn?{sc:place,name:(place==='hommlet'?'Inn of the Welcome Wench, ':'The inn, ')+SCENES[place].name}:{sc:'',name:'Kept elsewhere'};}
        commitKit(H,d);
      }};
  }
  bind('menu',(b,r)=>{
    if(henchLocked())return toast('Finish combat or travel first.');
    const options=[{label:'Edit',go:()=>itemWin(r,null,H)},...weaponChoices(c,r,H)];
    const change=fn=>{const d=JSON.parse(JSON.stringify(c));fn(rowById(d,r._id));commitKit(H,d);};
    if(!awayOf(c,r)&&!r._nocarry&&kitState(c,r)[0]!=='e'){
      if(r.in)options.push({label:'Remove from container',go:()=>change(x=>delete x.in)});
      options.push({label:r.gearTop?'Unpin from top':'Move to top',go:()=>change(x=>{
        delete x.in;if(x.gearTop)delete x.gearTop;else x.gearTop=Date.now();
      })});
      if(!isCont(r))for(const t of c.items.filter(t=>isCont(t)&&!t.away&&t._id!==r.in)){
        options.push({label:'Move to '+ESC(gShown(t)),off:room(r,t),go:()=>change(x=>{delete x.gearTop;x.in=t._id;})});
      }
    }
    const store=storage(r);if(store)options.push(store);
    if(gm&&!r.treasure&&!r._nocarry)options.push({label:'Duplicate '+GM_TAG,go:()=>kitCopy(H,r)},
      {label:'Delete '+GM_TAG,danger:true,go:async()=>{if(await GCCDialog.confirm('Delete '+ESC(gShown(r))+'?','Remove this item?',{okText:'Delete'}))kitRemove(H,r);}});
    invMenu(b,[...options,{label:'Cancel',go:()=>{}}]);
  });
  bind('state',(b,r,i)=>{
    if(henchLocked())return toast('Finish combat or travel first.');
    if(r.in||r.away){
      const action=storage(r);
      if(!action)return toast('Retrieve the container first.');
      return invMenu(b,[action,{label:'Cancel',go:()=>{}}]);
    }
    const d=JSON.parse(JSON.stringify(c)),x=d.items[i],equip=kitState(c,r)[0]!=='e';
    const both=ADNDEquipment.isTwoHanded(window.ADNDItemRules.weapon(d,d.weapons[d.wieldIdx||0]),d.str);
    const wear=ADNDEquipment.wearAction(d,x,equip,{gm,classes:clsList(d),away:y=>awayOf(d,y),locked:henchLocked,
      hand:()=>({k:both?'both':'free'}),commit:()=>commitKit(H,d)});
    const options=weaponChoices(c,r,H);
    if(wear)options.push(wear);
    else if(isProtRow(x))options.push({label:equip?'Equipped':'Carried',go:()=>{
      const why=equip&&ADNDProtection.conflict(d,x);if(why)return toast(why);
      x.worn=equip;commitKit(H,d);
    }});
    else if(isWeaponRow(x)&&equip)options.push({label:'Equipped · wield it',go:()=>{
      if(ADNDEquipment.isTwoHanded(window.ADNDItemRules.weapon(d,x),d.str)&&d.items.some(y=>y.notes==='shield'&&y.worn))return toast('Remove the shield first.');
      let j=ActorInventory.weaponIndex(d,x);
      if(j<0){j=d.weapons.length;d.weapons.push({itemId:x._id});}
      d.wieldIdx=j;commitKit(H,d);
    }});
    else options.push({label:equip?'● Carried':'● Equipped',go:()=>{}});
    options.push(storage(r));
    invMenu(b,[...options,{label:'Cancel',go:()=>{}}]);
  });
}
function holderBody(c,H){
  const m=H.m,plan=coinPlan(c),she=!H.mount&&m.sex==='female',w=holdW(H.id),here=holderHere(H);
  let summary='';
  if(H.mount){
    const ride=transferContext().rides(c).find(x=>x.id===H.id);
    const total=Math.round(ride?ride.total*10:w)/10;
    summary='<div class="gear-load"><b>Cargo '+lbText(w,'0')+' lb</b>'+
      (ride?'<span>Rider and gear '+Math.round((ride.rider+ride.gear)*10)/10+' lb</span>':'')+
      '<span>Total '+total+' / '+lbText(H.cap,'0')+' lb</span><span>Full pace to '+lbText(H.easy,'0')+' lb</span>'+
      (total*10>H.cap?'<b style="color:var(--foe)">Overloaded</b>':total*10>H.easy?'<b>Half speed</b>':'')+'</div>';
  }else if(m.kind==='henchman')summary=gearLoad(c,loadInfo(w,m.ch),H);
  if(!H.mount)summary+='<div class="gear-load">Cargo '+lbText(w,'0')+' / '+lbText(H.cap,'0')+' lb</div>';
  const ownRow=(n,q,lb)=>'<div class="gr-row"><span></span><span>'+ESC(n)+' <small style="color:var(--tx3);font-size:13px">'+(she?'her':H.mount?'its':'his')+' own</small></span><span></span><span></span><span></span><span class="q">'+q+'</span><span class="w">'+lb+'</span><span></span></div>';
  let own='';
  if(!H.mount){if(m.kind==='henchman')own=henchKit(H);
    else{const st=aStat(m);own=ownRow(st.melee.name,1,'—')+(st.ranged?ownRow(st.ranged.name,1,'—'):'');}}
  const rs=holdRows(H.id),can=H.cap&&!here;
  let pk=G_HD+'<div'+(can?' data-drop="h:'+ESC(H.id)+'" data-top="1"':'')+' style="min-height:30px">'+gSort(rs).map(r=>isCont(r)?gCont(c,r,plan,0):gRow(c,r,0)).join('')+
    (rs.length?'':'<div class="cw-empty">'+(can?'Drop cargo here.':'No cargo.')+'</div>')+'</div>'+
    (m.kind==='henchman'?'':own?'<div class="cat" style="margin-top:10px">Personal equipment</div>'+own:'');
  if(m.kind==='henchman')pk=G_HD+own+'<div class="cat">Party cargo</div>'+pk.slice(G_HD.length);
  return gStrip(c)+summary+(here?'<small style="margin:0 16px">'+ESC(here)+'</small>':'')+gearTools(c,H.id)+
    gTickBar(c,plan,H.id)+'<div class="cw-pack" style="flex:1;min-height:0;padding:4px 16px 12px;overflow:auto">'+pk+'</div>';
}
function movementDetails(c,L){
  const a=armourProfile(c);
  const armor=a.row?'<div>'+ESC(gShown(a.row))+' · '+lbText(a.raw,'0')+' lb'+(a.discount?' → ' +lbText(a.raw-a.discount,'0')+' lb worn':a.adjusted?' · half weight already recorded':'')+
    (a.cap?' · cap '+a.normal+'″'+(a.cap!==a.normal?' → '+a.cap+'″':''):'')+'</div>':'';
  return '<div style="padding:6px 0;line-height:1.5"><b>On foot · '+L.move+'″</b> · base '+baseMove(c)+'″ · after load '+L.mv+'″'+
    '<div>STR '+ESC(String(c.str||10))+' · '+lbText(L.w,'0')+' lb carried'+(L.th?' · full pace through '+L.th.normal/10+' lb':'')+'</div>'+armor+'</div>';
}
function gearBody(c){
  const L=loadInfo(),G=gearGroups(c),plan=coinPlan(c),gm=isGM();
  const p=onPerson(c),coins=p.cp+p.sp+p.ep+p.gp+p.pp,inBags=coinBags(c).reduce((n,t)=>n+bagCount(t),0),worth=Math.round(ADNDPurse.equivGP(p)*100)/100;
  const coinBlock='<div style="padding:10px 16px 0;display:flex;flex-direction:column;gap:6px"><div style="display:flex;align-items:baseline;gap:8px"><span class="gr-sc">Coins</span><span style="font-size:13px;color:var(--tx3)">'+
    (coins?'on you · '+lbText(coins)+' lb · worth '+worth.toLocaleString()+' gp':'none on you')+(inBags?' · '+inBags.toLocaleString()+' more in '+(coinBags(c).length>1?'your containers':'the '+ESC(gName(coinBags(c)[0]))):'')+'</span>'+
    (coins&&!CB?'<button type="button" class="gr-dots" data-coins aria-label="Coin actions" style="margin-left:auto">⋮</button>':'')+'</div>'+
    '<div style="display:flex;gap:8px">'+[['pp','PP'],['gp','GP'],['ep','EP'],['sp','SP'],['cp','CP']].map(([k,l])=>'<button type="button" style="cursor:pointer;color:inherit;font:inherit" data-denom="'+k+'" class="gr-coin'+(p[k]?' on':'')+'"><span>'+l+'</span><b>'+(p[k]||0).toLocaleString()+'</b></button>').join('')+'</div></div>';
  const bar=gearTools(c,'');
  const tb=gTickBar(c,plan,'');
  // Top placement is independent of equipped status, weight and container properties.
  const pinned=r=>r.gearTop>0&&!r.away&&!r.in&&!r._nocarry;
  const top=(c.items||[]).filter(pinned).sort((a,b)=>a.gearTop-b.gearTop);
  let pk=G_HD.replace('class="gr-row','data-drop="loose" data-pin="1" class="gr-row');
  const lit=G.loose.filter(r=>r.st&&r.st.lit),loose=G.loose.filter(r=>!(r.st&&r.st.lit)),person=G.worn.concat(lit,G.belt.filter(r=>!isCont(r))),ord=r=>gState(c,r)[0]==='e'?0:1;
  pk+='<div data-drop="loose" data-top="1" style="min-height:30px"><div class="gr-direct">Carried directly · drop here to unpack and move to top</div>'+
    top.map(r=>isCont(r)?gCont(c,r,plan,0):gRow(c,r,0)).join('')+
    gSort(person.filter(r=>!pinned(r)).sort((a,b)=>ord(a)-ord(b))).map(r=>gRow(c,r,0)).join('')+'</div>';
  const rank=t=>isMagicCont(t)?-1:/pack/i.test(t.name)?0:cDef(t).accepts?1:cDef(t).belt?2:3;
  pk+=G.conts.concat(G.belt.filter(isCont)).filter(r=>!pinned(r)).sort((a,b)=>rank(a)-rank(b)||capOf(b)-capOf(a)).map(r=>gCont(c,r,plan,0)).join('');
  const lr=loose.concat(plan._loose||[]).filter(r=>!pinned(r));
  if(lr.some(gHit)||plan._spill){const ids=loose.filter(r=>!pinned(r)).map(r=>r._id),w=lr.reduce((s,r)=>s+rowW(r),0)+(plan._spill||0);
    pk+=gBandHtml({col:GC.loose,drop:'loose',tickall:ids.length?'loose':'',allOn:ids.length>0&&ids.every(i=>GEAR.tick.has(i)),name:'Loose',kind:'Carried',note:'',fill:lbText(w,'0')+' lb'})+
      '<div data-drop="loose">'+gSort(lr).map(r=>gRow(c,r,18)).join('')+(plan._spill?'<div class="gr-row" style="padding-left:28px"><span></span><span>Coins <small style="color:var(--foe);font-size:13px">no room for these</small></span><span></span><span></span><span></span><span class="q">'+plan._spill.toLocaleString()+'</span><span class="w">'+lbText(plan._spill)+'</span><span></span></div>':'')+'</div>';}
  const cb=Rescue.assigned(c);
  if(cb.length)pk+=gBandHtml({col:GC.carry,name:'Carrying',kind:'Company',note:'unconscious companions on your shoulders',fill:lbText(carriedW(c),'0')+' lb'})+cb.map(m=>'<div class="gr-row" style="padding-left:28px"><span></span><span>'+ESC(m.name)+' <small style="color:var(--tx3);font-size:13px">unconscious, '+aHp(m)+' hp</small></span><span></span><span></span><span></span><span class="q">1</span><span class="w">'+Math.round(bodyLb(m)+packLb(m))+'</span><button type="button" class="gr-dots" data-setdown="'+ESC(m.id)+'" aria-label="Set '+ESC(m.name)+' down">⋮</button></div>').join('');
  if(G.mount.length)pk+=gBandHtml({col:GC.carry,name:'Mounts and wagons',kind:'Not on you',note:'left outside a dungeon or building',fill:G.mount.length+(G.mount.length===1?' thing':' things')})+G.mount.map(r=>gRow(c,r,18)).join('');
  const places={};(G.away||[]).filter(r=>!r.away.hold).forEach(r=>{(places[r.away.name]=places[r.away.name]||[]).push(r);});
  Object.keys(places).forEach(n=>{const rs=places[n];pk+=gBandHtml({col:GC.away,name:n,kind:'Not carried',note:/body$/.test(n)?'go back there for it':'left with the innkeeper',fill:rs.length+(rs.length===1?' thing':' things')})+gSort(rs).map(r=>isCont(r)?gCont(c,r,plan,18):gRow(c,r,18)).join('');});
  const pend=pendingValue();if(pend)pk+='<div class="note" style="margin:10px 0 0">Treasure worth '+pend.toLocaleString()+' gp counts as experience once you bring it to Hommlet.</div>';
  const breakdown='<details style="flex:1;min-width:160px"><summary style="cursor:pointer">Movement and armour</summary>'+movementDetails(c,L)+
    (gm?'<label>Worn magic armour · local campaign <select data-armour-rule><option value="half">Half weight</option><option value="osric" '+(armourRule()==='osric'?'selected':'')+'>OSRIC · zero weight</option></select></label>':'')+'</details>';
  const migration=gm?(c.inventoryVersion?'':'<button class="btn" style="padding:3px 7px;font-size:13px" id="gr-review">Review actor inventories</button>'):'';
  return gStrip(c)+gearLoad(c,L)+'<div class="cw-pack" style="flex:1;min-height:0;padding:0 0 12px;overflow:auto">'+coinBlock+'<div style="display:flex;flex-wrap:wrap;align-items:center;margin:4px 16px">'+breakdown+migration+'</div>'+bar+(tb?'<div class="gr-stick">'+tb+'</div>':'')+'<div style="padding:4px 16px 0">'+pk+'</div></div>';
}
function gearDuplicate(r){
  const index=CUR.items.indexOf(r);
  if(index<0)return toast('Reopen Gear before duplicating.');
  const snapshot=JSON.stringify(CUR),c=JSON.parse(snapshot),n=JSON.parse(JSON.stringify(r));
  n._id=newGid();delete n.no;delete n.worn;delete n.gearTop;
  if(n.st){n.st.lit=false;delete n.st.lightFx;delete n.st.travelThrough;}
  c.items.splice(index+1,0,n);
  if(commitPCGear(c,snapshot))logl('GM: duplicated '+ESC(gName(r))+'.');
}
function gearDelete(rows){
  if(rows.some(r=>!CUR.items.includes(r)))return toast('Reopen Gear before deleting.');
  const snapshot=JSON.stringify(CUR),c=JSON.parse(snapshot);
  const removed=new Set(rows.map(r=>r._id));
  c.items=c.items.filter(r=>!removed.has(r._id));
  for(const r of c.items){
    const seen=new Set();
    while(r.in&&removed.has(r.in)){
      if(seen.has(r.in))return toast('Check nested containers before deleting.');
      seen.add(r.in);
      const parent=rowById(CUR,r.in);
      r.in=parent.in||null;
      if(parent.away)r.away={...parent.away};
    }
  }
  if(!commitPCGear(c,snapshot))return;
  if(rows.some(r=>r.st?.lit))GHLighting.publish(CUR,nowAbs());
  rows.forEach(r=>{GEAR.tick.delete(r._id);if(r.st?.lit){torchLit=false;visCache=null;}});
  logl('GM: deleted '+rows.map(r=>ESC(gName(r))).join(', ')+'.');hud();draw();renderWield();
}
function gearLeaveMany(rows){
  const c=CUR,no=[];let n=0;
  {const ok=rows.filter(r=>!isWorn(c,r)&&!(r.st&&r.st.lit)&&!r.treasure&&!r._nocarry&&!awayOf(c,r)&&gState(c,r)[0]!=='e');if(ok.length)leaveAtInn(ok);n=ok.length;rows.forEach(r=>{if(!ok.includes(r))no.push(gShown(r));});}
  if(no.length)toast((n?n+' moved. ':'')+'Not moved: '+no.join('; ')+'.');
  return n;
}
function transferContext(){
  const c=CUR;
  return {c,syncEquipment:()=>{syncGearEffects();for(const m of RET.members||[])syncGearEffects(m);},ret:RET,holders:holderList().map(h=>({...h,reason:holderHere(h)})),
    label:gShown,container:isCont,capacity:capOf,magic:isMagicCont,def:cDef,weight:fullW,coins:bagCount,newId:newGid,
    owner:(pc,r)=>{const a=awayOf(pc,r);return !a?'':a.hold==null?null:String(a.hold);},
    blocked:r=>{const x=rowById(c,r._id);return !x||x._nocarry||isWorn(c,x)||gState(c,x)[0]==='e';},
    rides:d=>{
      const old=CUR;
      try{
        CUR=d;
        const riders=party().filter(m=>m.kind==='henchman'&&m.ch&&ADNDRiding.available(m));
        return [ADNDRiding.selected({...d,_load:loadInfo().w},RET),...riders.map(m=>{
          const key=String(m.id);
          return ADNDRiding.selected(d,RET,key,loadInfo(holdW(key),m.ch).w);
        })].filter(Boolean);
      }finally{CUR=old;}
    },
    prepare:d=>{
      const old=CUR;
      try{
        CUR=d;if(window.deriveGear)deriveGear(d);
        const l=loadInfo();d._load=l.w;d._footPace=l.move;return l;
      }finally{CUR=old;}
    }};
}
function gearBind(){
  const rule=win.querySelector('[data-armour-rule]');
  if(rule)rule.onchange=()=>{
    if(!isGM()||CB||['active','paused'].includes(window.GHMapHost?.journey()?.status)){rule.value=armourRule();return toast('Finish combat or travel first.');}
    try{localStorage.setItem(armourRuleKey(),rule.value)}catch{rule.value=armourRule();return toast('Could not save the armour rule.')}
    saveChar(CUR);window.GHTravel?.refreshLoad();charWin('inv');
  };
  const c=CUR,byId=id=>rowById(c,id),re=()=>charWin('inv');
  win.querySelectorAll('[data-menu]').forEach(b=>b.onclick=e=>{e.stopPropagation();const r=byId(b.dataset.menu);if(r)rowMenu(b,r);});
  win.querySelectorAll('[data-state]').forEach(b=>b.onclick=e=>{e.stopPropagation();const r=byId(b.dataset.state);if(r)gStateMenu(b,r);});
  win.querySelectorAll('[data-item]').forEach(b=>b.onclick=e=>{e.stopPropagation();const r=byId(b.dataset.item);if(r)gearInfo(c,r);});
  win.querySelectorAll('[data-setdown]').forEach(b=>b.onclick=e=>{e.stopPropagation();const m=party().find(x=>String(x.id)===b.dataset.setdown);if(m)invMenu(b,[{label:'Set '+(m.sex==='female'?'her':'him')+' down here',go:()=>{setDown(m);re();}}]);});
  win.querySelectorAll('[data-fold]').forEach(b=>b.onclick=e=>{e.stopPropagation();if(GEAR.find)return;const F=c._fold||(c._fold={});F[b.dataset.fold]=!F[b.dataset.fold];re();});
  win.querySelectorAll('[data-tick]').forEach(b=>b.onchange=()=>{b.checked?GEAR.tick.add(b.dataset.tick):GEAR.tick.delete(b.dataset.tick);re();});
  win.querySelectorAll('[data-tickall]').forEach(b=>b.onchange=()=>{const id=b.dataset.tickall,rs=id==='loose'?looseRows(c).filter(r=>!r.gearTop):id.slice(0,2)==='h:'?holdRows(id.slice(2)):kids(c,id).filter(x=>!x.treasure);rs.forEach(r=>b.checked?GEAR.tick.add(r._id):GEAR.tick.delete(r._id));re();});
  const f=$('gr-find');if(f)f.oninput=()=>{GEAR.find=f.value;GEAR.tick.clear();re();const g=$('gr-find');if(g){g.focus();g.setSelectionRange(g.value.length,g.value.length);}};
  const on=(id,fn)=>{const b=$(id);if(b)b.onclick=e=>{e.stopPropagation();fn(b);};};
  on('gr-sort',b=>invMenu(b,[['','As packed'],['name','By name'],['weight','By weight']].map(([k,l])=>({label:(GEAR.sort===k?'● ':'')+l,go:()=>{GEAR.sort=k;re();}}))));
  on('gr-foldall',()=>{const cs=gearContainers(c,GEAR.who||''),F=c._fold||(c._fold={}),all=cs.every(t=>F[t._id]);cs.forEach(t=>{F[t._id]=!all;});re();});
  on('gr-add',()=>{const r={name:'New item',qty:1,weight:0,location:'',notes:'',_id:newGid(),_new:true};itemWin(r);});
  on('gr-review',()=>ActorInventory.review(c,RET,CHARS_KEY,re));
  on('gr-none',()=>{GEAR.tick.clear();re();});
  const picked=()=>(c.items||[]).filter(r=>GEAR.tick.has(r._id));
  on('gr-transfer',()=>GearTransfer.pick(win,picked().map(r=>r._id)));
  on('gr-inn',()=>{gearLeaveMany(picked());GEAR.tick.clear();re();});
  win.querySelectorAll('[data-who]').forEach(b=>b.onclick=()=>{GEAR.who=b.dataset.who;GEAR.tick.clear();re();});
  on('gr-allback',()=>{GearTransfer.send(win,holdRows(GEAR.who),'');});
  on('gr-sheet',()=>{const H=holderById(GEAR.who);if(H?.m.kind==='henchman'&&H.m.ch)charWin('sheet');else if(H&&!H.mount)memberWin(H.m,()=>charWin('inv'));});
  on('gr-drop',async()=>{const rs=picked().filter(r=>!r._nocarry&&!awayOf(c,r)&&!(r.notes==='armor'&&r.name===c.armorWorn));if(!rs.length)return;
    if(!(await GCCDialog.confirm('Drop '+rs.length+(rs.length===1?' thing':' things')+' here?','They are left in a pile where you stand.',{okText:'Drop'})))return;rs.forEach(r=>{if((c.items||[]).includes(r))dropRow(r);});GEAR.tick.clear();re();});
  on('gr-del',async()=>{const rs=picked();if(!rs.length)return;if(!(await GCCDialog.confirm('Delete '+rs.length+(rs.length===1?' item':' items')+'?','They are removed from the game, not left on the ground.',{okText:'Delete'})))return;gearDelete(rs);re();});
  win.querySelectorAll('[data-bagcoins]').forEach(b=>b.onclick=e=>{e.stopPropagation();const r=rowById(CUR,b.dataset.bagcoins);if(r)coinMoveWin(r);});
  win.querySelectorAll('[data-denom]').forEach(b=>b.onclick=e=>{e.stopPropagation();denomMenu(b,b.dataset.denom);});
  const cbn=win.querySelector('[data-coins]');if(cbn)cbn.onclick=e=>{e.stopPropagation();const p=purse(CUR);
    invMenu(cbn,[{sub:'Leave coins here'}].concat([['pp','Platinum'],['gp','Gold'],['ep','Electrum'],['sp','Silver'],['cp','Copper']].filter(([k])=>p[k]).map(([k,l])=>({label:l+'… <span '+CW_SM+'>'+p[k].toLocaleString()+'</span>',go:async()=>{const v=await GCCDialog.prompt('Drop coins',{intro:'How many '+k+' do you leave here? You have '+p[k].toLocaleString()+'.',placeholder:String(p[k]),okText:'Drop'});const n=Math.floor(+v||0);if(n>0)dropHere({coin:k,n});re();}}))));};
  win.querySelectorAll('[draggable="true"][data-gid]').forEach(el=>el.ondragstart=e=>{
    const id=el.dataset.gid;
    GearTransfer.start(e,win,GEAR.tick.has(id)?[...GEAR.tick]:[id]);
  });
  win.querySelectorAll('[data-denom]').forEach(el=>{
    const coin=el.dataset.denom;el.draggable=onPerson(c)[coin]>0;
    el.ondragstart=e=>GearTransfer.start(e,win,[],coin);
  });
}
// ── the item window: every thing carried has a record that can be opened; the GM can change all of it ──
const BAGS=[['Bag of holding I',15,250,2500],['Bag of holding II',25,500,5000],['Bag of holding III',35,1000,7400],['Bag of holding IV',60,1500,10000]];
// Inspection stays over the current sheet, preserving its filter and scroll position.
function gearInfo(c,r){
  const hidden=r.unid&&!isGM(),def=hidden?{}:cDef(r),parent=r.in&&rowById(c,r.in);
  const d=document.createElement('dialog');
  d.className='gear-inspect';
  d.onkeydown=e=>e.stopPropagation();
  d.setAttribute('aria-label','Item description');
  d.style.cssText='color-scheme:dark;width:min(350px,86vw);max-height:75vh;box-sizing:border-box;background:#251c14;color:#eee2cc;border:1px solid #b48d4f;border-radius:8px;padding:16px;box-shadow:0 8px 38px #0009;font:16px/1.4 Georgia,serif;overflow-wrap:anywhere';
  const add=(tag,text,style='')=>{
    const e=document.createElement(tag);e.textContent=text;e.style.cssText=style;d.append(e);return e;
  };
  add('strong',hidden?r.unidName||'Unidentified item':gShown(r),'display:block;color:#e2b45c;font-size:19px');
  const summary=hidden?'Not yet identified.':r.description||r.desc||def.description||def.desc||def.holds||def.osric||def.name;
  if(summary&&summary!==gShown(r))add('div',summary,'margin-top:5px;color:#d6c5ac;white-space:pre-wrap');
  const row=(key,value)=>{
    const line=add('div','','display:flex;justify-content:space-between;gap:12px;border-top:1px solid #51402c;padding:5px 0');
    for(const text of [key,value]){const el=document.createElement('span');el.textContent=text;line.append(el);}
    line.firstChild.style.color='#c7b18e';
  };
  add('div','','height:10px');
  row('Quantity',+r.qty||1);
  row('Weight',lbText(rowW(r)-(r.notes==='armor'&&armourProfile(c).row===r?armourProfile(c).discount:0),'0')+' lb');
  const holder=awayOf(c,r);
  row('Location',parent?gShown(parent):holder?.name|| (isWorn(c,r)?'Worn':'Carried directly'));
  if(!hidden){
    const dice=a=>a.slice(0,2).join('d')+(a[2]?(a[2]>0?'+':'')+a[2]:'');
    const x=r.itemRules?.combat||{},small=x.damage||(def.damage&&dice(def.damage)),large=x.large||x.damage||(def.damageL&&dice(def.damageL));
    if(window.ADNDItemRules.baseWeapon(r))row('OSRIC base weapon',def.name);
    if(small||large)row('Damage',(small||'1d6')+(large?' / '+large+' vs large':''));
    if((x.speed??def.speedFactor)!=null)row('Speed factor',x.speed??def.speedFactor);
    if((x.ac??def.ac)!=null)row('Base AC',x.ac??def.ac);
    if(x.move)row('Base movement',x.move+' ft');
    if(x.bonus!=null)row('Combat magic','+'+x.bonus);
    if(x.abilities?.length)window.ADNDItemRules.inspectPower(c,r,magicOf(r.name),nowAbs(),row);
    if(r.itemRules?.combat?.abilities?.some(a=>a?.word)){
      const rules=window.ADNDItemRules,unchanged=sheetRevision(c),before=JSON.stringify(c);
      rules.commandControls(c,r,add,levelGM(c),henchLocked(),(a,action)=>{
        if(henchLocked()||!unchanged()||JSON.stringify(c)!==before||(!isGM()&&r.unid))
          throw Error('The sheet changed. Reopen the item.');
        const patch=rules.commandChange(c,r,a,action,levelGM(c));
        if(c===CUR){
          const previous={knownCommands:c.knownCommands,activeCommands:c.activeCommands};
          try{
            Object.assign(c,patch);saveChar(c);
            const saved=allChars().find(x=>String(x._id)===String(c._id));
            if(Object.keys(patch).some(k=>JSON.stringify(saved?.[k])!==JSON.stringify(patch[k])))throw Error('Command change was not saved. Reopen the sheet.');
          }catch(e){Object.assign(c,previous);throw e;}
          hud();renderWield();
        }else{
          const h=holderById(GEAR.who);
          if(h?.m?.ch!==c||!saveHenchChange({...h,snapshot:before},patch,'inv'))throw Error('Reopen the henchman sheet.');
        }
        d.close();gearInfo(c,r);
      });
    }
    if(x.charges!=null)row('Charges',x.charges+(x.maximum? ' / '+x.maximum:'')+(x.perAttack?' · 1 per roll':''));
    if(def.acBonus)row('AC bonus',def.acBonus);
    if(def.capQty)row('Ammunition',kids(c,r._id).reduce((n,x)=>n+(+x.qty||1),0)+' / '+def.capQty);
    else if(capOf(r))row('Contents',lbText(heldW(c,r._id)+bagCount(r),'0')+' / '+capOf(r)+' lb');
    if(r.value!=null)row('Value',r.value+' gp');
    const slotInfo=window.ADNDProtection.status(c,r);if(slotInfo)row('Slot',slotInfo);
    const wearer=window.ADNDProtection.describe(r);
    if(wearer)row('While worn',wearer);
    if(r.itemRules?.until&&window.ADNDItemRules.inactive(r,nowAbs()))row('Powers','Suppressed · '+(r.itemRules.until-nowAbs())+' min remaining');
    if(isGM()){
      const rules=window.ADNDItemRules,profile=rules.profile(r);
      row('Item saves',rules.materials[profile.material]+(profile.artifact?' · artifact '+profile.artifact+'+':' · modifier '+rules.bonus(profile)));
    }
    if(r.memo)add('p',r.memo,'white-space:pre-wrap;margin:8px 0');
  }
  if(window.ADNDUses?.kind(r)){
    const unchanged=sheetRevision(c),before=JSON.stringify(c),battle=CB;
    const locked=()=>battle?(ADNDUses.kind(r)==='charge'?'Manual charges are available outside combat.':'In combat, declare Other action → Drink potion.'):henchLocked()?'Finish travel first.':'';
    window.ADNDUses.controls(c,r,add,nowAbs(),locked(),mode=>{
      if(CB||locked()||!unchanged()||JSON.stringify(c)!==before)throw Error('Sheet changed. Reopen the item.');
      const result=window.ADNDUses.use(c,r,mode,nowAbs()),oldHP=+c.hpCurrent;
      const patch={items:result.items};
      if(result.amount)patch.hpCurrent=result.hpCurrent;
      if(c===CUR){
        const apply=()=>{Object.assign(c,patch);saveChar(c);return true;};
        if(typeof SceneEconomy!=='undefined'){
          if(!SceneEconomy.run(apply))throw Error('Could not save. Reopen the item.');
        }else{
          try{
            apply();
            const saved=allChars().find(x=>String(x._id)===String(c._id));
            if(!saved||JSON.stringify(saved.items)!==JSON.stringify(c.items)||saved.hpCurrent!==c.hpCurrent)throw Error('Could not save. Reopen the sheet.');
          }catch(e){Object.assign(c,JSON.parse(before));throw e;}
        }
      }else{
        const h=holderById(GEAR.who);
        if(h?.m?.ch!==c||!saveHenchChange({...h,snapshot:before},patch,'inv'))throw Error('Reopen the henchman sheet.');
      }
      d.close();
      logl(ESC(c.characterName||'Character')+' · '+ESC(r.name)+' · '+(result.amount?result.dice+' rolled '+result.amount+', healed '+(result.hpCurrent-oldHP)+' HP ('+oldHP+' → '+result.hpCurrent+')':result.charges+' charges left'));
      if(c===CUR){hud();charWin('inv');}
    });
  }
  if(r.treasure==='magic'&&levelGM(c)){
    const unchanged=sheetRevision(c),before=JSON.stringify(c);
    window.ADNDTreasure.identifyUI(r,add,item=>{
      if(!levelGM(c)||!unchanged()||JSON.stringify(c)!==before||!c.items.includes(r))throw Error('Sheet changed. Reopen the find.');
      const items=c.items.map(x=>x===r?item:x);
      if(c===CUR){
        const apply=()=>{c.items=items;gearSetup(c);deriveGear(c);saveChar(c);return true;};
        if(typeof SceneEconomy!=='undefined'){
          if(!SceneEconomy.run(apply))throw Error('Identification was not saved. Reopen the sheet.');
        }else{
          try{
            apply();
            if(!allChars().find(x=>String(x._id)===String(c._id))?.items?.some(x=>x._id===item._id&&!x.treasure&&x.name===item.name))throw Error('Identification was not saved.');
          }catch(e){Object.assign(c,JSON.parse(before));throw e;}
        }
        d.close();hud();renderWield();charWin('inv');
      }else{
        const h=holderById(GEAR.who),draft=JSON.parse(before);
        draft.items=items;deriveGear(draft);
        if(h?.m?.ch!==c||!saveHenchChange({...h,snapshot:before},{items,weapons:draft.weapons||[]},'inv'))throw Error('Reopen the henchman sheet.');
        d.close();
      }
    });
  }
  const close=add('button','Close','margin:10px 0 0 auto;display:block;padding:6px 16px;border-radius:4px;border:1px solid #856438;background:#392a1a;color:#efd699;font:inherit;cursor:pointer');
  close.onclick=()=>d.close();d.onclose=()=>d.remove();
  document.body.append(d);d.showModal();
}
function itemWin(r,library=null,H=null){
  const c=H?H.kit:CUR,gearBefore=library?null:JSON.stringify(c);
  const gm=H?levelGM(H.m.ch)&&!henchLocked()&&!r.treasure&&!r._nocarry:isGM()&&!CB,hid=!!r.unid&&!isGM(),d=gDef(r),known=!!(d||isWeaponRow(r)),cont=isCont(r),catCont=!!(d&&(d.capLb||d.accepts)),mg=isMagicCont(r),aw=awayOf(c,r),par=r.in?rowById(c,r.in):null,st=r._new?['c','Carried','']:gState(c,r);
  const F=(id,label,val,w,g,extra)=>'<label class="gr-f" style="width:'+w+'px">'+'<span>'+label+(g?GM_TAG:'')+'</span><input id="'+id+'" value="'+ESC(val==null?'':String(val))+'"'+(g&&!gm?' disabled':'')+(extra||'')+'></label>';
  const where=aw?'Left at the '+ESC(aw.name):par?'In the '+ESC(par.unid&&!isGM()?par.unidName||'unidentified container':gName(par)):st[1]+(st[2]?' · '+ESC(st[2]):'');
  const title=hid?r.unidName||'Unidentified item':gShown(r);
  const dice=a=>a.slice(0,2).join('d')+(a[2]?(a[2]>0?'+':'')+a[2]:'');
  const stats=[];
  if(!hid&&d){
    if(d.damage)stats.push('Damage '+dice(d.damage)+(d.damageL?' / '+dice(d.damageL)+' vs large':''));
    if(d.speedFactor!=null)stats.push('Speed '+d.speedFactor);
    if(d.dmgType)stats.push(d.dmgType);
    if(d.ac!=null)stats.push('Base AC '+d.ac);
    if(d.acBonus)stats.push('AC bonus '+d.acBonus);
    if(d.moveCap)stats.push('Base move '+d.moveCap+' ft');
  }
  const countOnly=d?.capQty&&!capOf(r);
  const body=`<style>
  .iw-compact{display:grid;gap:8px;font:14px/1.3 Georgia,serif;container-type:inline-size}
  .iw-compact [hidden]{display:none!important}
  .iw-compact .gr-f{min-width:0;width:auto!important;max-width:100%;gap:3px;font-size:14px}
  .iw-compact .gr-f :is(input,textarea,select){font-size:14px;padding:4px 6px;min-height:29px;width:100%;box-sizing:border-box}
  .iw-compact textarea{height:40px;resize:vertical}
  .iw-compact .gr-gm{display:none}
  .iw-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
  .iw-checks{display:flex;gap:13px;flex-wrap:wrap;align-items:center}
  .iw-checks label{display:flex;align-items:center;gap:5px}
  .iw-strip{background:#392b1f;border-left:3px solid #c49b52;padding:5px 8px;color:#efd29a;overflow-wrap:anywhere}
  .iw-compact small{color:var(--tx2);font-size:13px;overflow-wrap:anywhere}
  .iw-compact summary{cursor:pointer;color:#dfba78}
  .win-b:has(.iw-compact){padding:10px 14px}
  .win-f:has(#iw-save){flex-wrap:wrap;padding:8px}
  .win-f:has(#iw-save) button{padding:6px 9px;font-size:14px}
  .win:has(.iw-compact){max-width:calc(100vw - 16px);overflow-wrap:anywhere}
  @media(max-width:920px){
    #vp:has(.iw-compact){z-index:1100!important;overflow:visible!important}
    .win:has(.iw-compact){position:fixed!important;left:50%!important;top:8px!important;transform:translateX(-50%);max-height:calc(100dvh - 16px);z-index:1101!important}
  }
  @container(max-width:360px){.iw-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  </style><div class="iw-compact">
    ${F('iw-name',known&&!hid?'Display name':'Name',hid?title:r.label||r.name,210,false,hid?' disabled':'')}
    ${stats.length?'<div class="iw-strip">'+ESC('Standard · '+d.name+' · '+stats.join(' · '))+'</div>':known&&gm?'<small>Catalogue · '+ESC(r.name)+'</small>':''}
    <div class="iw-grid">
      ${F('iw-qty','Quantity',+r.qty||1,80,true,' type="number" min="1" step="1"')}
      ${F('iw-wt','Weight each, lb',(parseFloat(r.weight)||0)/10,110,true,' type="number" min="0" step="0.1"')}
      ${hid?'':F('iw-val','Value, gp',r.value??'',110,true,' type="number" min="0" step="any"')}
    </div>
    ${gm?`<div id="iw-kind" class="iw-grid"></div>
    <div class="iw-checks">
      <label><input type="checkbox" class="gr-t" id="iw-magic"${r.magic?' checked':''}>Magic</label>
      <label><input type="checkbox" class="gr-t" id="iw-known"${r.unid?'':' checked'}>Identified</label>
      <label><input type="checkbox" class="gr-t" id="iw-cont"${cont?' checked':''}${catCont||r.treasure?' disabled':''}>Container</label>
    </div>
    ${F('iw-unid','Unidentified name',r.unidName||'',200,true)}
    <div id="iw-storage" class="iw-grid">
      ${d?.capQty?F('iw-ammo',d.accepts.includes('arrow')?'Arrow capacity':'Bolt capacity',cDef(r).capQty,150,true,' type="number" min="1" step="1"'):''}
      ${F('iw-cap','Capacity, lb',cont?capOf(r)||'':'',120,true,' type="number" min="0" step="any"')}
      ${F('iw-fix','Fixed weight, lb',r.fixW??'',150,true,' type="number" min="0" step="any"')}
      <small style="grid-column:1/-1">Leave fixed weight blank to count contents toward the load.</small>
      <label class="gr-f" style="grid-column:1/-1">Container preset<select id="iw-std"><option value="">Custom</option>${BAGS.map((b,i)=>'<option value="'+i+'">'+ESC(b[0])+' · '+b[2].toLocaleString()+' lb capacity</option>').join('')}</select></label>
    </div>`:''}
    <label class="gr-f"><span>Notes</span><textarea id="iw-memo" rows="1">${ESC(r.memo||'')}</textarea></label>
    ${library?'<label class="gr-f">Folder<input id="iw-folder" maxlength="64" placeholder="Unfiled" list="iw-folders"></label><datalist id="iw-folders"></datalist><small id="iw-status" role="status"></small>':'<small>'+where+`${cont&&capOf(r)&&!hid?' · '+lbText(heldW(c,r._id)+bagCount(r),'0')+' / '+capOf(r)+' lb':''}${!hid&&window.itemNote&&itemNote(r)?' · '+ESC(itemNote(r)):''}</small>`}
  </div>`;
  const foot='<div class="win-f" style="gap:8px">'+(gm&&!library&&!r._new?'<button class="btn" id="iw-dup" style="border-color:#7a5a9a">Duplicate'+GM_TAG+'</button><button class="btn" id="iw-del" style="border-color:#7a5a9a;color:var(--foe)">Delete'+GM_TAG+'</button>':'')+
    '<button class="btn" id="iw-cancel" style="margin-left:auto">Cancel</button><button class="buy" id="iw-save">Save</button></div>';
  winShell(library?library.title:r._new?'New item':title,(r.no?'item no. '+r.no+' · ':'')+(mg&&!hid?'Magic container':cont?'Container':r.magic&&!hid?'Magic item':'Item'),body,foot,'',508);
  const v=id=>$(id),num=id=>{const x=parseFloat(v(id).value);return isFinite(x)&&x>=0?x:null;},back=()=>library?library.close():charWin('inv');
  if(library){
    v('iw-folder').value=library.folder;
    for(const name of library.folders)v('iw-folders').append(new Option(name,name));
    v('iw-save').textContent='Save template';
  }
  if(gm&&r._new&&!library){
    const catalog=gmCatalog().filter(x=>!x.mount);
    const pick=document.createElement('select');
    pick.id='iw-catalog';pick.setAttribute('aria-label','Start from catalogue');
    pick.add(new Option('Custom item',''));
    for(const it of catalog)pick.add(new Option(it.group+' · '+it.name,it.id));
    pick.value=r.ref||'';
    pick.onchange=()=>{
      const it=catalog.find(x=>x.id===pick.value);
      const next={_id:r._id,_new:true,name:'New item',qty:1,weight:0,notes:''};
      if(it)Object.assign(next,{name:it.name,ref:it.id,notes:it.category,qty:it.qty||1,
        weight:it.perWeight??Math.round((it.weight||0)*1000/(it.qty||1))/100});
      itemWin(next,null,H);
    };
    const label=document.createElement('label');label.className='gr-f';label.style.gridColumn='1/-1';
    label.append('Start from catalogue',pick);
    v('iw-name').closest('.iw-compact').prepend(label);
  }
  const saveRules=gm?window.ADNDItemRules.editor(v('iw-name').closest('.iw-compact'),r,v('iw-cont')):null;
  v('iw-cancel').onclick=back;
  if(gm&&countOnly){
    // Ordinary quivers are limited by ammunition count, not by pounds.
    v('iw-std').closest('label').previousElementSibling.hidden=true;
    for(const id of ['iw-cap','iw-fix','iw-std'])v(id).closest('label').style.display='none';
  }
  if(gm&&!catCont){
    const toggle=v('iw-cont');
    for(const id of ['iw-cap','iw-fix'])v(id).oninput=()=>{
      if(v(id).value!=='')toggle.checked=true;
    };
    toggle.onchange=()=>{
      if(!toggle.checked){v('iw-cap').value='';v('iw-fix').value='';v('iw-std').value='';}
    };
  }
  if(gm)v('iw-std').onchange=()=>{const b=BAGS[+v('iw-std').value];if(!b||v('iw-std').value==='')return;v('iw-cont').checked=true;v('iw-cap').value=b[2];v('iw-fix').value=b[1];v('iw-wt').value=b[1];v('iw-val').value=b[3];v('iw-magic').checked=true;if(r._new||!known)v('iw-name').value=b[0];};
  if(gm){
    const host=v('iw-name').closest('.iw-compact'),toggle=v('iw-cont'),kind=v('iw-type');
    const original=kind.value==='container'?'equipment':kind.value;
    function layout(){
      v('iw-unid').closest('label').hidden=v('iw-known').checked;
      v('iw-storage').hidden=!toggle.checked&&!r.containerEdited;
      v('iw-wt').previousElementSibling.textContent=toggle.checked?'Empty weight, lb':'Weight each, lb';
      if(toggle.checked)kind.value='container';
      v('iw-protection').closest('label').hidden=!toggle.checked;
    }
    kind.disabled=catCont||!!r.treasure;
    kind.addEventListener('change',()=>{
      toggle.checked=kind.value==='container';
      if(kind.value==='magic item')v('iw-magic').checked=true;
      layout();
    });
    toggle.addEventListener('change',()=>{if(!toggle.checked)kind.value=original;});
    host.addEventListener('change',layout);
    host.addEventListener('input',e=>{if(e.target!==kind)layout();});
    layout();
  }
  v('iw-save').onclick=()=>{
    if(library)return saveItem(c,r);
    return saveItem(JSON.parse(gearBefore),JSON.parse(JSON.stringify(r)));
  };
  function saveItem(c,r){
    const adding=r._new;
    // A transfer or sheet refresh can replace the row while the editor is open.
    if(!r._new){
      const current=rowById(c,r._id);
      if(!current)return toast('This item has moved. Reopen Gear.');
      r=current;
    }
    if(gm){
      if(!v('iw-qty').value||!v('iw-qty').checkValidity())return toast('Enter a positive whole quantity.');
      if(!v('iw-wt').checkValidity()||!v('iw-val').checkValidity())return toast('Check weight and value.');
      const on=v('iw-cont').checked;
      if(on&&!catCont&&!(num('iw-cap')>0))return toast('Enter a positive container capacity.');
      if(on&&v('iw-fix').value!==''&&num('iw-fix')==null)return toast('Fixed weight must be zero or more.');
      if(!on&&isCont(r)&&(kids(c,r._id).length||Object.values(r.coins||{}).some(Number)))return toast('Empty the container before removing its capacity.');
    }
    if(gm&&d?.capQty){
      const count=num('iw-ammo'),loaded=kids(c,r._id).reduce((n,k)=>n+(+k.qty||1),0);
      if(!Number.isSafeInteger(count)||count<1||count<loaded)return toast('Capacity must be a whole number of at least '+Math.max(1,loaded)+'.');

    }
    const nm=hid?(r.label||r.name):v('iw-name').value.trim();if(!nm){toast('It needs a name.');return;}
    if(gm){
      try{
        const next=saveRules(nm,Math.max(1,Math.floor(num('iw-qty')||1)));
        if(r.worn&&['armor','shield'].includes(r.notes)&&next.type!==r.notes)return toast('Unequip this item before changing its type.');
        const P=window.ADNDProtection,candidate={...r,name:nm,itemRules:next};
        if(P.worn(r)&&P.slot(r)!==P.slot(candidate))return toast('Unequip this item before changing its slot.');
        if(!P.isRow(candidate)&&P.isRow(r)){r.worn=false;if(/^equipped$/i.test((r.location||'').trim()))r.location='';}
        r.itemRules=next;
      }
      catch(e){return toast(e.message);}
      const type=r.itemRules.type;
      if(type==='weapon')r.notes=window.ADNDItemRules.baseWeapon(r)?.category||(r.notes==='ranged'?'ranged':'weapon');
      else if(type==='armor')r.notes='armor';
      else if(type==='shield')r.notes='shield';
      else if(['weapon','ranged','armor','shield'].includes(r.notes))r.notes='supply';
      if(window.ADNDProtection.effects(r)||r.itemRules.artifact||r.itemRules.enhancement||r.itemRules.combat?.abilities?.length||r.itemRules.combat?.bonus)v('iw-magic').checked=true;
    }
    if(hid){}else if(known||(!gm&&ADNDUses.kind({name:nm}))){if(nm===r.name)delete r.label;else r.label=nm;}else{r.name=nm;delete r.label;}
    const memo=v('iw-memo').value.trim();if(memo)r.memo=memo;else delete r.memo;
    if(gm){
      if(d?.capQty)r.capQty=num('iw-ammo');
      r.qty=Math.max(1,Math.floor(num('iw-qty')||1));const val=num('iw-val');if(val!=null&&v('iw-val').value!=='')r.value=val;else if(!r.treasure)delete r.value;
      const wt=num('iw-wt');if(wt!=null&&wt!==(parseFloat(r.weight)||0)/10)r.weight=Math.round(wt*10);
      if(v('iw-magic').checked)r.magic=true;else delete r.magic;if(v('iw-known').checked)delete r.unid;else r.unid=true;
      const un=v('iw-unid').value.trim();if(un)r.unidName=un;else delete r.unidName;
      const cap=num('iw-cap'),fix=num('iw-fix'),isC=v('iw-cont').checked;
      if(isC&&cap>0&&(!catCont||cap!==cDef(r).capLb||v('iw-fix').value!==''))r.cap=cap;else delete r.cap;
      if(isC&&+r.cap>0&&v('iw-fix').value!==''&&fix!=null)r.fixW=fix;else delete r.fixW;
      if(!catCont&&(cont||isC))r.containerEdited=true;
      if(!isC&&!catCont)kids(c,r._id).forEach(k=>{k.in=r.in||null;});
      if(library){
        const button=v('iw-save');
        button.disabled=true;
        library.save(r,v('iw-folder').value.trim()).then(back).catch(e=>{
          button.disabled=false;toast(e.message||'Could not save this template.');
        });
        return;
      }
      if(r._new){delete r._new;c.items.push(r);
      }
    }
    if(H){
      if((isWeaponRow(r)||isCont(r)||isProtRow(r)||['armor','shield'].includes(r.notes))&&+r.qty!==(+(rowById(H.kit,r._id)?.qty)||1))
        return toast('Keep weapons, wearables and containers separate.');
      if(gm&&!levelGM(H.m.ch))return toast('GM access changed. Reopen Gear.');
      commitKit(H,c);return;
    }
    if(!commitPCGear(c,gearBefore))return;
    if(adding)logl('GM: added '+ESC(r.name)+'.');
    hud();renderWield();back();
  };
  if(v('iw-dup'))v('iw-dup').onclick=()=>{if(H)return kitCopy(H,r);gearDuplicate(r);back();};
  if(v('iw-del'))v('iw-del').onclick=async()=>{
    if(await GCCDialog.confirm('Delete '+ESC(gName(r))+'?','Remove this item?',{okText:'Delete'})){
      if(H)return kitRemove(H,r);
      gearDelete([r]);back();
    }else itemWin(r,null,H);
  };
}
// ── coins in and out of a magic container: they weigh nothing in it, and take up its room at ten to the pound ──
function coinAccessible(r){
  if(!r||!capOf(r)||cDef(r).accepts)return false;
  const seen=new Set();
  for(let t=r;t;t=t.in&&rowById(CUR,t.in)){
    if(t._nocarry||seen.has(t))return false;
    seen.add(t);
    if(t.away){
      const h=holderById(t.away.hold);
      return !!(h&&!holderHere(h));
    }
  }
  return true;
}
function coinLimit(r){
  const plan=coinPlan(CUR),seen=new Set();
  let free=Infinity;
  for(let t=r;t&&!seen.has(t);t=t.in&&rowById(CUR,t.in)){
    seen.add(t);
    if(capOf(t))free=Math.min(free,capOf(t)*10-heldW(CUR,t._id)-bagCount(t)-(plan[t._id]?.tr||0));
    if(isMagicCont(t))break;
    if(t.away){
      const h=holderById(t.away.hold);
      free=Math.min(free,h?h.cap-holdW(h.id):0);
    }
  }
  return Math.max(0,bagCount(r)+Math.floor(free+1e-6));
}
function denomMenu(btn,k){
  if(CB)return toast('Finish the fight first.');
  const c=CUR,n=onPerson(c)[k],options=[{sub:n.toLocaleString()+' '+k.toUpperCase()+' on you'}];
  if(n)options.push({label:'Transfer…',go:()=>GearTransfer.pick(win,[],k)});
  async function transfer(r){
    const free=r?coinLimit(r)-bagCount(r):n,max=Math.min(n,free);
    const v=await GCCDialog.prompt(r?'Put coins in '+ESC(gName(r)):'Drop coins',{intro:'How many '+k.toUpperCase()+'? Maximum '+max+'.',placeholder:String(max),okText:r?'Store':'Drop'});
    if(v==null)return;
    const amount=Number(v);
    if(c!==CUR||CB||!Number.isSafeInteger(amount)||amount<1||amount>Math.min(max,onPerson(c)[k]))return toast('Choose a whole number from 1 to '+max+'.');
    if(!r)dropHere({coin:k,n:amount});
    else{
      if(!c.items.includes(r)||!coinAccessible(r)||amount+bagCount(r)>coinLimit(r))return toast('Check the container and its remaining room.');
      return GearTransfer.storeCoins(win,r._id,String(holdOf(c,r)||''),amount,k);
    }
    charWin('inv');
  }
  for(const r of c.items.filter(coinAccessible)){
    const h=holderById(holdOf(c,r)),free=Math.max(0,coinLimit(r)-bagCount(r));
    const label=ESC(gName(r)+(r.in?' · '+(rowById(c,r.in)?.name||'packed'):'')+(h?' · '+h.name:''));
    if(n)options.push({label:'Store in '+label+' · '+free+' free',off:free?'':'Full',go:()=>transfer(r)});
    if(r.coins?.[k])options.push({label:'Withdraw from '+label+' · '+r.coins[k],go:()=>coinMoveWin(r)});
  }
  if(n&&(!window.travelSheetMode||String(CUR._id)===ADNDWhere.pc))options.push({label:'Drop '+k.toUpperCase()+'…',danger:true,go:()=>transfer(null)});
  if(options.length===1)options.push({sub:'No accessible coins'});
  invMenu(btn,options);
}
function coinMoveWin(r){
  const c=CUR,here=onPerson(c),room=coinLimit(r);
  const NAME={pp:'Platinum',gp:'Gold',ep:'Electrum',sp:'Silver',cp:'Copper'},cur=k=>Math.max(0,Math.floor(+(r.coins&&r.coins[k])||0)),tot=k=>here[k]+cur(k);
  const body='<div style="font-size:14px;color:var(--tx2);margin-bottom:8px">Coins in the '+ESC(gName(r))+(isMagicCont(r)?' weigh nothing on you.':' count toward its load.')+' It has room for '+room.toLocaleString()+' coins ('+lbText(room,'0')+' lb) beside what else is in it.</div>'+
    '<div style="display:grid;grid-template-columns:1fr 90px 110px 90px;gap:6px 10px;align-items:center;font-size:15px"><span class="gr-sc">Coin</span><span class="gr-sc" style="text-align:right">On you</span><span class="gr-sc">In the bag</span><span></span>'+
    COIN_K.filter(k=>tot(k)).map(k=>'<span>'+NAME[k]+'</span><span style="text-align:right" data-cmhere="'+k+'">'+here[k].toLocaleString()+'</span><input class="gr-in" type="number" min="0" max="'+tot(k)+'" step="1" value="'+cur(k)+'" data-cm="'+k+'" aria-label="'+NAME[k]+' in the bag" style="width:100px"><span style="display:flex;gap:4px"><button type="button" class="btn" style="padding:3px 8px;font-size:13px" data-cmall="'+k+'">All</button><button type="button" class="btn" style="padding:3px 8px;font-size:13px" data-cmnone="'+k+'">None</button></span>').join('')+'</div>'+
    (COIN_K.some(k=>tot(k))?'':'<div class="empty" style="padding:8px 0">You have no coins.</div>')+
    '<div id="cm-msg" style="font-size:14px;margin-top:10px;min-height:20px"></div>';
  winShell('Move coins',gName(r),body,'<div class="win-f"><button class="btn" id="cm-allin">Put all in</button><button class="btn" id="cm-allout">Take all out</button><button class="buy" id="cm-ok" style="margin-left:auto">Done</button><button class="btn" id="cm-back">Cancel</button></div>',null,460);
  const inp=k=>win.querySelector('[data-cm="'+k+'"]'),val=k=>{const i=inp(k);return i?Math.max(0,Math.min(tot(k),Math.floor(+i.value||0))):0;},keys=COIN_K.filter(k=>tot(k));
  const show=()=>{const n=keys.reduce((s,k)=>s+val(k),0),over=n>room;keys.forEach(k=>{win.querySelector('[data-cmhere="'+k+'"]').textContent=(tot(k)-val(k)).toLocaleString();});
    const m=win.querySelector('#cm-msg');m.style.color=over?'var(--foe)':'var(--tx3)';m.textContent=over?'That is '+(n-room).toLocaleString()+' coins more than the '+gName(r)+' has room for.':n.toLocaleString()+' coins in the bag · '+keys.reduce((s,k)=>s+tot(k)-val(k),0).toLocaleString()+' on you ('+lbText(keys.reduce((s,k)=>s+tot(k)-val(k),0),'0')+' lb).';return !over;};
  keys.forEach(k=>{inp(k).oninput=show;});
  win.querySelectorAll('[data-cmall]').forEach(b=>b.onclick=()=>{inp(b.dataset.cmall).value=tot(b.dataset.cmall);show();});
  win.querySelectorAll('[data-cmnone]').forEach(b=>b.onclick=()=>{inp(b.dataset.cmnone).value=0;show();});
  win.querySelector('#cm-allin').onclick=()=>{let left=room;keys.forEach(k=>{const n=Math.min(tot(k),left);inp(k).value=n;left-=n;});show();};
  win.querySelector('#cm-allout').onclick=()=>{keys.forEach(k=>{inp(k).value=0;});show();};
  win.querySelector('#cm-back').onclick=()=>charWin('inv');
  win.querySelector('#cm-ok').onclick=()=>{if(!show()){toast('The '+gName(r)+' has not room for that many.');return;}
    const bag={},moved=keys.reduce((s,k)=>s+Math.abs(val(k)-cur(k)),0);keys.forEach(k=>{const v=val(k);if(v)bag[k]=v;c['wealth'+k.toUpperCase()]=tot(k)-v;});
    if(Object.keys(bag).length)r.coins=bag;else delete r.coins;
    if(moved){saveChar(c);logl('Moved coins: '+(bagCount(r)?bagCount(r).toLocaleString()+' now in the '+ESC(gName(r)):'none left in the '+ESC(gName(r)))+'.');hud();}
    charWin('inv');};
  show();
}
// ── leaving town with things you cannot carry: choices, not a refusal ──
function leaveGearWin(p){
  const c=CUR,H=handsInfo(c),L=looseRows(c),w=L.reduce((s,r)=>s+rowW(r),0),inn=inSettlement();
  const what=L.length?'You have '+L.length+(L.length===1?' thing':' things')+' with nowhere to carry '+(L.length===1?'it':'them')+', '+lbText(w,'0')+' lb in all: '+ESC(L.slice(0,6).map(r=>gShown(r).toLowerCase()+((+r.qty||1)>1?' ×'+r.qty:'')).join(', '))+(L.length>6?' and more':'')+'.':'';
  const coin=H.spill?'No pouch, sack or pack has room for '+H.spill.toLocaleString()+' of your coins and treasure.':'';
  const ch=(id,t,sub,go)=>'<button type="button" class="gr-ch'+(go?' go':'')+'" id="'+id+'"><b>'+t+'</b><span>'+sub+'</span></button>';
  const body='<div style="display:flex;flex-direction:column;gap:12px"><div style="font-size:16px;line-height:1.45">'+[what,coin].filter(Boolean).join(' ')+'</div>'+
    (L.length?ch('lg-pack','Pack it for me','Stows each thing in a container with room, a magic one first.',true):'')+
    (L.length&&inn?ch('lg-inn','Leave them at the inn','The innkeeper keeps them until you come back for them.'):'')+
    ch('lg-gear','Open my gear','Sort it out yourself in the Gear tab.')+ch('lg-stay','Stay in '+ESC((SCENES[SC]||{}).name||'town'),'Do not leave yet.')+'</div>';
  winShell('Before you take the road','',body,'','',560);
  const after=()=>{closeWin();hud();if(handsWhy(c))leaveGearWin(p);else leaveTown(p);};
  if($('lg-pack'))$('lg-pack').onclick=()=>{const n=stowAll(c);saveChar(c);if(!n)toast('Nothing more fits in what you carry.');else logl('Packed '+n+(n===1?' thing':' things')+' away.');if(!n&&handsWhy(c)){leaveGearWin(p);return;}after();};
  if($('lg-inn'))$('lg-inn').onclick=()=>{leaveAtInn(looseRows(c));after();};
  $('lg-gear').onclick=()=>charWin('inv');$('lg-stay').onclick=closeWin;
}
