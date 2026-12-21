"""Exercise Gear, reloading a partial bottle, and a combat dose crossing rounds."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6000)
  try:
   await q.evaluate("""()=>{
     CUR.hpCurrent=100;
     const r=GCCCompendium.make(GCCCompendium.catalog(ADNDEquipment,[]).find(x=>x.id==='extra_healing_potion'));
     CUR.items.push({...r,_id:'extra'}, {name:'Potion of Healing',qty:1,_id:'heal',weight:10,notes:'supply'});
     saveChar(CUR);savePos();charWin('inv');
   }""")
   await q.click('[data-item="extra"]')
   await q.click('.gear-inspect button:has-text("Drink ⅓")')
   await q.wait_for_function("CUR.hpCurrent>100")
   hp=await q.evaluate('CUR.hpCurrent')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   assert await q.evaluate("rowById(CUR,'extra').thirdsLeft===2&&CUR.hpCurrent==="+str(hp))
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
     CB.phase='pc';CB.seg=10;CB.round=1;CB.after=null;
     if(!otherSubs(ME0).includes('drink'))throw Error('cannot declare');
     CB.decl[fk(ME0)]={k:'other',sub:'drink'};hud();selBar();
   }""")
   await q.click('#sel-go')
   await q.click('dialog button:has-text("Drink · 2d4")')
   assert await q.evaluate("""hp=>{
     if(!CB.doses?.length||rowById(CUR,'heal')||CB.phase==='pc')return false;
     const due=CB.doses[0];CB.round=2;resolvePending(due.done-1);
     if(curHp()!==hp||due.done<2||due.done>5)return false;
     resolvePending(due.done);resolvePending(10);
     return curHp()===hp+due.amount;
   }""",hp)
   assert not errors,errors
   print('PASS Gear, reload, declare/drink, delayed HP, single resolution')
  finally:await b.close()
asyncio.run(main())
