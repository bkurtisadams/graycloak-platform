"""Offline peaceful placement, dialogue, work, shopping and GM allegiance."""
from lib import fresh,FIGHTER,async_playwright
import asyncio

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(11000)
  try:
   await q.evaluate("""()=>{localStorage.setItem(GM_KEY,'1');path=[];CUR.wealthGP=250;saveChar(CUR);savePos()}""")
   await q.click('[data-page=monsters]')
   await q.click('.mb-tools [data-new]')
   f=q.locator('#be-form')
   await f.locator('[name=label]').fill('Bryn')
   await f.locator('[name=kind]').select_option('NPC')
   await f.locator('details summary').click()
   await f.locator('[name=contact-disposition]').select_option('friendly')
   await f.locator('[name=contact-greeting]').fill('Welcome to my forge.')
   await f.locator('[name=contact-news]').fill('Watch the north road.')
   await f.locator('[name=contact-shop]').select_option('blacksmith')
   await f.locator('[name=contact-quest]').select_option('trader')
   await q.click('[form=be-form]')
   await q.locator('.mb-row').get_by_text('Bryn',exact=True).click()
   pos=await q.evaluate("""()=>{
    const r=cv.getBoundingClientRect();
    for(let i=3;i<=5;i++)for(let j=-1;j<=1;j++){
     const x=ci(tok.x)+i,y=ci(tok.y)+j,[px,py]=w2s(cc(x),cc(y));
     if(standable(x,y)&&canSee(cc(x),cc(y))&&clearLine(tok,{x:cc(x),y:cc(y)}))
      return {x:px*r.width/cv.width,y:py*r.height/cv.height};
    }
   }""")
   await q.locator('.mb-handle').drag_to(q.locator('#cv'),target_position=pos)
   assert await q.evaluate("GCCCreatureScenes.contacts().length===1&&!FOES.some(f=>f.name==='Bryn')"),await q.inner_text('.mb-tools small')
   await q.evaluate("localStorage.removeItem(GM_KEY)")
   await q.locator('#cv').click(position=pos)
   assert 'Welcome to my forge.' in await q.inner_text('#win'),errors
   await q.click('[data-news]')
   assert 'Watch the north road.' in await q.inner_text('#win')
   await q.locator('[data-qa="barn-rats"]').first.click()
   assert await q.evaluate("!!CUR.questLog.active['barn-rats']")
   await q.click('[data-trade]')
   before=await q.evaluate('ADNDPurse.equivGP(purse(CUR))')
   await q.locator('#win [data-buy]:enabled').first.click()
   assert await q.evaluate('ADNDPurse.equivGP(purse(CUR))')<before
   await q.evaluate("()=>{closeWin();localStorage.setItem(GM_KEY,'1');GCCSidebar.select('actors')}")
   async def change(stance):
    await q.evaluate("()=>{const m=GCCCreatures.list().find(m=>m.name==='Bryn');GCCCreatures.show(m.bookId,m)}")
    actor=q.locator('[data-creature-sheet]')
    await actor.locator('details summary').click()
    await actor.locator('[name=contact-disposition]').select_option(stance)
    await actor.locator('[data-interaction]').click()
    await actor.wait_for(state='detached')
   await change('hostile')
   assert await q.evaluate("GCCCreatureScenes.contacts().length===0&&FOES.filter(f=>f.name==='Bryn').length===1")
   await change('neutral')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&GCCCreatureScenes.contacts().length===1")
   assert await q.evaluate("GCCCreatureScenes.contacts()[0].stance==='neutral'&&!FOES.some(f=>f.name==='Bryn')&&!!CUR.questLog.active['barn-rats']")
   assert not errors,errors
   print('PASS friendly placement, player conversation, quest, purchase, allegiance and reload')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
