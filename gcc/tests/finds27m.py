"""Offline hoard -> pickup -> reload -> GM identification -> drop and recover."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6500)
  try:
   uid=await q.evaluate("""()=>{
    localStorage.removeItem(GM_KEY);
    const seq=[.4,.1,.94],i=ADNDTreasure.magicFind('ring',()=>seq.shift())[0];
    const c={...ADNDTreasure.empty(),id:'27m',kind:'body',name:'Test hoard',items:[i]};
    LOOT.push(c);saveLoot();lootWin(c);$('loot-take').click();
    const r=CUR.items.find(x=>x._id===i.find.uid);
    gearInfo(CUR,r);
    return r._id;
   }""")
   assert 'Protection' not in await q.inner_text('.gear-inspect')
   await q.evaluate("localStorage.setItem(GM_KEY,'1')")
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""id=>{
     window.beforeXP=pendingValue();
     const r=rowById(CUR,id);dropRow(r);
     const pile=LOOT.find(c=>c.items.some(i=>i.find?.uid===id));
     lootWin(pile);$('loot-take').click();charWin('inv');
   }""",uid)
   await q.click('[data-item="'+uid+'"]')
   await q.click('.gear-inspect button:has-text("Identify · Ring of Protection +3")')
   assert await q.evaluate("""id=>{
     const r=rowById(CUR,id);if(!r||r.treasure||r.itemRules.effects.ac!==3)return false;
     dropRow(r);lootWin(LOOT.find(c=>c.items.some(i=>i.rows?.[0]._id===id)));
     $('loot-take').click();return CUR.items.filter(x=>x._id===id).length===1&&pendingValue()===beforeXP;
   }""",uid)
   await q.evaluate("""()=>{
     stowTreasure({kind:'magic',name:'Unidentified magic item',value:0});
     const legacy=CUR.items.at(-1);gearSetup(CUR);saveChar(CUR);gearInfo(CUR,legacy);
   }""")
   await q.select_option('.gear-inspect select',label='Bag of holding III')
   await q.click('.gear-inspect button:has-text("Resolve and identify")')
   assert await q.evaluate("CUR.items.some(i=>i.cap===1000&&i.fixW===35&&!i.treasure)")
   await q.evaluate("""()=>{
     const seq=[.63,.98,.63];
     stowTreasure(ADNDTreasure.magicFind('weapon',()=>seq.shift())[0]);
     const weapon=CUR.items.at(-1);gearSetup(CUR);saveChar(CUR);gearInfo(CUR,weapon);
   }""")
   await q.click('.gear-inspect button:has-text("Identify · Hammer of the Dwarfs")')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   assert await q.evaluate("CUR.weapons.some(w=>w.name==='Hammer of the Dwarfs')&&CUR.items.some(i=>i.cap===1000&&i.fixW===35)")
   assert await q.evaluate("""async()=>{
     await ADNDDungeon.begin({seed:'finds27m'});
     const room=ADNDDungeon.levels[1].rooms[0];
     room.p.stock.treasure={magic:3};
     const id='dg-finds27m-L1-'+room.p.id;
     LOOT=LOOT.filter(c=>c.id!==id);
     ADNDDungeon.placeTreasure();
     const sample=()=>LOOT.find(c=>c.id===id)?.items.map(i=>i.find?.uid);
     const ids=sample();loadLoot();ADNDDungeon.placeTreasure();
     return ids?.length>=3&&ids.every(Boolean)&&JSON.stringify(ids)===JSON.stringify(sample());
   }""")
   assert not errors,errors
   print('PASS player view, pickup, reload, drop before and after identification, one ring, no XP')
  finally:await b.close()
asyncio.run(main())
