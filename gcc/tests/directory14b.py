from lib import fresh, FIGHTER

async def directory(p):
    b,pg,errs=await fresh(p,FIGHTER)
    try:
        pg.set_default_timeout(5000)
        await pg.click('[data-page=actors]')
        await pg.click('[data-dir=new]')
        await pg.fill('.ad-dialog input','Greyhawk')
        await pg.click('.ad-dialog button:last-child')
        await pg.click('[data-dir=move]')
        await pg.select_option('.ad-dialog select',index=1)
        await pg.click('.ad-dialog button:last-child')
        assert await pg.locator('.ad-folder .person').count()==1
        await pg.locator(".ad-folder .ad-row").drag_to(pg.locator('.ad-list [data-place=""]'))
        assert await pg.locator(".ad-folder .person").count()==0
        await pg.locator(".ad-row").drag_to(pg.locator(".ad-folder"))
        assert await pg.locator(".ad-folder .person").count()==1
        await pg.click('[data-dir=fold]')
        await pg.fill('.ad-list input','grun')
        await pg.wait_for_timeout(1400)
        assert await pg.locator('.ad-folder .person').is_visible()
        await pg.fill('.ad-list input','')
        await pg.click('[data-dir=edit]')
        await pg.check('.ad-dialog input[type=checkbox]')
        await pg.click('.ad-dialog button:last-child')
        assert await pg.locator('.ad-list .person').is_visible()
        await pg.evaluate("()=>{localStorage.setItem(GM_KEY,'1')}")
        await pg.click('[data-dir=create]')
        await pg.select_option('.ad-dialog [name=type]','npc')
        await pg.fill('.ad-dialog [name=name]','Bert')
        await pg.check('.ad-dialog [name=open]')
        from pathlib import Path
        from lib import GCC
        from urllib.parse import urlparse
        async def serve(route):
            file=Path(GCC)/urlparse(route.request.url).path.lstrip("/")
            if route.request.url.startswith("http://game.local/") and file.is_file() and file.resolve().is_relative_to(Path(GCC)):
                await route.fulfill(path=file)
            else:await route.abort()
        await pg.context.route("**/*",serve)
        async with pg.context.expect_page() as new:
            await pg.click('.ad-dialog button:last-child')
        child=await new.value
        url=child.url
        if url=='about:blank':
            await child.wait_for_url('**/adnd-game.html?*')
            url=child.url
        assert 'createActor=npc' in url,url
        source=pg
        pg=child
        pg.set_default_timeout(5000)
        pg.on("pageerror",lambda e:errs.append(str(e)))
        prev=await pg.evaluate("localStorage.getItem('gcc-active-char')")
        await pg.click('#cc-next')
        for _ in range(25):
            await pg.click('[data-race=human]')
            if await pg.locator('[data-cls=fighter]:enabled').count():break
            await pg.click('#cc-back')
            await pg.click('#cc-roll')
            await pg.click('#cc-next')
        await pg.click('[data-cls=fighter]')
        await pg.click('#cc-next')
        assert await pg.input_value('#cc-name')=='Bert'
        await pg.select_option('#cc-align',index=1)
        for _ in range(4):
            await pg.locator('[data-prof]:not(.on)').first.click()
        for _ in range(3):await pg.click('#cc-next')
        assert await pg.evaluate("allChars().some(c=>c.characterName==='Bert'&&c.actorType==='npc')")
        assert prev==await pg.evaluate("localStorage.getItem('gcc-active-char')")
        await source.wait_for_selector('.ad-row:has-text("Bert")')
        await source.wait_for_selector('.actor-frame .win-h:has-text("Bert")')
        return errs
    finally:await b.close()

if __name__=='__main__':
    import asyncio
    from playwright.async_api import async_playwright
    async def run():
        async with async_playwright() as p:
            errors=await directory(p)
            assert not errors,errors
    asyncio.run(run())
