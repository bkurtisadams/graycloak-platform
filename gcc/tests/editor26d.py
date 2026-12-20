"""Offline item editor checks for narrow screens, GM settings and player visibility."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items.push({_id:'blade26',notes:'weapon',name:'Long Sword',qty:1,weight:70},
      {_id:'plate26',notes:'armor',name:'Plate Mail',qty:1,weight:450},
      {_id:'test26',name:'Silver case',qty:1,weight:10},
      {_id:'secret26',name:'Secret of the Stars',unid:true,magic:true,qty:1,value:4000});
    gearSetup(CUR);charWin('inv')
   }""")
   async def edit(key):
    await q.evaluate("key=>itemWin(rowById(CUR,key))",key)
    await q.wait_for_selector('#iw-save')
   await edit('blade26')
   assert '1d8' in await q.inner_text('.iw-strip')
   assert not await q.is_visible('#iw-cap')
   await q.click('.iw-compact summary')
   assert await q.locator('#iw-preview div').count()==8
   await q.select_option('#iw-material','paper')
   assert 'Acid 16+' in await q.inner_text('#iw-preview')
   await q.check('#iw-magic')
   assert 'Acid 14+' in await q.inner_text('#iw-preview')
   await q.click('#iw-save')
   await edit('plate26')
   assert 'Base AC 3' in await q.inner_text('.iw-strip')
   await q.click('#iw-cancel')
   await q.set_viewport_size({'width':390,'height':720})
   await edit('test26')
   await q.select_option('#iw-type','container')
   await q.fill('#iw-cap','3000')
   await q.fill('#iw-fix','3')
   assert await q.evaluate("()=>{const e=document.querySelector('.iw-compact');return e.scrollWidth<=e.clientWidth+1}")
   await q.click('#iw-save')
   await edit('test26')
   assert await q.input_value('#iw-cap')=='3000'
   await q.select_option('#iw-type','equipment')
   assert not await q.is_checked('#iw-cont')
   await q.click('#iw-cancel')
   await q.evaluate("localStorage.removeItem(GM_KEY)")
   await edit('secret26')
   assert await q.input_value('#iw-name')=='Unidentified item'
   assert not await q.locator('#iw-val,#iw-material,#iw-magic').count()
   await q.fill('#iw-memo','Found at the abbey')
   await q.click('#iw-save')
   assert await q.evaluate("rowById(CUR,'secret26').name==='Secret of the Stars'&&rowById(CUR,'secret26').memo==='Found at the abbey'")
   assert not errors,errors
   print('PASS item types, preview, narrow layout, hidden identity and player notes')
  finally:
   await b.close()
asyncio.run(main())
