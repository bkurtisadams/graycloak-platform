"""Compact declarations on the offline scene host."""
import asyncio
from lib import FIGHTER,SETUP,fresh,async_playwright
from scenarios import HENCH

async def run(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(5000)
        await q.evaluate(SETUP,dict(pc=3,w=0))
        await q.evaluate(HENCH,dict(lvl=2))
        await q.evaluate("()=>{planAllies();markFoe(F0);declWin()}")
        panel=q.locator('#decl')
        print(await panel.inner_text(),await panel.bounding_box())
        assert (await panel.bounding_box())['width']<=520
        assert not await q.is_visible('[data-dr]')
        await q.click('[data-manual]')
        assert await q.evaluate('commanded(HN)&&RET.autoHench')
        await q.click('[data-auto]')
        await q.click('[data-expand]')
        await q.select_option('[data-ai]',index=1)
        pos=await q.locator('#decl header').bounding_box()
        await q.mouse.move(pos['x']+35,pos['y']+15)
        await q.mouse.down()
        await q.mouse.move(pos['x']+105,pos['y']-95,steps=5)
        await q.mouse.up()
        await q.click('[data-fold]')
        assert not await q.is_visible('#decl-go')
        await q.click('[data-fold]')
        assert (await panel.bounding_box())['x']>pos['x']+55
        assert await q.evaluate('!!declOf(ME0).alt&&!commanded(HN)')
        await q.click('#decl-go')
        assert await q.evaluate("CB.phase!=='declare'||CB.round>1")
        assert not errors,errors
        print('PASS compact declaration, override, contingency, drag, restore and commit')
    finally:await b.close()
async def main():
    async with async_playwright() as p:await run(p)
asyncio.run(main())
