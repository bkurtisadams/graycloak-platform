import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(18000)
  try:
   await q.evaluate("""()=>{
     localStorage.removeItem(GM_KEY);CUR.hpCurrent=199;
     CUR.items.push({_id:'dose',name:'Potion of Healing',qty:1,notes:'supply'},
      {_id:'rod',name:'Rod',magic:true,qty:1,itemRules:{version:1,combat:{charges:2,maximum:3}}});
     gearSetup(CUR);saveChar(CUR);ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68');
   }""")
   await q.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','','inv')")
   for key,label in [('dose','Drink'),('rod','Spend 1 charge')]:
    await q.click('[data-item='+key+']')
    await q.click('.gear-inspect button:has-text("'+label+'")')
    await q.wait_for_selector('.gear-inspect',state='detached',timeout=3000)
   assert await q.evaluate("""()=>{
     const c=GCCSheetRuntime(null,null,{}).roster().find(x=>x._id==='add_test_f');
     return c.hpCurrent===200&&!c.items.some(x=>x._id==='dose')&&c.items.find(x=>x._id==='rod').itemRules.combat.charges===1
   }""")
   assert not errors,errors
   print('PASS map drink, cap, charge and save')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
