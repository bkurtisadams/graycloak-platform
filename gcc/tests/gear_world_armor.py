from scenarios import open_game, MK, FIGHTER, async_playwright
import asyncio
async def main():
 async with async_playwright() as p:
  b,q,errs=await open_game(p)
  try:
   q.set_default_timeout(11000)
   await q.evaluate(MK,dict(FIGHTER,name='Kris',lvl=3))
   await q.evaluate("""()=>{
    const c=allChars().find(x=>x.characterName==='Kris');
    localStorage.removeItem(GM_KEY);
    c.items.push({_id:'ward',name:'Ring of Protection +3',notes:'magical',magic:true,worn:false,qty:1},{_id:'wa',name:'Chain Mail',notes:'armor',weight:30,qty:1});
    gearSetup(c);saveChar(c);
    ADNDWhere.setWorld(c._id,54,49,'N4-96','A','-158,68');
   }""")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','','inv')")
   await q.click('[data-state=wa]')
   await q.locator('.cw-menu [data-mi]').filter(has_text='○ Equipped').click()
   await q.wait_for_function("GCCSheetRuntime(null,null,{}).roster().find(x=>x._id==='add_test_f').armorWorn==='Chain Mail'")
   for label,adj in [('Equipped',-3),('Carried',0)]:
    await q.click('[data-state=ward]')
    await q.locator('.cw-menu [data-mi]').filter(has_text='○ '+label).click()
    await q.wait_for_function("n=>+GCCSheetRuntime(null,null,{}).roster().find(x=>x._id==='add_test_f').acMagAdj===n",arg=adj)
   assert not errs,errs
   print('PASS world map Gear')
  finally:
   print(errs)
   await b.close()
asyncio.run(main())
