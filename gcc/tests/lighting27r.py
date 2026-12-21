"""Exercise shipped scene lights, GM classification and saved lighting."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    window.beforeDoors=JSON.stringify(S.doors.map(d=>doorState[d.id]));
    if(S.lights.length!==7||!S.lights.every(sceneFlame))throw Error('Hommlet hearths');
    if(sceneFlame({kind:'torch',fire:false},0)||sceneFlame({kind:'ambient'},0))throw Error('non-fire');
    gmWin('world');
   }""")
   await q.click('#gm-lighting summary')
   await q.fill('#gm-temp','31')
   await q.click('#gm-temp-save')
   assert await q.evaluate('frostGlow()')
   await q.click('[data-light-toggle="0"]')
   assert await q.evaluate('activeLights().length===6')
   await q.select_option('[data-light-type="1"]','light')
   assert not await q.locator('[data-light-toggle="1"]').count()
   await q.evaluate("""async()=>{
     closeWin();
     await loadScene('moathouse','dungeon');
     if(!S.lights.length||!S.lights.every(sceneFlame)||activeLights().length!==7||frostGlow())throw Error('Moathouse');
     await loadScene('abbey','abbey');
     if(S.lights.length!==9||!S.lights.every(sceneFlame))throw Error('Abbey');
     await loadScene('hommlet');
     if(!frostGlow()||activeLights().length!==6||sceneFlame(S.lights[1],1))throw Error('restore');
     if(beforeDoors!==JSON.stringify(S.doors.map(d=>doorState[d.id])))throw Error('doors changed');
     gmWin('world');
   }""")
   await q.click('#gm-lighting summary')
   await q.click('[data-light-toggle="0"]')
   await q.select_option('[data-light-type="1"]','auto')
   await q.fill('#gm-temp','')
   await q.click('#gm-temp-save')
   assert await q.evaluate("activeLights().length===7&&S.lights.every(sceneFlame)&&!('@temperatureF' in doorState)")
   assert not errors,errors
   print('PASS scene flames, GM controls, saved overrides and level isolation')
  finally:await b.close()
asyncio.run(main())
