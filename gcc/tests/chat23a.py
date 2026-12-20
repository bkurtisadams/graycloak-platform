"""Shared feed regression for paired records, combat resizing and reading history."""
import asyncio
from lib import fresh, FIGHTER, async_playwright

async def main():
    async with async_playwright() as p:
        browser, page, errors = await fresh(p, FIGHTER)
        try:
            await page.click('[data-page=chat]')
            panel = page.locator('[data-pane=chat]')
            feed = panel.locator('.feed-list')
            jump = panel.locator('.feed-jump')
            await page.evaluate("""()=>{
                nar('Quest taken: Grove'); logl('Quest taken: Grove');
                nar('You rested for 7 days.'); logl('You rested for 7 days. +3 hp.');
                logl('d20 17'); logl('d20 17');
                for(let i=0;i<60;i++)logl('Event '+i);
            }""")
            await feed.get_by_text('Event 59', exact=True).wait_for()
            body = await feed.inner_text()
            assert body.count('Quest taken: Grove') == body.count('You rested for') == 1
            assert '+3 hp.' in body and body.count('d20 17') == 2
            await feed.evaluate("""el=>{
                el.style.maxHeight='145px';
                logl('Surprise segment 1');
            }""")
            await feed.get_by_text('Surprise segment 1').wait_for()
            bottom = 'el=>el.scrollHeight-el.scrollTop-el.clientHeight<2'
            assert await feed.evaluate(bottom) and await jump.is_hidden()
            await feed.evaluate("el=>el.scrollTop=85")
            await page.evaluate("logl('Pilgrim attacks')")
            await jump.wait_for(timeout=3000)
            assert abs(await feed.evaluate('el=>el.scrollTop') - 85) < 3
            await jump.click()
            await feed.evaluate("el=>el.style.maxHeight='90px'")
            await page.wait_for_timeout(200)
            assert await feed.evaluate(bottom) and await jump.is_hidden()
            assert not errors, errors
            print('PASS paired events, repeated rolls, resize, manual scrolling and resume')
        finally:
            await browser.close()

asyncio.run(main())
