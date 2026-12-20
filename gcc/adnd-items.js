// adnd-items.js v0.3.0 — 2026-12-13
// v0.3.0: magic protection worn (OSRIC 3.0 GM Guide). Bracers of armour make the wearer's AC 10 − their bonus, but only with no
//         other armour and no shield in use. A ring of protection improves AC unless magic armour is worn, and saves always
//         (+4 and +5 rings: +3 saves); only the strongest ring worn works. The armour row named on the character from the
//         record page is tagged as armour, so its AC is no longer reset to 10, and bracers named there are worn as bracers.
// v0.2.2: coins need no container, so none are dropped when one is lost; the coins in a destroyed magic bag fall to the person.
// v0.2.1: a weapon left behind (away) is not in the weapon list.
// v0.2.0: item saving throws (OSRIC 3.0 PG 1.6.4, Table 1.6.4a): each thing carried saves by what it is most like;
//         what fails is destroyed, and what a lost container held is stowed elsewhere or left on the floor.
// Item records for the player character of adnd-game.html. Every thing carried is one row in c.items, and the row is
// the record: what it is (ref, the catalogue id), how many, where it is (in, worn), and its own state (st: lit, fuel,
// burn, cond). The weapon list, worn armour and shield on the character are read from these rows, not kept apart.
// Light and fuel follow OSRIC 3.0 (PG 1.5.4): a torch burns 6 turns; a pint of oil keeps a lantern lit 4 hours.
// Loaded after the game's script; its functions replace the game's lanternItem and toggleTorch.

const ITEMS_V = 1;
const TORCH_MIN = 60, OIL_MIN = 240;
function isLanternRow(r) { return !!r && /lantern/i.test(r.name || '') && !r.treasure; }
function isTorchRow(r) { return !!r && /^torch/i.test(r.name || '') && !r.treasure; }
function isOilRow(r) { return !!r && /^oil \(lamp\)|^(flask of )?oil$/i.test(r.name || '') && +(r.qty || 1) > 0; }
function litRow(c) { c = c || CUR; return (c && c.items || []).find(r => r.st && r.st.lit) || null; }
function rowRef(r) { const d = gDef(r); return d ? d.id : null; }
function sameStack(a, b) { return !a.st && !b.st && !a.worn && !b.worn; }

// once per character: give every row its catalogue id and mark what is worn; lanterns made before this come full
function itemsSetup(c) {
  if (!c || !c.items) return false;
  let ch = false;
  c.items.forEach(r => { if (r && r.name && r.ref === undefined && !r.treasure) { r.ref = rowRef(r); ch = true; } });
  if (c._items !== ITEMS_V) {
    c.items.forEach(r => { if (isLanternRow(r) && !r.st) r.st = { fuel: OIL_MIN }; });
    c._items = ITEMS_V; ch = true;
  }
  // the record page (adnd.html) and older code still set armorWorn and the shield on the character: follow them here
  const armours = c.items.filter(r => r.notes === 'armor' && !r.in && !r.away), worn = armours.find(r => r.worn);
  if (c.armorWorn && (!worn || worn.name !== c.armorWorn)) { armours.forEach(r => { r.worn = false; }); const w = armours.find(r => r.name === c.armorWorn); if (w) w.worn = true; ch = true; }
  else if (!c.armorWorn && worn) { worn.worn = false; ch = true; }
  const shields = c.items.filter(r => r.notes === 'shield' && !r.in && !r.away), ws = shields.find(r => r.worn);
  if (+(c.acShieldAdj || 0) && !ws && shields[0]) { shields[0].worn = true; ch = true; }
  else if (!+(c.acShieldAdj || 0) && ws) { ws.worn = false; ch = true; }
  return ch;
}

// the weapon list, armour and shield, read from the rows; the wielded weapon stays wielded
// ── magic protection: rings of protection and bracers of armour, read from their names (+N, or bracers "AC 4")
const BRACERS_RE = /bracers?\s+of\s+(armou?r|defen[cs]e)/i, RING_PROT_RE = /ring\s+of\s+protection/i;
function plusOf(n) { const m = String(n || '').match(/\+\s*(\d+)/); return m ? +m[1] : 0; }
function isProtRow(r) { return !!r && !r.treasure && (BRACERS_RE.test(r.name || '') || RING_PROT_RE.test(r.name || '')); }
function bracersBonus(n) { const p = plusOf(n); if (p) return p; const m = String(n || '').match(/\bAC\s*(-?\d+)/i); return m ? Math.max(0, 10 - (+m[1])) : 0; }
// a ring or bracers is worn when put on in the Gear tab, or came from the record page as equipped
function protWorn(c, r) { return isProtRow(r) && (!r.itemRules?.until||!window.ADNDItemRules.inactive(r,nowAbs())) && !r.in && !(typeof awayOf === 'function' && awayOf(c, r)) && (r.worn === true || (r.worn == null && String(r.location || '').toLowerCase() === 'equipped')); }
function protectionOf(c) {
  const o = { bracers: 0, ring: 0, ringSave: 0 };
  ((c && c.items) || []).forEach(r => {
    if (!protWorn(c, r)) return;
    if (BRACERS_RE.test(r.name)) o.bracers = Math.max(o.bracers, bracersBonus(r.name));
    else { const b = plusOf(r.name); if (b > o.ring) { o.ring = b; o.ringSave = Math.min(3, b); } }
  });
  return o;
}
function ringSave(c) { return protectionOf(c).ringSave; }
// AC with magic protection: bracers only with no armour (and, for the shielded AC, no shield); the ring not over magic armour
function protAC(c) {
  const P = protectionOf(c), ar = ((c && c.items) || []).find(r => r.notes === 'armor' && r.worn && !r.in && !r.away), ap = ar && !(ar.itemRules?.until&&window.ADNDItemRules.inactive(ar,nowAbs())) ? (ar.itemRules?.combat?.bonus??plusOf(ar.name)) : 0;
  const managed=c._combatArmor;
  if(ap||ar?.itemRules?.combat?.bonus!=null)c._combatArmor=true;else delete c._combatArmor;
  if (!managed && !c._combatArmor && !P.bracers && !P.ring && !ap && !(c.items||[]).some(r=>r.worn&&r.itemRules?.until&&window.ADNDItemRules.inactive(r,nowAbs())&&(isProtRow(r)||r.notes==='armor'))) return false;
  const base = +(c.acBase === 0 ? 0 : c.acBase || 10), dex = +(c.acDexAdj || 0), sh = +(c.acShieldAdj || 0), magicArm = !!ar && (ap > 0 || !!ar.magic);
  const mag = -(ap + (magicArm ? 0 : P.ring)), bb = !ar && P.bracers ? Math.min(base, 10 - P.bracers) : base;
  c.acMagAdj = mag || ''; c.acShieldless = bb + dex + mag; c.ac = sh ? base + dex + mag + sh : c.acShieldless; c.acRear = bb + Math.max(0, dex) + mag;
  return true;
}

function deriveGear(c) {
  if (!c || c._items !== ITEMS_V) return;
  const old = c.weapons || [], wn = (old[Math.max(0, Math.min(old.length - 1, +c.wieldIdx || 0))] || {}).name;
  const W = [];
  (c.items || []).forEach(r => {
    if (!(r.notes === 'weapon' || r.notes === 'ranged') || r.treasure || (typeof awayOf === 'function' && awayOf(c, r))) return;
    const d = ADNDEquipment.findWeapon ? ADNDEquipment.findWeapon(r.name) : null;
    for (let i = 0; i < (+r.qty || 1); i++) { const w = { name: r.name, itemId:r._id||'' }; if (d && d.speedFactor != null) w.speed = String(d.speedFactor); if (d && d.damage) w.dmg = dmgExpr(d.damage); if(r.itemRules?.combat?.damage)w.dmg=r.itemRules.combat.damage; if(r.itemRules?.combat?.speed!=null)w.speed=String(r.itemRules.combat.speed); W.push(w); }
  });
  c.weapons = W;
  const held=old[+c.wieldIdx||0]?.itemId;
  const exact=held?W.findIndex(w=>w.itemId===held):-1;
  const wi = exact>=0?exact:W.findIndex(w => w.name === wn); c.wieldIdx = wi >= 0 ? wi : 0;
  const ar = (c.items || []).find(r => r.notes === 'armor' && r.worn && !r.in && !r.away), sh = (c.items || []).find(r => r.notes === 'shield' && r.worn && !r.in && !r.away);
  const ad = ar ? ADNDEquipment.findByName(ar.name, ['ARMOR']) : null, sd = sh ? ADNDEquipment.findByName(sh.name) : null;
  const was = [c.armorWorn || '', +(c.acBase===0?0:c.acBase || 10), +(c.acShieldAdj || 0)];
  c.armorWorn = ar ? ar.name : ''; c.acBase = ar ? (ar.itemRules?.combat?.ac ?? (ad ? ad.ac : (c.armorWorn===was[0]&&!c._customBase ? was[1] : 10))) : 10; c.acShieldAdj = sh ? -((sd && sd.acBonus) || 1) : 0;
  if(ar?.itemRules?.combat?.ac!=null)c._customBase=true;else delete c._customBase;
  if (!protAC(c) && (was[0] !== c.armorWorn || was[1] !== +c.acBase || was[2] !== +c.acShieldAdj)) recalcAC(c);
}
function wearRow(c, r, on) {
  if (!r) return;
  if (on) (c.items || []).forEach(x => { if (x !== r && x.notes === r.notes && x.worn) x.worn = false; });
  r.worn = !!on; if (on) r.in = null;
}

// ── light and fuel ──
function lanternItem() {
  if (!CUR) return null;
  const L = litRow(CUR); if (L) return isLanternRow(L) ? L : null;
  if (CUR.useTorch && (CUR.items || []).some(i => isTorchRow(i) && +(i.qty || 1) > 0)) return null;
  return (CUR.items || []).find(i => isLanternRow(i) && +(i.qty || 1) > 0) || null;
}
function oilLeft(c) { return (c.items || []).filter(isOilRow).reduce((n, r) => n + (+r.qty || 1), 0); }
function useOil(c) {
  const o = (c.items || []).filter(isOilRow).sort((a, b) => (a.in ? 1 : 0) - (b.in ? 1 : 0))[0]; if (!o) return false;
  if (+(o.qty || 1) > 1) o.qty = +o.qty - 1; else c.items = c.items.filter(x => x !== o);
  return true;
}
function fuelText(m) { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), n = m % 60; return h ? h + ' h' + (n ? ' ' + n + ' min' : '') : n + ' min'; }
// the torch to light: one already burning down, else one taken from a stack
function torchToLight(c) {
  const part = (c.items || []).find(r => isTorchRow(r) && r.st && r.st.burn > 0 && !r.st.lit); if (part) return part;
  const st = (c.items || []).filter(r => isTorchRow(r) && !r.st && +(r.qty || 1) > 0).sort((a, b) => (a.in ? 1 : 0) - (b.in ? 1 : 0))[0]; if (!st) return null;
  if (+(st.qty || 1) > 1) { st.qty = +st.qty - 1; const one = Object.assign({}, st, { qty: 1, _id: newGid(), in: null }); c.items.push(one); return one; }
  return st;
}
function lightOn(c, r) { r.in = null; r.st = Object.assign(r.st || {}, { lit: true }); torchLit = true; }
// put the light out; a torch part-burned goes back in the pack if there is room
function lightOut(quiet) {
  const c = CUR; torchLit = false; if (!c) return null;
  const r = litRow(c); if (!r) return null;
  r.st.lit = false;
  if (isTorchRow(r)) { const t = stowSpot(c, r); if (t) r.in = t._id; }
  else { const t = stowSpot(c, Object.assign({}, r, { st: null })); if (t) r.in = t._id; }
  if (!quiet) saveChar(c);
  return r;
}
function toggleTorch() {
  const c = CUR;
  if (torchLit || litRow(c)) {
    const keep = shieldUp(), r = lightOut(true), nm = r && isLanternRow(r) ? 'lantern' : 'torch';
    saveChar(c); logl('You put out your ' + nm + (shieldRow() && !c.shieldSlung ? ' and take up your shield.' : '.')); visCache = null; hud(); draw(); return;
  }
  if (curWeapon().twoHand) { toast('Your ' + curWeapon().name.toLowerCase() + ' takes both hands. Ready a one-handed weapon before you light a ' + lightName() + '.'); return; }
  const hadShield = shieldUp();
  let r = null, note = '';
  const lan = !c.useTorch ? (c.items || []).find(i => isLanternRow(i)) : null;
  if (lan) {
    lan.st = lan.st || { fuel: 0 };
    if (!(lan.st.fuel > 0)) {
      if (useOil(c)) { lan.st.fuel = OIL_MIN; note = ' You fill it with a pint of oil.'; }
      else if ((c.items || []).some(isTorchRow)) note = ' Your lantern is dry, so you light a torch.';
      else { toast('Your lantern is dry. A pint of lamp oil from the trader keeps it lit 4 hours.'); return; }
    }
    if (lan.st.fuel > 0) r = lan;
  }
  if (!r) {
    r = torchToLight(c);
    if (!r) { toast('You have no torch or lantern. The trader sells them.'); return; }
    r.st = Object.assign(r.st || {}, { burn: r.st && r.st.burn > 0 ? r.st.burn : TORCH_MIN });
  }
  lightOn(c, r); saveChar(c);
  const nm = isLanternRow(r) ? 'lantern' : 'torch', left = isLanternRow(r) ? r.st.fuel : r.st.burn;
  logl('You light your ' + nm + (hadShield ? ' and sling your shield on your back.' : '.') + note + ' It will burn ' + fuelText(left) + '.');
  visCache = null; hud(); draw();
  const g = noticedBy(); if (g) startCombat(g,null,true);
}
// time passing burns the light down
function burnLight(m) {
  const c = CUR; if (!c || !(m > 0)) return;
  const r = litRow(c); if (!r) { if (torchLit) torchLit = false; return; }
  if (isLanternRow(r)) {
    r.st.fuel = (+r.st.fuel || 0) - m;
    let refills = 0;
    while (r.st.fuel <= 0 && useOil(c)) {
      r.st.fuel += OIL_MIN;
      refills++;
    }
    if (refills) logl("Lantern refilled with " + refills + (refills === 1 ? " pint" : " pints") + " of oil.");
    if (r.st.fuel <= 0) {
      r.st.fuel = 0;
      lightOut(true);
      nar("Your lantern burns dry and goes out.");
      toast("Your lantern is out of oil.");
      visCache = null;
    }
  } else {
    r.st.burn = (+r.st.burn || 0) - m;
    if (r.st.burn <= 0) {
      c.items = c.items.filter(x => x !== r); torchLit = false; visCache = null;
      const more = (c.items || []).some(isTorchRow);
      nar('Your torch burns out.'); toast(more ? 'Your torch burns out. Light another (5).' : 'Your torch burns out, and you have no more.');
    }
  }
  saveChar(c); hud(); try { draw(); } catch (e) {}
}
// a word for the Gear tab: how much light is left
function itemNote(r) {
  if (isLanternRow(r)) { const f = r.st ? +r.st.fuel || 0 : 0; return (r.st && r.st.lit ? 'lit · ' : '') + (f > 0 ? fuelText(f) + ' of oil' : 'dry'); }
  if (isTorchRow(r) && r.st && r.st.burn > 0) return (r.st.lit ? 'lit · ' : '') + fuelText(r.st.burn) + ' left';
  if (r.cond === 'damaged') return 'damaged';
  return '';
}

// ── item saving throws (PG 1.6.4): made only when the character fails a save, or for harm with no save (a fall,
//    one roll for every 10 ft). Magic items +2; a +N item +N+1. ──
const ISAVE = window.ADNDItemRules;
function itemMaterial(r){return ISAVE.profile(r).material;}
function itemSaveBonus(r){return ISAVE.bonus(ISAVE.profile(r));}
function itemSaveNeed(r,kind){return ISAVE.need(r,kind);}
// Preview only. No RNG, inventory writes, or disclosure of unidentified item names.
function itemSavePreview(c,kind,member=null){
  if(!ISAVE.hazards.includes(kind))throw Error('Unknown item damage type.');
  return Object.freeze(ADNDDocuments.inventory(c,RET,member).filter(x=>x.exposed).map(x=>{
    const r=(x.personal?member.ch:c).items[x.index];
    const quantity=+(r.qty??1);
    if(!Number.isSafeInteger(quantity)||quantity<0)throw Error('Invalid item quantity.');
    const rules=ISAVE.profile(r);
    if(rules.artifact&&quantity!==1)throw Error('Separate stacked artifacts first.');
    return Object.freeze({...x,quantity,rules,id:r._id,parent:r.in,name:r.unid?(r.unidName||'Unidentified item'):r.label||r.name,
      need:itemSaveNeed(r,kind)});
  }));
}
function itemSaves(c,kind,times,member=null,{softLanding=false}={}){
  if(kind==='fall'&&softLanding)times=1;
  c=c||CUR;
  let preview;
  try{preview=itemSavePreview(c,kind,member);}
  catch(e){toast('Equipment damage paused. '+e.message);return [];}
  const lost=[],changes=[],suppressed=[],outcomes=new Map();
  const key=(x,id)=>JSON.stringify([x.personal,String(id)]);
  const parents=new Map(preview.filter(x=>x.id).map(x=>[key(x,x.id),x]));
  function resolve(x){
    if(outcomes.has(x))return outcomes.get(x);
    const parent=x.parent&&parents.get(key(x,x.parent));
    const blocked=parent&&(resolve(parent).blocked||parent.rules.protection==='sealed'||
      (parent.rules.protection==='intact'&&!outcomes.get(parent).destroyed));
    const state={blocked:!!blocked,destroyed:false};outcomes.set(x,state);
    if(blocked||!x.name||x.need<=1)return state;
    let bad=0;
    for(let u=0;u<x.quantity;u++)for(let t=0;t<Math.max(1,times||1);t++)
      if(d(20)<x.need){bad++;break;}
    if(!bad)return state;
    if(x.rules.artifact){
      const until=Math.max(x.rules.until,nowAbs()+d(6)*1440);
      suppressed.push(x.name);changes.push({...x,until});return state;
    }
    state.destroyed=bad===x.quantity;
    lost.push((bad>1?bad+' × ':'')+x.name);
    changes.push({...x,bad});return state;
  }
  preview.forEach(resolve);
  if(!changes.length)return lost;
  // One local, session-scoped recovery record per character. Never overwrite a
  // working save with a partial snapshot or leak true names to the chat log.
  try{
    const recovery={pc:c._id,member:member?.id,minute:nowAbs(),kind,items:c.items,kit:member?.ch?.items,
      purse:onPerson(c),personalPurse:member?.ch&&onPerson(member.ch),changes};
    sessionStorage.setItem('gcc-item-recovery:'+c._id,JSON.stringify(recovery));
  }catch(e){toast('Equipment damage paused. Could not save recovery data.');return [];}
  if(suppressed.length)sys('Temporarily neutralised · '+suppressed.map(x=>ESC(x)).join(', '));
  for(const personal of [false,true]){
    const batch=changes.filter(x=>x.personal===personal);
    if(!batch.length)continue;
    const sheet=personal?member.ch:c, gone=new Set(),lit=litRow(sheet);
    for(const x of batch){
      const r=sheet.items[x.index];
      if(x.until){
        r.itemRules={...r.itemRules,version:1,artifact:x.rules.artifact,until:x.until};
        continue;
      }
      if(x.bad===x.quantity)gone.add(r);else r.qty=x.quantity-x.bad;
      if(personal&&['weapon','ranged'].includes(r.notes)){
        for(let n=0;n<x.bad;n++){
          const i=sheet.weapons?.findIndex(w=>w.name===r.name)??-1;
          if(i>=0)sheet.weapons.splice(i,1);
        }
      }
    }
    // Retain the carrier of surviving children, including nested cargo. Never
    // auto-pack survivors in a different actor's bag or drop them at the PC.
    const ids=new Set([...gone].filter(r=>r._id).map(r=>String(r._id)));
    const spill=sheet.items.filter(r=>!gone.has(r)&&r.in&&ids.has(String(r.in)));
    for(const r of spill){
      r.in=null;
      if(member&&!personal)r.away={hold:String(member.id),name:member.name,sc:null};
    }
    for(const r of gone){
      if(r.coins){
        const p=onPerson(sheet);
        for(const k of COIN_K)sheet['wealth'+k.toUpperCase()]=p[k]+Math.max(0,Math.floor(+r.coins[k]||0));
      }
    }
    sheet.items=sheet.items.filter(r=>!gone.has(r));
    if(personal){
      if([...gone].some(r=>r.worn)){
        if([...gone].some(r=>r.worn&&r.notes==='armor')){sheet.armorWorn='';sheet.acBase=10;}
        if([...gone].some(r=>r.worn&&r.notes==='shield'))sheet.acShieldAdj=0;
        henchArmour(sheet);
      }
      saveRet();
    }else{
      if(lit&&gone.has(lit)){torchLit=false;visCache=null;}
      if(!member){
        spill.forEach(x=>{const t=stowSpot(c,x);if(t)moveRowQuiet(c,x,t);});
        spill.filter(x=>c.items.includes(x)&&!x.in&&!isCont(x)&&!looksWorn(c,x)&&!isWeaponRow(x)&&!isAmmoRow(x))
          .forEach(x=>x.treasure?dropHere({item:x}):dropRow(x));
      }
      saveChar(c);
    }
  }
  hud();renderWield();
  return lost;
}
function itemSaveText(lost,how){return lost.length?how+': '+lost.map(x=>ESC(x)).join(', ')+'.':'';}
