// EF20. Scene and travel sheets supply live access to their own actor and UI.
// Keep selection, combat and redraw state local to each host.
globalThis.GHActorEffects=function(host){
'use strict';
function syncGearEffects(m=null,at=host.nowAbs()){
  if(!host.CUR?._id||!host.RULES||!host.RET||globalThis.SceneEconomy?.current)return;
  const c=m?m.ch:host.CUR;
  if(!c?.items)return;
  const target=String(c._id||m.id),owner=String(m?.personalPC?target:host.CUR._id);
  const weapon=m?host.hWeapon(m):host.curWeapon();
  const shieldUp=!(weapon?.twoHand||c.shieldSlung||(!m&&host.litRow(c)));
  const load=host.loadInfo(m&&!m.personalPC?host.holdW(String(m.id)):0,c);
  GHEquipmentEffects.sync(c,owner,target,at,{weapon,shieldUp,magicOf:host.magicOf,load});
}
function fxHolder(t){return t===host.ME0?host.CUR:t.kind==='henchman'?t.ch:t;}
function fxOn(t,k){
  const h=fxHolder(t);
  if(!h?.fx)return null;
  const n=host.nowAbs();
  return h.fx.find(e=>e.k===k&&GHCharacterSpells.enabled(e,n))||null;
}
function fxActorId(t){
  return String(t===host.ME0?host.CUR._id:(fxHolder(t)?._id||t.id));
}
function addFx(t,k,mins,src,x){
  const h=fxHolder(t),n=host.nowAbs();
  h.fx=(h.fx||[]).filter(e=>e.k!==k&&GHCharacterSpells.live(e,n));
  h.fx.push(Object.assign({k,until:x?.open&&k==='invis'?null:n+Math.max(1,mins),src:src||''},x||{}));
  fxSave(t,'recast');
}
function syncActorSpells(t,reason){
  const h=fxHolder(t),owner=String(t===host.ME0||!t.personalPC?host.CUR._id:h._id);
  const target=fxActorId(t),n=host.nowAbs();
  GHLighting.magic(h,owner,target,n,reason);
  GHCharacterSpells.sync(h,owner,target,n,reason);
}
function fxSave(t,reason){
  syncActorSpells(t,reason);
  if(t===host.ME0)host.saveChar(host.CUR);else host.saveRet();
}
function fxSrc(w){return w===host.ME0?host.firstName():host.aFirst(w);}
// ── effects: one list of what is acting on a character (the Effects tab, adnd-charwin.js). A spell effect is a record on its
// holder. Timed spells carry their unified instance alongside legacy sheet fields. ──
const FX_DEF={
  petrified:['Petrified','Cannot act in combat. GM resolves restoration.'],
  shadowDrain:['Shadow touch',e=>'−'+(e.expiries||[]).filter(t=>t>host.nowAbs()).length+' Strength'],
  paralysis:['Paralysis','Cannot act in combat'],bless:['Bless','+1 to hit'],pfe:['Protection from evil','evil foes −2 to hit; +2 on saves against them'],shield:['Shield','AC 4 in melee, AC 3 against arrows and bolts'],
  light:['Light','light glows from the caster’s gear'],rfire:['Resist fire','+3 on saves against fire; fire damage halved'],
  haste:['Haste','moves and attacks twice as fast (not spells)'],str:['Strength',e=>'+'+(e.n||0)+' Strength'],
  invis:['Invisibility','foes −4 to hit, none from behind; +4 on saves; ends on attacking'],mirror:['Mirror image',e=>(e.n||0)+' image'+(e.n===1?'':'s')+' — a blow may go to one instead']};
function fxLeft(m){m=Math.max(1,Math.ceil(m));return host.CB?m+' round'+(m===1?'':'s'):host.fuelText(m);}
function effectsOf(t){
  const h=fxHolder(t),n=host.nowAbs(),me=t===host.ME0,R=[];if(!h)return R;
  (h.fx||[]).filter(e=>GHCharacterSpells.live(e,n)).forEach(e=>{const left=GHCharacterSpells.remaining(e,n),D=FX_DEF[e.k]||[host.cap(String(e.k)),''];R.push({grp:e.off?'off':'temp',id:'fx:'+e.k,k:e.k,name:D[0],does:typeof D[1]==='function'?D[1](e):D[1],src:e.src||'—',dur:e.open?'until broken':fxLeft(left),mins:left??1,instanceId:e.spellFx?.id||e.lightFx?.id,rec:true,on:!e.off});});
  {const z=host.prayerAt(t);if(z)R.push({grp:'temp',id:z.areaFx?.id||'c:prayer',name:'Prayer',does:'+1 to hit, damage and saves while in the area',src:z.src||'prayer',dur:fxLeft(z.to-host.CB.round+1)});}
  R.push(...GHHealth.rows(h,me?h:t,n));
  R.push(...GHRestEffects.rows(String(me||!t.personalPC?host.CUR._id:h._id),me?String(host.CUR._id):String(t.id)));
  {const r=host.litRow(h);if(r){const lan=host.isLanternRow(r),left=lan?+r.st.fuel||0:+r.st.burn||0;
      R.push({grp:'temp',id:r.st.lightFx?.id||'c:lit',name:lan?'Lantern':'Torch',does:'light '+(r.st.lightFx?.data.beam||/bull'?s?-?eye/i.test(r.name||'')?'in an 80 ft beam':lan?'30 ft':'40 ft'),src:me?host.firstName():host.aFirst(t),dur:host.fuelText(left)+(lan?' of oil':'')});}
  }
  {
    const targetId=fxActorId(t),owner=t.personalPC?targetId:String(host.CUR._id);
    const {load,notes}=GHEffectPanel.summary(owner,targetId,n);
    R.push(...notes);
    if(load){
      const cat=load.data.category,move=load.modifiers[0].value;
      R.push({grp:'passive',id:load.id,name:host.LOAD_WORD[cat]||'Loaded',
        does:cat==='overloaded'?'cannot move':'movement '+move+'″',src:'what you carry',dur:'—'});
    }
  }
  return R;
}
function effectsCount(t){try{return effectsOf(t).filter(e=>e.grp==='temp'||e.grp==='passive').length;}catch(e){return 0;}}
function fxRec(t,k){const h=fxHolder(t);return h&&(h.fx||[]).find(e=>e.k===k&&GHCharacterSpells.live(e,host.nowAbs()))||null;}
function fxToggle(t,k){const e=fxRec(t,k);if(!e)return;e.off=!e.off;fxSave(t);host.invalidate();host.hud();host.draw();}
function fxDrop(t,k,reason){const h=fxHolder(t);if(!h||!h.fx)return;h.fx=h.fx.filter(e=>e.k!==k);fxSave(t,reason);host.invalidate();host.hud();host.draw();}
function fxSetMins(t,k,m){const e=fxRec(t,k);if(!e)return;GHCharacterSpells.setMinutes(e,host.nowAbs(),+m||1);fxSave(t);host.hud();host.draw();}
const FX_SPELL={invis:'invisibility',mirror:'mirror image',str:'strength',haste:'haste',bless:'bless',pfe:'protection from evil',shield:'shield',light:'light',rfire:'resist fire'};
const FX_UI={open:{temp:true,passive:true,off:false,supp:true},edit:'',add:false,card:''};
function effectContext(w){
  const actor=fxHolder(w),target=fxActorId(w),owner=w.personalPC?target:String(host.CUR._id);
  const spells=Object.fromEntries(Object.keys(FX_SPELL).filter(k=>FX_DEF[k]).map(k=>[k,FX_DEF[k][0]]));
  return {win:host.win,actor,target,owner,minute:host.nowAbs(),gm:host.isGM(),isGM:host.isGM,ui:FX_UI,esc:host.ESC,date:host.dateText,
    name:actor?.characterName||w.name||'Character',rows:effectsOf(w),spells,
    hasCard:k=>FX_SPELL[k]&&host.spellRefByKey('',FX_SPELL[k]),
    current:()=>effectContext(w),refresh:()=>host.charWin('fx'),redraw:()=>{host.hud();host.draw();},
    add:(k,n,src,extra)=>addFx(w,k,n,src,extra),toggle:k=>fxToggle(w,k),
    retime:(k,n)=>fxSetMins(w,k,n),drop:k=>fxDrop(w,k,'GM removed'),
    resolve:id=>{if(GHHealth.resolve(actor,id)){if(w===host.ME0)host.saveChar(host.CUR);else host.saveRet();}}};
}
function fxBody(w){
  const c=effectContext(w),actor=c.actor;
  if(FX_UI.actor!==actor)Object.assign(FX_UI,{actor,page:0,historyOpen:false,edit:'',add:false,card:''});
  let card='',equipment='';
  const k=FX_SPELL[FX_UI.card],ref=k&&host.spellRefByKey('',k);
  if(ref)card=host.spellCard({name:k.replace(/(^|\s)\S/g,x=>x.toUpperCase()),cls:'',lv:0,meta:null},ref);
  if(actor?.items?.length){
    const weapon=w===host.ME0?host.curWeapon():host.hWeapon(w);
    const up=w===host.ME0?host.shieldUp():!(weapon.twoHand||actor.shieldSlung);
    equipment=ADNDProtection.panel(actor,{minute:c.minute,weapon,shieldUp:up,target:host.CB?.target,magicOf:host.magicOf,isWeapon:host.isWeaponRow,gm:c.gm},host.ESC,host.gName);
  }
  return GHEffectPanel.render(c)+equipment+card;
}
function fxBind(w){
  const c=effectContext(w),actor=c.actor;
  GHEffectPanel.bind(c);
  host.win.querySelectorAll('[data-magic-item]').forEach(b=>{
    const item=actor.items[+b.dataset.magicItem];
    b.onclick=()=>{if(actor.items.includes(item))host.gearInfo(actor,item);else host.charWin('fx');};
  });
  const x=host.win.querySelector('#sp-card-x');if(x)x.onclick=()=>{FX_UI.card='';host.charWin('fx');};
  const body=host.win.querySelector('.win-b');if(body)body.style.position='relative';
}
return Object.freeze({syncGearEffects,fxHolder,fxOn,fxActorId,addFx,syncActorSpells,fxSave,fxSrc,FX_DEF,fxLeft,effectsOf,effectsCount,fxRec,fxToggle,fxDrop,fxSetMins,fxBody,fxBind});
};
