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
   await q.evaluate("localStorage.removeItem(GM_KEY)")
   await q.locator('#cv').click(position=pos)
   assert 'Welcome to my forge.' in await q.inner_text('#win'),errors
   await q.click('[data-qa^="job-"]')
   assert await q.evaluate("ADNDQuests.journalBody().includes('FORGE ERRAND')")
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&GCCCreatureScenes.contacts().length===1")
   await q.evaluate("""()=>{
     const p=GCCCreatureScenes.contacts()[0];
     p.job.gold='80';
     ADNDQuests.talked('druid');GCCContacts.open(p)
   }""")
   before=await q.evaluate('ADNDPurse.equivGP(purse(CUR))')
   await q.click('[data-qh^="job-"]')
   assert await q.evaluate('ADNDPurse.equivGP(purse(CUR))')==before+11
   assert await q.evaluate("""()=>{
     const p=GCCCreatureScenes.contacts()[0];
     if(ADNDQuests.contactWork(p)||!ADNDQuests.journalBody().includes('Forge errand'))return false;
     const f={...p,contactId:'second',job:{...p.job,job:'kill',creature:'Ogre',number:'1'}};
     const k=()=>ADNDQuests.fightEnd([{name:'Ogre #2',dead:true}]);
     k();
     const panel=document.createElement('div'),w=ADNDQuests.contactWork(f);
     panel.innerHTML=w.html;ADNDQuests.bindWork(panel,()=>{},w.quest);panel.querySelector('[data-qa]').click();
     if(ADNDQuests.contactWork(f).html.includes('data-qh='))return false;
     k();ADNDQuests.tick();
     return ADNDQuests.contactWork(f).html.includes('data-qh=')
   }""")
   assert not errors,errors
   print('PASS custom quest, reload, locked reward, single payout, bounty baseline')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
