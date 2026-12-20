"""Offline Playwright regression for Gear inspection, packing and ordering."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(8000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items.push({_id:'bag25',name:'Backpack',qty:1,cap:30},
      {_id:'rope25',name:'Rope',qty:1,weight:2,description:'Hemp rope.'},
      {_id:'orb25',name:'Glass orb',qty:1,weight:2,memo:'Fragile'},
      {_id:'ruby25',name:'Ruby',qty:1,weight:1,treasure:'gem',in:'bag25'});
    gearSetup(CUR);saveChar(CUR);charWin('inv')
   }""")
   await q.click('[data-item=rope25]')
   assert 'Hemp rope.' in await q.inner_text('.gear-inspect')
   assert not await q.locator('#iw-save').count()
   await q.keyboard.press('Escape')
   await q.click('[data-menu=rope25]')
   assert {'Edit','Duplicate GM','Delete GM','Cancel'}<=set(await q.locator('[data-mi]').all_inner_texts())
   await q.locator('.cw-menu').get_by_text('Cancel').click()
   await q.drag_and_drop('[data-item=ruby25]','.gr-direct')
   assert await q.evaluate("rowById(CUR,'ruby25').keepLoose&&!rowById(CUR,'ruby25').in")
   await q.drag_and_drop('[data-item=orb25]','[data-gid=rope25]',target_position={'x':55,'y':4})
   assert await q.evaluate("CUR.items.indexOf(rowById(CUR,'orb25'))<CUR.items.indexOf(rowById(CUR,'rope25'))")
   await q.click('[data-fold=bag25]')
   await q.drag_and_drop('[data-item=rope25]','[data-item=bag25]')
   assert await q.locator('[data-drop=bag25] [data-item=rope25]').count()
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   assert await q.evaluate("rowById(CUR,'rope25').in==='bag25'&&rowById(CUR,'ruby25').keepLoose")
   await q.evaluate("""()=>{
     localStorage.removeItem(GM_KEY);
     Object.assign(rowById(CUR,'orb25'),{unid:true,unidName:'Clouded orb',description:'Private lore'});
     charWin('inv');
   }""")
   await q.click('[data-item=orb25]')
   card=await q.inner_text('.gear-inspect')
   assert 'Clouded orb' in card and 'Private lore' not in card and 'Fragile' not in card
   assert not errors,errors
   print('PASS Gear inspection, menu, treasure, ordering, folded bags, reload and unidentified items')
  finally:await b.close()
asyncio.run(main())
