"""Run with python tests/breakdown27h.py."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(45000)
  try:
   await q.goto('http://game.local/adnd-game.html?campaign=A&pc=add_test_f&enter=1',wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='add_test_f'&&!!RET&&!!RULES")
   await q.evaluate("""()=>{
    localStorage.removeItem(GM_KEY);
    CUR.items.push({_id:'band',name:'Ring of Protection +3',qty:1,magic:true,notes:'magical',worn:true},
      {_id:'secret',name:'Ring of Protection +1',qty:1,magic:true,unid:true,notes:'magical',worn:true});
    gearSetup(CUR);deriveGear(CUR);saveChar(CUR);savePos();charWin('fx');
   }""")
   effect_id=await q.evaluate("GHEffects.list(CUR._id,{type:'gear_protection'}).find(e=>e.sourceId==='band').id")
   async def check():
    panel=q.locator('[data-magic-effects]').first
    text=await panel.text_content()
    assert 'Saves +3' in text and 'Ring of Protection +1' not in text,text
    await panel.locator('[data-magic-item]').filter(has_text='Ring of Protection +3').click()
    assert 'While worn' in await q.text_content('.gear-inspect')
    await q.keyboard.press('Escape')
   await check()
   await q.evaluate("""()=>{
    const ch={characterName:'Hal',race:'dwarf',characterClass:'Fighter',level:'2',hpMax:12,hpCurrent:12,str:15,dex:11,ac:7,
      items:[structuredClone(rowById(CUR,'band'))],weapons:[{name:'Light Warhammer'}]};
    RET.members.push({id:'hal',kind:'henchman',name:'Hal',classes:['fighter'],ch});
    saveRet();GEAR.who='hal';charWin('fx');
   }""")
   await check()
   assert await q.evaluate("id=>GHEffects.list(CUR._id,{targetId:'hal'}).some(e=>e.sourceId==='band'&&e.id!==id)",effect_id)
   await q.evaluate("ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','','inv')")
   await q.click('[data-cwtab=fx]')
   await check()
   assert await q.evaluate("id=>GHEffects.list('add_test_f',{type:'gear_protection'}).some(e=>e.id===id)",effect_id)
   assert not errors,errors
   print('PASS PC and henchman Effects, unidentified item privacy, item dialogs and world map')
  finally:await b.close()
asyncio.run(main())
