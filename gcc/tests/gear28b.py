"""The world sheet must edit personal equipment without changing employer cargo."""
from scenarios import open_game, MK, FIGHTER, async_playwright
import asyncio

async def main():
 async with async_playwright() as p:
  b,q,errors=await open_game(p)
  try:
   q.set_default_timeout(7500)
   await q.evaluate(MK,dict(FIGHTER,name='Kris',lvl=3))
   await q.evaluate("""()=>{
    const c=allChars().find(x=>x.characterName==='Kris');
    localStorage.setItem(GM_KEY,'1');
    c.items.push({_id:'shared',name:'Party supplies',qty:2,weight:10,away:{hold:'hal',name:'Hal'}});
    gearSetup(c);saveChar(c);
    const ch={_id:'hal',characterName:'Hal',characterClass:'Fighter',level:'2',hpCurrent:11,hpMax:12,ac:6,str:12,
      weapons:[],items:[{_id:'shared',name:'Silver case',qty:1,weight:10},{_id:'pouch',name:'Red pouch',cap:15,weight:5,qty:1}]};
    localStorage.setItem(retKey(c),JSON.stringify({members:[{id:'hal',kind:'henchman',name:'Hal',classes:['fighter'],ch}],mounts:[]}));
    ADNDWhere.setWorld(c._id,54,49,'N4-96','A','-158,68');
   }""")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   async def show():
    await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
    await q.evaluate("openTravelActor('add_test_f','hal','inv')")
    await q.wait_for_selector('[data-h-menu="0"]')
   await show()
   await q.click('[data-h-menu="0"]')
   await q.locator('.cw-menu').get_by_text('Edit',exact=True).click()
   assert await q.input_value('#iw-name')=='Silver case'
   await q.fill('#iw-memo','For Val')
   await q.click('#iw-save')
   await q.wait_for_selector('[data-h-item="0"]')
   await q.drag_and_drop('[data-h-item="0"]','[data-h-item="1"]')
   await q.wait_for_function("JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0].ch.items[0].in==='pouch'")
   await q.drag_and_drop('[data-h-item="0"]','[data-personal-top]')
   await q.wait_for_function("!JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0].ch.items[0].in")
   await q.reload(wait_until='domcontentloaded')
   await show()
   assert await q.evaluate("""()=>{
    const c=GCCSheetRuntime(null,null,{}).roster().find(x=>x._id==='add_test_f');
    const r=c.items.find(x=>x._id==='shared');
    const ch=JSON.parse(localStorage['gcc-retinue-add_test_f']).members[0].ch;
    return r.name==='Party supplies'&&!r.memo&&ch.items[0].memo==='For Val'&&ch.ac===6;
   }""")
   assert not errors,errors
   print('PASS world follower editor, matching cargo ID and reload')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
