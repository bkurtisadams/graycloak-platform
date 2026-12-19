"""Offline settings checks. Run from gcc/tests with Playwright."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    b,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(30000)
        async def settings():
            await page.click('[data-page=settings]')
            await page.wait_for_selector('[data-cmd=storage]')
            assert not await page.locator('#btn-settings').count()
            assert not await page.locator('[data-pane=settings] [data-cmd=profile]').count()
        await settings()
        await page.uncheck('[data-pref=gh-roads]')
        await page.check('[data-pref=gh-legend-off]')
        await page.uncheck('[data-pref=gh-show-weather]')
        assert not await page.is_visible('#gh-sky')
        await page.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96',null,'-160,70')")
        url='http://game.local/greyhawk-map.html?pc=add_test_f'
        await page.goto(url,wait_until='domcontentloaded')
        await settings()
        assert not await page.evaluate("travelPref('gh-roads')")
        assert not await page.is_visible('#gh-sky')
        assert await page.is_visible('#legend')
        await page.check('[data-pref=gh-show-weather]')
        await page.wait_for_selector('#gh-sky')
        await page.uncheck('[data-pref=gh-legend-off]')
        assert not await page.is_visible('#legend')
        await page.click('[data-cmd=display]')
        await page.click('#gcc-settings-dialog .gcc-set-done')
        await page.click('[data-page=actors]')
        for cmd in ['profile','wild']:
            await page.wait_for_selector('[data-group=resources] [data-cmd='+cmd+']')
        await page.goto('http://game.local/greyhawk-map.html?pc=',wait_until='domcontentloaded')
        await page.click('#btn-settings')
        await page.wait_for_selector('#gcc-settings-dialog.open')
        assert not errors,errors
        print('PASS shared preferences, map display, party resources and standalone gear')
    finally:await b.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
