"""GM-authored contact quests and character journal."""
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
   await f.locator("[name=contact-job]").select_option("talk")
   await f.locator("[name=contact-recipient]").select_option("druid")
   await f.locator("[name=contact-title]").fill("Forge errand")
   await f.locator("[name=contact-gold]").fill("11")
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
   await q.evaluate("""()=>{
    const rows=GCCCreatures.list(),m=rows.find(x=>x.name==='Bryn');
    const n=structuredClone(m);n.name='Tess';n.id='tess';n.contact.job='';
    n.placement.x=tok.x;n.placement.y=tok.y;
    GCCCreatures.write([...rows,n]);GCCCreatureScenes.refresh();
    GCCCreatures.show(m.bookId,m);
   }""")
   actor=q.locator('[data-creature-sheet]')
   await actor.locator('details summary').click()
   await actor.locator('[name=contact-recipient]').select_option('npc-tess')
   await actor.locator('[name=contact-job2]').select_option('kill')
   await actor.locator('[name=contact-creature2]').fill('Ogre')
   await actor.locator('[name=contact-number2]').fill('1')
   await actor.locator('[name=contact-job3]').select_option('talk')
   await actor.locator('[name=contact-recipient3]').select_option('druid')
   await actor.locator('[data-interaction]').click()
   await actor.wait_for(state='detached')
   await q.evaluate("""()=>{localStorage.removeItem(GM_KEY);GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Bryn'))}""")
   assert 'Speak to Tess' in await q.inner_text('#win')
   await q.click('[data-qa^="job-"]')
   assert await q.evaluate("""()=>{
    ADNDQuests.fightEnd([{name:'Ogre #1',dead:true}]);
    ADNDQuests.talked('trader');
    return townGoals().some(x=>x.p.name==='Tess')&&ADNDQuests.journalBody().includes('Step 1 of 3')
   }""")
   await q.evaluate("()=>GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Tess'))")
   assert await q.evaluate("ADNDQuests.journalBody().includes('0 of 1')")
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&GCCCreatureScenes.contacts().length===2")
   assert await q.evaluate("""()=>{
    ADNDQuests.fightEnd([{name:'Ogre #2',hp:0}]);ADNDQuests.tick();
    return ADNDQuests.journalBody().includes('Step 3 of 3')
   }""")
   await q.evaluate("()=>ADNDQuests.talked('druid')")
   assert await q.evaluate("townGoals().some(x=>x.p.name==='Bryn')")
   await q.evaluate("()=>GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Bryn'))")
   before=await q.evaluate('ADNDPurse.equivGP(purse(CUR))')
   await q.click('[data-qh^="job-"]')
   assert await q.evaluate('ADNDPurse.equivGP(purse(CUR))')==before+11
   assert not errors,errors
   print('PASS contact identity, ordered steps, bounty baseline, reload, map and payout')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
