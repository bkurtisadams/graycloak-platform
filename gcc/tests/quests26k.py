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
   await actor.locator('[name=contact-job]').select_option('show')
   await actor.locator('[name=contact-item]').fill('Amber bead')
   await actor.locator('[name=contact-number]').fill('1')
   await actor.locator('[name=contact-job2]').select_option('deliver')
   await actor.locator('[name=contact-recipient2]').select_option('npc-tess')
   await actor.locator('[name=contact-item2]').fill('Amber bead')
   await actor.locator('[name=contact-number2]').fill('3')
   await actor.locator('[name=contact-job3]').select_option('go')
   await actor.locator('[name=contact-place3]').select_option('smith')
   await actor.locator('[data-interaction]').click()
   await actor.wait_for(state='detached')
   await q.evaluate("""()=>{
     localStorage.removeItem(GM_KEY);
     CUR.items.push({_id:'packK',name:'Backpack',qty:1,cap:30,away:{sc:'hommlet',name:'Inn'}},
       {_id:'leftK',name:'Amber bead',qty:8,in:'packK'},
       {_id:'oneK',name:'Amber bead',qty:1});
     saveChar(CUR);savePos();
     GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Bryn'));
   }""")
   await q.click('[data-qa^="job-"]')
   await q.click('[data-exchange]')
   assert await q.evaluate("CUR.items.find(r=>r._id==='oneK').qty===1")
   await q.evaluate("()=>GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Tess'))")
   assert await q.is_disabled('[data-exchange]')
   await q.evaluate("""()=>{
    CUR.items.push({_id:'moreK',name:'Amber bead',qty:4});saveChar(CUR);
    GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Tess'))
   }""")
   # A failed character save must leave the step and both stacks intact.
   await q.evaluate("""()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
     if(k===CHARS_KEY){Storage.prototype.setItem=write;throw Error('Simulated storage failure')}
     return write.call(this,k,v)
    };
   }""")
   await q.click('[data-exchange]')
   assert await q.evaluate("""()=>CUR.items.find(x=>x._id==='oneK').qty===1&&
    CUR.items.find(x=>x._id==='moreK').qty===4&&ADNDQuests.journalBody().includes('Step 2 of 3')""")
   await q.click('[data-exchange]')
   assert await q.evaluate("""()=>!CUR.items.some(r=>r._id==='oneK')&&CUR.items.find(r=>r._id==='moreK').qty===2&&
    CUR.items.find(r=>r._id==='leftK').qty===8&&townGoals().some(x=>x.p.id==='smith')"""),errors
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&GCCCreatureScenes.contacts().length===2")
   assert await q.evaluate("CUR.items.find(r=>r._id==='moreK').qty===2")
   await q.evaluate("""()=>{
     const smith=PLACES.find(p=>p.id==='smith');
     const origin={...tok};tok.x=smith.x;tok.y=smith.y;
     finishWalk(0,null);Object.assign(tok,origin);visCache=null;
   }""")
   assert await q.evaluate("ADNDQuests.journalBody().includes('Return to Bryn')"),await q.evaluate("ADNDQuests.journalBody()")
   await q.evaluate("()=>GCCContacts.open(GCCCreatureScenes.contacts().find(p=>p.name==='Bryn'))")
   before=await q.evaluate('ADNDPurse.equivGP(purse(CUR))')
   await q.click('[data-qh^="job-"]')
   assert await q.evaluate('ADNDPurse.equivGP(purse(CUR))')==before+11
   assert not errors,errors
   print('PASS retrieval, stored pack exclusion, partial delivery, reload, visit and payout')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
