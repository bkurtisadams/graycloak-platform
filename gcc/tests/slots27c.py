"""Run with python tests/slots27c.py. Uses the offline game fixture."""
import asyncio
from lib import fresh,FIGHTER,async_playwright


async def run():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(9000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,"1");Object.assign(CUR,{acBase:10,acDexAdj:0,acShieldAdj:0,acMagAdj:0,armorWorn:'',saveSpell:13,savePP:13,dex:10});
    CUR.items=CUR.items.filter(r=>!['armor','shield'].includes(r.notes));
    for(let n=1;n<=3;n++)CUR.items.push({_id:'r'+n,name:'Ring of Protection +'+n,qty:1,magic:true,notes:'magical',worn:false});
    CUR.items.push({_id:'band',name:'Silver Moon',qty:1,magic:true,notes:'magical',worn:false},
      {_id:'plate',name:'Plate Mail +2',qty:1,magic:true,notes:'armor',worn:false});
    gearSetup(CUR);saveChar(CUR);savePos();charWin('inv');
   }""")
   async def choose(row,label):
    await q.click('[data-state="'+row+'"]')
    await q.locator('.cw-menu [data-mi]').filter(has_text='○ '+label).click()
   await choose('r1','Equipped')
   await choose('r2','Equipped')
   await q.click('[data-state=r3]')
   blocked=q.locator('.cw-menu button').filter(has_text='Equipped')
   assert await blocked.is_disabled()
   assert 'Both ring' in await blocked.get_attribute('title')
   await choose('r1','Carried')
   await choose('r3','Equipped')
   assert await q.evaluate('[acNow(),ringSave(CUR)]')==[7,3]
   await q.evaluate("()=>itemWin(rowById(CUR,'band'))")
   await q.select_option('#iw-slot','neck')
   await q.click('#iw-save')
   await choose('band','Equipped')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&CUR.items.some(r=>r._id==='band')")
   assert await q.evaluate("[acNow(),ADNDProtection.slot(rowById(CUR,'band')),rowById(CUR,'band').worn]")==[7,'neck',True]
   assert not errors,errors
   print('PASS third ring blocked, replacement, slot-only item, reload')
  finally:await b.close()
asyncio.run(run())
