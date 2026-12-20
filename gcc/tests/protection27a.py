"""Run with python tests/protection27a.py. Uses the offline game fixture."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
from scenarios import bracers_and_ring_of_protection

async def run():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(9000)
  try:
   await q.evaluate("""()=>{
    Object.assign(CUR,{acBase:10,acDexAdj:0,acShieldAdj:0,acMagAdj:0,armorWorn:'',saveSpell:13,savePP:13,dex:10});
    CUR.items=CUR.items.filter(r=>!['armor','shield'].includes(r.notes));
    CUR.items.push({_id:'band',name:'Ring of Protection +3',qty:1,magic:true,notes:'magical',worn:false},
      {_id:'plate',name:'Plate Mail +2',qty:1,magic:true,notes:'armor',worn:false});
    gearSetup(CUR);saveChar(CUR);savePos();charWin('inv');
   }""")
   async def choose(row,label):
    await q.click('[data-state="'+row+'"]')
    await q.locator('.cw-menu [data-mi]').filter(has_text='○ '+label).click()
   await choose('band','Equipped')
   assert await q.evaluate('[acNow(),CUR.acShieldless,CUR.acRear,ringSave(CUR)]')==[7,7,7,3]
   await choose('band','Carried')
   assert await q.evaluate('[acNow(),CUR.acShieldless,CUR.acRear,ringSave(CUR)]')==[10,10,10,0]
   await choose('band','Equipped')
   await choose('plate','Equipped')
   assert await q.evaluate('[acNow(),ringSave(CUR)]')==[1,3]
   await q.evaluate("charWin('level')")
   assert 'suppressed by magical armor' in await q.text_content('[data-save-matrix]')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&CUR.items.some(r=>r._id==='band')")
   result=await q.evaluate("""()=>{
    const original=Math.random;
    try{
      Math.random=()=>.47; // d20 = 10, need 13
      const trap=ADNDTraps.trapDoor({own:'ring',x:1,y:1});
      const hp=curHp();blastParty(ME0,10,'fire','Test');
      const loss=hp-curHp();
      CUR.items.find(r=>r._id==='band').worn=false;
      return [trap,loss,ADNDTraps.trapDoor({own:'none',x:2,y:1})];
    } finally {Math.random=original}
   }""")
   assert result==['held',5,'fell'],result
   assert not errors,errors
   print('PASS Gear, removal, armor suppression, reload, trap and blast saves')
  finally:await b.close()
  assert not await bracers_and_ring_of_protection(p)
  print('PASS bracers and strongest ring')
asyncio.run(run())
