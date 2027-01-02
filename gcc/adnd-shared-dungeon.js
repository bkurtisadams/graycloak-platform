// D2: Party expeditions are separate from per-PC solo checkpoints.
// Only the current party leader reduces orders. Each commit consumes one
// revision and its order together, including the monster turn and rewards.
(function(root){
'use strict';
const lightsAPI=root.GHSharedLighting;
const sites=['moathouse','abbey'];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const dice=n=>1+Math.floor(Math.random()*n);
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,Math.floor(Number(v)||0)));
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const check=(ok,reason)=>{if(!ok)throw Error(reason)};
const pos=p=>({x:p.x,y:p.y});
const level=(map,s)=>map.levels.find(l=>l.id===s.floor);
const member=(s,id)=>s.heroes.find(h=>h.id===id);
const living=s=>s.heroes.filter(h=>h.active&&h.hp>0);
const foes=s=>s.monsters.filter(f=>f.floor===s.floor&&f.hp>0&&!f.departed);
const group=s=>foes(s).filter(f=>f.group===s.battle?.group);
const note=(s,msg)=>{s.log.push(msg);s.log=s.log.slice(-32)};
const doorKey=(s,d)=>s.floor+'/'+d.id;
const closed=(s,d)=>s.doors[doorKey(s,d)]??!!d.closed;
const middle=d=>({x:(d.x1+d.x2)/2,y:(d.y1+d.y2)/2});
const stairs=(map,s)=>map.stairs.filter(t=>!t.secret&&t.levels.includes(s.floor)).map(t=>({...t,x:t.x+t.w/2,y:t.y+t.h/2}));
function barriers(map,s){
 const l=level(map,s);
 return [...l.walls,...l.doors.filter(d=>closed(s,d)||d.kind==='window').map(d=>[d.x1,d.y1,d.x2,d.y2])];
}
function clear(lines,a,b){
 const u=b.x-a.x,v=b.y-a.y;
 for(const [x,y,X,Y] of lines){
  const m=X-x,n=Y-y,det=u*n-v*m;
  if(!det)continue;
  const t=((x-a.x)*n-(y-a.y)*m)/det,r=((x-a.x)*v-(y-a.y)*u)/det;
  if(t>1e-6&&t<.999999&&r>=0&&r<=1)return false;
 }
 return true;
}
// D12.4. Campaign adjudication for the gap between sighting and initiative.
// One check per approaching actor and monster group. Only movement and orders
// mutate awareness. A view, reload or stance change never gives a fresh roll.
const awareness=(()=>{
 const groupOf=m=>m.gid??m.group;
 const state=m=>m?.sense?.state||'Unaware';
 const tried=(m,id)=>m?.sense?.checks?.find(x=>x.id===id);
 function profile(c){
  const classes=clsList(c),levels=trainedLevels(c);
  const rank=Math.max(0,...classes.map((k,i)=>k==='thief'?+levels[i]:k==='assassin'?+levels[i]-2:0));
  const dex=+c.dex||10,race=String(c.race||'human').toLowerCase().replace(/\s+/g,'-');
  const totals=rank&&typeof RULES!=='undefined'&&RULES?.getThiefSkillProfile?.({level:rank,race,dexterity:dex})?.totals;
  const ranger=classes.includes('ranger'),metal=/chain|plate|scale|splint|banded|ring mail/i.test(c.armorWorn||'');
  const base=clamp(45+2*(dex-10)+(ranger?15:0),10,85);
  return {quiet:Math.max(base,Number(totals?.['move-quietly'])||0),hide:Number(totals?.hide)||0,metal,ranger};
 }
 function odds(p,escort,lit,shadows=false){
  const factors=[];
  if(p?.metal)factors.push('metal armor −15');
  if(escort)factors.push('companion −10');
  if(lit)factors.push('carried light −30');
  const hiding=shadows&&!lit&&p?.hide>0;
  const chance=clamp((p?.quiet??45)-(p?.metal?15:0)-(escort?10:0)-(lit?30:0),5,95);
  const text='Move quietly '+chance+'%'+(hiding?' · Hide '+clamp(p.hide,1,95)+'%':'')+(factors.length?' · '+factors.join(' · '):'');
  return {chance,text,hiding};
 }
 function set(list,m,state,checks=m.sense?.checks||[]){
  for(const t of list)if(groupOf(t)===groupOf(m))t.sense={state,checks};
 }
 function label(m,h){
  if(state(m)==='Suspicious')return 'Suspicious · closing in risks combat';
  if(state(m)!=='Unaware'||!h.sneak)return state(m);
  if(h.lit)return 'Unaware · light exposes you at close range';
  return tried(m,h.id)?.ok?'Unaware · approach concealed':'Unaware · move closer to test';
 }
 function detect(list,m,h,range,feet,shadow,noise,roll){
  const old=state(m),prior=tried(m,h.id);
  if(!Number.isFinite(range)||range<0||feet>range+15&&feet>noise)return null;
  const heard=noise>0&&feet<=noise;
  const close=feet<=range;
  const alert=why=>{set(list,m,'Alerted');
   return {fight:true,text:'Alerted · '+why}};
  if(old==='Alerted')return close||heard?alert('recognized the party'):null;
  if(heard)return alert('heard the disturbance');
  if(close&&(feet<=5.01||!h.sneak||h.lit||old==='Suspicious'))
   return alert(feet<=5.01?'too close':h.lit?'saw the light':old==='Suspicious'?'spotted movement':'detected the party');
  if(!h.sneak||prior||old==='Suspicious')return null;
  const o=odds(h.stealth,h.escort,h.lit,shadow),die=roll(100);
  let ok=die<=o.chance,text='Move quietly '+die+' / '+o.chance;
  if(!ok&&o.hiding){
   const hide=roll(100),limit=clamp(h.stealth.hide,1,95);
   text+=' · Hide '+hide+' / '+limit;ok=hide<=limit;
  }
  const next=ok?'Unaware':close?'Alerted':'Suspicious';
  set(list,m,next,[...(m.sense?.checks||[]),{id:h.id,ok}]);
  return {fight:next==='Alerted',stop:next==='Suspicious',text:text+' · '+next+(next==='Suspicious'?' — stopped before closing further':'')};
 }
 return {profile,odds,detect,set,state,label,concealed:(m,h)=>!!(h.sneak&&!h.lit&&state(m)==='Unaware'&&tried(m,h.id)?.ok)};
})();
root.DelveAwareness=awareness;
function paths(map,s,unit,limit){
 const lines=barriers(map,s),occupied=[...foes(s),...s.heroes.filter(h=>h.active),...company(s).filter(a=>s.battle||a.order==='hold'||!a.hp||unit.id!==a.owner)].filter(x=>x!==unit);
 const q=[{...pos(unit),steps:0}],seen=new Set([unit.x+','+unit.y]);
 for(let i=0;i<q.length;i++){
  const p=q[i];if(p.steps>=limit)continue;
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
   const x=p.x+dx,y=p.y+dy,key=x+','+y,b={x,y,steps:p.steps+1,prev:p};
   if(x<0||y<0||x>=map.cols||y>=map.rows||seen.has(key)||occupied.some(o=>distance(o,b)<.7))continue;
   if(!clear(lines,p,b))continue;
   seen.add(key);q.push(b);
  }
 }
 return q;
}
// Shared combat uses a snapshot of the readied weapon. Inventory receipts
// remain private to the owner. Never accept a to-hit or damage roll in an order.
// EF13. The owner projects only the supported modifiers and campaign deadlines.
// The leader never reads private effect books or treats party-card text as rules.
function projection(actor){
 const sheet=fxHolder(actor),stats=actor.ch||actor.abil||sheet,at=nowAbs();
 const fighter=actor===ME0?FTR.test(pcClass()):actor.kind==='soldier'||!!actor.classes?.some(k=>FTR.test(k));
 const base=RULES.getStrengthCombatProfile(+stats.str||10,+stats.strPct||0);
 const timed={},ends=new Set();
 for(const e of sheet.fx||[]){
  if(!GHCharacterSpells.enabled(e,at))continue;
  const until=e.spellFx?e.spellFx.expiresAt:e.until*10;
  if(!Number.isSafeInteger(until)||until<=at*10)continue;
  if(['bless','shield','pfe'].includes(e.k))timed[e.k]=Math.max(timed[e.k]||0,until);
  if(e.k==='str'||e.k==='shadowDrain'){
   ends.add(until);
   for(const end of e.expiries||[])if(end>at&&end*10<until)ends.add(end*10);
  }
 }
 let t=at;
 for(const end of [...ends].sort((a,b)=>a-b)){
  const v=strEff(actor,stats.str,stats.strPct,fighter,t);
  const sp=RULES.getStrengthCombatProfile(...v),hit=sp.hitAdjustment||0,raw=base.hitAdjustment||0;
  (timed.str??=[]).push([end,hit-raw,(sp.damageAdjustment||0)-(base.damageAdjustment||0),Math.max(0,hit)-Math.max(0,raw)]);
  t=end/10;
 }
 return {base,timed};
}
function readTimed(row){
 const out={};
 for(const k of ['bless','shield','pfe']){
  const end=row?.[k];
  if(Number.isSafeInteger(end)&&end>0)out[k]=end;
 }
 if(row?.str){
  check(Array.isArray(row.str),'Invalid Strength intervals.');
  let last=0;
  out.str=row.str.map(v=>{
   check(Array.isArray(v)&&v.length===4&&v.every(Number.isSafeInteger)&&v[0]>last&&v.slice(1).every(n=>Math.abs(n)<=30),'Invalid Strength interval.');
   last=v[0];return v;
  });
 }
 return out;
}
// Only committed combat rounds advance the expedition snapshot. Reading a
// preview, changing leaders or reconnecting never restarts a duration.
function combatTime(s){
 const b=s.battle;
 return ((s.modifierBase||0)+(s.rounds||0)-(b?.round>0?1:0))*10+(b?.round?b.seg||0:0);
}
function strengthAt(s,h,ranged=false){
 if(ranged&&!h.kit?.shot?.hurled)return [0,0,0,0];
 return h.timed?.str?.find(v=>v[0]>combatTime(s))||[0,0,0,0];
}
function combatKit(w,base){
 const D=pcWeaponDef(),r=w.ranged||w.hurledOnly,shot=r||w.thrown;
 const p=shot?attackProfile(ME0,w,null,null,true,!w.ranged,base):null;
 return {fighter:FTR.test(pcClass())?fLvl(FTR):0,rate:r?1:macRate(),parry:armed(w)?Math.max(0,base.hitAdjustment||0)+SPEC_HIT[w.spec||0]:0,set:hasReach(ME0),length:D?.length||0,
  heavy:/maximum|overloaded/i.test(loadInfo().cat),turn:turnLevelOf(CUR),cha:ADNDChargen.getChaReactionAdj(CUR.cha)||0,
  missile:dexProf().missileAdjustment||0,rangeOnly:!!r,
  shot:shot?{hurled:!w.ranged,name:w.name,hit:p.hit,bonus:p.damage,dmg:w.dmg,large:w.dmgL,
   inc:w.ranged?rangeInc(w.range):w.thrown?.inc||10,rof:w.ranged?w.rof:w.thrown?.rof||1,
   ammo:w.ammo||'',count:w.ammo?ammoCount(w.ammo):throwCount(CUR,w.name),returns:!!w.throwPowers?.returning}:null};
}
function readKit(k,bounded){
 if(!k)return null;
 const r=k.shot;
 return {fighter:clamp(k.fighter,0,30),rate:Math.max(1,clamp(k.rate*2,2,5)/2),
  parry:clamp(k.parry,0,15),set:!!k.set,length:clamp(k.length,0,30),heavy:!!k.heavy,
  turn:clamp(k.turn,0,30),cha:clamp(k.cha,-50,50),missile:clamp(k.missile,-5,5),rangeOnly:!!k.rangeOnly,
  shot:r?{hurled:r.hurled===true,name:String(r.name).slice(0,64),hit:clamp(r.hit,-15,25),bonus:clamp(r.bonus,-15,30),
   inc:clamp(r.inc,1,500),rof:clamp(r.rof*2,1,10)/2,count:clamp(r.count,0,9999),returns:!!r.returns,
   ammo:['arrow','heavy_bolt','light_bolt','sling_bullet'].includes(r.ammo)?r.ammo:'',dmg:bounded(r.dmg),large:bounded(r.large||r.dmg)}:null};
}
const actions={melee:'Melee',charge:'Charge',close:'Close',move:'Move',flee:'Flee',parry:'Parry',set:'Set against charge',
 heroic:'Heroic assault',shoot:'Missile attack',wait:'Hold until segment 10',talk:'Negotiate',turn:'Turn undead',none:'Take no action'};
const planOf=(s,u)=>s.battle?.plans?.find(p=>p.id===u.id);
const readyFoes=s=>group(s).filter(f=>!helplessFoe(s,f));
const reaches=(lines,a,b)=>distance(a,b)<=2.05&&clear(lines,a,b);
const engaged=(s,lines,h)=>readyFoes(s).filter(f=>reaches(lines,h,f));
const fullMove=h=>Math.max(1,Math.floor(h.move*2));
const rateNow=(rate,round)=>Math.ceil(rate*round)-Math.ceil(rate*(round-1));
const weaponOf=f=>{const id=ADNDMonsters.get(f.type).attacks[0]?.weapon;return id?eqWeapon(id):null};
const martial=(s,h)=>h.kit&&!h.kit.rangeOnly&&!unarmed(s,h);
const unarmed=(s,h)=>h.kit?.shot&&!h.kit.shot.ammo&&!h.kit.shot.count;
function approach(s,map,h,t,limit){
 const lines=barriers(map,s);
 return paths(map,s,h,limit).find(p=>reaches(lines,p,t));
}
// Use party sight for discovery and the shooter's sight for orders.
function visibleTo(s,map,lines,p,f,lights){
 const dark=level(map,s).dark;
 if(!p.hp||!clear(lines,p,f))return false;
 if(distance(p,f)<=(dark?6:12))return true;
 if(!dark)return false;
 lights??=allLights(s,map);
 return lights.some(l=>illuminates(l,f,lines));
}
function openingReason(s,map,lines,h,f){
 if(!f||!visibleTo(s,map,lines,h,f))return 'No clear view from your character';
 if(!h.kit?.shot)return 'Ready a missile weapon under Equipment and aid';
 if(foes(s).some(t=>t.group===f.group&&reaches(lines,h,t)))return 'Already in melee';
 return missileReason(s,lines,h,f);
}
// Company members are combatants, never player seats, order writers or loot shares.
const company=s=>s.heroes.filter(h=>h.active).flatMap(h=>h.company||[]);
const allies=s=>living(s).concat(company(s).filter(a=>a.hp>0));
const allyById=(s,id)=>member(s,id)||company(s).find(a=>a.id===id);
const commands={follow:'Follow',guard:'Guard',attack:'Attack',shoot:'Shoot',hold:'Hold'};
function eligibleCompany(){
 return party().filter(m=>['soldier','henchman'].includes(m.kind)&&!m.quest&&!m.dead&&walks(m)&&allyUp(m)&&fitToFight(m));
}
function companionsForJoin(bench){
 return eligibleCompany().filter(m=>!bench?.has(String(m.id))).map(m=>{
  const a=aStat(m),w=a.melee,r=a.ranged,{base,timed}=projection(m);
  const sheet=fxHolder(m),lit=m.ch&&litRow(m.ch),magic=lightsAPI.magic(sheet,nowAbs());
  const lighting=lit?lightsAPI.project(m.ch,nowAbs()):magic?{at:nowAbs(),rows:[],magic}:null;
  const melee=m.melee||R9.SOLDIERS[m.type]?.melee;
  const speed=melee?eqWeapon(melee.id)?.speedFactor:ADNDEquipment.findWeapon?.(w.name)?.speedFactor;
  return {key:String(m.id),name:m.name,kind:m.kind,hp:aHp(m),max:aMax(m),ac:a.ac,move:a.move,th:a.thac0,
   lighting,timed,speed:speed??null,hit:(base.hitAdjustment||0)+(w.magic||0),bonus:(base.damageAdjustment||0)+(w.magic||0),weapon:w.name,dmg:w.dmg,large:w.dmgL,save:a.save,
   order:m.order==='guard'?'guard':m.order==='melee'?'attack':m.order==='shoot'&&r?'shoot':'follow',
   shot:r?{name:r.name,dmg:r.dmg,large:r.dmgL,hit:a.missAdj+(r.magic||0),bonus:r.magic||0,
    inc:rangeInc(r.range),rof:r.rof||1,ammo:r.ammo||'stock',count:aAmmo(m)}:null};
 });
}
function enlistCompany(s,map,h,rows,bounded){
 const list=h.company=[];
 for(const r of rows||[]){
  check(typeof r.key==='string'&&r.key&&r.key.length<=128&&!list.some(a=>a.key===r.key),'Invalid or duplicate companion.');
  const at=paths(map,s,h,5).find(t=>t.steps&&!company(s).some(a=>distance(a,t)<.7));
  check(at,'No room at the entrance for another companion.');
  const max=clamp(r.max,1,999),kit=readKit({shot:r.shot},bounded);
  if(kit.shot)kit.shot.ammo='stock';
  check(r.hp>0&&r.hp<=max,'Only healthy companions can join.');
  const a={id:'ret:'+JSON.stringify([h.id,r.key]),owner:h.id,key:r.key,timed:readTimed(r.timed),active:true,...pos(at),
   name:String(r.name||'Companion').slice(0,48),kind:r.kind==='henchman'?'henchman':'soldier',
   hp:clamp(r.hp,1,max),max,ac:clamp(r.ac,-20,10),th:clamp(r.th,1,25),move:clamp(r.move,5,240),saveSpell:clamp(r.save||15,1,25),
   speed:Number.isFinite(r.speed)?clamp(r.speed,0,30):null,hit:clamp(r.hit,-12,20),bonus:clamp(r.bonus,-12,30),weapon:String(r.weapon||'Fists').slice(0,48),
   dmg:bounded(r.dmg),large:bounded(r.large||r.dmg),kit,ammoSpent:{},ammoType:String(r.shot?.ammo||'stock'),
   order:own(commands,r.order)&&r.order!=='hold'?r.order:'follow',target:r.order==='guard'?h.id:null};
  check(!allyById(s,a.id),'Duplicate combatant.');
  if(r.lighting)lightsAPI.adopt(a,r.lighting,lightMinute(s));
  list.push(a);
  note(s,a.name+' joined with '+h.name+'.');
 }
 if(list.length){h.escort=list[0].name;h.trail=null}
}
function companyOrder(s,map,h,o){
 const a=h.company?.find(x=>x.id===o.unit),b=s.battle;
 check(h.hp&&a?.hp,'Choose your own conscious companion.');
 check(own(commands,o.choice),'Unknown companion order.');
 check(!b||b.queue[0]===h.id&&!held(s,h)&&(b.phase==='declare'||opening(b)&&b.phase==='act'),'Give orders during your declaration or surprise action.');
 let t=null;
 if(o.choice==='guard'){
  t=living(s).find(x=>x.id===o.target);check(t,'Choose a living party member.');
 }
 if(o.choice==='shoot')check(a.kit.shot?.count,'No missile weapon or ammunition.');
 if(['attack','shoot'].includes(o.choice)&&o.target){
  t=(b?group(s):foes(s)).find(f=>f.id===o.target);
  const lines=barriers(map,s);
  check(t&&living(s).some(p=>visibleTo(s,map,lines,p,t)),'Choose a spotted foe.');
 }
 a.order=o.choice;a.target=t?.id||null;
 note(s,h.name+' orders '+a.name+' · '+commands[a.order]+(t?' → '+t.name:'')+'.');
}
// Move along open squares. A follower vacates space for its own leader.
function followCompany(s,map,h,from){
 // Guards march with their ward. Their employer keeps control of their orders.
 for(const a of company(s)){
  if(!a.hp||a.order==='hold')continue;
  const lead=a.order==='guard'&&living(s).find(x=>x.id===a.target)||member(s,a.owner);
  if(lead!==h&&distance(a,h)>.7)continue;
  const old=pos(a),options=paths(map,s,a,1);
  const next=options.filter(t=>!s.heroes.some(p=>p.active&&distance(p,t)<.7)&&!company(s).some(p=>p!==a&&distance(p,t)<.7))
   .sort((p,q)=>distance(p,from)-distance(q,from))[0];
  if(next)Object.assign(a,pos(next));
  from=old;
 }
}
function actCompany(s,map){
 const b=s.battle;
 if(!opening(b)&&b.seg!==b.pc)return;
 const lines=barriers(map,s);
 for(const a of company(s)){
  if(!a.hp||held(s,a)||!group(s).length||opening(b)&&b.seg<=(b.ambush.delays[a.owner]||0))continue;
  delete a.guard;
  const master=member(s,a.owner),guard=member(s,a.target);
  const ward=a.order==='guard'&&guard?.active&&guard.hp?guard:master;
  const nearest=(p,arr)=>arr.slice().sort((x,y)=>distance(x,p)-distance(y,p))[0];
  const near=group(s).filter(f=>reaches(lines,a,f));
  const visible=group(s).filter(f=>visibleTo(s,map,lines,a,f));
  const named=visible.find(f=>f.id===a.target);
  const melee=near.includes(named)?named:nearest(a,near);
  const defend=reason=>{a.guard=true;note(s,a.name+' · '+reason+' · defending.')};
  if(melee){
   tiedMelee(s,a,melee,ADNDMonsters.get(melee.type).size==='L'?a.large:a.dmg);
   continue;
  }
  if(a.order==='shoot'){
   const target=a.target?named:nearest(a,visible.filter(f=>!missileReason(s,lines,a,f)&&!allies(s).some(p=>p!==a&&reaches(lines,p,f))));
   const why=!target?'No clear target':missileReason(s,lines,a,target);
   if(why||allies(s).some(p=>p!==a&&reaches(lines,p,target)))defend(why||'Ally in melee');
   else shoot(s,lines,a,target);
   continue;
  }
  if(a.order==='hold'){defend('Holding position');continue}
  let goal=ward;
  if(a.order==='attack')goal=a.target?named:nearest(a,visible);
  if(a.order==='guard')goal=nearest(a,visible.filter(f=>reaches(lines,ward,f)))||ward;
  if(!goal){defend('Target lost');continue}
  if(goal===ward&&distance(a,ward)<=1.5){defend('Covering '+ward.name);continue}
  const limit=opening(b)?segmentSquares(a.move):Math.max(1,Math.floor(a.move/5));
  const dest=paths(map,s,a,limit).filter(p=>clear(lines,p,goal)).sort((p,q)=>distance(p,goal)-distance(q,goal))[0];
  if(!dest?.steps){defend('Standing by');continue}
  const path=[];for(let t=dest;t.prev;t=t.prev)path.unshift(t);
  for(const t of path){
   Object.assign(a,pos(t));
   if(group(s).some(f=>reaches(lines,a,f))||goal===ward&&distance(a,goal)<=1.5)break;
  }
  note(s,a.name+' moves toward '+goal.name+'.');
 }
}
// Absolute HP/ammo values plus the local receipt make reconnects idempotent.
function companyReceipt(h){
 return (h.company||[]).map(a=>({id:a.key,hp:a.hp,light:a.lighting?.revision,count:a.kit.shot?.count??null,type:a.ammoType,recovery:!!a.recovery,wounds:a.wounds||[]}));
}
function reflectCompany(rows,old,units=[]){
 if(!rows.length)return;
 let dirty=false;
 for(const r of rows){
  const m=party().find(x=>String(x.id)===r.id);
  if(!m||m.dead)continue;
  const prev=old.find(x=>x.id===r.id);
  if(r.light&&r.light!==prev?.light&&m.ch){
   const book=units.find(a=>a.key===r.id)?.lighting;
   if(book?.stock.length){
    lightsAPI.apply(m.ch,book);dirty=true;
    if(m.personalPC)GHLighting.publish(m.ch,book.at,book.spent);
   }
  }
  if(prev?.hp!==r.hp&&aHp(m)!==r.hp){setAHp(m,r.hp);dirty=true}
  const unit=units.find(a=>a.key===r.id);
  if(r.recovery&&!prev?.recovery){m.recoverUntil=unit?.recoveryEnd||nowAbs()+7*1440;dirty=true}
  if(root.GHHealth&&unit&&(prev?.hp!==r.hp||JSON.stringify(prev?.wounds)!==JSON.stringify(r.wounds))){
   GHHealth.receive(fxHolder(m),m,unit,nowAbs());dirty=true;
  }
  if(r.count==null||prev?.count===r.count||!prev&&r.count===aAmmo(m))continue;
  if(m.kind==='soldier'){m.ammo=r.count;dirty=true}
  else if(r.type!=='stock'){
   for(let i=ammoFor(m.ch,r.type).count;i>r.count;i--){
    const item=ammoFor(m.ch,r.type).item;if(!item)break;
    useAmmo(item,m.ch);dirty=true;
   }
  }
 }
 if(dirty)saveRet();
}

// Compatibility for active D12.4 seats until the owner leaves and rejoins.
function escorts(s){
 return s.battle?[]:living(s).filter(p=>!p.company?.length&&p.escort&&p.trail).map(p=>({...p.trail,id:p.id,name:p.escort+' · hired escort'}));
}
function placeEscort(s,map,h){
 if(!h.escort||h.company?.length)return;
 h.trail=null;
 const t=paths(map,s,h,1).find(x=>x.steps&&!escorts(s).some(a=>distance(x,a)<.7));
 if(t)h.trail=pos(t);
}
function recoveringWeapon(s,unit,key){
 return unit.roundEffects?.some(e=>e.data.key===key&&e.status==='active'&&e.data.untilRound>s.rounds);
}
function missileReason(s,lines,h,f){
 const r=h.kit?.shot;
 if(!r||!r.count)return 'Out of ammunition';
 if(r.rof<1&&recoveringWeapon(s,h,'reload'))return 'Reloading';
 if(!f||!clear(lines,h,f))return 'Choose a visible foe';
 if(distance(h,f)>r.inc)return 'Beyond five range increments';
 if(engaged(s,lines,h).length)return 'Already in melee';
 const n=Math.max(Math.abs(h.x-f.x),Math.abs(h.y-f.y));
 for(let i=1;i<n;i++){
  const p={x:h.x+Math.round((f.x-h.x)*i/n),y:h.y+Math.round((f.y-h.y)*i/n)};
  const escort=escorts(s).find(x=>distance(p,x)<.7);
  if(escort)return escort.name+' blocks the shot';
  if(allies(s).some(x=>x!==h&&distance(p,x)<.7))return 'An ally blocks the shot';
 }
 return '';
}
function heroicTargets(s,lines,h){
 return group(s).filter(f=>reaches(lines,h,f)&&maxHpOf(ADNDMonsters.get(f.type))<8)
  .sort((a,b)=>distance(a,h)-distance(b,h)).slice(0,h.kit.fighter);
}
function available(s,lines,h,key){
 const k=h.kit,near=engaged(s,lines,h).length;
 if(!k)return key==='melee';
 switch(key){
  case 'charge':return !near&&martial(s,h)&&!k.heavy&&!(recoveringWeapon(s,h,'charge'));
  case 'move':case 'close':return !near;
  case 'flee':return near>0;
  case 'parry':return martial(s,h)&&parryValue(s,h)>0;
  case 'set':return martial(s,h)&&k.set;
  case 'heroic':return martial(s,h)&&k.fighter>=2&&heroicTargets(s,lines,h).length>0;
  case 'shoot':return !!k.shot?.count&&!near&&!(recoveringWeapon(s,h,'reload'))&&group(s).some(f=>!missileReason(s,lines,h,f));
  case 'turn':return k.turn>0&&!s.battle.turned.includes(h.id)&&group(s).some(f=>ADNDMonsters.get(f.type).undead&&clear(lines,h,f));
  case 'talk':return !s.battle.talked&&group(s).some(f=>ADNDMonsters.get(f.type).person);
  default:return ['melee','wait','none'].includes(key);
 }
}
function commitPlan(s,map,h,o){
 const b=s.battle,key=o.kind==='ready'?'melee':o.choice,lines=barriers(map,s);
 check(own(utility,key)?options9(s,map,h,key,lines).length:available(s,lines,h,key),'That maneuver is unavailable.');
 const p={id:h.id,key,hp:h.hp};
 if(['close','charge','shoot'].includes(key)){
  const t=group(s).find(f=>f.id===o.target);
  check(t,'Select an enemy first.');
  if(key==='shoot'){const why=missileReason(s,lines,h,t);check(!why,why)}
  else if(key==='charge'){
   const route=approach(s,map,h,t,fullMove(h)*2);
   check(route?.steps,'No clear route within twice your move.');
   p.arrive=Math.ceil(5*route.steps/fullMove(h));
  }
  p.target=t.id;
 }
 if(o.when){
  check(['hurt','engaged','clear','fallen','charged','blocked'].includes(o.when)&&
   ['melee','guard','flee','none','move','charge','shoot','close','parry',...Object.keys(utility)].includes(o.alt)&&!['set','parry','none'].includes(key),'Invalid contingency.');
  p.when=o.when;p.alt=o.alt;
  if(['shoot','charge','close'].includes(o.alt)){
   check(group(s).some(f=>f.id===o.alternate),'Select a contingency target.');
   p.alternate=o.alternate;
  }
 }
 b.plans.push(p);
 note(s,h.name+' declares '+actions[key]+(p.when?' · if '+p.when+' → '+(actions[p.alt]||'Guard'):''));
}
function schedule(s){
 const b=s.battle;
 for(const p of b.plans||[]){
  const h=member(s,p.id),k=h.kit;
  let seg=b.pc;
  if(p.key==='shoot')seg=clamp(seg-k.missile,1,10);
  if(p.key==='heroic')seg=1;
  if(p.key==='wait')seg=10;
  if(p.key==='charge')seg=Math.max(seg,p.arrive);
  p.segs=[seg];
  if(['none','parry','set'].includes(p.key))p.segs=[];
  if(p.key==='melee'&&martial(s,h)){
   const n=rateNow(k.rate,b.round);
   if(n>=2)p.segs=n===3?[1,5,10]:[1,10];
  }
  if(p.segs.length&&p.segs.join()!==String(b.pc))note(s,h.name+' · '+actions[p.key]+' · S'+p.segs.join(', S'));
 }
}
function contingency(s,map,h,charged=false){
 const b=s.battle,p=planOf(s,h);
 if(!p?.when||p.tried||p.acted||charged&&p.when!=='charged')return;
 const lines=barriers(map,s),near=engaged(s,lines,h).length,t=group(s).find(x=>x.id===p.target);
 const blocked=p.key==='close'?(!t||near||!approach(s,map,h,t,fullMove(h)+24)):own(utility,p.key)?!options9(s,map,h,p.key,lines).length:p.key==='shoot'?missileReason(s,lines,h,t):p.target?(!t||near||!approach(s,map,h,t,Math.floor(b.seg*fullMove(h)/5))?.steps):p.key==='melee'?!near:!available(s,lines,h,p.key);
 const match={hurt:h.hp<p.hp,fallen:b.up.some(id=>!member(s,id).hp),engaged:!!near,clear:!near,charged,blocked};
 p.tried=true;
 if(!match[p.when])return;
 const next=group(s).find(x=>x.id===p.alternate);
 if((own(utility,p.alt)?!options9(s,map,h,p.alt,lines).length:p.alt!=='guard'&&!available(s,lines,h,p.alt))||
   (p.alternate&&!next)||(p.alt==='shoot'&&missileReason(s,lines,h,next))||
   (p.alt==='charge'&&!approach(s,map,h,next,Math.floor(b.seg*fullMove(h)/5))?.steps)){
  note(s,h.name+' · contingency unavailable. Original action stands.');return;
 }
 p.key=p.alt;p.segs=[b.seg];delete p.target;
 if(next)p.target=next.id;
 if(p.key==='guard')h.guard=true;
 note(s,h.name+' · contingency → '+(actions[p.key]||'Guard'));
}
const shotModifier=(h,t,s,r)=>-2*Math.max(0,Math.ceil(distance(h,t)*5/r.inc)-1)+(helplessFoe(s,t)?4:0);
function shoot(s,lines,h,f){
 const r=h.kit.shot,why=missileReason(s,lines,h,f);
 check(!why,why);
 const n=opening(s.battle)?1:Math.max(1,rateNow(r.rof,s.battle.round));
 for(let i=0;i<n&&r.count&&f.hp;i++){
  if(!r.returns){
   r.count--;spentShot(h,r);
   if(r.ammo)h.ammoSpent[r.ammo]=(h.ammoSpent[r.ammo]||0)+1;
   else h.thrown++;
  }
  const pool=[f,...allies(s).filter(p=>p!==h&&reaches(lines,p,f))],t=pool[dice(pool.length)-1];
  if(pool.length>1)note(s,'Into melee · '+t.name+' is the target.');
  const mod=shotModifier(h,t,s,r);
  strike(s,h,t,h.th,r.hit+mod,t.type&&ADNDMonsters.get(t.type).size==='L'?r.large:r.dmg,r.bonus,r.name,true);
  interrupts(s);
 }
 if(r.rof<1)root.GHPartyEffects.delay(s,h,'reload',2);
}
function turnDead(s,lines,h){
 const b=s.battle;
 check(available(s,lines,h,'turn'),'Cannot turn again in this encounter.');
 b.turned.push(h.id);
 const pool=group(s).filter(f=>ADNDMonsters.get(f.type).undead&&clear(lines,h,f)).sort((a,z)=>distance(a,h)-distance(z,h));
 for(const ty of new Set(pool.map(f=>ADNDMonsters.get(f.type).undead))){
  const rule=RULES.getTurnUndeadResult(h.kit.turn,ty);
  if(!rule||rule.result==='none'){note(s,ty+' cannot be turned.');continue}
  if(rule.result==='roll'){
   const roll=dice(20);note(s,h.name+' turns · d20 '+roll+' vs '+rule.needed);
   if(roll<rule.needed)continue;
  }
  for(const f of pool.filter(x=>ADNDMonsters.get(x.type).undead===ty).slice(0,ADNDMonsters.rollDice(rule.affected))){
   if(rule.result==='destroyed'){f.hp=0;note(s,f.name+' is destroyed.')}
   else{f.departed=true;note(s,f.name+' flees the encounter.')}
   b.foeTurn=b.foeTurn.filter(id=>id!==f.id);
  }
 }
}
function chargeAttack(s,map,h,f){
 const b=s.battle,lines=barriers(map,s);
 check(f&&available(s,lines,h,'charge'),'Charge blocked. End your turn or use your contingency.');
 const route=approach(s,map,h,f,fullMove(h)*2);
 check(route&&route.steps<=Math.floor(b.seg*fullMove(h)/5),'Target moved beyond charge distance.');
 Object.assign(h,pos(route));root.GHPartyEffects.delay(s,h,'charge',10);
 planOf(s,h).charging=true;
 const w=weaponOf(f),can=!helplessFoe(s,f)&&!b.casts.some(c=>c.id===f.id)&&!b.reacted.includes(f.id);
 const set=can&&b.braced.includes(f.id);
 if(set||can&&b.seg<=b.enemy&&w?.length>h.kit.length){
  note(s,f.name+(set?' meets the charge · set weapon ×2':' strikes first with the longer weapon.'));
  b.reacted.push(f.id);b.foeTurn=b.foeTurn.filter(id=>id!==f.id);
  monsterMelee(s,f,h,ADNDMonsters.get(f.type),0,set?2:1);
 }
 if(h.hp)strike(s,h,f,h.th,h.hit+2,ADNDMonsters.get(f.type).size==='L'?h.large:h.dmg,h.bonus,h.weapon+' charge');
}
function rush(s,map,f,t,end,M){
 const b=s.battle,p=planOf(s,t);
 Object.assign(f,pos(end));root.GHPartyEffects.delay(s,f,'charge',10);
 b.rushing.push(f.id);
 note(s,f.name+' charges '+t.name+'.');
 contingency(s,map,t,true);
 const set=p?.key==='set'&&!p.used;
 if(p&&!p.acted&&!held(s,t)&&martial(s,t)&&(set||p.key==='melee'&&t.kit.length>(weaponOf(f)?.length||0))){
  p.used=true;p.acted=true;p.segs.shift();b.queue=b.queue.filter(id=>id!==t.id);
  note(s,t.name+(set?' meets the charge · set weapon ×2':' strikes first with the longer weapon.'));
  strike(s,t,f,t.th,t.hit,M.size==='L'?t.large:t.dmg,t.bonus,t.weapon,false,set?2:1);
 }
 if(f.hp)monsterMelee(s,f,t,M,2);
}
function perform(s,map,h,o){
 const b=s.battle,p=planOf(s,h),lines=barriers(map,s);
 const key=p?.key,f=group(s).find(x=>x.id===p?.target);
 if(key==='charge')chargeAttack(s,map,h,f);
 else if(key==='close'){
  check(f,'Target no longer present.');
  const end=approach(s,map,h,f,fullMove(h)+24);check(end,'No path to this foe.');
  let step=end;while(step.steps>fullMove(h))step=step.prev;
  const route=[];for(let z=step;z.prev;z=z.prev)route.unshift(z);
  for(const z of route){if(engaged(s,lines,h).length)break;Object.assign(h,pos(z))}
  note(s,h.name+' closes with '+f.name+' without attacking.');
 }else if(key==='shoot')shoot(s,lines,h,f);
 else if(key==='heroic'){
  const targets=heroicTargets(s,lines,h);
  check(targets.length,'No eligible foe within reach.');
  note(s,h.name+' · heroic assault · '+targets.length+' target(s)');
  for(const x of targets)if(h.hp)tiedMelee(s,h,x,ADNDMonsters.get(x.type).size==='L'?h.large:h.dmg);
 }else if(key==='turn')turnDead(s,lines,h);
 else if(key==='talk'){
  check(available(s,lines,h,'talk'),'No further negotiation.');
  b.talked=true;
  const roll=dice(100),score=clamp(roll+h.kit.cha-25,1,100);
  const peace=score>55||score>45&&group(s).length<3*living(s).length;
  note(s,h.name+' negotiates · d100 '+roll+' + Charisma '+h.kit.cha+' −25 hostility = '+score+' · '+ADNDChargen.reactionBand(score));
  if(peace){
   for(const x of group(s))x.departed=true;
   b.foeTurn=[];b.casts=[];note(s,'Passage granted. No kill or loot credit for those who left.');
  }
 }else check(false,'Choose a valid action.');
}
function ammoReceipt(c,h,old){
 for(const [type,count] of Object.entries(h.ammoSpent||{})){
  let left=count-(old.ammoSpent?.[type]||0);
  while(left-->0){
   const item=ammoFor(c,type).item;check(item,'Ammunition changed. Restore your ammunition and reopen the expedition.');
   useAmmo(item,c);
  }
 }
 for(const [name,count] of Object.entries(h.lostThrows||{})){
  for(let i=old.lostThrows?.[name]||0;i<count;i++){
   const idx=c.weapons?.findIndex(w=>w.name===name)??-1;
   check(idx>=0,'Thrown weapon missing from the sheet.');
   const row=ADNDItemRules.owned(c,c.weapons[idx]);
   c.weapons.splice(idx,1);
   if(row)useAmmo(row,c);
   if(c.wieldIdx>idx)c.wieldIdx--;
  }
 }
}
function thrownEnd(h,win){
 if(h.arms)return settleThrows(h,win);
 if(!h.thrown)return;
 const r=h.kit.shot;
 if(win)r.count+=h.thrown;
 else h.lostThrows[r.name]=(h.lostThrows[r.name]||0)+h.thrown;
 h.thrown=0;
}
// D9. Carry compact weapon profiles so the leader never needs the other sheets.
const utility={equip:'Switch weapon',drink:'Drink potion',bind:'Bind wounds',light:'Toggle light',frost:'Frost Brand',door:'Use door'};
Object.assign(actions,utility);
function profile(bench){
 const projected=projection(ME0),base=singleProfile(projected.base),idx=wieldIdx(),old=CUR.wieldIdx;
 const rows=CUR.items||[],list=weaponList(),c={...CUR,hpCurrent:1,hpMax:2};
 base.timed=projected.timed;
 base.pick=root.Moathouse?Moathouse.skill(CUR):0;
 base.company=companionsForJoin(bench);
 base.stealth=awareness.profile(CUR);
 base.bags=[];
 for(const r of rows){
  const kind=ADNDUses.kind(r);
  if(!['healing','extra'].includes(kind)||ADNDUses.reason(c,r,nowAbs()))continue;
  const units=kind==='extra'?3*((r.qty??1)-1)+(r.thirdsLeft??3):(r.qty??1);
  base.bags.push([r._id||'',kind,units]);
 }
 const carried=r=>r&&!r._nocarry&&!awayOf(CUR,r)&&(r.qty??1)>0;
 base.lighting=lightsAPI.project(CUR,nowAbs());
 base.bare=CUR.acShieldless===''||CUR.acShieldless==null?base.ac:Number(CUR.acShieldless);
 base.arms=[];
 try{
  for(const i of [idx,...list.map((_,j)=>j).filter(j=>j!==idx)]){
   const item=ADNDItemRules.owned(CUR,list[i]);
   if(item&&!carried(item)){
    check(i!==idx,'Ready a carried weapon before joining.');
    continue;
   }
   CUR.wieldIdx=i;
   const w=curWeapon(),p=i===idx?base:singleProfile(projected.base),k=p.kit,r=k.shot;
   const entry=[i,w.name,p.ac,p.speed,p.hit,p.bonus,p.dmg,p.large,k.rate,k.parry,k.set,k.length,k.rangeOnly,w.twoHand,!!frostWielder(ME0),
     r?[r.hit,r.bonus,r.inc,r.rof,r.ammo,r.count,r.returns,!!r.hurled]:null];
   base.arms.push(entry);
   if(new TextEncoder().encode(JSON.stringify(base)).length>5800&&base.arms.length>1){base.arms.pop();base.truncated=true;break}
  }
 }finally{if(old===undefined)delete CUR.wieldIdx;else CUR.wieldIdx=old}
 return base;
}
function supplies(h,p,old,bounded,s={}){
 if(!h.kit||!Array.isArray(p.arms)||!p.arms.length)return;
 h.arms=p.arms.map(([index,name,ac,speed,hit,bonus,dmg,large,rate,parry,set,length,rangeOnly,two,frost,r])=>{
  const shot=r?{name,hit:r[0],bonus:r[1],inc:r[2],rof:r[3],ammo:r[4],count:r[5],returns:r[6],hurled:r[7],dmg,large}:null;
  const k=readKit({...h.kit,rate,parry,set,length,rangeOnly,shot},bounded);
  return {index:clamp(index,0,9999),name:String(name).slice(0,64),ac:clamp(ac,-20,10),speed:speed==null?null:clamp(speed,0,30),
   hit:clamp(hit,-12,20),bonus:clamp(bonus,-12,30),dmg:bounded(dmg),large:bounded(large),two:!!two,frost:!!frost,kit:k};
 });
 h.truncated=!!p.truncated;
 h.bags=(p.bags||[]).map(([id,k,n])=>({id:String(id),k:k==='extra'?k:'healing',n:clamp(n,0,9999)}));
 h.lighting=null;h.lamp=0;h.lit=false;h.bare=clamp(p.bare,-20,10);
 h.drinks=old?.drinks||[];h.castAway=[];h.bound=false;h.bleed=0;
 if(old?.roundEffects)h.roundEffects=old.roundEffects;
 if(p.lighting)lightsAPI.adopt(h,p.lighting,lightMinute(s));
 equip(h,0);
}
function equip(h,i){
 const a=h.arms[i];
 check(a&&(!a.two||!h.lit),'Put out the light before readying a two-handed weapon.');
 Object.assign(h,{hand:i,weapon:a.name,speed:a.speed,hit:a.hit,bonus:a.bonus,dmg:a.dmg,large:a.large,kit:structuredClone(a.kit),ac:h.lit?h.bare:a.ac});
}
function spentShot(h,r){
 for(const a of h.arms||[]){
  const x=a.kit.shot;
  if(x&&(r.ammo?x.ammo===r.ammo:x.name===r.name))x.count=r.count;
 }
 if(h.arms&&!r.ammo)h.castAway.push(r.name);
}
function settleThrows(h,win){
 for(const name of h.castAway){
  if(win){
   for(const a of h.arms)if(a.kit.shot?.name===name)a.kit.shot.count++;
   if(h.kit.shot?.name===name)h.kit.shot.count++;
  }else h.lostThrows[name]=(h.lostThrows[name]||0)+1;
 }
 h.castAway=[];h.thrown=0;
}
function lightMinute(s){return (s.modifierBase||0)+(s.rounds||0)}
// Simultaneous exploration: only increases in the longest accumulated
// walking time cost the party minutes. Keep the fractional minute across legs.
function walkStep(s,h){
 const prior=s.walkMax||0;
 h.walkMinutes=(h.walkMinutes||0)+5*(h.sneak?2:1)/Math.max(1,h.move);
 if(h.walkMinutes<=prior)return;
 s.walkMax=h.walkMinutes;
 const elapsed=(s.walkFraction||0)+h.walkMinutes-prior;
 const whole=Math.floor(elapsed+1e-9);
 s.walkFraction=Math.max(0,elapsed-whole);
 if(whole){
  s.modifierBase=(s.modifierBase||0)+whole;
  advanceLights(s);
 }
}
function resetWalk(s){
 s.walkMax=0;
 for(const h of s.heroes)h.walkMinutes=0;
}
function bearers(s){return s.heroes.filter(h=>h.active).concat(company(s))}
function advanceLights(s){
 for(const h of bearers(s)){
  if(!h.active||!h.lighting)continue;
  const was=h.lit;
  lightsAPI.advance(h,lightMinute(s),text=>note(s,text));
  if(h.arms&&was!==h.lit)equip(h,h.hand);
 }
}
function lightLabel(h){
 if(!h.lighting)return '';
 const b=h.lighting,r=b.items.find(GHLighting.lit),fx=r?.st.lightFx;
 const minutes=e=>Math.ceil(e.expiresAt/10-b.at)+' min';
 return (fx?' · '+r.name+' '+minutes(fx):'')+(b.magic?' · Light '+minutes(b.magic):'');
}
function allLights(s,map){
 const result=lightSources(s,map);
 for(const h of bearers(s)){
  if(h.lit){
   const fx=h.lighting?.items.find(GHLighting.lit)?.st.lightFx;
   if(fx)result.push({...pos(h),r:fx.data.radiusFt/5,beam:fx.data.beam,angle:h.aim||0});
  }
  const magic=h.lighting?.magic;
  if(magic)result.push({...pos(h),r:magic.data.radiusFt/5});
 }
 return result;
}
function lightStyle(l,map){
 const xy='left:'+100*l.x/map.cols+'%;top:'+100*l.y/map.rows+'%;';
 if(!l.beam)return xy+'width:'+200*l.r/map.cols+'%';
 return xy+'width:'+100*l.r/map.cols+'%;height:'+200/map.rows+'%;aspect-ratio:auto;border-radius:0;transform-origin:left center;transform:translateY(-50%) rotate('+l.angle+'rad);background:linear-gradient(90deg,#ffcf5955,transparent)';
}
function illuminates(l,t,lines){
 const d=distance(l,t);
 if(d>l.r||!clear(lines,l,t))return false;
 if(!l.beam||d<=1)return true;
 const x=t.x-l.x,y=t.y-l.y,c=Math.cos(l.angle),a=Math.sin(l.angle);
 return x*c+y*a>0&&Math.abs(y*c-x*a)<=1;
}
// Map fixtures use the EF9 fixed-light type and retain their identity when
// suppressed. Only the reducer creates records, never a viewer or preview.
function fixedLights(s,map){
 if(!lightsAPI)return;
 const saved=s.fixedLights??={};
 for(const [i,l] of (level(map,s).lights||[]).entries()){
  const key=s.floor+'/'+i;
  if(!saved[key]){
   const fx=GHEffects.instance(s.floor,{type:'scene_light',sourceId:key,
    data:{x:l.x,y:l.y,r:clamp(l.r,1,100),fire:l.fire??['hearth','torch','fire','magical-fire','wall-of-fire'].includes(l.kind)}},
    GHEffects.tick(lightMinute(s)));
   if(s.out?.includes(key))fx.status='suppressed';
   saved[key]=fx;
  }
 }
}
function lightSources(s,map){
 return (level(map,s).lights||[]).map((l,i)=>({...l,r:clamp(l.r,1,100),key:s.floor+'/'+i,
  flame:l.fire??['hearth','torch','fire','magical-fire','wall-of-fire'].includes(l.kind)})).filter(l=>s.fixedLights?.[l.key]?s.fixedLights[l.key].status==='active':!s.out?.includes(l.key));
}
const fires=(s,map,h,lines)=>[...lightSources(s,map).filter(l=>l.flame),...bearers(s).filter(x=>x.lit)].filter(l=>reaches(lines,h,l));
function options9(s,map,h,key,lines=barriers(map,s)){
 const out=[];
 if(key==='equip')h.arms?.forEach((a,i)=>{
  if(h.hand!==i&&!(h.lit&&a.two)&&(!a.kit.shot||a.kit.shot.ammo||a.kit.shot.count))out.push([String(i),'Ready '+a.name]);
 });
 if(key==='bind')for(const t of s.heroes)if(t.active&&!t.hp&&!t.bound&&(t.bleed||0)<10&&reaches(lines,h,t))out.push([t.id,'Bind '+t.name]);
 if(key==='drink'&&h.hp<h.max)h.bags?.forEach((r,i)=>{
  if(!r.n)return;
  if(r.k==='extra'){
   if(r.n%3===0)out.push([i+'full','Extra healing · 3d8+3']);
   out.push([i+'third','One third · 1d8 · '+r.n+' thirds left']);
  }else out.push([i+'full','Healing · 2d4+2 · '+r.n+' left']);
 });
 if(key==='light'&&h.lighting&&!h.arms[h.hand].two)out.push(...lightsAPI.options(h));
 if(key==='frost'&&h.arms?.[h.hand].frost&&fires(s,map,h,lines).length)out.push(['frost','Extinguish nearby flames · 50%']);
 if(key==='door')for(const d of level(map,s).doors)if(!(s.watch?Moathouse.locked(s,d):d.locked)&&d.kind!=='window'&&(!d.secret||s.found[doorKey(s,d)])&&reaches(lines,h,middle(d)))out.push([String(d.id),(closed(s,d)?'Open':'Close')+' door '+d.id]);
 return out;
}
function applyDoses(s,all=false){
 const b=s.battle;
 if(!b?.doses)return;
 b.doses=b.doses.filter(d=>{
  if(!all&&d.due>tick(b))return true;
  const h=member(s,d.id),gain=h.hp?Math.min(h.max-h.hp,d.amount):0;
  if(gain)impact(s,h,-gain);h.hp+=gain;note(s,h.name+' · potion +'+gain+' HP');return false;
 });
}
function utilityAction(s,map,h,key,value){
 const lines=barriers(map,s),opt=options9(s,map,h,key,lines).find(x=>x[0]===value);
 check(opt,'Action unavailable. Check reach, hands and supplies.');
 const b=s.battle;
 note(s,h.name+' · '+opt[1]);
 if(key==='equip')equip(h,+value);
 if(key==='bind'){const patient=member(s,value);patient.bound=true;patient.boundBy=h.id}
 if(key==='door'){
  const d=level(map,s).doors.find(x=>String(x.id)===value);
  s.doors[doorKey(s,d)]=!closed(s,d);
 }
 if(key==='light'){lightsAPI.toggle(h,value);equip(h,h.hand)}
 if(key==='frost'){
  const roll=dice(100);
  note(s,'Frost Brand · '+roll+(roll<=50?' · flames go out':' · failed'));
  if(roll<=50)for(const x of fires(s,map,h,lines)){
   if(x.lit){lightsAPI.toggle(x,'toggle');if(x.arms)equip(x,x.hand)}
   else {
    (s.out??=[]).push(x.key);
    const fx=s.fixedLights?.[x.key];
    if(fx){fx.status='suppressed';fx.data.changedAt=GHEffects.tick(lightMinute(s));fx.data.changedBy=h.id}
   }
  }
 }
 if(key==='drink'){
  const r=h.bags[parseInt(value)],third=value.endsWith('third');
  r.n-=third||r.k==='healing'?1:3;
  h.drinks.push([r.id,r.k,third?'third':'full']);
  const amount=third?dice(8):r.k==='extra'?dice(8)+dice(8)+dice(8)+3:dice(4)+dice(4)+2;
  if(!b)h.hp=Math.min(h.max,h.hp+amount);
  else{
   const due=tick(b)+1+dice(4);
   (b.doses??=[]).push({id:h.id,due,amount});
   note(s,h.name+' · healing due '+dueText(due,b));
  }
 }
}
function drinkReceipt(c,h,old){
 for(const [id,k,mode] of (h.drinks||[]).slice(old.drank||0)){
  const tmp={...c,hpCurrent:1,hpMax:2};
  const r=c.items.find(x=>(x._id||'')===id&&ADNDUses.kind(x)===k&&!ADNDUses.reason(tmp,x,nowAbs()));
  check(r,'Potion changed. Restore the bottle on your sheet before resuming.');
  c.items=ADNDUses.use(tmp,r,mode,nowAbs(),()=>0).items;
 }
}

// Store the AC with the light out. equip() uses bare AC while carrying
// a flame, including when the owner already had it lit before joining.
function unlitAC(){
 const saved=torchLit;
 try{torchLit=false;return pcAC({})}finally{torchLit=saved}
}
function singleProfile(base){
 const w=curWeapon(),p=attackProfile(ME0,w,null,null,w.ranged,w.hurl,base);
 const fists=attackProfile(ME0,{name:'Fists',ranged:false,magic:0},null,null,false,false,base);
 return {kit:combatKit(w,base),speed:sfOf(ME0),reaction:dexProf().reactionAdjustment||0,scout:famWithYou()&&famIs('brownie'),
  lightfoot:['elf','halfling'].includes(ADNDChargen.ancestry(CUR))&&/^(?:$|none|unarmoured|unarmored|padded|leather|studded leather)(?:\b|$)/i.test(String(CUR.armorWorn||'').trim()),
  ...spellDefence(CUR),name:CUR.characterName,hp:+curHp(),max:+CUR.hpMax,ac:unlitAC(),th:classThac0(),
  move:moveRate(),fistHit:fists.hit,fistDmg:fists.damage,hit:p.hit,bonus:p.damage,weapon:w.name,dmg:w.dmg,large:w.dmgL,ranged:w.ranged,
  dex:CUR.acDexAdj||0,spells:memList(CUR).map(e=>({key:nkey(e.name),count:left(e),cls:spellInfo(CUR,e).cls,level:spellInfo(CUR,e).L}))};
}
const spells={'cure light wounds':[1,0],'cure serious wounds':[2,1],'cure critical wounds':[3,3],'magic missile':null,sleep:null,shield:null,bless:null,'hold person':null,'protection from evil':null};
function enlist(s,id,p,map,uid){
 check(!s.battle,'Wait for this fight to end.');
 const old=member(s,id);
 check(!old?.active,'Already present.');
 check(Number.isFinite(p.hp)&&Number.isFinite(p.max)&&p.hp>0&&p.max>=p.hp,'A conscious character is required.');
 check(!old||old.uid===uid,'This seat belongs to another player.');
 const start=living(s)[0]||s.entry;
 const at=paths(map,s,start,6).find(t=>!s.heroes.some(h=>h.active&&distance(t,h)<.7)&&!company(s).some(a=>distance(t,a)<.7));
 check(at,'No room near the party.');
 const bounded=(d)=>typeof d==='string'&&/^\d{1,2}d\d{1,2}([+-]\d{1,2})?$/.test(d)?d:'1d3';
 const h={id,uid,...pos(at),active:true,name:String(p.name||id).slice(0,48),hp:clamp(p.hp,1,999),max:clamp(p.max,1,999),
  speed:p.ranged||!Number.isFinite(p.speed)?null:clamp(p.speed,0,30),reaction:clamp(p.reaction,-5,5),
  scout:p.scout===true,lightfoot:p.lightfoot===true,
  gear:clamp(p.gear,-10,10),stalwart:clamp(p.stalwart,0,5),familiar:clamp(p.familiar,0,2),
  savePPD:p.savePPD?clamp(p.savePPD,1,25):null,saveSpell:clamp(p.saveSpell||15,1,25),mental:clamp(p.mental,-5,5),dex:clamp(p.dex,-5,0),ac:clamp(p.ac,-20,10),th:clamp(p.th,1,25),move:clamp(p.move,1,24),hit:clamp(p.hit,-12,20),bonus:clamp(p.bonus,-12,30),
  fistHit:clamp(p.fistHit,-12,20),fistDmg:clamp(p.fistDmg,-12,30),
  weapon:p.ranged?'Fists':String(p.weapon).slice(0,48),dmg:p.ranged?'1d2':bounded(p.dmg),large:p.ranged?'1d2':bounded(p.large||p.dmg),
  pick:clamp(p.pick,-1,100),kit:readKit(p.kit,bounded),ammoSpent:old?.ammoSpent||{},lostThrows:old?.lostThrows||{},thrown:0,
  slots:{},spent:old?.spent||{},xp:old?.xp||0,coins:old?.coins||{},kills:old?.kills||{},items:old?.items||[],defeats:old?.defeats||0};
 for(const e of p.spells||[])if(typeof e.key==='string'&&own(spells,e.key)&&e.count>0){
  const key=slotKey(e.key,e.cls);
  h.slots[key]??={cls:['cleric','druid'].includes(e.cls)?e.cls:'magic-user',n:0,level:clamp(e.level,1,20)};
  h.slots[key].n+=clamp(e.count,1,20);
 }
 const minute=typeof nowAbs==='function'?nowAbs():root.GHTime?.startAbs||0;
 s.modifierBase=Math.max(s.modifierBase||0,minute-(s.rounds||0));
 h.walkMinutes=s.walkMax||0;
 h.timed=readTimed(p.timed);
 supplies(h,p,old,bounded,s);
 h.sneak=false;
 h.stealth={quiet:clamp(p.stealth?.quiet??45,0,95),hide:clamp(p.stealth?.hide,0,95),metal:p.stealth?.metal===true};
 h.escort=typeof p.escort==='string'?p.escort.slice(0,48):'';h.trail=null;
 if(old)Object.assign(old,h);else s.heroes.push(h);
 enlistCompany(s,map,old||h,p.company,bounded);
 note(s,h.name+' joined the expedition.');
}
function create(map,enc,start){
 const s={floor:start.level,entry:pos(start),heroes:[],doors:{},found:{},monsters:[],log:[],battle:null,rounds:0};
 for(const g of enc.groups)g.members.forEach((m,i)=>{
  const M=ADNDMonsters.get(m.type);check(M,'Unknown monster '+m.type);
  const max=m.hp||ADNDMonsters.rollHp(m.type);
  s.monsters.push({...pos(m),id:g.id+'-'+i,group:g.id,floor:g.level,type:m.type,name:M.name+' '+(i+1),hp:max,max,ac:M.ac});
 });
 return s;
}
// Effects belong to this encounter. Expiry is exclusive, including the casting round.
// Surprise ends at the start of round one. Count only the actual
// opening segments, as the spell scheduler does in tick().
function effectSegment(b){
 return opening(b)?10-b.ambush.max+b.seg:b.seg||0;
}
function liveRow(b,e){
 return (e.until>b.round||e.until===b.round&&(e.seg||0)>(b.seg||0))&&
  (!e.effect||e.effect.status==='active'&&e.effect.expiresAt>(b.effectBase+b.round)*10+effectSegment(b));
}
const effects=(s,t)=>(s.battle?.effects||[]).filter(e=>e.id===t.id&&liveRow(s.battle,e));
const imported={'protection from evil':'pfe',bless:'bless',shield:'shield'};
const has=(s,t,k)=>effects(s,t).some(e=>e.key===k)||
 !!(own(imported,k)&&t.timed?.[imported[k]]>combatTime(s));
function applyShared(s,p,key,source,duration){
 const b=s.battle,until=b.round+duration,seg=effectSegment(b);
 const list=b.effects??=[],prev=list.find(e=>e.id===p.id&&e.key===key);
 if(prev&&liveRow(b,prev)&&(prev.until>until||prev.until===until&&(prev.seg||0)>=seg))return prev;
 const row={id:p.id,name:p.name,key,until,seg};
 root.GHPartyEffects?.cast(s,row,source);
 if(prev)list[list.indexOf(prev)]=row;else list.push(row);
 return row;
}
const helplessFoe=(s,t)=>has(s,t,'sleep')||has(s,t,'hold person');
const spellKey=k=>k.split('/')[0];
function slotKey(k,cls){
 return ['hold person','protection from evil'].includes(k)?k+'/'+(cls==='cleric'?'cleric':'magic-user'):k;
}
function expire(s){
 const b=s.battle;
 b.effects=(b.effects||[]).filter(e=>{
  if(liveRow(b,e))return true;
  note(s,e.name+' · '+e.key+' ends');return false;
 });
}
// Use the same legal choices for previews and for the leader's order validation.
// Never accept a client-supplied area, modifier, level or list of secondary targets.
function choices(s,lines,h,slot,t,point=false){
 const b=s.battle,k=spellKey(slot),I=h.slots[slot],L=I.level,priest=I.cls==='cleric';
 if(!b)return {why:'Combat only'};
 if(b.moved)return {why:'Cast before moving'};
 const inRange=(p,ft)=>distance(h,p)<=ft/5&&clear(lines,h,p);
 const awake=group(s).filter(f=>!helplessFoe(s,f));
 if(k==='shield')return {targets:[h],duration:5*L};
 if(k==='bless'){
  const targets=allies(s).filter(p=>inRange(p,25)&&!awake.some(f=>distance(p,f)<=2.05&&clear(lines,p,f)));
  return targets.length?{targets,duration:6}:{why:'No allies outside melee within 25 ft'};
 }
 if(k==='protection from evil')return allies(s).includes(t)&&inRange(t,10)?
  {targets:[t],duration:(priest?3:2)*L}:{why:'Touch a living ally within 10 ft with a clear path'};
 if(!point&&!group(s).includes(t))return {why:'Select a living enemy'};
 const ft=k==='sleep'?30+10*L:priest?60:120;
 if(!inRange(t,ft))return {why:'Needs a clear line within '+ft+' ft'};
 if(k==='sleep'){
  const targets=awake.filter(f=>{
   const M=ADNDMonsters.get(f.type);
   return distance(f,t)<=3.05&&clear(lines,t,f)&&!M.undead&&!M.mindless&&!M.construct&&!M.elemental&&SPB.sleepBand(monHD(M));
  }).sort((a,b)=>monHD(ADNDMonsters.get(a.type))-monHD(ADNDMonsters.get(b.type)));
  return targets.length?{targets,duration:5*L}:{why:'No susceptible foes within 15 ft'};
 }
 const mods=holdMods(I);
 const targets=awake.filter(f=>inRange(f,ft)&&holdable({M:ADNDMonsters.get(f.type)}))
  .sort((a,b)=>distance(a,t)-distance(b,t)).slice(0,mods.length);
 return targets[0]===t?{targets,mods,duration:priest?4+L:2*L}:{why:'Requires an awake, man-sized or smaller person'};
}
function enchant(s,lines,h,o,resolved){
 const b=s.battle,k=spellKey(o.spell);
 const t=(k==='protection from evil'?allies(s):group(s)).find(x=>x.id===o.target);
 const plan=resolved||choices(s,lines,h,o.spell,t);
 check(!plan.why,plan.why);
 let targets=plan.targets;
 if(k==='hold person'&&!resolved){
  check(Number.isInteger(o.count)&&o.count>=1&&o.count<=targets.length,'Choose a valid number of persons.');
  targets=targets.slice(0,o.count);
 }
 note(s,h.name+' casts '+k+'.');
 if(k==='sleep'){
  const bands=new Map();
  for(const f of targets){
   const hd=monHD(ADNDMonsters.get(f.type)),key=SPB.sleepBand(hd).key;
   if(!bands.has(key))bands.set(key,{hd,list:[]});
   bands.get(key).list.push(f);
  }
  targets=[];
  for(const {hd,list} of bands.values()){
   const cap=SPB.sleepCreatureCapacity(hd);
   note(s,'Sleep · '+cap.band.label+' · capacity '+cap.count);
   targets.push(...list.slice(0,cap.count));
  }
 }
 for(const p of targets){
  if(k==='sleep'){
   const M=ADNDMonsters.get(p.type),chance=ADNDChargen.RACIAL_ABILITIES[ADNDChargen.ancestry(M)]?.sleepCharmResist;
   if(chance&&dice(100)<=chance){note(s,p.name+' resisted Sleep.');continue}
  }
  if(k==='hold person'){
   const mod=plan.mods[o.count-1],roll=dice(20),need=monSave({...p,M:ADNDMonsters.get(p.type)});
   const saved=roll+mod>=need;
   note(s,p.name+' · save d20 '+roll+' ('+(mod>0?'+':'')+mod+') vs '+need+(saved?' · saved':' · failed'));
   if(saved)continue;
  }
  const e=applyShared(s,p,k,h.id,plan.duration);
  note(s,p.name+' · '+k+' · '+(e.until-b.round)+' rounds');
 }
}
function threatened(s,lines,h){
 return group(s).some(x=>!helplessFoe(s,x)&&distance(x,h)<=2.05&&clear(lines,h,x));
}
// Journal only resolved effects in the same transaction as the attack.
// The sequence lets each client consume new events once, including rapid blows.
function impact(s,t,n){
 if(!Number.isFinite(n))return;
 s.impactSeq=(s.impactSeq||0)+1;
 (s.impacts??=[]).push({seq:s.impactSeq,floor:s.floor,...pos(t),party:s.heroes.includes(t)||company(s).includes(t),n});
 if(s.impacts.length>32)s.impacts.shift();
}
function parryValue(s,h){
 const armed=!h.kit?.rangeOnly&&!['Fists','Open hand'].includes(h.weapon);
 return Math.max(0,(h.kit?.parry||0)+(armed?strengthAt(s,h)[3]:0));
}
function strikeTarget(s,a,b,th,hit,what,ranged){
 let ac=b.ac;
 if(has(s,b,'shield'))ac=Math.min(ac,(ranged?(/axe|javelin|spear|rock|dart|knife/i.test(what)?2:3):4)+(b.dex||0));
 hit+=strengthAt(s,a,ranged)[1];
 if(has(s,a,'bless'))hit++;
 if(has(s,b,'protection from evil')&&a.type&&evil({M:ADNDMonsters.get(a.type)}))hit-=2;
 const defence=planOf(s,b);
 if(!ranged&&defence?.key==='parry')hit-=parryValue(s,b);
 if(defence?.charging||s.battle?.rushing?.includes(b.id))ac+=b.dex<0?-b.dex:1;
 return {gate:campaignTarget(th,ac-(b.guard?2:0)),hit};
}
function strike(s,a,b,th,modifier,dmg,bonus,what,ranged=false,multiple=1){
 const {gate,hit}=strikeTarget(s,a,b,th,modifier,what,ranged);
 const roll=dice(20),ok=attackHits(gate,roll,roll+hit);
 const mighty=a.kit?.fighter>=8&&!ranged?Math.max(0,hit-gate.need):0;
 const damage=ok?multiple*Math.max(1,ADNDMonsters.rollDice(dmg)+bonus+strengthAt(s,a,ranged)[2]+mighty):0;
 impact(s,b,damage);
 b.hp=Math.max(0,b.hp-damage);
 if(damage&&what==='bite'&&a.type&&ADNDMonsters.get(a.type)?.disease&&dice(100)<=ADNDMonsters.get(a.type).disease){
  if(!b.savePPD)note(s,b.name+' · GM resolution · save vs poison or contract serious disease.');
  else{
   const ward=has(s,b,'protection from evil')&&evil({M:ADNDMonsters.get(a.type)})?2:0;
   const result=ADNDProtection.save(dice(20),b.savePPD,{extraSave:b.gear||0},{
    Stalwart:b.stalwart||0,familiar:b.familiar||0,protection:ward
   });
   note(s,b.name+' · Rat bite · save vs poison '+result.text.replace(/<[^>]+>/g,'')+
    (result.ok?' · saved':' · serious disease — GM resolution required.'));
  }
 }
 note(s,a.name+' → '+b.name+' · '+what+' · d20 '+roll+(hit?' ('+(hit>0?'+':'')+hit+')':'')+' vs '+gate.need+(ok?' · '+damage+' damage'+(!b.hp?' · down':''):' · miss'));
 return damage;
}
function award(s,enc){
 applyDoses(s,true);
 const g=enc.groups.find(x=>x.id===s.battle.group),dead=s.monsters.filter(f=>f.group===g.id&&!f.departed);
 const players=s.heroes.filter(h=>h.active),loot=ADNDTreasure.empty();
 let xp=0;
 const roll=spec=>{for(const z of [spec].flat())if(z)ADNDTreasure.rollClass(z,null,loot)};
 for(const f of dead){
  const M=ADNDMonsters.get(f.type);
  xp+=ADNDMonsters.xpFor(f.type,f.max);roll(M.loot?.carried);
  for(const h of players)h.kills[M.name]=(h.kills[M.name]||0)+1;
 }
 if(dead.length&&!s.monsters.some(f=>f.group===g.id&&f.departed)&&g.lair&&g.hoard)roll(ADNDMonsters.get(dead[0].type).loot?.lair);
 const share=(n,i)=>Math.floor(n/players.length)+Number(i<n%players.length);
 note(s,g.name+' encounter ended · '+xp+' XP total');
 players.forEach((h,i)=>{
  h.xp+=share(xp,i);const line=[];
  for(const [k,n] of Object.entries(loot.coins)){
   const amount=share(n,i);if(amount){h.coins[k]=(h.coins[k]||0)+amount;line.push(amount+' '+k)}
  }
  loot.items.forEach((item,j)=>{if(j%players.length===i){h.items.push(item);line.push(item.name||item.kind)}});
  note(s,h.name+' · '+share(xp,i)+' XP'+(line.length?' · '+line.join(', '):''));
 });
 for(const h of players){thrownEnd(h,true);delete h.guard}
 s.battle=null;
}
// Only authored encounter members can cast. Attach once, including for older
// expeditions entering a new fight. Spent preparations survive withdrawal.
const casterRoles={
 acolyte:{name:'Bandit acolyte',level:3,book:['hold person','cure light wounds','bless']},
 apprentice:{name:'Apprentice mage',level:2,book:['shield','magic missile']}
};
function beginBattle(s,map,enc,f,initiator){
 const g=enc.groups.find(x=>x.id===f.group);
 const ambusher=initiator&&awareness.concealed(f,initiator);
 s.battle={group:f.group,round:0};
 if(s.modifierBase>0)s.battle.effectBase=s.modifierBase+s.rounds-1;
 if(ambusher)s.battle.concealed=true;
 if(initiator)s.battle.prepared=true;
 if(awareness.state(f)!=='Unaware')s.battle.wary=true;
 awareness.set(foes(s),f,'Alerted');
 for(const h of living(s))h.sneak=false;
 for(const [i,m] of g.members.entries()){
  if(!own(casterRoles,m.sharedCaster))continue;
  const p=group(s).find(x=>x.id===g.id+'-'+i&&x.type===m.type);
  if(!p||p.casting)continue;
  const role=casterRoles[m.sharedCaster];
  p.name=role.name+' '+(i+1);
  p.casting={level:role.level,book:role.book.slice()};
 }
 note(s,g.intro);
 if(g.members.some(m=>ADNDMonsters.get(m.type)?.fearFire))note(s,'GM · Giant rats flee fire and avoid strong parties unless commanded to fight.');
 openFight(s,map);
}
function spellDefence(c){
 let save=+c.saveSpell,mental=0;
 if(!save){
  const levels=trainedLevels(c);
  for(const [i,cls] of clsList(c).entries()){
   try{
    const n=RULES.getSavingThrows(cls,levels[i])[4];
    if(n>0&&(!save||n<save))save=n;
   }catch{}
  }
 }
 const wis=+c.wis||10;
 try{mental=wis>=19?5:RULES.getWisdomDisplayProfile(wis).magicalAttackAdjustment}catch{}
 const gear=protectionOf(c);
 return {savePPD:+c.savePPD||null,saveSpell:save||15,mental:+mental||0,gear:(gear.ringSave||0)+(gear.extraSave||0),
  stalwart:ADNDChargen.stalwartBonus(c),familiar:famSaveBonus()};
}
const held=(s,p)=>has(s,p,'hold person');
const spellTitle=k=>k.replace(/\b[a-z]/g,l=>l.toUpperCase());
const castingLine=(f,k,t)=>f.name+' prepares '+spellTitle(k)+' → '+t.name;
function blessTargets(s,lines,f){
 return group(s).filter(p=>!helplessFoe(s,p)&&distance(p,f)<=5&&clear(lines,f,p)&&
  !allies(s).some(h=>!held(s,h)&&distance(h,p)<=2.05&&clear(lines,p,h)));
}
// Carry unfinished spells forward without preparing another spell.
function declareCasts(s,map){
 const b=s.battle,lines=barriers(map,s),party=allies(s);
 if(!b.phase)b.casts=[];
 for(const f of group(s)){
  if(b.casts.some(c=>c.id===f.id))continue;
  if(!f.casting?.book.length||helplessFoe(s,f))continue;
  const foes=party.filter(p=>!held(s,p)&&clear(lines,f,p)).sort((a,z)=>distance(a,f)-distance(z,f));
  for(const [i,k] of f.casting.book.entries()){
   let t;
   if(k==='hold person'){
    // Never deliberately lock down the last free player.
    const free=living(s).filter(p=>!held(s,p)&&!b.casts.some(c=>c.key===k&&c.target===p.id));
    if(free.length>1)t=foes.find(p=>free.includes(p)&&distance(f,p)<=12);
   }else if(k==='magic missile')t=foes.find(p=>distance(f,p)<=12+2*f.casting.level);
   else if(k==='shield'&&!has(s,f,k))t=f;
   else if(k==='cure light wounds')t=group(s).filter(p=>p.hp<p.max&&distance(p,f)<=2&&clear(lines,f,p))
    .sort((a,z)=>(z.max-z.hp)-(a.max-a.hp))[0];
   else if(k==='bless'&&blessTargets(s,lines,f).some(p=>!has(s,p,k)))t=f;
   if(!t)continue;
   f.casting.book.splice(i,1);
   b.casts.push({id:f.id,key:k,target:t.id,hp:f.hp});
   note(s,castingLine(f,k,t));break;
  }
 }
}
function breakCasts(s){
 for(const c of s.battle.casts||[]){
  const f=s.monsters.find(x=>x.id===c.id);
  if(!c.broken&&(f.hp<c.hp||helplessFoe(s,f))){
   c.broken=true;
   note(s,f.name+' lost '+spellTitle(c.key)+' · interrupted.');
  }
 }
}
function resolveCasts(s,map,due){
 const b=s.battle,lines=barriers(map,s);
 for(const c of due||b.casts||[]){
  if(due)c.done=true;
  if(c.broken)continue;
  const f=s.monsters.find(x=>x.id===c.id),k=c.key;
  if(!f)continue;
  const L=f.casting.level,hostile=k==='hold person'||k==='magic missile';
  const t=(hostile?allies(s):group(s)).find(x=>x.id===c.target);
  const reach=k==='hold person'?12:k==='magic missile'?12+2*L:2;
  if(!t||!clear(lines,f,t)||distance(f,t)>reach){
   note(s,f.name+' lost '+spellTitle(k)+' · target gone or out of sight or range.');continue;
  }
  const label=f.name+' casts '+spellTitle(k)+' → '+t.name;
  const apply=(p,n)=>{
   applyShared(s,p,k,f.id,n+(due?0:1));
   note(s,p.name+' · '+spellTitle(k)+' · '+n+' rounds');
  };
  if(k==='hold person'){
   const roll=dice(20),mod=holdMods({cls:'cleric'})[0],wis=t.mental||0,need=t.saveSpell||15;
   const ward=has(s,t,'protection from evil')&&evil({M:ADNDMonsters.get(f.type)})?2:0;
   const result=ADNDProtection.save(roll,need,{extraSave:t.gear||0},{
    'single target':mod,Wisdom:wis,Stalwart:t.stalwart||0,familiar:t.familiar||0,protection:ward
   });
   note(s,label+' · save '+result.text.replace(/<[^>]+>/g,'')+(result.ok?' · saved':' · failed'));
   if(!result.ok){delete t.guard;apply(t,4+L)}
  }else if(k==='magic missile'){
   const n=Math.ceil(L/2),damage=ADNDMonsters.rollDice(n+'d4')+n;
   impact(s,t,damage);t.hp=Math.max(0,t.hp-damage);note(s,label+' · '+damage+' damage'+(!t.hp?' · down':''));
  }else if(k==='cure light wounds'){
   const gain=Math.min(t.max-t.hp,dice(8));if(gain)impact(s,t,-gain);t.hp+=gain;note(s,label+' · +'+gain+' HP');
  }else if(k==='shield'){note(s,label);apply(f,5*L)}
  else if(k==='bless'){
   const allies=blessTargets(s,lines,f);
   note(s,f.name+' casts Bless · '+allies.length+' eligible');
   for(const p of allies)apply(p,6);
  }
  if(due)interrupts(s);
 }
 if(!due){b.casts=[];checkDefeat(s)}
}
function enemies(s,map,actors){
 const lines=barriers(map,s);
 for(const f of actors?s.monsters.filter(x=>actors.includes(x.id)):group(s)){
  if(helplessFoe(s,f)||s.battle.casts?.some(c=>c.id===f.id))continue;
  const targets=allies(s);if(!living(s).length)break;
  const M=ADNDMonsters.get(f.type),reach=t=>distance(t,f)<=2.05&&clear(lines,t,f);
  let target=targets.filter(reach).sort((a,b)=>distance(a,f)-distance(b,f))[0];
  if(!target){
   const near=targets.find(t=>M.ranged&&distance(t,f)<=M.ranged.squares&&clear(lines,t,f));
   if(near){strike(s,f,near,monThac0(M),0,M.ranged.dmg,0,M.ranged.name,true);continue}
   const b=s.battle;
   if(b?.plans&&s.heroes.some(x=>x.kit)&&f.hp&&M.attacks[0]?.weapon&&!(recoveringWeapon(s,f,'charge'))){
    const t=targets.filter(x=>clear(lines,f,x)).sort((a,z)=>distance(f,a)-distance(f,z))[0];
    if(t){
     const end=approach(s,map,f,t,Math.floor(M.move*2/5));
     if(end?.steps){rush(s,map,f,t,end,M);continue}
    }
   }
   const next=paths(map,s,f,18).find(p=>targets.some(t=>distance(p,t)<=1.5&&clear(lines,p,t)));
   if(next){
    let step=next;while(step.steps>Math.max(1,opening(s.battle)?segmentSquares(M.move||60):Math.floor(M.move/5)))step=step.prev;
    Object.assign(f,pos(step));note(s,f.name+' closes.');
   }
   continue;
  }
  // One adjacent guard may take a melee attack on behalf of its ward.
  const cover=targets.find(a=>a.order==='guard'&&a.target===target.id&&!held(s,a)&&reach(a)&&distance(a,target)<=1.5&&clear(lines,a,target));
  if(cover){note(s,cover.name+' shields '+target.name+'.');target=cover}
  monsterMelee(s,f,target,M);
 }
 if(!actors)checkDefeat(s);
}
function checkDefeat(s){
 if(!living(s).length){
  note(s,'Party defeated. Return to the entrance and recover.');
  for(const h of s.heroes)if(h.active){thrownEnd(h,false);h.hp=1;h.active=false;h.defeats++;delete h.guard}
  s.battle=null;
 }
}
// D6. A saved D5 fight finishes using its original turn order. New fights
// store declarations and the segment cursor in the leader's transaction.
function castTime(k,cls){
 switch(spellKey(k)){
  case 'bless':return 10;
  case 'hold person':return cls==='cleric'?5:3;
  case 'protection from evil':return cls==='cleric'?4:1;
  case 'cure light wounds':return cls==='druid'?4:5;
  case 'cure serious wounds':return cls==='druid'?6:7;
  case 'cure critical wounds':return 8;
  default:return 1;
 }
}
const timing=(key,cls)=>{
 const n=castTime(key,cls);return n===10?'1 round':n===1?'1 segment':n+' segments';
};
const tick=b=>opening(b)?b.seg-b.ambush.max:(b.round-1)*10+b.seg;
const dueText=(n,b)=>n<=0?'Surprise '+(n+b.ambush.max):'R'+Math.ceil(n/10)+' · S'+((n-1)%10+1);
const pending=b=>[...b.casts,...b.partyCasts].filter(c=>!c.broken&&!c.done);
function declarePlayer(s,lines,h,o){
 const b=s.battle,k=o.spell;
 check(typeof k==='string'&&own(h.slots,k)&&h.slots[k].n>0,'No use remaining.');
 const key=spellKey(k),ally=spells[key]||key==='protection from evil';
 const t=ally?allyById(s,o.target):group(s).find(p=>p.id===o.target);
 const c={id:h.id,key,spell:k,hp:h.hp,target:h.id,ct:castTime(k,h.slots[k].cls)};
 if(spells[key]||key==='magic missile'){
  check(!ally||t?.active,'Choose an expedition member.');
  const why=targetReason(lines,b,h,t,ally?'heal':key);check(!why,why);
  c.target=t.id;
 }else{
  const plan=choices(s,lines,h,k,t);check(!plan.why,plan.why);
  if(key==='hold person'){
   check(Number.isInteger(o.count)&&o.count>0&&o.count<=plan.targets.length,'Invalid target count.');
   c.count=o.count;c.ids=plan.targets.slice(0,o.count).map(p=>p.id);
  }
  if(key==='sleep')c.point=pos(t);
  if(!['bless','shield'].includes(key))c.target=t.id;
 }
 b.partyCasts.push(c);
 h.slots[k].n--;h.spent[k]=(h.spent[k]||0)+1;
 note(s,h.name+' declares '+spellTitle(key)+' · '+timing(k,h.slots[k].cls));
}
function playerRelease(s,map,c){
 const b=s.battle,h=member(s,c.id),k=c.key,lines=barriers(map,s);
 const heal=spells[k],t=heal?allyById(s,c.target):group(s).find(f=>f.id===c.target);
 const miss=why=>note(s,h.name+' · '+spellTitle(k)+' lost · '+why);
 if(heal||k==='magic missile'){
  const why=targetReason(lines,b,h,t,heal?'heal':k);
  if(why)return miss(why);
  if(heal){
   const gain=Math.min(t.max-t.hp,ADNDMonsters.rollDice(heal[0]+'d8')+heal[1]);
   if(gain)impact(s,t,-gain);t.hp+=gain;t.bound=false;t.bleed=0;note(s,h.name+' · '+k+' · '+t.name+' +'+gain+' HP');
  }else{
   const n=Math.ceil(h.slots[c.spell].level/2),damage=ADNDMonsters.rollDice(n+'d4')+n;
   impact(s,t,damage);t.hp=Math.max(0,t.hp-damage);note(s,h.name+' · magic missile · '+t.name+' −'+damage+' HP');
  }
  return;
 }
 const anchor=c.point||(k==='protection from evil'?allyById(s,c.target):t);
 let plan=choices(s,lines,h,c.spell,anchor,!!c.point);
 if(c.ids){
  const slot=h.slots[c.spell],range=slot.cls==='cleric'?12:24;
  const targets=group(s).filter(p=>c.ids.includes(p.id)&&!helplessFoe(s,p)&&distance(h,p)<=range&&clear(lines,h,p));
  if(!targets.length)return miss('No declared targets in reach');
  plan={targets,mods:holdMods(slot),duration:slot.cls==='cleric'?4+slot.level:2*slot.level};
 }
 if(plan.why)return miss(plan.why);
 enchant(s,lines,h,c,plan);
}
function interrupts(s){
 const b=s.battle;
 for(const c of pending(b)){
  if(c.due<=tick(b))continue; // simultaneous actions still land
  const p=c.spell?member(s,c.id):s.monsters.find(f=>f.id===c.id);
  // Healing can raise HP above the value recorded at declaration.
  if(p.hp>c.hp)c.hp=p.hp;
  if(p.hp<c.hp||helplessFoe(s,p)){
   c.broken=true;
   note(s,dueText(tick(b),b)+' · '+p.name+' lost '+spellTitle(c.key)+' · interrupted before '+dueText(c.due,b));
  }
 }
}
// Surprise precedes round one. Number the last opening segment zero on
// the spell clock so positive deadlines still use D6 round coordinates.
const opening=b=>!!b?.ambush&&b.round===0;
const segmentSquares=feet=>Math.max(1,Math.round(feet/50));
const caught=(b,h)=>opening(b)&&b.seg<=b.ambush.delays[h.id];
function openFight(s,map){
 const b=s.battle,party=living(s);
 const chance=Math.max(2,...group(s).map(f=>ADNDMonsters.get(f.type).surprise||2));
 const ours=dice(6),theirs=dice(6);
 const base=ours<=chance&&!b.prepared&&!party.some(p=>p.scout)?ours:0;
 const quiet=b.concealed||party.every(p=>p.lightfoot&&!p.escort);
 if(b.prepared&&!b.concealed)note(s,'You saw them before engaging. Your party is prepared.');
 if(b.concealed)note(s,'Concealed opener · party prepared, surprise enemies on 1–4.');
 if(b.wary)note(s,'Warned enemies cannot be surprised.');
 const foes=!b.wary&&theirs<=(quiet?4:2)?theirs:0;
 const delays=Object.fromEntries(party.map(p=>[p.id,base?Math.max(0,base-(p.reaction||0)):0]));
 const max=Math.max(foes,...Object.values(delays));
 note(s,'Surprise · party d6 '+ours+(b.prepared?' (prepared)':party.some(p=>p.scout)?' (brownie warning)':' (1–'+chance+')')+
  ' / enemies d6 '+theirs+(b.wary?' (alerted)':' (1–'+(quiet?4:2)+')'));
 b.ambush={ours,theirs,delays,max,foes};
 b.seg=0;b.effects=[];b.casts=[];b.partyCasts=[];b.skip=[];
 note(s,party.map(p=>p.name+' '+delays[p.id]).join(' · ')+' · enemies '+foes+' segments surprised');
 if(!nextOpening(s,map))declarations(s,map);
}
function startOpeningSpell(b,c){
 c.start=tick(b);
 const ct=c.ct||castTime(c.key,'cleric');
 c.due=ct===10?b.seg:c.start+ct-1;
}
function nextOpening(s,map){
 const b=s.battle;
 while(++b.seg<=b.ambush.max){
  expire(s);
  b.phase='act';b.moved=false;
  b.partyCasts=b.partyCasts.filter(c=>!c.done&&!c.broken);
  b.casts=b.casts.filter(c=>!c.done&&!c.broken);
  b.queue=living(s).filter(p=>!caught(b,p)&&!held(s,p)&&!b.partyCasts.some(c=>c.id===p.id)).map(p=>p.id);
  b.foeTurn=[];
  if(b.seg>b.ambush.foes){
   declareCasts(s,map);
   for(const c of b.casts)if(c.start==null)startOpeningSpell(b,c);
   b.foeTurn=group(s).filter(f=>!helplessFoe(s,f)&&!b.casts.some(c=>c.id===f.id)).map(f=>f.id);
  }
  if(!b.queue.length&&!b.foeTurn.length&&!company(s).some(a=>a.hp&&!held(s,a)&&b.seg>b.ambush.delays[a.owner])&&!pending(b).some(c=>c.due===tick(b)||c.start===tick(b))){
   note(s,'Surprise '+b.seg+' · no actions');continue;
  }
  const names=b.queue.map(id=>member(s,id).name);
  if(b.foeTurn.length||b.casts.some(c=>c.start===tick(b)))names.push('enemies');
  note(s,'Surprise '+b.seg+' of '+b.ambush.max+' · '+(names.join(', ')||'spell completion'));
  if(!b.queue.length){b.phase='step';b.queue=[living(s)[0].id]}
  return true;
 }
 return false;
}
// Compare actual opponents only. A natural attack has no speed factor.
function speedPair(s,h,f){
 const b=s.battle;
 if(!b?.phase||opening(b)||unarmed(s,h)||b.seg!==b.enemy||!b.foeTurn?.includes(f.id)||h.speed==null)return null;
 const weapon=ADNDMonsters.get(f.type).attacks[0]?.weapon;
 const speed=weapon&&eqWeapon(weapon)?.speedFactor;
 return speed==null?null:{pc:h.speed,foe:speed};
}
function tiedMelee(s,h,f,damage){
 const b=s.battle,pair=speedPair(s,h,f);
 const takeAction=()=>{b.foeTurn=b.foeTurn.filter(id=>id!==f.id)};
 if(pair){
  note(s,'Speed · '+h.name+' '+pair.pc+' / '+f.name+' '+pair.foe+' · '+
   (pair.pc===pair.foe?'simultaneous':(pair.pc<pair.foe?h:f).name+' first'));
  if(pair.foe<pair.pc){
   takeAction();
   monsterMelee(s,f,h,ADNDMonsters.get(f.type));
   if(!h.hp){note(s,h.name+' loses the slower attack.');return}
  }
 }
 strike(s,h,f,h.th,h.hit,damage,h.bonus,h.weapon);
 if(pair&&pair.pc<pair.foe&&!f.hp){
  takeAction();note(s,f.name+' loses the slower attack.');
 }
}
function monsterMelee(s,f,target,M,hit=0,multiple=1){
 if(M.gmAttack)return note(s,f.name+' · GM resolution · '+M.gmAttack);
 for(const a of M.attacks){
  if(!target.hp)break;
  if(!strike(s,f,target,monThac0(M),hit,a.dmg,0,a.name,false,multiple))continue;
  if(M.gmEffect)note(s,target.name+' · GM resolution · '+M.gmEffect);
  if(a.poison==='death'){
   // Shared heroes only track HP down to zero. Leave permanent death to the GM.
   if(!target.savePPD)return note(s,target.name+' · GM resolution · save vs poison or die.');
   const result=ADNDProtection.save(dice(20),target.savePPD,{extraSave:target.gear||0},{
    Stalwart:target.stalwart||0,familiar:target.familiar||0,venom:a.poisonSave||0,
    protection:has(s,target,'protection from evil')&&evil({M})?2:0
   });
   note(s,target.name+' · save vs poison '+result.text.replace(/<[^>]+>/g,'')+
    (result.ok?' · saved':' · deadly venom — GM must resolve death.'));
   if(!result.ok)return;
  }
 }
}
function declarations(s,map){
 const b=s.battle;
 if(b.round)for(const t of s.heroes)if(t.active&&!t.hp&&!t.bound&&t.arms&&(t.bleed||0)<10){
  t.bleed=(t.bleed||0)+1;
  note(s,t.name+(t.bleed===10?' needs recovery at the entrance.':' bleeding · '+t.bleed+'/10'));
 }
 b.round++;s.rounds++;advanceLights(s);b.seg=0;b.phase='declare';b.moved=false;
 b.pc=b.enemy=0;b.skip=[];b.surprise=0;
 b.plans=[];b.reacted=[];b.braced=[];b.rushing=[];b.turned??=[];b.up=living(s).map(h=>h.id);
 for(const x of living(s))delete x.guard;
 expire(s);
 b.partyCasts=(b.partyCasts||[]).filter(c=>!c.done&&!c.broken);
 b.casts=(b.casts||[]).filter(c=>!c.done&&!c.broken);
 note(s,'Round '+b.round+' · declarations');
 declareCasts(s,map);
 b.queue=living(s).filter(p=>!held(s,p)&&!b.partyCasts.some(c=>c.id===p.id)&&
  (p.kit||Object.values(p.slots).some(z=>z.n>0))).map(p=>p.id);
 if(!b.queue.length)initiative(s,map);
}
function initiative(s,map){
 const b=s.battle;
 b.pc=dice(6);b.enemy=dice(6);
 schedule(s);
 for(const f of group(s))if(b.plans?.some(p=>p.key==='charge'&&p.target===f.id)&&weaponOf(f)?.settable&&!b.casts.some(c=>c.id===f.id)){
  b.braced.push(f.id);note(s,f.name+' sets against a charge.');
 }
 note(s,'R'+b.round+' · party S'+b.pc+' / enemies S'+b.enemy+(b.pc===b.enemy?' · simultaneous':''));
 for(const c of pending(b)){
  if(c.due)continue;
  c.start=tick(b)+(c.spell?b.pc:b.enemy);
  const ct=c.ct||castTime(c.key,'cleric');
  c.due=c.start+(ct===10?10:ct-1);
  const p=c.spell?member(s,c.id):group(s).find(f=>f.id===c.id);
  note(s,p.name+' · '+spellTitle(c.key)+' · S'+(c.start-tick(b))+' → '+dueText(c.due,b));
 }
 seekSegment(s,map);
}
function seekSegment(s,map){
 const b=s.battle;
 while(++b.seg<=10){
  expire(s);
  const time=tick(b);
  const acting=living(s).filter(p=>!held(s,p)&&!b.skip.includes(p.id)&&!b.partyCasts.some(c=>c.id===p.id)&&
   (planOf(s,p)?.segs||[b.pc]).includes(b.seg));
  if(!acting.length&&b.seg!==b.enemy&&b.seg!==b.pc&&!b.doses?.some(d=>d.due===time)&&!pending(b).some(c=>c.due===time))continue;
  b.moved=false;
  b.queue=acting.map(p=>p.id);
  for(const h of acting)contingency(s,map,h);
  b.foeTurn=b.seg===b.enemy?group(s).filter(f=>!b.reacted?.includes(f.id)&&!b.braced?.includes(f.id)&&!helplessFoe(s,f)&&!b.casts.some(c=>c.id===f.id)).map(f=>f.id):[];
  // Keep a party checkpoint even if everyone is held.
  if(!acting.length&&b.seg!==b.pc&&!b.foeTurn.length&&!b.doses?.some(d=>d.due===time)&&!pending(b).some(c=>c.due===time||c.start===time))continue;
  b.phase=b.queue.length?'act':'step';
  for(const c of pending(b).filter(c=>c.start===time)){
   const p=c.spell?member(s,c.id):s.monsters.find(f=>f.id===c.id);
   note(s,dueText(time)+' · '+p.name+' begins '+spellTitle(c.key));
  }
  if(b.phase==='step')b.queue=[(living(s).find(p=>!held(s,p))||living(s)[0]).id];
  return true;
 }
 return false;
}
function segmentNext(s,map,enc){
 const b=s.battle;
 if(b.phase==='declare'){
  b.queue.shift();if(!b.queue.length)initiative(s,map);return;
 }
 if(b.phase==='act'){
  const p=b.plans?.find(p=>p.id===b.queue[0]);if(p)p.acted=true;
 }
 b.queue.shift();b.moved=false;
 b.queue=b.queue.filter(id=>member(s,id).hp>0);
 interrupts(s);
 if(b.queue.length&&group(s).length&&living(s).length)return;
 b.queue=[];
 note(s,dueText(tick(b),b)+' · resolve');
 if(living(s).length&&group(s).length)actCompany(s,map);
 interrupts(s);
 if(b.foeTurn.length)enemies(s,map,b.foeTurn);
 interrupts(s);
 const due=pending(b).filter(c=>c.due===tick(b));
 for(const c of due.filter(x=>x.spell)){playerRelease(s,map,c);c.done=true;interrupts(s)}
 resolveCasts(s,map,due.filter(x=>!x.spell));
 applyDoses(s);
 interrupts(s);
 if(!living(s).length)return checkDefeat(s);
 if(!group(s).length)return award(s,enc);
 if(!(opening(b)?nextOpening(s,map):seekSegment(s,map)))declarations(s,map);
}
function round(s,map,first=false){
 const b=s.battle;b.round++;s.rounds++;advanceLights(s);expire(s);
 let pc=dice(6),enemy=dice(6);
 while(pc===enemy){pc=dice(6);enemy=dice(6)}
 b.first=enemy<pc;
 if(first){
  const surprise=ADNDMonsters.get(group(s)[0].type).surprise||2;
  const ours=dice(6),theirs=dice(6);
  note(s,'Surprise · party '+ours+' / enemies '+theirs);
  if((ours<=surprise)!==(theirs<=2))b.first=ours<=surprise;
 }
 note(s,'Round '+b.round+' · initiative '+pc+' / '+enemy+' · '+(b.first?'enemies':'party')+' first');
 declareCasts(s,map);
 if(b.first)enemies(s,map);
 if(s.battle){
  const free=living(s).filter(h=>!held(s,h));
  b.queue=(free.length?free:[living(s)[0]]).map(h=>h.id);b.moved=false;
  for(const p of living(s))if(held(s,p))note(s,p.name+' is held and cannot act.');
 }
}
function next(s,map,enc){
 const b=s.battle;
 breakCasts(s);
 if(!group(s).length)return award(s,enc);
 b.queue.shift();b.moved=false;
 if(!b.queue.length){
  if(!b.first)enemies(s,map);
  if(s.battle)resolveCasts(s,map);
  if(s.battle)round(s,map);
 }
}
function engage(s,map,enc,actor,noise=0){
 const lines=barriers(map,s),list=foes(s),floor=level(map,s);
 let stop=false;
 for(const h of living(s)){
  if(actor&&h!==actor)continue;
  const seen=new Set();
  const near=list.filter(f=>clear(lines,f,h)).sort((a,b)=>distance(h,a)-distance(h,b));
  for(const f of near){
   if(seen.has(f.group))continue;
   seen.add(f.group);
   const g=enc.groups.find(x=>x.id===f.group);if(!g)continue;
   const dark=floor.dark&&!allLights(s,map).some(l=>illuminates(l,h,lines));
   const result=awareness.detect(list,f,h,g.aggro*5,distance(h,f)*5,dark,noise,dice);
   if(!result)continue;
   note(s,h.name+' · '+(living(s).some(p=>visibleTo(s,map,lines,p,f))?f.name+' · ':'')+result.text);
   if(result.fight){beginBattle(s,map,enc,f);return true}
   stop||=result.stop;
  }
 }
 return stop;
}
// Render and resolve the same reach, obstruction and casting checks.
function targetReason(lines,b,h,t,kind){
 if(!t)return 'Choose a target';
 const magic=kind==='magic missile',heal=kind==='heal';
 if(magic&&!b)return 'Combat only';
 if((magic||heal)&&b?.moved)return 'Cast before moving';
 if(heal&&!t.hp&&t.bleed>=10)return 'Return to the entrance for recovery';
 if(heal&&t.hp>=t.max)return 'Full HP';
 if(!clear(lines,h,t))return 'Line blocked';
 const feet=magic?60+10*h.slots['magic missile'].level:10;
 if(distance(h,t)>(kind==='attack'?2.05:feet/5))return 'Out of reach · '+feet+' ft maximum';
 return '';
}
const moveLimit=(b,h,plan)=>opening(b)?segmentSquares(h.move*10):plan?fullMove(h):b?Math.max(1,Math.floor(h.move/2)):h.sneak?6:12;
function act(s,map,enc,id,uid,o,leader){
 const defeats=new Map(s.heroes.map(h=>[h.id,h.defeats||0]));
 const battle=s.battle,walker=member(s,id),before=walker&&pos(walker);
 advanceLights(s);
 if(o.kind!=='join')fixedLights(s,map);
 const result=reduceOrder(s,map,enc,id,uid,o,leader);
 if(o.kind==='join'||o.kind==='stairs'||o.kind==='addWatch')fixedLights(s,map);
 if(battle!==s.battle||o.kind==='stairs'||!living(s).length)resetWalk(s);
 if(before&&battle&&o.kind==='move'&&distance(before,walker))walker.aim=Math.atan2(walker.y-before.y,walker.x-before.x);
 advanceLights(s);
 for(const h of s.heroes)for(const a of h.company||[]){
  if(battle&&!s.battle){
   delete a.guard;
   if(a.order!=='guard')a.target=null;
  }
  if(!h.active&&!a.hp){
   a.hp=1;a.recovery=true;a.recoveryEnd=lightMinute(s)+7*1440;
   note(s,a.name+' evacuated · seven days of recovery.');
  }
 }
 for(const h of s.heroes)if(h.defeats>(defeats.get(h.id)??h.defeats))h.recoveryEnd=lightMinute(s)+7*1440;
 root.GHHealth?.sharedRoster(s,lightMinute(s));
 if(!s.battle&&(battle||o.kind==='stairs'||o.kind==='join')){
  for(const h of living(s))if(h.escort)h.trail=null;
  for(const h of living(s))placeEscort(s,map,h);
 }
 return result;
}
function reduceOrder(s,map,enc,id,uid,o,leader){
 const h=member(s,id),b=s.battle,lines=barriers(map,s);
 if(o.kind==='join')return enlist(s,id,o.profile,map,uid);
 if(o.kind==='pass'){
  check(id===leader&&b,'Only the leader may pass an absent turn.');
  note(s,'Leader passed '+member(s,b.queue[0]).name+'’s turn.');
  if(b.phase==='declare')b.skip.push(b.queue[0]);
  return b.phase?segmentNext(s,map,enc):next(s,map,enc);
 }
 check(h?.active&&h.uid===uid,'Join the expedition first.');
 if(o.kind==='command')return companyOrder(s,map,h,o);
 // Upgrade only a legacy stock expedition, after an explicit leader order.
 // The two new groups are the only HP rolls. All prior records remain in place.
 if(o.kind==='addWatch'){
  check(id===leader&&h.hp&&!b&&!s.edition&&!s.watch&&map.id==='moathouse'&&s.floor==='1st-floor','The leader can add the expansion on the original ground floor outside combat.');
  const d=DungeonEditor.original(map,{scene:'moathouse',groups:enc.groups},SCENES.moathouse.start);
  const added=d.groups.filter(g=>['watch','nest'].includes(g.id));
  check(added.length===2&&!s.monsters.some(m=>m.floor==='2nd-floor'||['watch','nest'].includes(m.group)),'Existing custom encounters must be preserved.');
  s.monsters.push(...create(map,{groups:added},d.start).monsters);
  s.edition=d;s.editionNumber=0;s.watch={opened:[],attempts:[]};
  note(s,'The party added Bell of the Watch. Look for a satchel inside the courtyard gate.');
  return;
 }
 if(o.kind==='sneak'){
  check(!b&&h.hp>0,'Change pace outside combat.');
  h.sneak=!h.sneak;note(s,h.name+(h.sneak?' moves quietly at half speed.':' resumes normal movement.'));
  if(!h.sneak)engage(s,map,enc,h);
  return;
 }
 if(o.kind==='watch'){
  check(!b&&h.hp>0&&s.watch,'Explore outside combat first.');
  Moathouse.resolve(s,map,h,o.target,note,dice);
  return engage(s,map,enc,h,20);
 }
 if(o.kind==='utility'){
  check(h.hp>0&&own(utility,o.choice)&&(!b||b.phase==='act'&&b.queue[0]===h.id&&!held(s,h)&&planOf(s,h)?.key===o.choice),'Declare this action first.');
  utilityAction(s,map,h,o.choice,o.value);
  if(b)return segmentNext(s,map,enc);
  return engage(s,map,enc,h,o.choice==='door'?30:0);
 }
 if(o.kind==='leave'){
  check(!b,'Finish combat or withdraw together.');
  if(!h.hp){h.hp=1;h.defeats++}
  h.active=false;note(s,h.name+' returned to the entrance.');return;
 }
 if(o.kind==='retreat'){
  check(id===leader&&b,'Only the leader may withdraw the party.');
  for(const p of s.heroes.filter(p=>p.active)){
   thrownEnd(p,false);p.active=false;delete p.guard;if(!p.hp){p.hp=1;p.defeats++}
  }
  s.battle=null;note(s,'Party withdrew. Enemies retain their injuries.');return;
 }
 check(h.hp>0&&(!b||b.queue[0]===id),'Wait for your turn.');
 if(o.kind==='aim'){
  check(!b,'Combat already started.');
  const f=foes(s).find(t=>t.id===o.target);
  const why=openingReason(s,map,lines,h,f);check(!why,why);
  note(s,h.name+' takes aim at '+f.name+' · '+Math.round(distance(h,f)*5)+' ft.');
  beginBattle(s,map,enc,f,h);
  s.battle.openShot={id:h.id,target:f.id};return;
 }
 if(b?.phase==='step'){
  check(o.kind==='step','Advance the current segment.');
  return segmentNext(s,map,enc);
 }
 if(b?.phase==='declare'){
  if(o.kind==='cast'){delete h.guard;declarePlayer(s,lines,h,o)}
  else if(b.plans&&h.kit){
   check(['ready','plan'].includes(o.kind),'Declare an action first.');
   commitPlan(s,map,h,o);
  }else check(o.kind==='ready','Declare a spell or choose to act on initiative.');
  return segmentNext(s,map,enc);
 }
 if(opening(b)&&o.kind==='cast'){
  check(!b.moved,'Cast before moving.');
  delete h.guard;declarePlayer(s,lines,h,o);
  const c=b.partyCasts.at(-1);startOpeningSpell(b,c);
  note(s,h.name+' begins '+spellTitle(c.key)+' · lands '+dueText(c.due,b));
  return segmentNext(s,map,enc);
 }
 check(!b?.phase||o.kind!=='cast','Declare spells before initiative.');
 check(!held(s,h)||o.kind==='end','Held · wait for the spell to end.');
 const plan=planOf(s,h);
 if(plan){
  if(o.kind==='execute'){
   perform(s,map,h,o);return segmentNext(s,map,enc);
  }
  if(o.kind==='attack')check(['melee','wait'].includes(plan.key),'Melee was not declared.');
  if(o.kind==='move')check(!plan.moved&&['move','flee','melee','wait'].includes(plan.key),'Movement was not declared.');
  if(o.kind==='door')check(['move','melee','wait','door'].includes(plan.key),'Door use unavailable.');
  if(o.kind==='guard')check(['guard','melee','wait'].includes(plan.key),'End this action instead.');
 }
 if(opening(b)&&o.kind==='shoot'){
  shoot(s,lines,h,group(s).find(f=>f.id===o.target));return segmentNext(s,map,enc);
 }
 if(plan?.key!=='guard')delete h.guard;
 if(o.kind==='move'){
  check(!b||!b.moved,'Already moved. Attack, guard or end turn.');
  const limit=moveLimit(b,h,plan);
  let target=paths(map,s,h,limit).find(p=>p.x===o.x&&p.y===o.y);
  check(target?.steps,'Choose a closer, reachable empty square.');
  const near=plan?engaged(s,lines,h):[];
  const route=routeFor(s,lines,h,target,plan,near);
  check(route,'Stay within melee reach or declare Flee.');
  const {path,shift,flee}=route;
  if(plan){
   if(flee){
    for(const f of near){
     if(!h.hp)break;
     note(s,f.name+' strikes at a fleeing opponent (+4).');
     monsterMelee(s,f,h,ADNDMonsters.get(f.type),4-parryValue(s,h));
    }
   }
   if(h.hp)Object.assign(h,path.at(-1));
   if(shift){
    plan.moved=b.moved=true;note(s,h.name+' shifts and may attack.');return;
   }
   plan.segs=[];
   note(s,h.name+(h.hp?plan.key==='flee'?' flees.':' moves.':' falls during flight.'));
   return segmentNext(s,map,enc);
  }
  for(const t of path){
   if(!b){
    for(const p of living(s))if(p.trail&&distance(t,p.trail)<.7)p.trail=null;
    if(h.escort&&!h.company?.length)h.trail=pos(h);
   }
   const from=pos(h);
   h.aim=Math.atan2(t.y-from.y,t.x-from.x);
   Object.assign(h,t);
   if(!b){walkStep(s,h);followCompany(s,map,h,from)}
   if(!b)for(const p of living(s))if(p.escort&&!p.company?.length&&!p.trail)placeEscort(s,map,p);
   if(!b&&(engage(s,map,enc,h)||!h.active))break;
  }
  if(opening(b)){
   note(s,h.name+' moves '+path.length*5+' ft in surprise.');
   return segmentNext(s,map,enc);
  }
  if(b)b.moved=true;
  return;
 }
 if(o.kind==='stairs'){
  check(!b&&id===leader,'Only the leader can take the party upstairs or downstairs.');
  const t=stairs(map,s).find(x=>distance(x,h)<2);
  check(t&&allies(s).every(p=>distance(t,p)<5),'Gather everyone within 25 ft of the stairs.');
  s.floor=t.levels.find(l=>l!==s.floor);s.entry=pos(t);
  const party=s.heroes.filter(p=>p.active);
  for(const a of company(s)){a.x=-10;a.y=-10;}
  party.forEach(p=>p.active=false);
  for(const p of party){
   const spot=paths(map,s,t,5).find(x=>![...s.heroes.filter(p=>p.active),...foes(s)].some(y=>distance(x,y)<.7));
   check(spot,'Landing blocked.');Object.assign(p,pos(spot),{active:true});
   for(const a of p.company||[]){
    const at=paths(map,s,p,5).find(x=>x.steps&&!company(s).some(z=>distance(z,x)<.7));
    check(at,'No room for the company on the landing.');Object.assign(a,pos(at));
   }
  }
  note(s,'Party entered '+level(map,s).name);return engage(s,map,enc);
 }
 if(o.kind==='door'){
  const d=level(map,s).doors.find(x=>x.id===o.target);
  check(d&&d.kind!=='window'&&distance(h,middle(d))<=2&&clear(lines,h,middle(d)),'Move beside the door.');
  check(!d.secret||s.found[doorKey(s,d)],'Search for an entrance first.');
  check(!(s.watch?Moathouse.locked(s,d):d.locked),s.watch?'Locked. Use a cell key or the Pick Locks action.':'Locked.');
  s.doors[doorKey(s,d)]=!closed(s,d);note(s,h.name+(closed(s,d)?' closed':' opened')+' the door.');
 }else if(o.kind==='search'){
  check(!b,'Search outside combat.');
  let found=false;
  for(const d of level(map,s).doors)if(d.secret&&distance(h,middle(d))<=2&&clear(lines,h,middle(d))&&dice(6)===1){
   s.found[doorKey(s,d)]=true;found=true;
  }
  note(s,h.name+(found?' discovered a hidden door.':' found nothing.'));
 }else if(o.kind==='attack'){
  const f=foes(s).find(x=>x.id===o.target);
  check(f&&(!b||f.group===b.group),'Choose a living foe in this encounter.');
  const why=targetReason(lines,b,h,f,'attack');check(!why,why);
  if(!b){check(visibleTo(s,map,lines,h,f),'No clear view.');return beginBattle(s,map,enc,f,h)}
  const fists=unarmed(s,h)||h.kit?.rangeOnly;
  const damage=fists?'1d2':ADNDMonsters.get(f.type).size==='L'?h.large:h.dmg;
  if(fists)strike(s,h,f,h.th,h.fistHit||0,damage,h.fistDmg||0,'Fists');
  else if(!helplessFoe(s,f))tiedMelee(s,h,f,damage);
  else if(!threatened(s,lines,h)){
   impact(s,f,f.hp);f.hp=0;note(s,h.name+' finishes helpless '+f.name+'.');
  }else{
   const blow=Math.max(1,maxDice(damage)+h.bonus+strengthAt(s,h)[2]),hits=f.hp>blow?2:1;
   impact(s,f,hits*blow);f.hp=Math.max(0,f.hp-hits*blow);
   note(s,h.name+' strikes helpless '+f.name+' · '+hits+' × '+blow+' damage'+(!f.hp?' · down':''));
  }
 }else if(o.kind==='cast'){
  const k=o.spell;check(typeof k==="string"&&own(spells,spellKey(k))&&own(h.slots,k)&&h.slots[k]?.n>0&&!b?.moved,'No use remaining or already moved.');
  const heal=spells[k];
  if(heal){
   const p=allyById(s,o.target);
   check(p?.active,'Choose a party member.');
   const why=targetReason(lines,b,h,p,'heal');check(!why,why);
   const gain=Math.min(p.max-p.hp,ADNDMonsters.rollDice(heal[0]+'d8')+heal[1]);
   if(gain)impact(s,p,-gain);p.hp+=gain;p.bound=false;p.bleed=0;note(s,h.name+' · '+k+' · '+p.name+' +'+gain+' HP');
  }else if(k==='magic missile'){
   const f=group(s).find(x=>x.id===o.target),L=h.slots[k].level;
   const why=targetReason(lines,b,h,f,k);check(!why,why);
   const n=Math.ceil(L/2),damage=ADNDMonsters.rollDice(n+'d4')+n;
   impact(s,f,damage);f.hp=Math.max(0,f.hp-damage);note(s,h.name+' · magic missile · '+f.name+' −'+damage+' HP');
  }else enchant(s,lines,h,o);
  h.slots[k].n--;h.spent[k]=(h.spent[k]||0)+1;
 }else{
  check(b&&['guard','end'].includes(o.kind),'Choose a valid action.');
  h.guard=o.kind==='guard'||plan?.key==='guard';note(s,h.name+(h.guard?' guards.':' ends turn.'));
 }
 if(b?.phase)segmentNext(s,map,enc);else if(b)next(s,map,enc);else engage(s,map,enc,h,o.kind==='door'?30:o.kind==='search'?20:0);
}
// Cumulative receipts survive a reload. A repeated snapshot never adds the
// same XP or consumes the same spell again. No other player's sheet is written.
function reflect(ctx,s,rev){
 const h=member(s,ctx.id);if(!h||h.uid!==ctx.uid)return;
 const key=JSON.stringify([ctx.camp,ctx.pid,ctx.site]);
 const old=CUR._delves?.[key]||{};
 if(old.rev>=rev)return;
 const receipt={company:companyReceipt(h),hp:h.hp,drank:h.drinks?.length||0,ammoSpent:h.ammoSpent||{},lostThrows:h.lostThrows||{},spent:h.spent,xp:h.xp,coins:h.coins,kills:h.kills,items:h.items.length,defeats:h.defeats,active:h.active};
 if(h.lighting)receipt.light=h.lighting.revision;
 receipt.wounds=h.wounds||[];
 receipt.bound=!!h.bound;
 receipt.bleed=h.bleed||0;
 const sig=JSON.stringify(receipt);
 if(old.sig===sig)return;
 const saved=allChars().find(c=>c._id===CUR._id);
 check(saved&&saved._payment===CUR._payment&&saved._delves?.[key]?.rev===old.rev,'Character changed in another tab. Reload before continuing.');
 const c=structuredClone(CUR);
 const updateLight=h.lighting&&receipt.light!==old.light;
 if(updateLight)lightsAPI.apply(c,h.lighting);
 drinkReceipt(c,h,old);
 ammoReceipt(c,h,old);
 if(h.active||old.active||h.defeats>(old.defeats||0))c.hpCurrent=h.hp;
 if(h.defeats>(old.defeats||0))c.recoverUntil=h.recoveryEnd||nowAbs()+7*1440;
 const syncWounds=root.GHHealth&&(h.active||old.active||h.defeats>(old.defeats||0));
 if(syncWounds){
  const at=lightMinute(s);
  if(at>nowAbs())saveClock(CUR,{...getClock(CUR),...fromAbs(at)});
  GHHealth.receive(c,c,h,nowAbs());
 }
 for(const [k,n] of Object.entries(h.spent)){
  let used=n-(old.spent?.[k]||0);
  for(const e of memList(c))if(used>0&&slotKey(nkey(e.name),spellCls(c,e))===k){
   const count=Math.min(used,left(e));e.cast=(+e.cast||0)+count;used-=count;
  }
 }
 if(h.xp>(old.xp||0))awardXPTo(c,h.xp-(old.xp||0));
 for(const [k,n] of Object.entries(h.coins)){
  if(!['gp','cp','sp','ep','pp'].includes(k))continue;
  const field='wealth'+k.toUpperCase();c[field]=(+c[field]||0)+n-(old.coins?.[k]||0);
 }
 c.items??=[];
 for(const i of h.items.slice(old.items||0))if(!ADNDTreasure.pickUp(c,i)){
  c.items.push({_id:newGid(),name:i.name||i.kind,treasure:i.kind,qty:1,value:i.value||0,weight:i.weight||1,pendingXP:1});
 }
 c.tally??={};c.tally.kills??={};
 for(const [k,n] of Object.entries(h.kills))c.tally.kills[k]=(c.tally.kills[k]||0)+n-(old.kills?.[k]||0);
 c._delves??={};c._delves[key]={...receipt,rev,sig};
 c._payment='expedition-'+ctx.pid+'-'+ctx.site+'-'+rev;
 const before=structuredClone(CUR);
 try{
 // saveRet compares the current payment stamp to disk. Keep it valid until the roster is saved.
 if(h.active||old.active||h.defeats>(old.defeats||0))reflectCompany(receipt.company,old.company||[],h.company);
 Object.assign(CUR,c);
 const records=saveChar(CUR,true);
 if(records){if(GCC.save)GCC.save(CHARS_KEY,records);else sj(CHARS_KEY,records)}
 if(allChars().find(x=>x._id===CUR._id)?._delves?.[key]?.rev!==rev){
  throw Error('Sheet save failed. Free space and reopen the party.');
 }
 }catch(e){
  for(const k of Object.keys(CUR))if(!own(before,k))delete CUR[k];
  Object.assign(CUR,before);throw e;
 }
 if(syncWounds)GHHealth.publish(CUR,CUR,String(CUR._id),nowAbs());
 if(updateLight){
  const at=h.lighting.at;
  if(at>nowAbs())saveClock(CUR,{...getClock(CUR),...fromAbs(at)});
  torchLit=!!litRow(CUR);visCache=null;
  GHLighting.publish(CUR,nowAbs(),h.lighting.spent);
 }
 if(h.active||old.active){ADNDQuests.tick();partyCardSoon();hud()}
}
let session=null;
const current=c=>session===c&&c.pc===CUR&&PTY.pid===c.pid&&PTY.camp===c.camp&&SC===c.site&&ADNDParty.me()===c.uid;
function stop(){
 const c=session;if(!c)return;
 session=null;c.off.forEach(off=>off());c.dialog.close();c.dialog.remove();
}
function fail(c,e){
 if(!current(c))return;
 c.pending=null;
 c.message=e.code==='permission-denied'?'Check party membership and deployment of D2 Firestore rules.':e.message;
 render(c);
}
const stamp=()=>firebase.firestore.FieldValue.serverTimestamp();
function unpack(c,v){
 const state=JSON.parse(v.payload);
 for(const h of [...state.heroes,...company(state)]){
  if(h.lighting)lightsAPI.sync(h);
  else if(h.lit){h.lit=false;h.lamp=0;if(h.arms?.length)equip(h,h.hand)}
 }
 root.GHHealth?.sharedRoster(state,lightMinute(state),c.ref.path+'@'+v.revision);
 root.GHPartyEffects?.normalize(state,c.ref.path+'@'+v.revision,PTY.party?.clock?.abs);
 return state;
}
function pack(s,revision){
 root.GHPartyEffects?.normalize(s,'revision:'+revision);
 const payload=JSON.stringify(s);
 check(new TextEncoder().encode(payload).length<780000,'Expedition too large to save.');
 return {revision,payload,updatedAt:stamp()};
}
async function processOrder(c,ref){
 if(!current(c)||!ptyAmLeader())return;
 if(c.busy.has(ref.id)){c.again.add(ref.id);return}
 c.busy.add(ref.id);
 try{
  await c.db.runTransaction(async tx=>{
   const [party,game,snap]=await Promise.all([tx.get(c.party),tx.get(c.ref),tx.get(ref)]);
   if(!current(c)||!snap.exists||party.data()?.leader!==c.id)return;
   const o=snap.data(),p=party.data(),v=game.data();
   tx.delete(ref);
   if(!v||o.revision!==v.revision||p.members[ref.id]!==o.uid)return;
   let s=unpack(c,v);
   try{
    // Orders can arrive before the first listener callback on a reconnect.
    const pinned=edition(c,s);
    if(!s.battle&&Number.isSafeInteger(p.clock?.abs))
     s.modifierBase=Math.max(s.modifierBase||0,p.clock.abs-s.rounds);
    act(s,pinned.map,pinned.enc,ref.id,o.uid,JSON.parse(o.payload),p.leader);
    const minute=lightMinute(s);
    if(minute>(p.clock?.abs||0))tx.update(c.party,{'clock.abs':minute,updatedAt:stamp()});
    s.reply={id:ref.id,token:o.token};
   }catch(e){
    s=unpack(c,v);s.reply={id:ref.id,token:o.token,error:e.message.slice(0,160)};
   }
   tx.set(c.ref,pack(s,v.revision+1));
  });
 }catch(e){fail(c,e)}
 finally{c.busy.delete(ref.id);if(c.again.delete(ref.id))processOrder(c,ref)}
}
function host(c){
 if(!current(c)||!ptyAmLeader()||c.hosting)return;
 c.hosting=true;
 c.off.push(c.orders.onSnapshot({includeMetadataChanges:true},q=>{
  if(q.metadata.fromCache||q.metadata.hasPendingWrites)return;
  for(const doc of q.docs)processOrder(c,doc.ref);
 },e=>fail(c,e)));
}
async function send(c,order){
 if(!current(c)||c.pending||!c.state)return;
 if(order.kind!=='leave'&&actionBlocked())return;
 const token=crypto.randomUUID(),revision=c.rev;
 c.pending=token;c.message='';render(c);
 try{
  if(order.kind==='join'){
   check(!recovering()&&curHp()>0,'Recover before rejoining.');
   if(lightsAPI.identify(CUR))saveChar(CUR);
   let changed=false;
   for(const m of eligibleCompany())if(m.ch&&litRow(m.ch)&&lightsAPI.identify(m.ch))changed=true;
   if(changed)saveRet();
   order.profile=profile(c.bench);
   check(new TextEncoder().encode(JSON.stringify(order)).length<=6000,'Expedition profile too large. Leave a companion behind, stow spare items or prepare fewer spells.');
  }
  await c.db.runTransaction(async tx=>{
   const live=await tx.get(c.ref);
   check(current(c)&&live.data()?.revision===revision,'Party moved. Try again.');
   tx.set(c.orders.doc(c.id),{revision,uid:c.uid,token,payload:JSON.stringify(order)});
  });
 }catch(e){if(c.pending===token)fail(c,e)}
}
function edition(c,s){
 const base=RAW[c.site];
 if(!s.edition)return {map:base,enc:c.original};
 const {levels,stairs,groups}=s.edition;
 // Artwork comes solely from the installed site.
 const map={...base,stairs,levels:base.levels.map(l=>{
  const x=levels.find(t=>t.id===l.id);
  return x?{...l,doors:x.doors,walls:x.walls,lights:x.lights,dark:x.dark}:l;
 })};
 return {map,enc:{groups}};
}
async function open(){
 if(session)return;
 if(!sites.includes(SC)||!PTY.party||!PTY.pid||PTY.party.members[CUR._id]!==ADNDParty.me())return toast('Open Party at the Moathouse or Abbey with your assigned PC.');
 if(CB||recovering()||window.GCCLocalPilot?.active)return toast('Finish combat and recovery first.');
 const site=SC,id=String(CUR._id),pid=PTY.pid,camp=PTY.camp,pc=CUR,uid=ADNDParty.me();
 const db=firebase.firestore(),party=db.collection('campaigns').doc(camp).collection('parties').doc(pid);
 const ref=party.collection('delves').doc(site);
 const dialog=document.createElement('dialog');
 const c=session={site,id,pid,camp,pc,uid,db,party,ref,orders:ref.collection('orders'),dialog,off:[],busy:new Set(),again:new Set(),rev:0,
  map:RAW[site],enc:awaitedEnc(site),original:awaitedEnc(site),zoom:1,message:'',key:'gcc-d2-'+JSON.stringify([camp,pid,site,id,uid])};
 stopDungeonWalk();path=[];closeWin();if(typeof clearSighting==='function')clearSighting();
 dialog.id='d2';dialog.oncancel=e=>e.preventDefault();dialog.onkeydown=e=>e.stopPropagation();
 // Rerendering can remove the focused button and leave focus on the document.
 const targetKey=e=>{
  if(!dialog.open||!c.state||c.paused)return;
  if(e.target.matches('input,textarea,select'))return;
  if(e.key==='Escape'&&!c.state.battle){e.stopPropagation();e.preventDefault();c.target=null;render(c)}
  if(e.key.toLowerCase()==='t'&&!e.ctrlKey&&!e.metaKey){
   e.stopPropagation();
   const foe=dialog.querySelector('[data-d2="foe"]:hover')||dialog.querySelector('[data-d2="foe"]:focus');
   if(foe){e.preventDefault();foe.click()}
  }
 };
 document.addEventListener('keydown',targetKey,true);
 c.off.push(()=>document.removeEventListener('keydown',targetKey,true));
 dialog.innerHTML='<div class="d2load">Opening shared dungeon…</div>';
 document.body.append(dialog);dialog.showModal();
 dialog.onclick=e=>click(c,e);
 try{
  if(ptyAmLeader())await db.runTransaction(async tx=>{
   const doc=await tx.get(ref);
   if(!doc.exists&&current(c)){
    const published=await tx.get(DungeonEditor.reference(db,camp,site));
    const data=published.exists?published.data():null;
    const draft=data?DungeonEditor.decode(data.payload,c.map,site):
     site==='moathouse'?DungeonEditor.original(c.map,{scene:site,groups:c.original.groups},SCENES[site].start):null;
    const pinned=edition(c,{edition:draft});
    const state=create(pinned.map,pinned.enc,draft?.start||SCENES[site].start);
    if(draft){state.edition=draft;state.editionNumber=data?.revision||0}
    if(draft?.chapter==='watch-1')state.watch={attempts:[],opened:[]};
    if(current(c))tx.set(ref,pack(state,1));
   }
  });
  if(!current(c))return;
  host(c);
  c.off.push(ref.onSnapshot({includeMetadataChanges:true},doc=>{
   if(!current(c)||doc.metadata.hasPendingWrites||doc.metadata.fromCache)return;
   if(!doc.exists){c.message='Waiting for the party leader to open this site.';render(c);return}
   const v=doc.data();if(v.revision<=c.rev)return;
   const previous=c.state;
   try{
    const next=unpack(c,v),pinned=edition(c,next);
    c.rev=v.revision;c.state=next;Object.assign(c,pinned);
   }catch(err){c.pending=null;fail(c,err);return}
   const h=member(c.state,id),r=c.state.reply;
   if(c.pending)c.message=r?.token!==c.pending?'Party moved first. Please retry.':r.error||'';
   c.pending=null;
   try{
    reflect(c,c.state,c.rev);
    if(h?.active)localStorage.setItem(c.key,'1');else localStorage.removeItem(c.key);
    c.blocked=false;
   }catch(e){c.blocked=true;c.message=e.message}
   render(c);
   CombatFeedback.shared(c,previous);
  },e=>fail(c,e)));
 }catch(e){fail(c,e)}
}
function awaitedEnc(site){
 // Use the site's entire fixed encounter list, never locally spawned GM actors.
 return {groups:ENC.groups.filter(g=>!g.actorId&&!g.placed)};
}
function resume(){
 if(session){
  if(!current(session))stop();else host(session);
  return;
 }
 if(!CUR||!sites.includes(SC)||CB||!PTY.party||!PTY.pid||!ENC||!S||ENC.scene!==SC)return;
 const key='gcc-d2-'+JSON.stringify([PTY.camp,PTY.pid,SC,String(CUR._id),ADNDParty.me()]);
 if(localStorage.getItem(key)&&!recovering())open().catch(e=>toast(e.message));
}
const btn=(action,label,id='',disabled=false)=>'<button type="button" data-d2="'+action+'" data-id="'+ESC(id)+'" '+(disabled?'disabled':'')+'>'+ESC(label)+'</button>';
// Follow the same predecessor chain for painting and resolving a move.
function routeFor(s,lines,h,target,plan,near){
 const path=[];
 for(let p=target;p.prev;p=p.prev)path.unshift(pos(p));
 const flee=plan?.key==='flee';
 if(plan&&!flee){
  if(near.length){
   if(!path.every(t=>near.every(f=>reaches(lines,t,f))))return null;
  }else{
   const stop=path.findIndex(t=>engaged(s,lines,t).length);
   if(stop>=0)path.length=stop+1;
  }
 }
 const shift=!!(near.length&&path.length<=2&&['melee','wait'].includes(plan?.key));
 return {path,shift,flee,keep:shift||(!plan&&!opening(s.battle))};
}
function previewAttack(s,map,h,f,lines,key){
 if(!f)return 'Select a foe';
 const b=s.battle,charge=key==='charge',shot=key==='shoot';
 if(key&&!['melee','wait','charge','shoot'].includes(key))return key==='close'?'Close · no attack':(actions[key]||'Declared action')+' · no standard attack';
 if(b?.phase==='act'&&!opening(b)&&(charge||shot)&&planOf(s,h)?.target!==f.id)return 'Not the declared target';
 const fists=!shot&&!charge&&(unarmed(s,h)||h.kit?.rangeOnly);
 let hit=fists?h.fistHit||0:h.hit,weapon=fists?'Fists':h.weapon,risk='';
 if(shot){
  const reason=missileReason(s,lines,h,f);if(reason)return reason;
  const r=h.kit.shot;
  hit=r.hit+shotModifier(h,f,s,r);weapon=r.name;
  if(allies(s).some(p=>p!==h&&reaches(lines,p,f)))risk=' · Ally at risk';
 }else if(charge){
  if(!available(s,lines,h,'charge'))return 'Charge blocked';
  const route=approach(s,map,h,f,fullMove(h)*2);
  if(!route||b.phase==='act'&&route.steps>Math.floor(b.seg*fullMove(h)/5))return 'Beyond charge range';
  hit+=2;weapon='Charge +2 · '+route.steps*5+' ft';
 }else{
  const reason=targetReason(lines,b,h,f,'attack');if(reason)return reason;
  if(!fists&&helplessFoe(s,f))return 'Helpless · no roll';
 }
 const roll=strikeTarget(s,h,f,h.th,hit,weapon,shot);
 return weapon+' · '+hitPreview(roll.gate,roll.hit)+risk;
}
function paintRange(c,h,lines,move,plan,visible,focus){
 const d=c.dialog,s=c.state,board=d.querySelector('.d2map'),label=d.querySelector('.combat-squares');
 if(!label)return;
 const {cols,rows}=c.map,scale=20;
 const canvas=document.createElement('canvas');
 canvas.className='combat-range';canvas.width=cols*scale;canvas.height=rows*scale;
 board.querySelector('.d2grid').after(canvas);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);
 const routes=new Map(),tiles=[],near=engaged(s,lines,h);
 const key=p=>p.x+','+p.y;
 if(move){
  for(const p of paths(c.map,s,h,moveLimit(s.battle,h,plan))){
   if(!p.steps||!visible(p))continue;
   const route=routeFor(s,lines,h,p,plan,near);
   if(!route||!route.path.every(visible))continue;
   routes.set(key(p),route);
   if(route.path.length===p.steps)tiles.push([p,route.keep?'#51ed995c':'#ffa94048']);
  }
 }
 function paint(route){
  ctx.clearRect(0,0,cols,rows);
  for(const [p,color] of tiles){
   ctx.fillStyle=color;ctx.fillRect(p.x-.46,p.y-.46,.92,.92);
  }
  if(!route)return;
  ctx.strokeStyle='#75dbff';ctx.lineWidth=.13;ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(h.x,h.y);
  for(const p of route.path)ctx.lineTo(p.x,p.y);
  ctx.stroke();ctx.strokeStyle='#fff';const end=route.path.at(-1);
  ctx.strokeRect(end.x-.44,end.y-.44,.88,.88);
 }
 const foes=group(s);
 const tip=(f,k)=>f.name+' · '+previewAttack(s,c.map,h,f,lines,k);
 const defaultText=focus&&['shoot','charge'].includes(plan?.key)?tip(focus,plan.key):
   focus&&(!plan||['melee','wait'].includes(plan.key))?tip(focus,'melee'):'Hover a foe to check melee reach';
 const legend=move?'Green keeps attack · Amber spends action · ':'Red ring = melee reach · ';
 const reset=()=>{paint();label.textContent=legend+defaultText};
 reset();
 for(const token of board.querySelectorAll('[data-d2=foe]')){
  const f=foes.find(x=>x.id===token.dataset.id);
  if(f&&reaches(lines,h,f))token.classList.add('in-reach');
 }
 board.onpointerleave=reset;
 board.onpointermove=e=>{
  const token=e.target.closest('[data-d2]');
  if(token?.dataset.d2==='foe'){
   const f=foes.find(x=>x.id===token.dataset.id);
   if(!f)return;
   paint();label.textContent=tip(f,d.querySelector('#d8choice')?.value||plan?.key);return;
  }
  if(!move||token?.dataset.d2!=='floor')return reset();
  const r=board.getBoundingClientRect(),p={x:Math.floor((e.clientX-r.left)*cols/r.width)+.5,y:Math.floor((e.clientY-r.top)*rows/r.height)+.5};
  const route=routes.get(key(p));paint(route);
  if(!route){label.textContent='No highlighted route · Choose a nearer open square';return}
  const end=route.path.at(-1);
  const targets=route.keep?foes.filter(f=>reaches(lines,end,f)).map(f=>f.name):[];
  label.textContent=(key(end)!==key(p)?'Stops short · ':'')+(route.shift?'Shift ':'Move ')+route.path.length*5+' ft · '+
    (route.flee?'Flee · free strikes at +4':route.keep?targets.length?'Can attack '+targets.join(', '):'No foe in reach':'No follow-up attack');
 };
}
function render(c){
 const d=c.dialog,s=c.state,lead=ptyAmLeader(),h=s&&member(s,c.id),b=s?.battle;
 const lock=c.pending||c.blocked,turn=b&&member(s,b.queue[0]),mine=h?.active&&h.hp>0&&!held(s,h)&&(!b||turn===h);
 const prev=d.querySelector('.d2view'),scroll=prev&&[prev.scrollLeft,prev.scrollTop];
 const title=SCENES[c.site].name;
 const action=(k,label,id='',off=false)=>btn(k,label,id,!!lock||off);
 let html='<header><b>'+ESC(title)+' · Shared expedition'+(s?.editionNumber?' · v'+Number(s.editionNumber):'')+'</b><span>'+ESC(s?level(c.map,s).name:'Party')+'</span>'+
  (b?CombatFeedback.controls():'')+(h?.active&&!c.blocked?btn('pause',c.paused?'Resume':'Pause view'):btn('close','Close'))+'</header>';
 if(c.paused){d.innerHTML=html+'<p>Your character stays in the expedition. Play continues for everyone. Resume to act or leave.</p>';return}
 if(!s){d.innerHTML=html+'<p>'+ESC(c.message||'Waiting for the leader…')+'</p>';return}
 const lines=barriers(c.map,s),pcs=s.heroes.filter(p=>p.active),floor=level(c.map,s);
 const lights=allLights(s,c.map);
 const visible=f=>pcs.some(p=>visibleTo(s,c.map,lines,p,f,lights));
 const story=s.watch&&!b?Moathouse.points.filter(p=>p.level===s.floor&&!s.watch[p.id]&&visible(p)):[];
 const tools=(key)=>options9(s,c.map,h,key,lines).map(([v,label])=>action('utility',label,JSON.stringify([key,v]),!mine)).join('');
 const seen=b?group(s):foes(s).filter(visible);
 const aimed=b?.openShot?.id===c.id&&b.round<=1?b.openShot.target:null;
 if(!c.target&&aimed)c.target=aimed;
 if(!seen.some(f=>f.id===c.target))c.target=null;
 const target=seen.find(f=>f.id===c.target);
 const active=h?.active,missile=h?.slots['magic missile'];
 const surprise=opening(b),plan=h&&planOf(s,h),normal=!plan||['melee','wait'].includes(plan.key);
 const canMove=normal||['move','flee'].includes(plan?.key);
 const declare=b?.phase==='declare',step=b?.phase==='step',play=!b?.phase||b.phase==='act',canCast=!b?.phase||declare||surprise&&play;
 const ct=k=>declare||surprise?' · '+timing(k,h.slots[k].cls):'';
 const reason=(t,k)=>targetReason(lines,b,h,t,k);
 const spellName=k=>k.replace('/',' · ').replace(/\b[a-z]/g,l=>l.toUpperCase());
 const dist=t=>Math.round(distance(h,t)*5)+' ft';
 const badges=p=>{
  const rows=effects(s,p),names=new Map();
  for(const e of rows)names.set(e.key,(e.until-b.round)*10+(e.seg||0)-effectSegment(b));
  for(const [key,id] of Object.entries(imported)){
   const remaining=p.timed?.[id]-combatTime(s);
   if(remaining>0)names.set(key,Math.max(names.get(key)||0,remaining));
  }
  const change=strengthAt(s,p);
  if(change[0])names.set('strength',change[0]-combatTime(s));
  return [...names].map(([k,n])=>' · '+spellName(k)+' ('+Math.floor(n/10)+'r'+(n%10?' '+n%10+'s':'')+')').join('');
 };
 const token=(p,kind,label)=>'<button type="button" class="d2token '+kind+(p===target?' selected':'')+(p===turn?' turn':'')+'" data-d2="'+kind+'" data-id="'+ESC(p.id)+'" style="left:'+100*p.x/c.map.cols+'%;top:'+100*p.y/c.map.rows+'%" title="'+ESC(p.name+(p.hp==null?'':' · '+p.hp+' HP'+badges(p)))+'">'+ESC(label)+'</button>';
 const focus=normal?target:seen.find(f=>f.id===plan?.target)||target;
 const guide=active&&b&&mine&&!lock&&!step;
 if(active&&b){
  const round=surprise?'Surprise · Segment '+b.seg:'Round '+b.round+(declare?'':' · Segment '+b.seg);
  const phase=lock?'Waiting for leader':!h.hp?'Down':held(s,h)?'Held':turn!==h?'Waiting for '+turn.name:
    declare?'Your declaration':step?'Resolve segment':'Your turn';

  const why=reason(target,'attack'),ready=mine&&play&&normal&&!why&&!lock;
  let tip='';
  if(!h.hp)tip=h.bound?'Stable · awaiting healing':'Awaiting aid';
  else if(!lock&&turn===h){
   if(step)tip='Use Resolve in the action panel';
   else if(held(s,h))tip='End turn while held';
   else if(target&&h.kit?.shot&&(declare||surprise))tip=previewAttack(s,c.map,h,target,lines,'shoot')+
     (declare?' · Confirm your maneuver below':' · Shoot in the target panel');
   else if(declare)tip=target&&why?why+' · Choose a maneuver or move on your turn':'Choose a maneuver or spell before initiative';
   else{
    tip=normal?why||'Attack available':(actions[plan.key]||'Declared action')+' · Use the action panel';
    if(canMove&&!b.moved&&!plan?.moved){
     const feet=5*(surprise?segmentSquares(h.move*10):plan?fullMove(h):Math.max(1,Math.floor(h.move/2)));
     tip+=' · Click a square · up to '+feet+' ft';
     if(surprise)tip+=' · Moving spends this action';
     else if(plan)tip+=plan.key==='flee'?' · Enemies can strike':engaged(s,lines,h).length?
       (normal?' · Shift ≤10 ft within melee to keep attack':' · Stay in melee'):' · Moving ends this action';
    }else tip+=canMove?' · Movement spent':' · No free movement';
   }
  }
  const meleeLabel=!normal?'Melee unavailable':unarmed(s,h)||h.kit?.rangeOnly?'Attack with fists':'Attack';
  const attack=play?action('attack',meleeLabel,target?.id||'',!ready):'';
  html+='<div class="combat-dock">'+CombatPrompt.strip(h.name,h.hp,h.max,round,phase,
    focus?focus.name+' · '+dist(focus):'',tip,ready)+attack+'</div>';
 }
 if(guide)html+='<div class="combat-squares"></div>';
 html+='<div class="d2body"><section><div class="d2tools">'+btn('minus','−')+btn('plus','+')+btn('center','Center')+
 '<span>'+ESC(surprise?'Surprise · segment '+b.seg+' of '+b.ambush.max:b?'Round '+b.round+' · '+(declare?'Declare':b.phase?'Segment '+b.seg:mine?'Your turn · '+turn.name:turn?.name+' to act'):'Explore · 5 ft per square')+'</span></div>'+
 '<div class="d2view"><div class="d2map" style="width:'+Math.round(c.map.cols*25*c.zoom)+'px;aspect-ratio:'+c.map.cols+'/'+c.map.rows+';background-image:url('+floor.image+');--cell:'+100/c.map.cols+'% '+100/c.map.rows+'%">'+
 '<div class="d2grid" data-d2="floor"></div>'+
 lights.filter(l=>pcs.some(p=>p.hp&&clear(lines,p,l))).map(l=>'<span class="d9light" style="'+lightStyle(l,c.map)+'"></span>').join('')+
 floor.doors.filter(o=>o.kind!=='window'&&(!o.secret||s.found[doorKey(s,o)])&&visible(middle(o))).map(o=>token({...middle(o),id:o.id,name:'Door'},'door',closed(s,o)?'▣':'□')).join('')+
 story.map(p=>token(p,'watch','!')).join('')+
 stairs(c.map,s).map(t=>token({...t,name:t.name,id:''},'stairs','⇅')).join('')+
 company(s).map(a=>token(a,'companion',a.hp?a.name.slice(0,2):'✚')).join('')+escorts(s).map(p=>token(p,'pc','H')).join('')+seen.map(f=>token(f,'foe',has(s,f,'sleep')?'Zz':has(s,f,'hold person')?'Ⅱ':f.name.split(' ').pop())).join('')+pcs.map(p=>token(p,'pc',p.hp?p.name.slice(0,2):'✚')).join('')+
 '</div></div></section><aside>';
 const next=b&&member(s,b.queue[1]);
 const heading=active&&b?.phase?(declare?'Declare · ':step?'Resolve · ':'Act · ')+(turn===h?'Your turn':turn.name):!active?'Before you join':!h.hp?'Down · awaiting aid':b?(held(s,h)?'Held · '+h.name:mine?'Your turn · '+h.name:turn.name+' is acting'):'Exploring · '+h.name;
 const prompt=active&&surprise&&mine&&!step?'One action · move up to '+segmentSquares(h.move*10)*5+' ft, attack, cast or guard.':
  active&&declare?(mine?'Choose a maneuver or a prepared spell before initiative. Casting spends one use.':'Waiting for '+turn.name+' to declare.'):
  active&&step?(b.foeTurn.length?'Enemies act. ':'')+(pending(b).filter(c=>c.due===tick(b)).map(c=>spellTitle(c.key)+' lands. ').join('')||'')+'Advance to resolve simultaneous actions.':
  active&&b?.phase==='act'?(mine?plan?'Declared · '+(actions[plan.key]||'Guard')+(plan.segs.length>1?' · segments '+plan.segs.join(', '):''):'Move, attack, guard or end your turn.':'Waiting for '+turn.name+'.'):!active?(b?'Join after this fight.':'Check your spells and weapon, then join.'):
  !h.hp?(h.bleed>=10?'Return to the entrance after combat for recovery.':h.bound?'Stable. A companion can heal you.':'A companion can bind or heal you within 10 ft.'):held(s,h)?'Held · '+(turn===h?'Advance the round or ask the leader to withdraw.':'Your turn is skipped until the spell ends.'):!mine?'Wait for your turn. You can inspect enemies.':
  b?(b.moved?'Movement used. Attack, guard or end turn.':'Move up to '+Math.max(1,Math.floor(h.move/2))*5+' ft or act now. Cast before moving.'):
  (h.sneak?'Sneaking · up to 30 ft.':'Walk · up to 60 ft.')+' Click a square to move.';
 html+='<div class="d3turn'+(mine?' yours':'')+'" aria-live="polite"><strong>'+ESC(c.pending?'Waiting for the leader…':heading)+'</strong>'+
   (c.message?'<div role="alert">'+ESC(c.message)+'</div>':'')+
   '<div>'+ESC(prompt)+'</div>'+
   (b&&!b.phase?'<small>'+ESC(next?'Next · '+next.name:b.first?'Next · new initiative':'Next · enemy actions')+'</small>':'')+'</div>';
 if(active&&h.company?.length){
  const control=mine&&(!b||declare||surprise&&play);
  html+='<div class="d125"><b>Companions</b><small>'+(control?'Free orders · act on the party segment. Select a foe to focus attacks.':b?'Orders lock after declaration.':'')+'</small>';
  for(const a of h.company){
   const r=a.kit.shot,t=allyById(s,a.target)||seen.find(f=>f.id===a.target);
   html+='<div>'+btn('companion',a.name+' · '+a.hp+'/'+a.max+' HP',a.id)+
     ESC(!a.hp?'Down':held(s,a)?'Held':commands[a.order]+(t?' → '+t.name:''))+
     '<small>'+ESC('AC '+a.ac+' · '+a.weapon+(r?' · '+r.name+' × '+r.count:''))+'</small>';
   if(control&&a.hp){
    const order=(k,label,to='',off=false)=>action('command',label,JSON.stringify([a.id,k,to]),off);
    html+=order('follow','Follow')+order('hold','Hold')+order('attack',target?'Attack marked':'Attack nearest',target?.id||'');
    if(r)html+=order('shoot',target?'Shoot marked':'Shoot safely',target?.id||'',!r.count);
    for(const who of living(s))html+=order('guard',who===h?'Guard me':'Guard '+who.name,who.id);
   }
   html+='</div>';
  }
  html+='</div>';
 }
 if(active&&!b){
  html+=action('sneak',h.sneak?'Sneaking · resume walk':'Sneak · half speed','',!mine);
  if(h.sneak)html+='<small>'+ESC(awareness.odds(h.stealth,h.escort,h.lit,floor.dark&&!lights.some(l=>illuminates(l,h,lines))).text)+' · Doors and searches make noise.</small>';
  if(h.escort&&!h.company?.length)html+='<small>Legacy escort · leave and rejoin to bring your fighting companions.</small>';
  if(target){
   const why=openingReason(s,c.map,lines,h,target),r=h.kit?.shot,melee=reason(target,'attack');
   html+='<div class="d3target" aria-live="polite"><strong>'+ESC(target.name)+' · '+dist(target)+'</strong>'+
    '<small>'+ESC(awareness.label(target,h))+' · '+ESC(r?r.name+' · '+r.count+' '+(r.ammo==='arrow'&&r.count!==1?'arrows':r.ammo||'available'):h.weapon)+'</small>'+
    '<div>'+ESC(why||'Clear shot · '+previewAttack(s,c.map,h,target,lines,'shoot'))+'</div>'+
    '<small>Shoot prepares a shot. Surprise and initiative decide who acts first. Click open ground to approach.</small>'+
    action('aim','Shoot',target.id,!mine||!!why)+action('attack','Engage',target.id,!mine||!!melee||!visibleTo(s,c.map,lines,h,target))+
    btn('unmark','Clear')+'</div>';
  }else if(seen.length)html+='<small>Monsters sighted · click a foe or hover and press T to inspect.</small>';
 }
 if(active&&s.watch&&!b){
  const q=s.watch,options=Moathouse.available(s,c.map,h);
  const doors=floor.doors.filter(d=>d.kind!=='window'&&(!d.secret||s.found[doorKey(s,d)])&&!Moathouse.locked(s,d)&&distance(h,middle(d))<=2&&clear(lines,h,middle(d)));
  const nearLock=s.floor==='dungeon'&&floor.doors.some(x=>Moathouse.locked(s,x)&&distance(h,middle(x))<=2);
  html+='<div class="d11"><strong>Bell of the Watch'+(q.rescue?' · complete':'')+'</strong><p>'+ESC(Moathouse.hint(s))+'</p>'+
   '<small>'+[q.book?'Watch book':'',q.signal?'Relief called':'',q.spare||q.ring?'Cell keys':'',q.purse?'Payroll recovered':''].filter(Boolean).join(' · ')+'</small>'+
   options.map(([id,text])=>action('watch',text,id,!mine)).join('')+
   (nearLock&&!q.spare&&!q.ring?'<p>'+ESC(h.pick<0?'Carry thieves’ tools to pick this lock.':h.pick?'One attempt per picker per lock.':'A thief with tools can try the lock.')+'</p>':'')+
   doors.map(d=>{
    const p=middle(d),dir=(p.y<h.y?'N':p.y>h.y?'S':'')+(p.x<h.x?'W':p.x>h.x?'E':'');
    return action('door',(closed(s,d)?'Open':'Close')+' door '+d.id+' · '+dir,d.id,!mine);
   }).join('')+
   (lead&&stairs(c.map,s).some(t=>distance(t,h)<2)?action('stairs','Take party to linked floor'):'')+'</div>';
 }
 if(b?.phase){
  if(surprise){
   const a=b.ambush;
   html+='<div class="d6rail" style="grid-template-columns:repeat('+a.max+',1fr)" aria-label="Surprise segments">'+
    Array.from({length:a.max},(_,i)=>'<span '+(i+1===b.seg?'aria-current="step"':'')+'>'+(i+1)+'<br>'+(i>=a.foes?'E':'')+(active&&i>=a.delays[h.id]?'P':'')+'</span>').join('')+
    '</div><small>P you · E enemies · segments surprised<br>'+ESC(pcs.map(p=>p.name+' '+a.delays[p.id]).join(' · ')+' · enemies '+a.foes)+'</small>';
  }else if(!declare){
   html+='<div class="d6rail" aria-label="Round segments">'+Array.from({length:10},(_,i)=>{
    const n=i+1,marks=((plan?.segs||[b.pc]).includes(n)?'P':'')+(n===b.enemy?'E':'')+(pending(b).some(x=>x.due===(b.round-1)*10+n)?'✦':'')+(b.doses?.some(x=>x.due===(b.round-1)*10+n)?'+':'');
    return '<span '+(b.seg===n?'aria-current="step"':'')+'>'+n+'<br>'+marks+'</span>';
   }).join('')+'</div><small>P your action · party '+b.pc+' · E enemies '+b.enemy+' · ✦ spell due</small>';
  }
  for(const dose of b.doses||[])html+='<small>'+ESC(member(s,dose.id).name+' · potion due '+dueText(dose.due,b))+'</small>';
  if(step)html+=action('step',turn===h?'Resolve segment '+b.seg:'Waiting for '+turn.name,'',turn!==h);
  if(declare){
   html+=action('ready',h?.kit?'Melee or move':'Act on initiative · no spell','',!mine);
   if(mine&&h.kit&&b.plans){
    const opts=(pairs)=>pairs.map(([k,v])=>'<option value="'+ESC(k)+'">'+ESC(v)+'</option>').join('');
    const choices=Object.entries(actions).filter(([k])=>own(utility,k)?options9(s,c.map,h,k,lines).length:available(s,lines,h,k));
    const targets=seen.slice().sort((a,z)=>distance(a,h)-distance(z,h)).map(f=>[f.id,f.name+' · '+dist(f)]);
    const r=h.kit.shot;
    if(r&&!choices.some(([k])=>k==='shoot')){
     const reasons=[...new Set(seen.map(f=>missileReason(s,lines,h,f)))];
     html+='<small>Missile attack unavailable · '+ESC(reasons.join(' · ')||'No visible foe')+'</small>';
    }
    const descriptions={equip:'Spend this action readying another carried weapon.',bind:'Stop bleeding within 10 ft. Healing is still needed.',drink:'Choose a dose on your turn. Healing follows in 2–5 segments.',door:'Open or close a nearby door.',light:'A carried light occupies your shield hand.',frost:'50% chance to put out nearby flames within 10 ft.',melee:'Already in melee? Shift up to 10 ft and attack. Moving into melee spends your action.',
     charge:'Up to twice normal movement. +2 to hit, reduced defense. Once per 10 rounds.',
     close:'Approach the selected enemy without attacking.',move:'Click a destination on your turn.',
     flee:'Choose a destination. Each adjacent foe gets a free attack at +4.',
     parry:'Reduce melee attacks against you by '+parryValue(s,h)+' for this round.',
     set:'Strike first for double damage if charged.',heroic:'Segment 1 · one blow per eligible enemy, up to '+h.kit.fighter+'.',
     shoot:r?r.name+' · '+r.count+' available · '+r.inc+' ft increments. Allies in melee may be hit.':'',
     turn:'Attempt to turn visible undead once per encounter.',talk:'One reaction roll for safe passage. No rewards for enemies who leave.',
     wait:'Delay your action until segment 10.',none:'Skip this round.'};
    html+='<div class="d8plan"><label>Maneuver<select id="d8choice">'+opts(choices)+'</select></label>'+
     '<small id="d8help"></small><label id="d8aim">Target<select id="d8target">'+opts(targets)+'</select></label>'+
     '<details id="d8alt"><summary>Contingency</summary><label>If<select id="d8when">'+opts([['','No contingency'],['hurt','Wounded'],['engaged','Engaged'],['clear','Clear of melee'],['fallen','An ally falls'],['charged','Charged'],['blocked','Action blocked']])+'</select></label>'+
     '<label>Then<select id="d8then">'+opts([['melee','Melee'],['guard','Guard'],['flee','Flee'],['none','Pass'],['move','Move'],['close','Close'],['shoot','Missile attack'],['charge','Charge'],['parry','Parry'],...Object.entries(utility)])+'</select></label><label id="d9aim" hidden>Fallback target<select id="d8alternate">'+opts(targets)+'</select></label></details>'+
     action('plan','Declare maneuver')+'</div>';
    c.setupPlan=()=>{
     const select=d.querySelector('#d8choice'),aim=d.querySelector('#d8target');
     if(!select)return;
     if(target)aim.value=target.id;
     if(aimed&&target?.id===aimed&&choices.some(([k])=>k==='shoot')&&!missileReason(s,lines,h,target))select.value='shoot';
     select.onchange=()=>{
      const key=select.value;
      for(const opt of aim.options){
       const foe=seen.find(x=>x.id===opt.value);
       const why=key==='shoot'?missileReason(s,lines,h,foe):'';
       opt.disabled=!!why;
       opt.textContent=targets.find(x=>x[0]===opt.value)[1]+(why?' · '+why:'');
      }
      if(aim.selectedOptions[0]?.disabled)aim.selectedIndex=Array.from(aim.options).findIndex(x=>!x.disabled);
      aim.onchange=()=>{
       const f=seen.find(x=>x.id===aim.value);
       const extra=['shoot','charge'].includes(key)&&f?' · '+previewAttack(s,c.map,h,f,lines,key):'';
       d.querySelector('#d8help').textContent=descriptions[key]+extra;
      };
      aim.onchange();
      d.querySelector('#d8aim').hidden=!['charge','close','shoot'].includes(key);
      d.querySelector('#d8alt').hidden=['none','set','parry'].includes(key);
     };
     const alt=d.querySelector('#d8then');
     alt.onchange=()=>{d.querySelector('#d9aim').hidden=!['shoot','charge','close'].includes(alt.value)};
     select.onchange();
    };
   }
  }
  for(const x of pending(b)){
   const caster=x.spell?member(s,x.id):s.monsters.find(f=>f.id===x.id);
   const target=allyById(s,x.target)||s.monsters.find(f=>f.id===x.target);
   const when=x.due!=null?dueText(x.start,b)+' → '+dueText(x.due,b):timing(x.key,x.spell?caster.slots[x.spell].cls:'cleric');
   html+='<div class="d3target"><strong>'+ESC(caster.name+(x.start<=tick(b)?' casting ':' prepares ')+spellTitle(x.key)+' → '+target.name)+'</strong><small>'+ESC(when)+(x.due===tick(b)?' · simultaneous':' · interrupt before it lands')+'</small>'+
    (x.spell?'':btn('foe','Select caster',x.id))+'</div>';
  }
 }
 if(b&&!b.phase)for(const cast of b.casts||[]){
  if(cast.broken)continue;
  const f=group(s).find(x=>x.id===cast.id),t=allyById(s,cast.target)||group(s).find(x=>x.id===cast.target);
  if(f&&t)html+='<div class="d3target"><strong>'+ESC(castingLine(f,cast.key,t))+'</strong><small>Resolves after party actions. Damage, sleep or hold the caster to interrupt.</small>'+btn('foe','Select caster',f.id)+'</div>';
 }
 if(active&&!b?.phase&&held(s,h)&&turn===h)html+=action('end','Wait one round');
 if(!active){
  html+='<p>Solo maps stay separate. HP, spell uses and rewards follow your PC. Keep the leader online.</p>';
  if(casterClasses(CUR).length){
   const usable=memList(CUR).filter(e=>own(spells,nkey(e.name))&&left(e));
   html+='<h4>Shared spells</h4><p>'+ESC(usable.map(e=>e.name+' × '+left(e)).join(', ')||'None ready. Use Shared only when preparing spells.')+'</p>';
   if(!b)html+=action('prepare','Review spells')+'<p>Reopen Party after reviewing your sheet.</p>';
  }
  if(!b){
   const available=eligibleCompany();
   if(available.length){
    html+='<div class="d125"><b>Bring companions</b><small>HP and ammunition carry back to your roster.</small>';
    for(const m of available){
     const key=String(m.id),on=!c.bench?.has(key);
     html+=action('bring',(on?'✓ Bring ':'Leave behind · ')+m.name+' · '+aHp(m)+'/'+aMax(m)+' HP',key);
    }
    html+='</div>';
   }
  }
  html+=action('join','Join expedition','',!!b);
 }
 if(active&&b&&play){
  if(mine&&plan){
   if(plan.key==='parry'||plan.key==='guard')html+='<small>Defense active. End turn to continue.</small>';
   if(own(utility,plan.key))html+=tools(plan.key)||'<small>No eligible choice remains. End your turn.</small>';
   const aim=seen.find(x=>x.id===plan.target);
   if(['charge','close','shoot','heroic','talk','turn'].includes(plan.key))
    html+=action('execute',(actions[plan.key]||'Guard')+(aim?' → '+aim.name:''));
  }
  if(normal||plan?.key==='guard')html+=action('guard','Guard · AC improves by 2','',!mine);
  html+=action('end','End turn','',!mine);
 }
 function castButtons(keys,t){
  if(!b||!active||!canCast)return '';
  let out='';
  for(const [slot,z] of Object.entries(h.slots)){
   const key=spellKey(slot);
   if(!z.n||!keys.includes(key))continue;
   const {why,targets,mods,duration}=choices(s,lines,h,slot,t);
   const label=spellName(slot)+' ('+z.n+' left)'+ct(slot);
   if(why){out+=action('effect',label,'',true)+'<small>'+ESC(why)+'</small>';continue}
   for(let n=1;n<=(mods?targets.length:1);n++){
    const names=(mods?targets.slice(0,n):targets).map(x=>x.name).join(', ');
    const hint=mods?'save '+(mods[n-1]>0?'+':'')+mods[n-1]:key==='sleep'?'15 ft · possible targets':key==='bless'?'+1 to hit':key==='shield'?'AC 4 melee, 3 missile, 2 hurled':'evil attackers −2, +2 to saves against them';
    out+=action('effect',label+(mods?' · '+n+(n===1?' target':' targets'):'')+' → '+names,JSON.stringify([slot,t?.id||h.id,n]),!mine)+
     '<small>'+ESC(hint+' · '+duration+' rounds')+'</small>';
   }
  }
  return out;
 }
 if(active&&b)html+=castButtons(['bless','shield'],h);
 if(active&&seen.length){
  html+='<h4>Enemies · select a target</h4>';
  if(b&&!target&&Object.keys(h.slots).some(k=>['sleep','hold person'].includes(spellKey(k))&&h.slots[k].n))
   html+='<small>Select a foe to preview spell targets and saves.</small>';
  for(const f of seen){
   const melee=reason(f,'attack'),magic=missile?.n&&!reason(f,'magic missile');
   const hint=!b&&!openingReason(s,c.map,lines,h,f)||surprise&&mine&&!missileReason(s,lines,h,f)?'Clear shot':guide&&play&&plan?.key==='shoot'?previewAttack(s,c.map,h,f,lines,'shoot'):
    !melee?'Melee reach':magic?'Missile range':melee==='Line blocked'?melee:'Outside melee reach';
   html+=btn('foe',(target===f?'◆ ':'')+f.name+' · '+f.hp+'/'+f.max+' HP · '+dist(f)+' · '+(!b?awareness.label(f,h)+' · ':'')+hint+badges(f),f.id);
  }
  if(target&&b){
   const melee=reason(target,'attack');
   const pair=active&&!melee&&mine&&speedPair(s,h,target);
   if(pair)html+='<small>Weapon speed · '+pair.pc+' vs '+pair.foe+' · '+(pair.pc===pair.foe?'simultaneous':pair.pc<pair.foe?'you strike first':'enemy strikes first')+'</small>';
   if(target.casting)html+='<small>'+ESC(target.casting.book.length?'Caster · '+target.casting.book.length+' spells remaining':'No more spells prepared')+'</small>';
   html+='<div class="d3target"><b>'+ESC(target.name)+'</b><br>' +
    (play&&melee?'<small>Melee · '+ESC(melee)+'</small>':'');
   if(helplessFoe(s,target))html+='<small>Cannot act. '+(threatened(s,lines,h)?'Melee deals up to two full-damage blows.':'A melee attack finishes this foe.')+'</small>';
   if(surprise&&mine&&play&&h.kit?.shot?.count){
    const why=missileReason(s,lines,h,target);
    html+=action('shoot','Shoot or throw',target.id,!!why)+(why?'<small>'+ESC(why)+'</small>':'');
   }
   if(missile&&canCast){
    const why=missile.n?reason(target,'magic missile'):'No uses left';
    html+=action('magic','Magic Missile × '+missile.n+ct('magic missile'),target.id,!mine||!!why)+(why?'<small>'+ESC(why)+'</small>':'');
   }
   html+=castButtons(['sleep','hold person'],target)+'</div>';
  }
 }
 html+='<h4>Party · '+pcs.length+' joined</h4>';
 for(const p of [...pcs,...company(s)]){
  const status=p.owner?(p.hp?(held(s,p)?'Held':commands[p.order]):'Down'):caught(b,p)?'Surprised':b?.partyCasts?.some(x=>x.id===p.id&&!x.done&&!x.broken)?'Casting':!p.hp?'Down':held(s,p)?'Held':!b?'':p===turn?'Acting':b.queue.includes(p.id)?'Waiting':'Acted';
  html+='<div class="d2row"><span>'+ESC(p.name+(p.owner?' · '+member(s,p.owner).name:'')+((p===h?' (you)':'') +lightLabel(p)+(!p.hp&&p.arms?p.bound?' · stable':p.bleed>=10?' · needs recovery':' · bleeding '+p.bleed+'/10':''))+(status?' · '+status:'')+badges(p))+'</span><b>'+p.hp+'/'+p.max+' HP</b></div>';
  if(p.hp)html+=castButtons(['protection from evil'],p);
  if(active&&canCast&&p.hp<p.max)for(const [k,z] of Object.entries(h.slots))if(spells[k]&&z.n){
   const why=reason(p,'heal');
   html+=action('heal',spellName(k)+' → '+p.name+' × '+z.n+ct(k),JSON.stringify([p.id,k]),!mine||!!why)+
    (why?'<small>'+ESC(dist(p)+' · '+why)+'</small>':'');
  }
 }
 if(active){
  const ready=Object.entries(h.slots).map(([k,z])=>spellName(k)+' × '+z.n);
  if(ready.length)html+='<p><b>Shared spells</b><br>'+ESC(ready.join(' · '))+'</p>';
  html+='<p>'+ESC(h.kit?.shot?h.kit.shot.name+' · '+h.kit.shot.count+' available':h.weapon)+(h.speed!=null?' · speed '+h.speed:'')+' · '+(has(s,h,'shield')?'melee AC '+Math.min(h.ac,4+(h.dex||0)):'AC '+h.ac)+' · '+h.xp+' expedition XP</p>';
  if(h.lit)html+='<small>Light in off hand · shield slung</small>';
  if(!h.lighting)html+='<small>Leave and rejoin after combat to load your light supplies.</small>';
  else if(h.lighting.stock.some(([,k])=>k==='b'||k==='l')){
   const n=lightsAPI.oil(h.lighting);
   html+='<small> · '+n+' spare pint'+(n===1?'':'s')+(!h.lit&&!lightsAPI.options(h).length?' · Lantern dry':'')+'</small>';
  }
  if(h.truncated)html+='<p>Some reserve weapons exceed the party order limit. Ready them on your sheet before rejoining.</p>';
  if(!b&&mine){
   const other=Object.keys(utility).filter(k=>k!=='door').map(tools).join('');
   if(other)html+='<details class="d8plan"><summary>Equipment and aid</summary>'+other+'</details>';
  }
  if(!b)html+=action('search','Search','',!mine)+action('leave','Return to solo');
 }
 if(lead&&mine&&!b&&c.site==='moathouse'&&!s.edition&&!s.watch&&s.floor==='1st-floor')
  html+='<h4>Party leader</h4>'+action('addWatch','Add Bell of the Watch');
 if(lead&&b)html+='<h4>Party leader</h4>'+action('pass','Pass missing turn')+action('retreat','Withdraw party');
 html+='<h4>Expedition log</h4>'+s.log.slice().reverse().map(x=>'<div class="d2line">'+ESC(x)+'</div>').join('')+'</aside></div>';
 const focusKey=JSON.stringify([turn?.id,b?.round,b?.phase,b?.seg,!!active,c.target]);
 const side=c.focusKey===focusKey?d.querySelector('aside')?.scrollTop||0:0;
 c.focusKey=focusKey;
 d.innerHTML=html;
 if(guide)paintRange(c,h,lines,play&&canMove&&!b.moved&&!plan?.moved,plan,visible,focus);
 if(c.setupPlan){c.setupPlan();delete c.setupPlan}
 if(c.commandDraft&&!c.pending){
  const draft=c.commandDraft;delete c.commandDraft;
  if(declare&&mine&&draft.round===b.round){
   for(const [id,value] of draft.fields){
    const el=d.querySelector('#'+id);
    if(el&&Array.from(el.options).some(o=>!o.disabled&&o.value===value)){el.value=value;el.onchange?.()}
   }
   if(draft.open&&d.querySelector('#d8alt'))d.querySelector('#d8alt').open=true;
  }
 }
 const view=d.querySelector('.d2view'),board=d.querySelector('.d2map'),at=company(s).find(a=>a.id===c.centerOn)||(h?.active?h:s.entry);
 c.centerOn=null;
 if(scroll&&!c.center&&c.floor===s.floor)view.scrollTo(...scroll);
 else view.scrollTo(board.clientWidth*at.x/c.map.cols-view.clientWidth/2,board.clientHeight*at.y/c.map.rows-view.clientHeight/2);
 d.querySelector('aside').scrollTop=!b&&target?0:side;c.center=false;c.floor=s.floor;
}
function click(c,e){
 const el=e.target.closest('[data-d2]');if(!el)return;
 const {d2:k,id}=el.dataset;
 if(k==='unmark'){c.target=null;return render(c)}
 if(k==='pause'){c.paused=!c.paused;return render(c)}
 if(k==='close')return stop();
 if(!current(c))return stop();
 if(k==='companion'){c.centerOn=id;c.center=true;return render(c)}
 if(k==='pc'||k==='center'||k==='plus'||k==='minus'||k==='foe'){
  if(k==='foe')c.target=id;
  if(k!=='foe'){c.center=true;c.zoom=Math.min(2,Math.max(.55,c.zoom+(k==='plus'?.25:k==='minus'?-.25:0)))}
  return render(c);
 }
 if(c.blocked)return;
 if(k==='prepare'&&!c.pending&&!member(c.state,c.id)?.active){
  stop();spellsWin('pc');return;
 }
 if(['floor','stairs','door'].includes(k)){
  const h=member(c.state,c.id),b=c.state.battle;
  if(b?.phase&&b.phase!=='act'||!h?.active||!h.hp||b&&b.queue[0]!==c.id||k==='floor'&&b?.moved)return;
 }
 if(k==='watch'&&el.classList.contains('d2token')){
  const opt=Moathouse.available(c.state,c.map,member(c.state,c.id)).find(([key])=>key===id||key==='recall'&&id==='signal');
  if(!opt){c.message='Approach within 10 ft and clear any guards first.';return render(c)}
  return send(c,{kind:'watch',target:opt[0]});
 }
 if(k==='floor'){
  const r=el.getBoundingClientRect();
  return send(c,{kind:'move',x:Math.floor((e.clientX-r.left)*c.map.cols/r.width)+.5,y:Math.floor((e.clientY-r.top)*c.map.rows/r.height)+.5});
 }
 if(k==='addWatch'&&!confirm('Add Bell of the Watch to this expedition permanently? This updates the rampart paths and adds two encounters. Your party, doors, previous battles and rewards are retained.'))return;
 if(['pass','retreat'].includes(k)&&!confirm(k==='pass'?'Pass the current player’s turn?':'Withdraw all players? Downed PCs will need recovery.'))return;
 if(k==='bring'&&!c.pending&&!c.state.battle){
  c.bench??=new Set();
  if(c.bench.has(id))c.bench.delete(id);else c.bench.add(id);
  return render(c);
 }
 if(k==='command'){
  const [unit,choice,target]=JSON.parse(id);
  const draft=c.dialog.querySelector('#d8choice')?.closest('.d8plan');
  if(draft)c.commandDraft={round:c.state.battle.round,fields:[...draft.querySelectorAll('select')].map(el=>[el.id,el.value]),open:!!draft.querySelector('details[open]')};
  return send(c,{kind:k,unit,choice,target});
 }
 if(k==='utility'){const [choice,value]=JSON.parse(id);return send(c,{kind:k,choice,value})}
 if(k==='plan'){
  const get=id=>c.dialog.querySelector('#d8'+id);
  return send(c,{kind:'plan',choice:get('choice').value,target:get('target').value,when:get('alt').hidden?'':get('when').value,alt:get('then').value,alternate:get('alternate').value});
 }
 if(k==='shoot')return send(c,{kind:'shoot',target:id});
 if(k==='effect'&&id){const [spell,target,count]=JSON.parse(id);return send(c,{kind:'cast',spell,target,count})}
 if(k==='heal'){const [target,spell]=JSON.parse(id);return send(c,{kind:'cast',target,spell})}
 if(k==='magic')return send(c,{kind:'cast',target:id,spell:'magic missile'});
 send(c,{kind:k,target:k==='door'?Number(id):id});
}
root.SharedDungeon={open,resume,stop,sites,geometry:{paths,barriers,clear,closed,middle,doorKey}};
})(globalThis);
