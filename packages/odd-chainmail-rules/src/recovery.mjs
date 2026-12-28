// A haul is cargo until it reaches the surface. Keep it apart from spendable
// currency so combat, gifts and sales cannot accidentally create treasure XP.
import { inventoryFromTreasure, inventoryWeight, treasureXpValue } from "./inventory.mjs";
import { settleEncounter } from "./encounter-settlement.mjs";
import { cappedAward, levelForXp } from "./advancement.mjs";
import { startingHp } from "./chargen.mjs";
import { hitDiceFor } from "./hit-dice.mjs";
import { sheetFor } from "./roster.mjs";
import { MAX_LOAD } from "./encumbrance.mjs";

export function inspect(t) {
  const inv = inventoryFromTreasure({ coins: { gp:t.gp, sp:t.sp }, gems:t.gems, jewelry:t.jewelry });
  for (const it of t.magic ?? []) inv.items.push({
    kind:"magic", name:it.identified ? it.name : (it.unidName || "an unidentified item"),
    identified:!!it.identified, weight:it.weight ?? 0
  });
  return inv;
}

// Construct an all-or-nothing allocation. Names, values and weights always come
// from stock. Split coins evenly where possible, spilling into available space.
export function pack(t, request, members, source) {
  const inv = inspect(t), selected = request.items ?? [];
  if (!Array.isArray(selected) || new Set(selected).size !== selected.length ||
      selected.some(i=>!Number.isInteger(i) || i<0 || i>=inv.items.length))
    return {error:"Select items still in this room."};
  const coins = {gp:request.gp ?? 0, sp:request.sp ?? 0};
  for (const k of ["gp","sp"]) if (!Number.isSafeInteger(coins[k]) || coins[k]<0 || coins[k]>inv.coins[k])
    return {error:"Choose a whole number of coins available here."};
  if (!coins.gp && !coins.sp && !selected.length) return {error:"Choose treasure to carry."};
  const pool = members.filter(m=>!request.carrier || m.id===request.carrier).map(m=>({
    id:m.id, free:MAX_LOAD-sheetFor(m).load, bag:{...source,coins:{gp:0,sp:0},items:[]}
  }));
  if (!pool.length) return {error:"That carrier is not with this party."};
  const full = {error:"Too heavy. Take fewer coins or choose another carrier."};
  const secrets = {}, slots = [];
  for (const key of ["gems","jewelry","magic"]) (t[key] ?? []).forEach((_,i)=>slots.push({key,i}));
  const rest = {...t,gp:inv.coins.gp-coins.gp,sp:inv.coins.sp-coins.sp};
  for (const index of [...selected].sort((a,b)=>inv.items[b].weight-inv.items[a].weight)) {
    const it = {...inv.items[index],id:source.id+"-"+index,lid:source.lid};
    const dest = pool.reduce((a,b)=>a.free>=b.free?a:b);
    if (dest.free<it.weight) return full;
    if (it.kind==="magic") secrets[it.id] = t.magic[slots[index].i];
    dest.bag.items.push(it);
    dest.free -= it.weight;
  }
  for (const key of ["gems","jewelry","magic"]) {
    const gone = new Set(selected.map(i=>slots[i]).filter(s=>s.key===key).map(s=>s.i));
    rest[key] = (t[key] ?? []).filter((_,i)=>!gone.has(i));
  }
  for (const k of ["gp","sp"]) {
    let left = coins[k];
    while (left>0) {
      const open = pool.filter(p=>p.free>0);
      if (!open.length) return full;
      const share = Math.ceil(left/open.length);
      for (const p of open) {
        const n = Math.min(share,p.free,left);
        p.bag.coins[k]+=n; p.free-=n; left-=n;
      }
    }
  }
  const bags = new Map(pool.filter(p=>p.bag.items.length || inventoryWeight(p.bag)).map(p=>[p.id,p.bag]));
  return {bags,rest,secrets};
}

// Combat and recovery share the same prime modifier, adventure ceiling, racial
// limit and hit-die progression. Previewing never calls this function.
export function forecast(ch, base, hp) {
  const sh = sheetFor(ch), old = ch.level ?? 1;
  const baseline = ch.expedition ? (ch.expeditionLevel ?? old) : old;
  const amount = Math.floor(base * (100 + (sh.xpBonus ?? 0)) / 100);
  const gained = cappedAward(ch.cls,baseline,ch.xp ?? 0,amount);
  const xp = (ch.xp ?? 0)+gained;
  const up = hp>0 && old<baseline+1 && old<(sh.levelCap ?? Infinity) && levelForXp(ch.cls,xp)>old;
  const level = old + Number(up);
  return {baseline,gained,xp,level,up,limited:amount>gained};
}
export function advance(ch, base, hp, d6) {
  const {baseline,gained,xp,level,up,limited}=forecast(ch,base,hp), old=ch.level ?? 1;
  let increase = 0;
  if (up) {
    const a=hitDiceFor(ch.cls,old), b=hitDiceFor(ch.cls,level);
    increase=Math.max(0,startingHp({dice:b.dice-a.dice,bonus:b.bonus-a.bonus},ch.abilities.con,d6));
  }
  return {gained,up,increase,limited,fields:{level,xp,hp:hp+increase,
    maxHp:ch.maxHp+increase,expeditionLevel:ch.expedition ? baseline : null}};
}

export function tally(party) {
  const bags = party.flatMap(m=>m.haul ?? []);
  const members = party.map(m=>({id:m.id,level:m.level,hireling:!!m.retainer,fought:false}));
  const credit = new Map(members.map(m=>[m.id,0]));
  let value = 0;
  for (const bag of bags) {
    const gp = treasureXpValue(bag);
    value+=gp;
    const split = settleEncounter({treasureValue:gp,dungeonLevel:bag.opposition,members});
    for (const m of split.members) credit.set(m.id,credit.get(m.id)+m.treasureShare*m.ratio);
  }
  // Carry fractions between loads, never round up each tiny pickup.
  return {value:Math.round(value*10)/10, credit, bags};
}

function runSelfTests() {
  let count = 0;
  const check = (value, label) => { if (!value) throw new Error(label); count++; };
  const t = {gp:11,sp:10,gems:[50],jewelry:[100],magic:[{name:"Secret",unidName:"a ring",weight:1}]};
  const inv = inspect(t);
  check(!JSON.stringify(inv).includes("Secret"),"conceal unidentified names");
  check(inventoryWeight(inv)===43,"inventory includes all weights");
  check(treasureXpValue(inv)===162,"magic has no automatic XP");
  const party = [{id:"a",level:2,haul:[{...inv,opposition:1}]},{id:"b",level:1,retainer:{}}];
  const summary = tally(party);
  check(summary.credit.get("a")===54 && summary.credit.get("b")===54,"relative levels and half share");
  check(tally([{id:"a"}]).value===0,"empty pack");
  check(pack(t,{items:[0,0]},[],{}).error,"duplicate selection");
  check(pack(t,{gp:-5},[],{}).error,"invalid coin quantity");
  console.log(`recovery.mjs — all self-tests passed (${count} assertions).`);
}
if (typeof process !== "undefined" && process.argv?.[1]) {
  const norm = (p) => decodeURIComponent(p).replace(/\\/g, "/").replace(/^\/(?=[A-Za-z]:)/, "").toLowerCase();
  if (norm(new URL(import.meta.url).pathname) === norm(process.argv[1])) runSelfTests();
}

// A town rest ends the expedition. Each surface return closes one descent.
// Only store summaries here, never cargo, hidden magic details or access rights.
export function beginDescent(ch,place,day,level,names){
  const last=ch.returnsLog?.[0];
  const repeat=ch.expedition && last?.number;
  return {number:(last?.number??0)+(repeat?0:1),descent:repeat?last.descent+1:1,
    place,dayIn:day,depth:level,levelIn:ch.level,hpIn:ch.hp,xpIn:ch.xp??0,
    company:names.slice(0,12),fights:0,battleXp:0,retreats:0};
}

export function recordDescent(ch,next,trip,{day,turns,value=0,pool={},award,fallen=false,returning=[]}){
  const goods={gem:0,jewelry:0,magic:0};
  if(!fallen)for(const bag of ch.haul??[])for(const item of bag.items??[]){
    if(Object.hasOwn(goods,item.kind))goods[item.kind]++;
  }
  const record={...trip,day,turns,fallen,returning:returning.slice(0,12),
    value,partyGp:pool.gp??0,partySp:pool.sp??0,goods,
    gp:fallen?0:(next.coins?.gp??0)-(ch.coins?.gp??0),
    sp:fallen?0:(next.coins?.sp??0)-(ch.coins?.sp??0),
    treasureXp:award?.gained??0,limited:!!(trip.limited||award?.limited),
    hp:next.hp,maxHp:next.maxHp,level:next.level,xp:next.xp??0};
  next.returnsLog=[record,...(ch.returnsLog??[])].slice(0,12);
  next.activeDescent=null;
}
