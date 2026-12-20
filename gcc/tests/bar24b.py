"""Phase-specific floating combat bar and declaration shortcut."""
import asyncio
from lib import FIGHTER,SETUP,fresh,async_playwright

async def run(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(5000)
        await q.evaluate(SETUP,dict(pc=3,w=0))
        assert not await q.is_visible('#abar')
        assert not await q.is_visible('#sel-chip')
        await q.click('[data-fold]')
        await q.keyboard.press('Space')
        assert await q.evaluate("CB.phase==='declare'")
        await q.click('[data-fold]')
        await q.keyboard.press('Space')
        assert await q.evaluate("CB.phase!=='declare'||CB.round>1")
        print('PASS hidden footer, folded guard and Space commit')
    finally:await b.close()
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(5000)
        await q.evaluate(SETUP,dict(pc=6,w=0))
        await q.evaluate("()=>{CB.phase='pc';CB.target=F0;CB.moved=0;CB.inSurprise=true;CB.decl={};barState()}")
        for width in (1440,1024,768):
            await q.set_viewport_size(dict(width=width,height=800))
            await q.wait_for_timeout(250)
            for key in ('attack','switch','end'):
                await q.locator('[data-cact='+key+']').click(trial=True)
            print(width,await q.locator('#abar').bounding_box())
            await q.click('[data-cact=switch]')
            await q.locator('#wpick [data-wi]:enabled').first.click(trial=True)
            await q.evaluate("toggleWpick(false)")
        assert not errors,errors
        print('PASS floating controls and weapon menu')
    finally:await b.close()
async def main():
    async with async_playwright() as p:await run(p)
asyncio.run(main())
