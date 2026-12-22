"""Check contrast and situational save selection in both hosts."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(q):
 for key,label,need,mod in [('wis','Mental spell',14,'3 Wisdom'),('dex','Area spell',14,'2 Dexterity'),('dex','Aimed magic item',11,'2 Dexterity')]:
  button=q.locator('[data-ability='+key+']')
  if await button.get_attribute('aria-expanded')!='true':await button.click()
  assert await button.locator('.cw-v').evaluate('e=>getComputedStyle(e).color')=='rgb(255, 242, 206)'
  panel=q.locator('[data-breakdown='+key+']')
  await panel.locator('button').filter(has_text=label).click()
  text=await panel.locator('output').inner_text()
  assert mod in text and 'needs '+str(need) in text and 'Val' in text,text
 await q.click('[data-ability=int]')
 await q.click('[data-breakdown=int] button')
 assert '≤ 65' in await q.inner_text('[data-breakdown=int] output')

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Val'))
  try:
   q.set_default_timeout(5000)
   await q.evaluate("""()=>{
    Object.assign(CUR,{characterClass:'Magic-User',wis:17,dex:16,int:16,saveSpell:14,saveRSW:11});
    saveChar(CUR);charWin('sheet');
   }""")
   await check(q)
   await q.evaluate("ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','','sheet')")
   await check(q)
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
