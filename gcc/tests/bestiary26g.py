"""Copy a bestiary entry, duplicate, verify map access and player visibility."""
from lib import fresh,FIGHTER,async_playwright
import asyncio
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(14000)
   await q.evaluate("()=>{localStorage.setItem(GM_KEY,'1');saveChar(CUR);savePos()}")
   await q.click('[data-page=monsters]')
   await q.fill('[aria-label="Search monsters"]','orc')
   await q.locator('.mb-row').get_by_text('Orc',exact=True).first.click()
   await q.get_by_text('Copy to My creatures',exact=True).click()
   await q.fill('#be-form [name=label]','Ash orc')
   await q.click('[form=be-form]')
   await q.locator('.mb-row').get_by_text('Ash orc',exact=True).click()
   await q.locator('.mb-list').get_by_text('Duplicate',exact=True).click()
   await q.fill('#be-form [name=label]','Ash revenant')
   await q.select_option('#be-form [name=undead]','wight')
   await q.click('[form=be-form]')
   await q.locator('.mb-row').get_by_text('Ash revenant',exact=True).click()
   assert 'Turn as wight' in await q.inner_text('.mb-list')
   await q.evaluate("()=>ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
   await q.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
   q.set_default_timeout(25000)
   await q.click('[data-page=monsters]')
   await q.click('.mb-tools [data-library]')
   await q.locator('.mb-row').get_by_text('Ash revenant',exact=True).click()
   assert 'Turn as wight' in await q.inner_text('.mb-list')
   assert not await q.locator('.mb-handle').count()
   await q.evaluate("localStorage.removeItem('gcc-adnd-gm')")
   await q.fill('[aria-label="Search monsters"]','Ash revenant')
   assert not await q.is_visible('.mb-tools [data-new]')
   assert not await q.locator('.mb-row').count()
   assert not errors,errors
   print('PASS bestiary copy, duplicate, custom traits, world library and player view')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
