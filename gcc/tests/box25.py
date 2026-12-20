"""Offline Playwright test for imported magic boxes and GM edits in both sheet hosts."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Maxwell'))
  q.set_default_timeout(6500)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items.push({_id:'box',name:'Box of Holding',magic:true,weight:30,qty:1,gearTop:1},{_id:'testrock',name:'Rock',weight:200,qty:1});
    gearSetup(CUR);saveChar(CUR);savePos();charWin('inv')
   }""")
   async def edit():
    await q.click('[data-menu=box]')
    await q.locator('.cw-menu').get_by_text('Edit',exact=True).click()
    await q.wait_for_selector("#iw-save")
   async def verify(cap,fix,known):
    await edit()
    assert await q.is_checked('#iw-cont') and await q.is_checked('#iw-magic')
    assert await q.is_checked('#iw-known')==known
    assert await q.input_value('#iw-cap')==cap and await q.input_value('#iw-fix')==fix
   await verify('3000','3',True)
   # Simulate the row replacement from a transfer while the form is open.
   await q.evaluate("CUR.items=structuredClone(CUR.items)")
   await q.fill('#iw-cap','3100')
   await q.uncheck('#iw-known')
   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("charWin('inv')")
   await verify('3100','3',False)
   await q.check('#iw-known')
   await q.uncheck('#iw-magic')
   await q.uncheck('#iw-cont')
   await q.click('#iw-save')
   await edit()
   assert not await q.is_checked('#iw-cont') and not await q.is_checked('#iw-magic')
   await q.check('#iw-magic')
   await q.fill('#iw-cap','3000')
   assert await q.is_checked('#iw-cont')
   await q.fill('#iw-fix','3')
   await q.click('#iw-save')
   before=await q.evaluate('loadInfo().w')
   await q.drag_and_drop('[data-item=testrock]','.gr-band[data-drop=box]')
   print(await q.evaluate("[rowById(CUR,'testrock'),loadInfo().w]"),before)
   assert await q.evaluate("rowById(CUR,'testrock').in==='box'&&fullW(CUR,rowById(CUR,'box'))===30")
   assert abs(before-await q.evaluate('loadInfo().w')-200)<.01
   await verify('3000','3',True)
   await q.uncheck('#iw-cont')
   await q.click('#iw-save')
   assert await q.is_visible('#iw-save')
   assert await q.evaluate("rowById(CUR,'box').cap===3000")
   await q.click('#iw-cancel')
   await q.evaluate("()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
   q.set_default_timeout(25000)
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.click('[data-page=actors]')
   await q.click('[data-owner=add_test_f][data-member=""]')
   await q.click('[data-cwtab=inv]')
   await verify('3000','3',True)
   await q.fill('#iw-cap','3100')
   await q.uncheck('#iw-known')
   await q.click('#iw-save')
   await verify('3100','3',False)
   assert not errors,errors
   print('PASS')
  finally:print(errors);await b.close()
asyncio.run(main())
