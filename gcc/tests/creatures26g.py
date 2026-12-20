"""Offline custom monster and NPC library through named and group placement."""
from lib import fresh,FIGHTER,async_playwright
import asyncio

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(8500)
   await q.evaluate("()=>{localStorage.setItem(GM_KEY,'1');path=[];saveChar(CUR);savePos()}")
   await q.click('[data-page=monsters]')
   await q.click('.mb-tools [data-new]')
   form=q.locator('#be-form')
   await form.locator('[name=kind]').select_option('NPC')
   for k,v in dict(label='Abbey guard',folder='Abbey',ac='2',hp='27',hd='5',move='120',xp='75',per='2',abilities='Signal the tower').items():
    await form.locator('[name='+k+']').fill(v)
   await form.locator('[name=person]').select_option('yes')
   await form.locator('[data-add]').click()
   await form.locator('.be-row').last.locator('input').first.fill('Bash')
   damage=form.locator('.be-row').last.locator('input').last
   await damage.fill('0d8')
   await q.click('[form=be-form]')
   assert await form.is_visible()
   await damage.fill('2d4+1')
   await q.click('[form=be-form]')
   await q.wait_for_selector('.mb-row')
   await q.select_option('[aria-label="Creature folder"]','/Abbey')
   await q.locator('.mb-row').first.click()
   assert 'Signal the tower' in await q.inner_text('.mb-list')
   pos=await q.evaluate("""()=>{
     const r=cv.getBoundingClientRect(),out=[];
     for(let i=3;i<=8;i++){
       const x=ci(tok.x)+i,y=ci(tok.y),[px,py]=w2s(cc(x),cc(y));
       if(px>10&&px<cv.width-20&&standable(x,y)&&!stepBlocked(x-1,y,x,y))
         out.push({x:px*r.width/cv.width,y:py*r.height/cv.height});
     }
     return out
   }""")
   await q.locator('.mb-handle').drag_to(q.locator('#cv'),target_position=pos[0])
   assert await q.evaluate("FOES.some(f=>f.name==='Abbey guard'&&f.M.ac===2&&f.M.person&&f.M.attacks[1].dmg==='2d4+1'&&f.hp===27&&f.M.xp[0]===75)"),await q.inner_text('.mb-tools small')
   await q.click('[data-make-actor]')
   actor=q.locator('[data-creature-sheet]')
   await actor.locator('[name=label]').fill('Gorak')
   await actor.locator('[type=submit]').click()
   assert await q.evaluate('GCCCreatures.list().length===1'),await actor.inner_text()
   await q.locator('[data-actor-window^=independent] .win-x').click()
   await q.evaluate("GCCSidebar.select('actors')")
   await q.locator('[data-actor-id^="creature:"]').first.drag_to(q.locator('#cv'),target_position=pos[-1])
   assert await q.evaluate("FOES.some(f=>f.name==='Gorak'&&f.M.ac===2)")
   await q.click('[data-page=monsters]')
   await q.locator('.mb-list').get_by_text('Edit',exact=True).click()
   await form.locator('[name=ac]').fill('9')
   await q.click('[form=be-form]')
   await q.locator('.mb-row').first.click()
   q.once('dialog',lambda d:asyncio.create_task(d.accept()))
   await q.locator('.mb-list').get_by_text('Delete',exact=True).click()
   await q.wait_for_selector('.mb-row',state='detached')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&FOES.length")
   assert await q.evaluate("""()=>['Gorak','Abbey guard'].every(n=>FOES.some(f=>f.name===n&&f.M.ac===2&&f.M.attacks.length===2))""")
   assert not errors,errors
   print('PASS template, routine, named actor, placement and independent reload after deletion')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
