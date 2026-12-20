"""Run from gcc/tests with Playwright. Check top placement in both sheet hosts."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Maxwell'))
  q.set_default_timeout(12000)
  try:
   await q.evaluate("""()=>{
     CUR.items.push({_id:'maxbox',name:'Loose keepsake box',magic:true,weight:15,qty:1},
       {_id:'maxpack',name:'Backpack',qty:1,cap:30},
       {_id:'maxrope',name:'Rope',qty:1,weight:5,in:'maxpack'});
     gearSetup(CUR);saveChar(CUR);savePos();charWin('inv');
   }""")
   assert await q.locator('[data-drop=loose]:not([data-top]) [data-item=maxbox]').count()
   weight=await q.evaluate('loadInfo().w')
   await q.drag_and_drop('[data-item=maxbox]','.gr-direct')
   first=await q.locator('.cw-pack [data-gid]').first.get_attribute('data-gid')
   print('First row',first,await q.evaluate("document.getElementById('toast').innerText"))
   assert first=='maxbox'
   assert weight==await q.evaluate('loadInfo().w')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("charWin('inv')")
   assert await q.locator('.cw-pack [data-gid]').first.get_attribute('data-gid')=='maxbox'
   await q.click('[data-menu=maxbox]')
   await q.get_by_text('Unpin from top',exact=True).click()
   assert await q.locator('[data-drop=loose]:not([data-top]) [data-item=maxbox]').count()
   await q.click('[data-menu=maxpack]')
   await q.get_by_text('Move to top',exact=True).click()
   assert await q.locator('.cw-pack [data-gid]').first.get_attribute('data-gid')=='maxpack'
   assert await q.evaluate("rowById(CUR,'maxrope').in==='maxpack'")
   await q.evaluate("""()=>{localStorage.setItem(GM_KEY,'1');ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')}""")
   q.set_default_timeout(30000)
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.click('[data-page=actors]')
   await q.click('[data-owner=add_test_f][data-member=""]')
   await q.click('[data-cwtab=inv]')
   await q.drag_and_drop('[data-item=maxbox]','.gr-direct')
   assert await q.locator('.cw-pack [data-gid]').first.get_attribute('data-gid')=='maxbox'
   assert not errors,errors
   print('PASS drag, reload, unpin, container and contents')
  finally:await b.close()
asyncio.run(main())
