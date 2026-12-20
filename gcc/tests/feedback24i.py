"""Player feedback after the barn playtest. Run from gcc/tests."""
import asyncio,re
from lib import FIGHTER,SETUP,fresh,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(35000)
   await q.keyboard.press('m')
   dest=q.locator('#town-dest')
   await dest.wait_for()
   spot=await q.evaluate("""()=>{
     const bm=$('bigmap');bm.style.width='310px';
     const s=520/Math.max(S.cols,S.rows),p=PLACES.find(t=>t.id==='wench');
     for(let y=.5;y<S.rows;y++)for(let x=.5;x<S.cols;x++){
       if(placeRoom(p)&&bldgAt(x,y)===placeRoom(p)&&Math.abs(p.y-y)*s>11&&Math.hypot(x-p.x,y-p.y)>3)
         return {x:1+x*s*bm.clientWidth/bm.width,y:1+y*s*bm.clientHeight/bm.height};
     }
   }""")
   assert spot
   await q.locator('#bigmap').hover(position=spot)
   assert 'wench' in (await q.locator('#bigmap').get_attribute('title')).lower()
   print('PASS scaled building outside label')
   await dest.select_option(label=await dest.locator('option').filter(has_text=re.compile('trader',re.I)).first.inner_text())
   await q.click('#town-go')
   await q.wait_for_function("openPlace?.name.toLowerCase().includes('trader')")
   print('PASS walk to trader')
   await q.evaluate("""()=>{
     closeWin();CUR.questLog={active:{'barn-rats':{step:1}},done:{}};
     window.baseXP=xpTotal(CUR);ADNDQuests.handIn('barn-rats',0)
   }""")
   assert await q.evaluate('xpTotal(CUR)-baseXP===28')
   assert '25 + 3 prime requisite = 28' in await q.inner_text('body')
   print('PASS bonus quest XP')
   await q.evaluate(SETUP,dict(pc=2,w=0))
   await q.evaluate("""()=>{
     savePos();CB.phase='pc';CB.decl.pc={k:'charge'};CB.target=F0;
     CB.order=[{pc:true,seg:2}];CB.seg=2;CB.oi=0;CB.went=new Set();
     CB.init={pc:2,foe:1,pcSeg:2,foeSeg:1,side:2};barState()
   }""")
   assert 'Strike instead' in await q.inner_text('#ct-body')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("CB?.phase==='pc'")
   chat=await q.inner_text('.feed-list')
   assert 'Combat resumed' in chat and 'you return to ' not in chat.lower(),chat[-400:]
   assert 'Already in reach' in await q.inner_text('[data-cact=attack]')
   print('PASS charge and resume')
   await q.evaluate("""()=>{
     window.oldXP=xpTotal(CUR);CB.foes.forEach(f=>{f.hp=0;f.dead=true});endCheck()
   }""")
   delta=await q.evaluate('xpTotal(CUR)-oldXP')
   assert delta>0 and f'prime requisite = {delta} XP' in await q.inner_text('body')
   assert not errors,errors
   print('PASS victory XP')
  finally:await b.close()
asyncio.run(main())
