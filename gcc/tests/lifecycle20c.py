"""Offline renderer tests. Run from gcc/tests with Playwright installed."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    browser,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        await page.evaluate("""async()=>{
          const life=GCCLifecycle,check=(v,m)=>{if(!v)throw Error(m)};
          const n=life.status.resources,clock=GCCSession.minute(),old=IMG;
          let hits=0,frames=0;
          const key=life.listen(document,'test-action',()=>hits++);
          const fire=()=>document.dispatchEvent(new Event('test-action'));
          fire();life.exit();fire();life.enter();life.enter();fire();key();fire();
          check(hits===2&&life.status.resources===n,'duplicate registrations');
          const real=window.fetch;
          let release;
          try{
            window.fetch=(url,opt)=>String(url).includes('moathouse_scene')?
              new Promise(resolve=>{release=()=>resolve(new Response('{}'))}):real(url,opt);
            const first=travelTo('moathouse',SCENES.moathouse.start,'stale arrival');
            life.frame(()=>frames++);
            await loadScene('hommlet');
            release();
            check(await first===false,'late arrival');
            await new Promise(requestAnimationFrame);
            check(!frames&&SC==='hommlet'&&GCCSession.minute()===clock,'stale frame or time charge');
          }finally{window.fetch=real}
          SCENES.bad={file:'maps/missing-20c.json',start:{}};
          const failed=await travelTo('bad',{},'bad arrival');
          check(failed===false&&IMG===old&&SC==='hommlet'&&GCCSession.minute()===clock,'failure rollback');
          await ADNDDungeon.begin({seed:'20c',start:'random'});
          check(SC==='dungeon'&&LV==='L1'&&ENC.scene===SC,'generated dungeon');
          await loadScene('hommlet');
          check(life.status.resources===n&&ENC.scene===SC,'return to town');
          (window.GHSave||localStorage).setItem(ADNDRoad.KEY,JSON.stringify({
            stagedAt:12345,monster:'Orc',numberSource:'table',number:2,place:'Kron Hills',terrain:'plains'
          }));
          await ADNDRoad.begin(CUR._id);
          check(SC==='road'&&ENC.scene===SC&&FOES.length===2,'road encounter');
        }""")
        assert not errors,errors
        print('PASS renderer cleanup, superseded travel, missing map, dungeon and road')
    finally:await browser.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
