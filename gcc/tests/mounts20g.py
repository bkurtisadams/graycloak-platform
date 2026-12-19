"""Exercise the live PC and independent henchman sheets on the embedded map."""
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
          const ch={...c,_id:'ousse',characterName:'Ousseawin',hpCurrent:45};
          sj(retKey(c),{members:[{id:'hen',kind:'henchman',name:'Ousseawin',ch,hp:45,hpMax:50}],
             mounts:[{id:'hip',type:'hippogriff',name:'Wind',hp:18,hpMax:18},{id:'hip2',type:'hippogriff',name:'Cloud',hp:18,hpMax:18,ownerId:'hen'}]});
          await enterWorld(c._id);
          setSel('hen');ADNDRiding.write(c._id,'hip');
          openTravelActor(c._id,'','sheet');
        }""")
        await page.evaluate("toWorldMap(null,'Testing mounts')")
        await page.wait_for_function("GCCLocalPilot.outside")
        frame=page.frames[1]
        async def choose(root,mount):
            await root.locator('[data-move-box]').click()
            await root.locator('[data-travel-choice="'+mount+'"]').click(timeout=4000)
        pc=page.locator('#win')
        await choose(pc,'')
        assert 'On foot' in await frame.inner_text('#trek small')
        await choose(pc,'hip')
        assert 'Wind' in await frame.inner_text('#trek small'),await frame.inner_text('#trek small')
        print('PASS PC sheet refresh')
        await page.evaluate("openTravelActor(CUR._id,'hen','sheet')")
        hen=page.locator('[data-actor-window="add_test_f/hen"]')
        await choose(hen,'')
        assert await frame.evaluate("GHTravel.pace().move<18&&GHTravel.pace().who.includes('Ousseawin')"),await frame.evaluate("GHTravel.pace()")
        await choose(hen,'hip2')
        assert await frame.evaluate("ADNDRiding.read(ADNDWhere.pc,'hen')==='hip2'&&GHTravel.pace().move===18"),await frame.evaluate('GHTravel.pace()')
        await frame.evaluate("()=>{state.journey={status:'paused'}}")
        await hen.locator('[data-move-box]').click()
        assert await hen.locator('[data-travel-choice=""]').is_disabled()
        assert 'stop the journey' in await hen.locator('[data-ride-panel]').inner_text()
        assert not errors,errors
        print('PASS henchman sheet and pace')
    finally:await b.close()
async def main():
    async with async_playwright() as p:await run(p)
if __name__=='__main__':asyncio.run(main())
