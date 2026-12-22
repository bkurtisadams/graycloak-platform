"""Classify a named light crossbow and confirm its proficiency after reload."""
from lib import fresh,FIGHTER,async_playwright
import asyncio

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6000)
  try:
   await q.evaluate("""()=>{
     localStorage.setItem(GM_KEY,'1');
     Object.assign(CUR,{proficiencies:['Crossbow, light'],proficienciesSet:true,specWeapon:''});
     CUR.items.push({_id:'swift',name:'Swift Wind',magic:true,qty:1,weight:40});
     gearSetup(CUR);saveChar(CUR);savePos();charWin('inv');itemWin(rowById(CUR,'swift'));
   }""")
   for key in ['base-weapon','alternate']:
    ids=await q.locator('#iw-'+key+' optgroup option').evaluate_all('opts=>opts.map(o=>o.value)')
    assert len(set(ids))==34 and {'light_crossbow','heavy_crossbow','comp_short_bow','comp_long_bow','sling','dart'}<=set(ids),ids
   await q.select_option('#iw-base-weapon','light_crossbow')
   assert await q.input_value('#iw-type')=='weapon'
   await q.click('#iw-save')
   await q.wait_for_selector('[data-menu=swift]')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   result=await q.evaluate("""()=>{
     const i=weaponList().findIndex(w=>w.itemId==='swift');
     if(i<0)return CUR.items.find(r=>r._id==='swift');
     const w=curWeapon(i);
     return [w.name,w.ranged,w.ammo,w.range,w.dmg,nonProf(CUR,w),nonProf({...CUR,proficiencies:['Heavy Crossbow']},w)];
   }""")
   assert result[:6]==['Swift Wind',True,'light_bolt',60,'1d4+1',0] and result[6]<0,result
   await q.evaluate("()=>{CUR.proficiencies=[];charWin('level');proficiencyEditor(CUR)}")
   await q.select_option('#wp-choice',label='Light Crossbow')
   assert await q.input_value('#wp-choice')=='Light Crossbow'
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
