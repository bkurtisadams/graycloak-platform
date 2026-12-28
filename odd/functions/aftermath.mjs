// Reconcile the combat inventory with its campaign representation. Only the
// authoritative fight state supplies quantities, equipment and item identities.
export function drainedRecord(rules, ch, f) {
  const level = f.level;
  if (!Number.isInteger(level) || level < 0 || level >= ch.level || f.baseLevel !== ch.level) return ch;
  const surviving = Math.max(1,level);
  const slots = rules.slotsFor(ch.cls,surviving)?.[0] ?? 0;
  return {...ch,level:surviving, xp:rules.xpThreshold(ch.cls,surviving),
    maxHp:Math.max(1,Math.min(ch.maxHp,f.maxHp ?? ch.maxHp)),
    remembered:(ch.remembered ?? []).slice(0,slots),
    spellsSpent:ch.spellsSpent?.slice(0,slots) || null,
    expeditionLevel:ch.expedition ? surviving : null};
}

const armour = {"Leather armour":"leather","Chain mail":"mail","Plate mail":"plate","Shield":"shield"};
const norm = name => String(name).toLowerCase().replace(/[^a-z0-9]/g,"");

export function battlePack(rules,ch,f,fid) {
  const rs = rules.roster;
  if (!f.invSet || !f.inv?.items) return {items:ch.items,coins:f.inv?.coins ?? ch.coins,ready:ch.ready};
  // Once searched, a body has only its unclaimed remains. Never reconstruct
  // the items already moved to a different figure.
  const inv = f.remains ?? f.inv;
  const items = [], valuables = [...(ch.valuables ?? [])];
  const shop = new Map(rs.SHOP.map(e=>[e.key,e]));
  const held = f.remains || f.weaponBroken ? null : f.weaponId ?? null;
  const bow = f.remains ? null : f.missile || null;
  const add = (key,qty=1,units=null) => {
    const e = shop.get(key);
    if (!e) return false;
    const extra = e.type === "armor" && items.some(i=>shop.get(i.key)?.type==="armor" && shop.get(i.key).system.slot===e.system.slot);
    if (extra || rs.gearProblem(ch.cls,key)) {
      valuables.push({id:"gear-"+fid+"-"+f.id+"-"+valuables.length,kind:"gear",name:e.name,key,qty,weight:(e.system.weight ?? 0)*qty,identified:true});
    } else items.push({key,qty,...(units == null ? {} : {units})});
    return true;
  };
  if (!f.remains) {
    for (const row of ch.items) if (shop.get(row.key)?.type==="armor") items.push(row);
    if (held) add(held);
    if (bow) add(bow);
  }
  const ammo = rs.settleAmmo(ch,{...f,inv}).filter(i=>shop.get(i.key)?.category==="ammo");
  items.push(...ammo);
  for (const type of ["arrow","bolt"]) {
    const original = ammo.filter(i=>shop.get(i.key).system.ammoType===type)
      .reduce((sum,i)=>sum+i.qty*(i.units ?? shop.get(i.key).system.qty),0);
    const extra = inv.items.filter(i=>i.kind==="ammo" && i.ammoType===type).reduce((s,i)=>s+i.qty,0)-original;
    const key = type==="arrow" ? "arrows20" : "quarrels30", size = shop.get(key).system.qty;
    if (extra>=size) add(key,Math.floor(extra/size));
    if (extra>0 && extra%size) add(key,1,extra%size);
  }
  inv.items.forEach((it,index)=>{
    if (it.kind==="ammo") return;
    if (it.identified!==false && ["weapon","gear","armor"].includes(it.kind)) {
      const name = it.name?.replace(/ ×\d+$/,"");
      const key = it.weaponId ?? armour[name] ?? rs.SHOP.find(e=>norm(e.name)===norm(name))?.key;
      if (add(key,Number(it.name?.match(/ ×(\d+)$/)?.[1] ?? 1),(key==="spikes" || key==="torches") && it.units<(key==="spikes"?12:6)?it.units:null)) return;
    }
    const id = "battle-"+fid+"-"+f.id+"-"+index;
    if (it.identified===false) {
      valuables.push({id,kind:"magic",identified:false,name:it.unidName || "Unidentified item",weight:it.weight ?? 0,
        origin:{fid,figure:f.id,index,remains:!!f.remains}});
    } else valuables.push({...it,id,weight:it.weight ?? 0});
  });
  const has = key => items.some(i=>i.key===key);
  return {items,valuables,coins:{...inv.coins},ready:{weapon:has(held)?held:null,missile:has(bow)?bow:null}};
}

export function defendRoom(doc,room,enemies,down) {
  const previous = doc.wounds?.[room] ?? [];
  const stood = enemies.filter(f=>f.placed!==false || down(f));
  const wounds = stood.filter(f=>!down(f) && f.hp>0).map(f=>({
    key:f.monsterKey ?? f.cls,hp:f.hp,maxHp:f.maxHp ?? f.hp,
    ...(f.hostileCaster ? {remembered:f.remembered,slotsLeft:f.slotsLeft} : {})
  }));
  return wounds.concat(previous.slice(stood.length));
}
export function restoreDefenders(doc,room,figures) {
  const wounds = room && doc.wounds?.[room];
  if (!wounds) return;
  figures.filter(f=>f.side==="B" && f.placed).forEach((f,i)=>{
    const saved = wounds[i];
    if (saved?.key === (f.monsterKey ?? f.cls) && saved?.hp>0) {
      Object.assign(f,{hp:saved.hp,maxHp:saved.maxHp,hpSet:true});
      if(f.hostileCaster && saved.remembered && saved.slotsLeft)
        Object.assign(f,{remembered:[...saved.remembered],startingSlots:[...saved.slotsLeft]});
    }
  });
}

// Contents stay on the fallen character until a successful atomic transfer.
// Estate, XP, hirelings and prepared spells never travel with a pack.
export function bodyRows(rules,body) {
  const rows = [];
  for (const coin of ["gp","sp","cp"]) if (body.coins?.[coin]>0)
    rows.push({key:coin,label:coin,qty:body.coins[coin],weight:body.coins[coin]});
  for (const field of ["items","valuables","haul"]) (body[field] ?? []).forEach((it,i)=>{
    const e = field==="items" && rules.roster.SHOP.find(x=>x.key===it.key);
    const label = field==="haul" ? "Uncredited haul · "+it.room : e ? e.name+(it.units!=null ? " ("+it.units+" left)" : "") : it.name ?? it.key;
    const qty = e ? it.qty ?? 1 : 1;
    rows.push({key:field+"-"+i,label,qty,weight:field==="haul" ? rules.inventoryWeight(it) : e ? (e.system.weight ?? 0)*qty : it.weight ?? 0});
  });
  return rows;
}

export function nearby(ch,body) {
  if (ch.under || body.under) return !!ch.under && !!body.under && ["lid","x","y"].every(k=>ch.under[k]===body.under[k]);
  return !!ch.hex && !!body.hex && ch.hex.q===body.hex.q && ch.hex.r===body.hex.r;
}

export function transferPack(rules,body,ch,picks) {
  const rs = rules.roster;
  const rows = bodyRows(rules,body);
  if (!picks || typeof picks!=="object" || !Object.keys(picks).length) return {error:"Choose something to recover."};
  for (const [key,n] of Object.entries(picks)) {
    const row = rows.find(r=>r.key===key);
    if (!row || !Number.isSafeInteger(n) || n<1 || n>row.qty) return {error:"Invalid quantity. Inspect the pack again."};
  }
  const from = structuredClone(body), to = structuredClone(ch);
  for (const k of ["gp","sp","cp"]) if (picks[k]) {
    from.coins[k]-=picks[k]; to.coins[k]=(to.coins[k] ?? 0)+picks[k];
  }
  for (const field of ["items","valuables","haul"]) {
    from[field] = (from[field] ?? []).filter((it,i)=>{
      const n = picks[field+"-"+i];
      if (!n) return true;
      if (field!=="items") { (to[field] ??= []).push(it); return false; }
      const e = rs.SHOP.find(e=>e.key===it.key);
      if (!e || rs.gearProblem(ch.cls,it.key) ||
          (e.type==="armor" && to.items.some(x=>rs.SHOP.some(a=>a.key===x.key && a.type==="armor" && a.system.slot===e.system.slot)))) {
        (to.valuables ??= []).push({id:"pack-"+body.id+"-"+(body.bodyRevision ?? 0)+"-"+i,name:e?.name ?? it.key,kind:"gear",identified:true,key:it.key,qty:n,weight:n*(e?.system.weight ?? 0)});
      } else to.items.push({...it,qty:n});
      it.qty=(it.qty ?? 1)-n;
      return it.qty>0;
    });
  }
  from.ready={weapon:null,missile:null};
  from.bodyRevision=(body.bodyRevision ?? 0)+1;
  if (rs.sheetFor(to).enc.over) return {error:"Too heavy. Take less or use another carrier."};
  return {from,to,description:rows.filter(r=>picks[r.key]).map(r=>picks[r.key]+" × "+r.label).join(", ")};
}
