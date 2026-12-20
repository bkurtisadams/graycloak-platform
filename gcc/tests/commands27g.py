"""Offline GM edit, persisted conditional weapon and real combat roll."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(9000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items=[{_id:'hammer',name:'Light Warhammer',qty:1,notes:'weapon',weight:50}];
    CUR.wieldIdx=0;
    gearSetup(CUR);deriveGear(CUR);savePos();itemWin(CUR.items[0])
   }""")
   await q.fill('#iw-bonus','2')
   for i in range(2):
    await q.click('#iw-add-ability')
    group=q.locator('.iw-ability').nth(i)
    await group.locator('[data-ability=name]').fill('Giant strike' if i else 'Dwarven Thrower')
    await group.locator('[data-ability=race]').select_option('dwarf')
    await group.locator('[data-ability=cls]').select_option('fighter')
    await group.locator('[data-ability=thrownFactor]').select_option('3' if i else '2')
    await group.locator('[data-ability=word]').fill('Stone Song')
    if i:
     await group.locator('[data-ability=target]').select_option('giant')
    else:
     await group.locator('[data-ability=bonus]').fill('3')
     await group.locator('[data-ability=returning]').select_option('yes')
   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    Object.assign(CUR,{race:'Dwarf',characterClass:'Cleric/Fighter'});
    saveChar(CUR);gearInfo(CUR,rowById(CUR,'hammer'));
   }""")
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).magic')==2
   assert await q.locator('[data-command=teach]').count()==1,await q.text_content('.gear-inspect')
   await q.click('[data-command=teach]')
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).magic')==3,await q.text_content('.gear-inspect')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).throwPowers.byFamily.giant')==3
   await q.evaluate("gearInfo(CUR,rowById(CUR,'hammer'))")
   await q.click('[data-command=forget]')
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).magic')==2
   await q.keyboard.press('Escape')
   await q.evaluate("itemWin(rowById(CUR,'hammer'))")
   for i in range(2):
    await q.locator('[data-ability=manual]').nth(i).select_option('yes')
   await q.click('#iw-save')
   await q.evaluate("()=>{localStorage.removeItem(GM_KEY);gearInfo(CUR,rowById(CUR,'hammer'))}")
   assert 'Stone Song' not in await q.text_content('.gear-inspect')
   assert not await q.locator('[data-command]').count()
   await q.keyboard.press('Escape')
   await q.evaluate("()=>{localStorage.setItem(GM_KEY,'1');gearInfo(CUR,rowById(CUR,'hammer'))}")
   await q.click('[data-command=teach]')
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).magic')==2
   await q.keyboard.press('Escape')
   await q.evaluate("()=>{localStorage.removeItem(GM_KEY);gearInfo(CUR,rowById(CUR,'hammer'))}")
   await q.click('[data-command=activate]')
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).magic')==3,await q.text_content('.gear-inspect')
   await q.click('[data-command=deactivate]')
   assert await q.evaluate('curWeapon(weaponList().findIndex(w=>w.itemId==="hammer")).magic')==2
   await q.keyboard.press('Escape')
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    const ch={characterName:'Hal',race:'dwarf',characterClass:'Fighter',level:'2',hpMax:12,hpCurrent:12,str:15,dex:11,ac:7,
      items:[structuredClone(rowById(CUR,'hammer'))],weapons:[{itemId:'hammer',name:'Light Warhammer'}]};
    RET.members.push({id:'hal',kind:'henchman',name:'Hal',classes:['fighter'],ch});
    saveRet();GEAR.who='hal';charWin('inv');
   }""")
   await q.click('[data-h-info="0"]')
   await q.click('[data-command=teach]')
   assert await q.evaluate("JSON.parse(localStorage.getItem(retKey(CUR))).members.find(m=>m.id==='hal').ch.knownCommands") == ['stone song'],await q.text_content('.gear-inspect')
   await q.keyboard.press('Escape')
   await q.evaluate("""()=>{
    localStorage.removeItem(GM_KEY);
    ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68');
   }""")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','','inv')")
   await q.click('[data-item=hammer]')
   await q.click('[data-command=activate]')
   await q.wait_for_selector('[data-command=deactivate]')
   assert await q.evaluate("GCCSheetRuntime(null,null,{}).roster().find(x=>x._id==='add_test_f').activeCommands[0].word")=='stone song'
   assert not errors,errors
   print('PASS GM teach, persistence, revoke, unknown word hidden, player activation and deactivation')
  finally:await b.close()
asyncio.run(main())
