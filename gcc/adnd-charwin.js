// adnd-charwin.js v0.1.1 — 2026-12-09 (the lit light shows how long it has left)
// The Character window of adnd-game.html, built from the GM-approved mockup "Character window with paper doll":
// a Sheet tab (abilities, each weapon's own to-hit, OSRIC saving throws, class and ancestry, details) and a Gear tab
// (the paper doll beside what is packed). Loaded after the game's script; replaces its charWin.

const CW_CLASS={
  fighter:['any armour, shield and weapon',[[2,'heroic assault'],[7,'three attacks every two rounds'],[8,'mighty blow'],[9,'a stronghold'],[13,'two attacks a round']]],
  paladin:['any armour, shield and weapon',[[1,'lay on hands, detect evil, cure disease'],[2,'heroic assault'],[3,'turns undead'],[4,'a holy steed'],[7,'three attacks every two rounds'],[9,'cleric spells']]],
  ranger:['any armour, shield and weapon',[[1,'tracking; +1 damage a level against evil humanoids and giants'],[2,'heroic assault'],[8,'druid spells; three attacks every two rounds'],[9,'magic-user spells']]],
  cleric:['any armour and shield; club, flail, hammer, mace, staff',[[1,'turns undead; cleric spells'],[7,'makes holy water, potions and scrolls'],[9,'a temple']]],
  druid:['leather and wooden shield; club, dagger, dart, hammer, scimitar, sling, spear, staff',[[1,'druid spells; +2 on saves against fire and lightning'],[3,'knows plants, animals and clean water; passes through undergrowth'],[7,'shapeshifts three times a day']]],
  'magic-user':['no armour; dagger, dart, staff',[[1,'magic-user spells from the spellbook'],[7,'makes potions and scrolls'],[11,'a tower']]],
  illusionist:['no armour; dagger, dart, staff',[[1,'illusionist spells from the spellbook'],[7,'makes potions and scrolls'],[10,'a stronghold']]],
  thief:['leather, padded or studded, no shield; club, dagger, dart, sling, one-handed swords',[[1,'thief skills; backstab at +4 for double damage'],[5,'backstab for triple damage'],[10,'reads scrolls; a guild']]],
  assassin:['leather or studded and shield; any weapon',[[1,'assassination, disguise, backstab'],[3,'thief skills'],[9,'brews poison']]],
  monk:['no armour; club, crossbow, dagger, hand axe, javelin, pole arm, spear, staff',[[1,'open-hand attacks, deflects missiles, thief skills'],[4,'controlled fall'],[7,'heals self once a day']]]
};
const CW_RACE={human:'no special abilities, no level limit',dwarf:'infravision 60 ft; stone-kenning; sturdy against magic and poison',elf:'infravision 60 ft; +1 with bows and swords; resists sleep and charm',gnome:'infravision 60 ft; stone-kenning; sturdy against magic and poison','half-elf':'infravision 60 ft; finds secret doors; resists sleep and charm',halfling:'infravision 60 ft; +3 with bow and sling; sturdy against magic and poison','half-orc':'infravision 60 ft'};
function cwOrd(n){return n+(n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th');}
function cwKv(k,v){return '<div class="cw-kv"><span>'+k+'</span><span>'+v+'</span></div>';}
function cwFoot(c){return '<div class="win-f"><span style="font-size:14px">Purse <b>'+ESC(ADNDEquipment.priceText(ADNDPurse.toGP(purse(c))))+'</b></span><button class="btn" style="margin-left:auto;min-height:44px;padding:8px 16px" data-close>Close</button></div>';}

function charWin(tab){
  if(tab)CW_TAB=tab;const c=CUR;if(!c)return;gearSetup(c);
  const xp=xpTotal(c),nx=xpNext(c),pct=nx?Math.min(100,Math.round(xp/nx*100)):0;
  let bonus=false;try{const k=clsList(c);bonus=k.length===1&&ADNDChargen.classXPBonus(k[0],{str:+c.str,int:+c.int,wis:+c.wis,dex:+c.dex,con:+c.con,cha:+c.cha},100)>0;}catch(e){}
  const xpBox=CW_TAB==='sheet'?'<div style="width:220px;flex-shrink:0"><div class="cw-bar" style="height:5px"><div style="width:'+pct+'%;background:var(--gold2)"></div></div><div style="font-size:12px;color:var(--tx3);text-align:right;margin-top:3px">XP '+xp.toLocaleString()+(nx?' of '+nx.toLocaleString():'')+(bonus?' · 10% bonus':'')+'</div></div>':'';
  const head='<div class="win-h" style="align-items:center;gap:12px"><div class="port" style="width:44px;height:44px;font-size:20px">'+portHtml(c)+'</div>'+
    '<div style="flex:1;min-width:0"><b style="font-size:19px">'+ESC(c.characterName||'Character')+'</b><i style="display:block">'+ESC([cap(c.race),String(c.characterClass||'').toLowerCase(),c.level].filter(Boolean).join(' ')+(c.alignment?' · '+c.alignment:''))+'</i></div>'+xpBox+
    '<button class="win-x" aria-label="Close" style="min-width:44px;min-height:44px">✕</button></div>';
  const tabs='<div class="win-tabs" style="padding:0 6px">'+[['sheet','Sheet'],['inv','Gear']].map(([k,l])=>'<button data-cwtab="'+k+'" style="min-height:44px;padding:11px 14px"'+(k===CW_TAB?' class="on"':'')+'>'+l+'</button>').join('')+'</div>';
  const keep=win.querySelector('.cw-pack'),top=keep?keep.scrollTop:0;
  win.style.width='860px';
  win.innerHTML=head+tabs+(CW_TAB==='sheet'?'<div class="win-b" style="padding:10px 16px">'+sheetBody(c)+'</div>':gearBody(c))+cwFoot(c);win.classList.add('on');
  win.querySelector('.win-x').onclick=closeWin;bindClose();
  win.querySelectorAll('[data-cwtab]').forEach(b=>b.onclick=()=>charWin(b.dataset.cwtab));
  if(CW_TAB==='inv'){bindInv();bindDoll();const p=win.querySelector('.cw-pack');if(p)p.scrollTop=top;}
}

// ── Sheet ──
function sheetAbil(c){
  const R=RULES,o={};
  try{const s=R.getStrengthCombatProfile(+c.str||10,+c.strPct||0),a=[];if(s.hitAdjustment)a.push(sgn0(s.hitAdjustment)+' to hit');if(s.damageAdjustment)a.push(sgn0(s.damageAdjustment)+' damage');o.STR=(a.join(' · ')||'no adjustment')+'<br>'+lbText(loadInfo().th.normal)+' lb free';}catch(e){o.STR='';}
  try{const i=R.getIntelligenceDisplayProfile(+c.int||10);o.INT=i.additionalLanguages?i.additionalLanguages+' more language'+(i.additionalLanguages>1?'s':''):'—';}catch(e){o.INT='';}
  try{const w=R.getWisdomDisplayProfile(+c.wis||10);o.WIS=w.magicalAttackAdjustment?sgn0(w.magicalAttackAdjustment)+' mental saves':'—';}catch(e){o.WIS='';}
  try{const d=R.getDexterityDisplayProfile(+c.dex||10),a=[];if(d.missileAdjustment)a.push(sgn0(d.missileAdjustment)+' missiles');if(d.defenseAdjustment)a.push('AC '+Math.abs(d.defenseAdjustment)+(d.defenseAdjustment<0?' better':' worse'));
    o.DEX=(a.join(' · ')||'—')+(d.reactionAdjustment?'<br>'+sgn0(d.reactionAdjustment)+' surprise':'');}catch(e){o.DEX='';}
  try{const k=R.getConstitutionDisplayProfile(+c.con||10),f=/fighter|paladin|ranger/i.test(c.characterClass||''),hp=f?k.fighterHitPointAdjustment:k.hitPointAdjustment;o.CON=(hp?sgn0(hp)+' hp a die':'no hp adjustment')+'<br>shock '+k.systemShockChance+'%';}catch(e){o.CON='';}
  try{const h=R.getCharismaDisplayProfile(+c.cha||10);o.CHA=h.maximumHenchmen+' henchmen'+(h.loyaltyAdjustment?'<br>loyalty '+sgn0(h.loyaltyAdjustment):'');}catch(e){o.CHA='';}
  return o;
}
function sheetBody(c){
  const ab=sheetAbil(c);
  const abil='<div class="cw-g6">'+[['STR',strText(c)],['INT',c.int],['WIS',c.wis],['DEX',c.dex],['CON',c.con],['CHA',c.cha]].map(([l,v])=>'<div class="cw-ab"><div class="cw-l">'+l+'</div><div class="cw-v">'+ESC(v||'—')+'</div><div class="cw-s">'+(ab[l]||'')+'</div></div>').join('')+'</div>';
  const hp=+(c.hpCurrent!==''&&c.hpCurrent!=null?c.hpCurrent:c.hpMax)||0,mx=+c.hpMax||0;
  const acS=c.acShieldless!==''&&c.acShieldless!=null?c.acShieldless:acNow(),acR=c.acRear!==''&&c.acRear!=null?c.acRear:acS;
  const L=loadInfo(),th=classThac0(),sp=strProf(),dxm=window.ADNDEquipment&&ADNDEquipment.dexMissileBonus?+ADNDEquipment.dexMissileBonus(+c.dex||10)||0:0;
  const hd=(window.ADNDClassData&&ADNDClassData.HD_INFO||{})[clsKey(c)],capd=armourCap();
  const mvSub=L.cat==='overloaded'?'too heavy to move':Math.round(L.w/10)+' lb · '+(L.capped?'armour holds you to '+capd+'″':{normal:'full move',heavy:'¾ move',loaded:'½ move',maximum:'¼ move'}[L.cat]||'');
  const combat='<div class="cw-g4">'+
    cwBox('HIT POINTS',hp+' <span style="font-size:13px;color:var(--tx3);font-weight:400">of '+mx+'</span>',hd?'d'+hd.hdType+' a level':'')+
    cwBox('ARMOUR CLASS',ESC(acNow()),ESC(acS)+' shieldless · '+ESC(acR)+' rear')+
    cwBox('TO HIT AC 0',th,'before weapon and ability')+
    cwBox('MOVE',L.move+'″',mvSub)+'</div>';
  const wi=wieldIdx(),wl=weaponList(),td='style="border-top:1px solid var(--brd3)"';
  const plus=(d,n)=>d.replace(/^1d/,'d')+(n?sgn0(n).replace('−','−'):'');
  const wrows=wl.map((w,i)=>{const W=curWeapon(i),D=weaponDef(w)||{},np=nonProf(c,w);
    const mod=(W.ranged?dxm:sp.hitAdjustment)+(W.magic||0)+np,dm=(W.ranged&&!W.hurledOnly?0:sp.damageAdjustment)+(W.magic||0);
    const rng=W.ranged?rangeInc(W.range)+' ft, '+(W.rof<1?'1 every 2 rounds':W.rof+' a round'):'melee'+(W.thrown&&W.thrown.inc?', or thrown '+W.thrown.inc+' ft':'');
    return '<tr><td style="padding:5px 0;border-top:1px solid var(--brd3)">'+(i===wi?'<span style="color:var(--gold)">●</span> ':'')+ESC(w.name)+(W.ranged&&W.ammo?' <span '+CW_SM+'>· '+ammoCount(W.ammo)+' '+(AMMO_WORD[W.ammo]||'shots')+'</span>':'')+(np?' <span style="color:#e59a7c;font-size:12px">not proficient '+sgn0(np)+'</span>':'')+'</td><td '+td+'><b>'+(th-mod)+'</b></td><td '+td+'>'+plus(W.dmg,dm)+' / '+plus(W.dmgL,dm)+'</td><td '+td+'>'+(D.speedFactor!=null&&!W.ranged?D.speedFactor:'—')+'</td><td '+td+'>'+(W.twoHand?2:1)+'</td><td style="border-top:1px solid var(--brd3);text-align:right;color:var(--tx3)">'+rng+'</td></tr>';}).join('');
  let profLine='';
  if(Array.isArray(c.proficiencies)&&c.proficiencies.length){let nxt='';try{const P=ADNDChargen.WEAPON_PROFICIENCY[clsList(c)[0]],lv=parseInt(c.level,10)||1,a=(P&&P.at||[]).find(x=>x>lv);if(a)nxt=' Next proficiency at '+cwOrd(a)+' level.';}catch(e){}
    profLine='<div style="font-size:12px;color:var(--tx3);padding-top:4px">Proficient with '+ESC(c.proficiencies.map(x=>String(x).toLowerCase()).join(', '))+'.'+nxt+'</div>';}
  const weapons='<div><div class="cat" style="padding-top:2px">WEAPONS</div><table class="cw-t" style="font-size:14px"><thead><tr><th>Weapon</th><th>To hit AC 0</th><th>Damage S-M / L</th><th>Speed</th><th>Hands</th><th style="text-align:right">Range</th></tr></thead><tbody>'+wrows+'</tbody></table>'+profLine+'</div>';
  const sv=[['saveRSW','Aimed magic items'],['saveBW','Breath weapons'],['savePPD','Death, paralysis, poison'],['savePP','Petrifaction, polymorph'],['saveSpell','Spells and the rest']];
  const saves='<div><div class="cat" style="padding-top:2px">SAVING THROWS</div><div class="cw-g5">'+sv.map(([f,l])=>'<div class="cw-ab" style="padding:4px"><div class="cw-v" style="font-size:16px">'+ESC(c[f]||'—')+'</div><div class="cw-s">'+l+'</div></div>').join('')+'</div></div>';
  const lv=parseInt(c.level,10)||1,cls=clsList(c);let ca='';
  cls.forEach(k=>{const I=CW_CLASS[k];if(!I)return;ca+=cwKv(cap(k),I[0]);const now=I[1].filter(x=>x[0]<=lv&&x[0]>1||x[0]===1).slice(-1)[0];
    if(now&&now[0]===1)ca+=cwKv('Now',now[1]);else if(now)ca+=cwKv('Since '+cwOrd(now[0])+' level',now[1]);
    I[1].filter(x=>x[0]>lv).slice(0,cls.length>1?1:2).forEach(x=>{ca+=cwKv('At '+cwOrd(x[0])+' level',x[1]);});});
  const rk=String(c.race||'human').toLowerCase();ca+=cwKv(cap(rk),CW_RACE[rk]||'');
  const hench=party().filter(m=>m.kind==='henchman').length;let hmax=0;try{hmax=RULES.getCharismaDisplayProfile(+c.cha||10).maximumHenchmen;}catch(e){}
  const pend=pendingValue(),sex=c.sex==='F'?'Female':c.sex==='M'?'Male':c.sex||'';
  const det=cwKv('Sex and age',ESC([sex,c.age].filter(Boolean).join(', ')||'—'))+cwKv('Languages',ESC(String(c.languages||'Common').replace(/\bAlignment\b/,c.alignment||'alignment').replace(/\s*\(\+(\d+) bonus\)/,'; $1 more to learn')))+
    cwKv('Henchmen',(hench||'none')+' of '+hmax)+cwKv('Treasure to bank',pend?pend.toLocaleString()+' gp':'none');
  const two='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px"><div><div class="cat" style="padding-top:2px">CLASS AND ANCESTRY</div>'+ca+'</div><div><div class="cat" style="padding-top:2px">DETAILS</div>'+det+'</div></div>';
  return '<div style="display:flex;flex-direction:column;gap:9px">'+abil+combat+weapons+saves+two+'</div>';
}

// ── Gear: where the coins sit. Pouches first, then sacks, then the pack; treasure the other way round. ──
function coinPlan(c){
  const tops=(c.items||[]).filter(t=>!t.in&&isCont(t)&&gDef(t).capLb),rank=t=>gDef(t).belt?0:/pack/i.test(t.name)?2:1;
  const free={},plan={};tops.forEach(t=>{free[t._id]=Math.max(0,gDef(t).capLb*10-heldW(c,t._id));plan[t._id]={coins:0,tr:0};});
  let tr=(c.items||[]).filter(r=>r.treasure&&!r.in).reduce((n,r)=>n+rowW(r),0);
  tops.slice().sort((a,b)=>rank(b)-rank(a)).forEach(t=>{const n=Math.min(tr,free[t._id]);plan[t._id].tr=n;free[t._id]-=n;tr-=n;});
  const p=purse(c);let coins=p.cp+p.sp+p.ep+p.gp+p.pp;
  tops.slice().sort((a,b)=>rank(a)-rank(b)||gDef(b).capLb-gDef(a).capLb).forEach(t=>{const n=Math.min(coins,Math.floor(free[t._id]+1e-6));plan[t._id].coins=n;free[t._id]-=n;coins-=n;});
  return plan;
}
function gearCont(c,r,plan,nested){
  const d=gDef(r),k=kids(c,r._id),open=!(c._fold||{})[r._id],pl=plan[r._id]||{coins:0,tr:0},extra=pl.coins+pl.tr;
  let fill='',pct=0;
  if(d.capLb){const h=(heldW(c,r._id)+extra)/10;pct=Math.min(100,Math.round(h/d.capLb*100));fill=lbText(h*10,'0')+' / '+d.capLb+' lb';}
  else if(d.capQty){const n=k.reduce((s,x)=>s+(+x.qty||1),0);pct=Math.min(100,Math.round(n/d.capQty*100));fill=n+' / '+d.capQty;}
  else fill=ESC(d.holds||'');
  const rows=k.map(x=>isCont(x)?gearCont(c,x,plan,true):invRow(c,x)).join('')+
    (pl.coins?'<div class="cw-row"><span>Coins</span><span class="q">'+pl.coins.toLocaleString()+'</span><span class="w">'+lbText(pl.coins)+'</span><span></span></div>':'')+
    (pl.tr?'<div class="cw-row"><span>Treasure</span><span class="q">—</span><span class="w">'+lbText(pl.tr)+'</span><span></span></div>':'');
  return '<div class="cw-cont'+(nested?' nested':'')+'" style="margin-top:0" data-drop="'+r._id+'"><div class="cw-ch" style="grid-template-columns:18px 1fr 60px 78px 36px 28px" data-gid="'+r._id+'"'+(CB?'':' draggable="true"')+'><button class="cw-fold" data-fold="'+r._id+'" aria-label="'+(open?'Fold':'Open')+' '+ESC(r.name)+'">'+(open?'▾':'▸')+'</button><b>'+ESC(r.name.replace(/ or purse$/,'').replace(/ \(\d+ \w+\)$/,''))+'</b>'+
    '<span class="cw-bar" style="height:5px"><span style="width:'+pct+'%;background:var(--gold2)"></span></span><span style="font-size:12px;color:var(--tx3)">'+fill+'</span><span class="w">'+lbText(rowW(r)+heldW(c,r._id)+extra)+'</span><button class="cw-dots" data-menu="'+r._id+'" aria-label="'+ESC(r.name)+' actions">⋯</button></div>'+
    (open?'<div class="cw-in" style="padding:0 6px 0 8px">'+(rows||'<div class="cw-empty">Empty.</div>')+'</div>':'')+'</div>';
}
function dollSlot(key,label,name,sub,cls){return '<button type="button" class="cw-slot'+(cls?' '+cls:'')+'" data-slot="'+key+'"><span class="cw-sl">'+label+'</span><b>'+name+'</b><span class="cw-ss">'+(sub||'&nbsp;')+'</span></button>';}
const CW_FIG='<svg aria-hidden="true" viewBox="0 0 120 250" style="width:100%;height:100%;display:block" fill="none" stroke="#6b5230" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="60" cy="24" r="15"/><path d="M38 52 Q60 42 82 52 L88 122 Q60 132 32 122 Z"/><path d="M38 54 L18 104 L24 132"/><path d="M82 54 L102 104 L96 132"/><path d="M40 124 L36 196 L32 240 L50 240 L58 150"/><path d="M80 124 L84 196 L88 240 L70 240 L62 150"/><path d="M30 86 L90 86" stroke-dasharray="3 5"/></svg>';
function dollInfo(c,plan){
  const G=gearGroups(c),w=curWeapon(),D=weaponDef(weaponList()[wieldIdx()])||{},oh=offHand(),lo=s=>String(s||'').toLowerCase(),d1=s=>String(s).replace(/^1d/,'d');
  const o={};
  o.main=[ESC(w.name),d1(w.dmg)+' / '+d1(w.dmgL)+(w.ranged?' · '+(w.rof<1?'1 every 2 rounds':w.rof+' a round'):D.speedFactor!=null?' · speed '+D.speedFactor:''),'on'];
  const sh=shieldRow(c),acF=c.ac!==''&&c.ac!=null?+c.ac:10,acS=c.acShieldless!==''&&c.acShieldless!=null?+c.acShieldless:acF;
  o.off=oh.k==='both'?[ESC(w.name),'takes both hands','']:oh.k==='light'?[ESC(oh.name)+', lit','light '+(lanternItem()?(bullseye()?'80 ft beam':'30 ft'):'40 ft')+(window.litRow&&litRow(c)?' · '+itemNote(litRow(c)).replace(/^lit · /,''):''),'']:
    oh.k==='shield'?[ESC(sh.name),'AC '+Math.abs(+c.acShieldAdj||1)+' better'+(sh.weight?' · '+lbText(rowW(sh))+' lb':''),'']:['Nothing','hand free','empty'];
  const pouches=G.belt.filter(r=>isCont(r)&&gDef(r).belt),quiv=(c.items||[]).filter(r=>!r.in&&isCont(r)&&gDef(r).accepts&&gDef(r).capQty),bn=[];
  if(pouches.length)bn.push(pouches.length===1?lo(pouches[0].name).replace(/ or purse$/,''):pouches.length+' pouches');if(quiv.length)bn.push(quiv.length===1?'quiver':quiv.length+' quivers');
  const ammo=(c.items||[]).filter(r=>isAmmoRow(r)&&!isCont(r)).reduce((n,r)=>n+(+r.qty||1),0),bc=pouches.reduce((n,r)=>n+((plan[r._id]||{}).coins||0),0),bs=[];
  if(ammo)bs.push(ammo+' '+(/arrow/i.test(((c.items||[]).find(r=>isAmmoRow(r)&&!isCont(r))||{}).name||'')?'arrows':'shots'));if(bc)bs.push(bc.toLocaleString()+' coins');
  o.belt=bn.length?[cap(bn.join(', ')),bs.join(' · '),'']:['Nothing',bs.join(' · ')||'no pouch or quiver','empty'];
  const wl=weaponList(),sl=wl.map((x,i)=>i).filter(i=>i!==wieldIdx()),slw=sl.reduce((n,i)=>{const r=(c.items||[]).find(x=>x.name===wl[i].name&&isWeaponRow(x));return n+(r?parseFloat(r.weight)||0:0);},0);
  o.slung=sl.length?[cap(sl.map(i=>lo(wl[i].name)).join(', ')),slw?lbText(slw)+' lb':'',''] :['Nothing','no other weapon','empty'];
  o.head=c.armorWorn?['Helmet','comes with the armour','']:['Bare-headed','no helmet','empty'];
  const pack=G.conts.find(r=>/pack/i.test(r.name))||G.conts.find(r=>gDef(r).capLb),onBack=sh&&oh.k!=='shield';
  if(pack){const pd=gDef(pack),pl=plan[pack._id]||{coins:0,tr:0};o.back=[ESC(pack.name),lbText(heldW(c,pack._id)+pl.coins+pl.tr,'0')+' of '+pd.capLb+' lb'+(onBack?' · shield':''),''];}
  else o.back=onBack?[ESC(sh.name),'slung, no armour class','']:['Nothing','no pack','empty'];
  const cl=G.worn.filter(r=>r.notes!=='armor'&&r.notes!=='shield');
  o.clothes=cl.length?[ESC(cl[0].name),cl.slice(1).map(r=>lo(r.name)).join(', '),'']:['Plain clothes','what you stand in',''];
  const ar=(c.items||[]).find(r=>r.notes==='armor'&&r.name===c.armorWorn),ad=ar?gDef(ar):null;
  o.body=c.armorWorn?[ESC(c.armorWorn),[ad?'AC '+ad.ac:'',ar?lbText(rowW(ar))+' lb':'',ad&&ad.moveCap?'move no faster than '+ad.moveCap/10+'″':''].filter(Boolean).join(' · '),'']:['No armour','AC 10','empty'];
  o.ac=[acNow(),sh?(oh.k==='shield'?acS+' without the shield':acF+' with the shield up'):'',c.acRear!==''&&c.acRear!=null?c.acRear:acS];
  return o;
}
function gearBody(c){
  const L=loadInfo(),G=gearGroups(c),plan=coinPlan(c),H=handsInfo(c),free=L.th?L.th.normal/10:35,tot=free+120,pos=Math.min(100,Math.max(0,L.w/10/tot*100)),capd=armourCap();
  const word={normal:'Unencumbered',heavy:'Heavy, ¾ move',loaded:'Loaded, ½ move',maximum:'At your limit, ¼ move',overloaded:'Overloaded — you cannot move'}[L.cat],red='style="color:#e59a7c"';
  const load='<div style="padding:10px 16px 6px"><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px"><span><b>'+Math.round(L.w/10)+' lb</b> carried'+(porterCap()?' after porters':'')+' · <span style="color:var(--gold)">'+word+(L.cat!=='overloaded'?': '+L.move+'″':'')+'</span></span>'+(capd!=null?'<span '+CW_SM+'>armour allows up to '+capd+'″</span>':'')+'</div>'+
    '<div style="position:relative;display:grid;grid-template-columns:'+free+'fr 40fr 40fr 40fr;gap:2px;height:10px"><div style="background:#4f6b3f"></div><div style="background:#8a6a2a"></div><div style="background:#8a4a2a"></div><div style="background:#6e2f24"></div><div style="position:absolute;left:'+pos+'%;top:-3px;width:2px;height:16px;background:#f4ead2"></div></div>'+
    '<div style="display:grid;grid-template-columns:'+free+'fr 40fr 40fr 40fr;gap:2px;font-size:11px;color:var(--tx3);margin-top:3px"><span>full · to '+free+' lb</span><span>¾ · '+(free+40)+'</span><span>½ · '+(free+80)+'</span><span>¼ · '+(free+120)+'</span></div></div>';
  const o=dollInfo(c,plan),S=(k,l)=>dollSlot(k,l,o[k][0],o[k][1],o[k][2]);
  const doll='<div style="width:372px;flex-shrink:0;display:flex;flex-direction:column;gap:8px"><div style="display:grid;grid-template-columns:118px 1fr 118px;gap:8px;align-items:start">'+
    '<div style="display:flex;flex-direction:column;gap:8px">'+S('main','MAIN HAND')+S('belt','BELT')+S('slung','SLUNG')+'</div>'+
    '<div style="display:flex;flex-direction:column;gap:8px">'+S('head','HEAD')+'<div style="height:196px;padding:0 6px">'+CW_FIG+'</div></div>'+
    '<div style="display:flex;flex-direction:column;gap:8px">'+S('off','OFF HAND')+S('back','BACK')+S('clothes','CLOTHES')+'</div></div>'+S('body','BODY')+
    '<div class="cw-box" style="padding:7px 10px;display:flex;justify-content:space-between;align-items:center;gap:8px"><span><span class="cw-sl">ARMOUR CLASS</span> <b style="font-size:17px">'+o.ac[0]+'</b></span><span '+CW_SM+'>'+[o.ac[1],o.ac[2]+' from behind'].filter(Boolean).join(' · ')+'</span></div>'+
    '<span style="font-size:12px;color:var(--tx3)">Tap a place to change what is there. Each hand holds one thing; a two-handed weapon takes both.</span></div>';
  const rank=r=>/pack/i.test(r.name)?0:gDef(r).accepts?1:gDef(r).belt?2:3;
  const conts=(c.items||[]).filter(r=>!r.in&&isCont(r)).sort((a,b)=>rank(a)-rank(b)||(gDef(b).capLb||0)-(gDef(a).capLb||0));
  const p=purse(c),coins=p.cp+p.sp+p.ep+p.gp+p.pp,names=[['pp','platinum'],['gp','gold'],['ep','electrum'],['sp','silver'],['cp','copper']].filter(([k])=>p[k]).map(([k,l])=>p[k].toLocaleString()+' '+l);
  let pk='<div class="cw-row cw-hd" style="grid-template-columns:1fr 44px 52px 28px"><span>Packed and carried</span><span class="q">Qty</span><span class="w">Lb</span><span></span></div>';
  if(G.loose.length)pk+='<div><div class="cw-sec" style="padding-top:0"><span '+red+'>NOWHERE TO CARRY</span><span>'+lbText(G.loose.reduce((s,r)=>s+rowW(r),0))+' lb</span></div><div class="cw-loose" style="margin-top:0" data-drop="loose">'+G.loose.map(r=>invRow(c,r)).join('')+'</div><div style="font-size:12px;color:#e59a7c;padding-top:3px">These need a pouch, sack or pack. Pack or drop them before you leave town.</div></div>';
  pk+=conts.map(r=>gearCont(c,r,plan)).join('')||'<div class="cw-empty">You carry no pouch, sack or pack.</div>';
  pk+='<div><div style="display:flex;justify-content:space-between;align-items:center;padding-top:2px"><span class="cw-sl" style="color:#d08a62;font-size:12px">COIN AND TREASURE</span><span '+CW_SM+'>'+(coins?coins.toLocaleString()+' coins · '+lbText(coins)+' lb · ':'')+(H.spill?'<span '+red+'>no room for '+H.spill.toLocaleString()+'</span>':'room for '+Math.max(0,H.room-H.coins).toLocaleString()+' more')+(coins&&!CB?' <button class="cw-dots" data-coins aria-label="Coin actions" style="vertical-align:middle">⋯</button>':'')+'</span></div>'+
    '<div style="font-size:12px;color:var(--tx3)">'+(names.length?cap(names.join(', '))+'. ':'')+(H.spill?'<span '+red+'>Coins and treasure need a pouch, sack or pack: buy one, make room, or leave some behind.</span>':'Coins fill your pouches first, then sacks, then the pack.')+'</div>'+G.coin.map(r=>invRow(c,r)).join('')+'</div>';
  const cb=party().filter(m=>m.carried);if(cb.length)pk+='<div><div class="cw-sec"><span>CARRYING</span><span>'+lbText(carriedW())+' lb</span></div>'+cb.map(m=>'<div class="cw-row"><span>'+ESC(m.name)+' <span '+CW_SM+'>unconscious, '+aHp(m)+' hp</span></span><span class="q">1</span><span class="w">'+Math.round(bodyLb(m)+gearLb(m))+'</span><button class="cw-dots" data-setdown="'+ESC(m.id)+'" aria-label="Set '+ESC(m.name)+' down">⋯</button></div>').join('')+'</div>';
  if(G.mount.length)pk+='<div><div class="cw-sec"><span>MOUNTS AND WAGONS</span><span>not carried</span></div>'+G.mount.map(r=>invRow(c,r)).join('')+'</div>';
  const pend=pendingValue();if(pend)pk+='<div class="note" style="margin:0">Treasure worth '+pend.toLocaleString()+' gp counts as experience once you bring it to Hommlet.</div>';
  return load+'<div class="cw-pack" style="flex:1;min-height:0;display:flex;align-items:flex-start;gap:16px;padding:6px 16px 10px;overflow:auto">'+doll+'<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:7px">'+pk+'</div></div>';
}
function bindDoll(){
  const c=CUR,two=(a,b)=>a+'<span style="display:block;font-size:12px;color:var(--tx3)">'+b+'</span>',busy={label:'Not in the middle of a fight',off:'Change it after the fight.',go:()=>{}};
  const acF=c.ac!==''&&c.ac!=null?+c.ac:10,acS=c.acShieldless!==''&&c.acShieldless!=null?+c.acShieldless:acF,sh=shieldRow(c),wl=weaponList(),wi=wieldIdx();
  const wield=its=>{wl.forEach((w,i)=>{const W=curWeapon(i);its.push({label:two((i===wi?'<b style="color:var(--gold)">● '+ESC(w.name)+'</b>':ESC(w.name)),ESC(weaponLine(W))),go:()=>{if(i!==wi)setWield(i);charWin('inv');}});});
    if(wl.length<2)its.push({sub:'You carry no other weapon.'});};
  win.querySelectorAll('[data-slot]').forEach(b=>b.onclick=e=>{e.stopPropagation();const k=b.dataset.slot,its=[{sub:b.querySelector('.cw-sl').textContent}];
    if(k==='main'||k==='slung')wield(its);
    else if(k==='off'){const oh=offHand(),w=curWeapon(),lit=n=>torchLit&&((n==='lantern')===!!lanternItem());
      if(oh.k==='both')its.push({sub:'The '+ESC(w.name.toLowerCase())+' needs both hands. Ready a one-handed weapon to free this hand.'});
      else if(CB)its.push(busy);
      else{
        if(sh)its.push({label:two(oh.k==='shield'?'<b style="color:var(--gold)">● '+ESC(sh.name)+'</b>':ESC(sh.name),'strapped on · AC '+acF),go:()=>{if(torchLit)toggleTorch();c.shieldSlung=false;saveChar(c);hud();renderWield();charWin('inv');}});
        const light=(kind,label,ft)=>its.push({label:two(lit(kind)?'<b style="color:var(--gold)">● '+label+'</b>':label,(sh?'shield goes on your back · AC '+acS+' · ':'')+'light '+ft),go:()=>{if(lit(kind)){charWin('inv');return;}if(torchLit)toggleTorch();c.useTorch=kind==='torch';saveChar(c);toggleTorch();charWin('inv');}});
        if((c.items||[]).some(i=>/torch/i.test(i.name||'')&&+(i.qty||1)>0))light('torch','Torch, lit','40 ft');
        const ln=(c.items||[]).find(i=>/lantern/i.test(i.name||'')&&+(i.qty||1)>0);if(ln)light('lantern',ESC(ln.name)+', lit',/bullseye/i.test(ln.name)?'80 ft beam':'30 ft');
        wl.forEach((x,i)=>{if(i===wi||x.name==='Fists')return;const small=/^(dagger|hand axe|axe, hand)$/i.test(x.name);its.push({label:two(ESC(x.name),small?'fighting with two weapons is not in the game yet':'no: the off hand takes only a dagger or hand axe'),off:'—',go:()=>{}});});
        its.push({label:two(oh.k==='none'?'<b style="color:var(--gold)">● Nothing</b>':'Nothing','hand free'+(sh?' · shield on your back · AC '+acS:'')),go:()=>{if(torchLit)toggleTorch();c.shieldSlung=!!sh;saveChar(c);hud();renderWield();charWin('inv');}});
      }}
    else if(k==='body')its.push({sub:c.armorWorn?'Armour is put on and taken off at the smith’s or in camp, not here.':'You wear no armour. The smith sells it.'});
    else if(k==='head')its.push({sub:c.armorWorn?'A helmet comes with any suit of armour.':'No helmet: one blow in six is aimed at your head, at AC 10.'});
    else if(k==='belt')its.push({sub:'Pouches and quivers hang here. Their contents are listed on the right.'});
    else if(k==='back')its.push({sub:'Your pack, and your shield when it is not on your arm. Contents are listed on the right.'});
    else its.push({sub:'What you are dressed in.'});
    invMenu(b,its);});
  const cbn=win.querySelector('[data-coins]');if(cbn)cbn.onclick=e=>{e.stopPropagation();const p=purse(CUR);
    invMenu(cbn,[{sub:'Leave coins here'}].concat([['pp','Platinum'],['gp','Gold'],['ep','Electrum'],['sp','Silver'],['cp','Copper']].filter(([k])=>p[k]).map(([k,l])=>({label:l+'… <span '+CW_SM+'>'+p[k].toLocaleString()+'</span>',danger:false,go:async()=>{const v=await GCCDialog.prompt('Drop coins',{intro:'How many '+k+' do you leave here? You have '+p[k].toLocaleString()+'.',placeholder:String(p[k]),okText:'Drop'});const n=Math.floor(+v||0);if(n>0)dropHere({coin:k,n});charWin('inv');}}))));};
}
