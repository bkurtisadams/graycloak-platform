"""Exercise Gear state changes through the live sheet controls."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6000)
  try:
   await q.evaluate("""()=>{
    localStorage.removeItem(GM_KEY);
    CUR.items.push(...[['blade1','Dagger','weapon'],['blade2','Dagger','weapon'],['plate','Platemail +2','magical'],['chain','Chain Mail','armor'],['buck','Small Shield','shield'],['big','Large Shield','shield']].map(([_id,name,notes])=>({_id,name,notes,weight:5,qty:1})));
    gearSetup(CUR);saveChar(CUR);savePos();charWin('inv')
   }""")
   async def choose(row,label):
    await q.click('[data-state="'+row+'"]')
    await q.locator('.cw-menu [data-mi]').filter(has_text='○ '+label).click()
   async def check(expr):
    assert await q.evaluate(expr), (expr,await q.evaluate('[CUR.armorWorn,CUR.acBase,CUR.ac,CUR.acMagAdj,CUR.acShieldAdj,offHand()]'),errors)
   await choose('blade2','Equipped')
   await check('weaponList()[wieldIdx()].itemId==="blade2"')
   assert 'Carried' in await q.inner_text('[data-state=blade1]')
   await choose('plate','Equipped')
   await check('CUR.acBase===3&&+CUR.acMagAdj===-2')
   await choose('chain','Equipped')
   await check('CUR.acBase===5&&!+CUR.acMagAdj&&CUR.items.filter(r=>r.worn&&r.notes==="armor").length===1')
   await choose('buck','Equipped')
   await choose('big','Equipped')
   await check('offHand().name==="Large Shield"&&CUR.acShieldAdj===-1')
   await choose('big','Carried')
   await check('!CUR.acShieldAdj')
   await choose('chain','Carried')
   await check('CUR.acBase===10&&!CUR.armorWorn')
   await choose('chain','Not carried')
   await check('!!CUR.items.find(r=>r._id==="chain").away')
   await choose('chain','Carried')
   await choose('chain','Equipped')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await check('CUR.armorWorn==="Chain Mail"&&CUR.acBase===5&&!CUR.acShieldAdj')
   assert not errors,errors
   print('PASS armour, shield, storage, retrieval, reload')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
