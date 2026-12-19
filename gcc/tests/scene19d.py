"""Scene controls and transition checks. Run from gcc/tests with Playwright."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    browser,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(45000)
        assert await page.inner_text('#scene-kind')=='Town'
        for width in (1400,1024,800,390):
            await page.set_viewport_size(dict(width=width,height=850))
            assert await page.evaluate("()=>{const b=document.querySelector('#world .scene-strip');return b.scrollWidth<=b.clientWidth+1}"),width
        await page.set_viewport_size(dict(width=1400,height=900))
        await page.click('#btn-zoom-in')
        assert await page.inner_text('#zoom-display')=='112%'
        await page.click('#zoom-display')
        assert await page.inner_text('#zoom-display')=='100%'
        grid=await page.evaluate('gridOn')
        await page.click('#scene-view')
        await page.click('#scene-grid')
        assert await page.evaluate('gridOn')!=grid
        await page.click('#w-menu-btn')
        assert await page.is_visible('[data-open=inv]')
        await page.keyboard.press('Escape')
        assert not await page.is_visible('#w-menu')
        await page.evaluate("loadScene('moathouse')")
        assert await page.inner_text('#scene-kind')=='Dungeon'
        await page.click('#scene-view')
        await page.click('[data-open=map]')
        await page.wait_for_selector('#bigmap')
        await page.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96',null,'-160,70')")
        await page.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        await page.click('#map-character')
        await page.wait_for_selector('.actor-frame')
        assert not errors,errors
        print('PASS scene controls, zoom, grid, menus, dungeon and map sheet')
    finally:await browser.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
