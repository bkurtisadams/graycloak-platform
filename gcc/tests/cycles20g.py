"""Exercise repeated renderer teardown in one real browser tab."""
import asyncio
from lib import open_game, MK, FIGHTER, async_playwright

async def run(p):
    b,page,errors=await open_game(p)
    try:
        page.set_default_timeout(60000)
        await page.evaluate(MK,dict(FIGHTER,name='Val'))
        await page.evaluate("""async()=>{
          localStorage.setItem('gcc-local-pilot','1');
          const c=allChars().find(x=>x.characterName==='Val');
          c.xp=12345;saveChar(c);
          const ch={...c,_id:'ousse',characterName:'Ousseawin',hpCurrent:45};
          sj(retKey(c),{members:[{id:'hen',kind:'henchman',name:'Ousseawin',ch,hp:45,hpMax:50}],
             mounts:[{id:'hip',type:'hippogriff',name:'Wind',hp:18,hpMax:18}]});
          await enterWorld(c._id);
          setSel('hen');ADNDRiding.write(c._id,'hip');
          openTravelActor(c._id,'','inv');
          window.gearTab=document.querySelector('#win [data-cwtab=inv].on');
          window.snapshot=()=>JSON.stringify([CUR._id,CUR.hpCurrent,CUR.items,CUR.xp,
            party().map(m=>[m.id,m.ch.hpCurrent,m.ch.items,m.ch.xp]),RET.mounts.map(m=>[m.id,m.hp]),
            SELID,ORDER.map(m=>m.id),RET.form,ADNDRiding.read(CUR._id),GCCSession.minute(),GCCLifecycle.status.resources]);
        }""")
        await page.click('[data-page=chat]')
        await page.fill('#travel-dock .feed-compose input','unsent note')
        await page.evaluate("window.composer=document.querySelector('#travel-dock .feed-compose input')")
        cdp=await page.context.new_cdp_session(page)
        async def counts():
            return (await cdp.send("Runtime.evaluate",dict(expression="""[window,document].map(o=>Object.fromEntries(Object.entries(getEventListeners(o)).map(([k,v])=>[k,v.length])))""",includeCommandLineAPI=True,returnByValue=True)))['result']['value']
        await page.wait_for_function("true")
        before=await page.evaluate("snapshot()")
        for i in range(20):
            await page.evaluate("toWorldMap(null,'Trip %d')"%i)
            await page.wait_for_function("GCCLocalPilot.outside")
            assert len(page.frames)==2
            await page.frames[1].evaluate("()=>{setTimeout(()=>enterHere('hommlet'),30)}")
            await page.wait_for_function("!GCCLocalPilot.active")
            assert await page.evaluate("gearTab&&gearTab===document.querySelector('#win [data-cwtab=inv].on')&&composer.isConnected&&composer.value==='unsent note'")
            after=await page.evaluate("snapshot()")
            assert after==before,(i,before,after)
            assert len(page.frames)==1 and not errors,errors
            if i==0:baseline=await counts()  # Playwright installs input listeners lazily
            assert await counts()==baseline,(baseline,await counts())
            print('PASS trip',i+1,flush=True)
        await page.locator('#travel-dock .feed-compose input').press('Enter')
        assert (await page.locator('#travel-dock .feed-list').inner_text()).count('unsent note')==1
        print('PASS single chat submission')
    finally:await b.close()

async def main():
    async with async_playwright() as p:await run(p)
if __name__=='__main__':asyncio.run(main())
