import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
from scenarios import tracker_detaches_and_follows_combat

async def main():
    async with async_playwright() as p:
        b,q,errors=await fresh(p,FIGHTER)
        try:
            q.set_default_timeout(5000)
            for i in range(3):
                await q.evaluate(SETUP,dict(pc=3,w=0))
                assert await q.is_visible('#feed')
                assert not await q.is_visible('#initbar')
                assert await q.is_visible('#here.popped')==(i!=2)
                if i==1:await q.click('#ct-switch')
                await q.evaluate("()=>{CB.phase='pc';CB.seg=4;CB.init={pc:4,foe:5,side:4,pcSeg:4,foeSeg:5};barState()}")
                assert await q.inner_text('#initbar .rn.on')=='4'
                assert await q.locator('#ct-body .act').count()==1
                print(i,await q.locator('#here').bounding_box(),await q.locator('#initbar').bounding_box())
                await q.evaluate('endCombat()')
                assert not await q.is_visible('.actor-frame[data-pane=combat]')
            assert not errors,errors
            print('PASS automatic pop-out, chat, rail, dock preference, cleanup')
        finally:await b.close()
        await tracker_detaches_and_follows_combat(p)
        print('PASS drag, actor turn, round transition')
asyncio.run(main())
