"""Run with PYTHONPATH=tests python tests/sidebar17.py"""
import asyncio
from playwright.async_api import async_playwright
from lib import open_game, MK, FIGHTER

async def check(p):
    b,pg,errs=await open_game(p)
    try:
        pg.set_default_timeout(5000)
        await pg.goto("http://game.local/adnd-game.html?campaign=A",wait_until="domcontentloaded")
        cid=await pg.evaluate(MK,FIGHTER)
        await pg.evaluate("(id)=>enterWorld(id)",cid)
        await pg.evaluate("""()=>{
          CAMP_GM=true;
          GCCAuth.getUser=()=>({uid:'gm'});localStorage.setItem('gcc-campgm-A-gm','1');
          localStorage.setItem('gcc-adnd-gm','1');
          localStorage.setItem('gcc-campaigns',JSON.stringify([{id:'A',characters:[{_id:CUR._id,partyMember:true}]}]));
        }""")
        await pg.click('[data-page=actors]')
        await pg.locator('.dock-grip').press('ArrowLeft')
        assert (await pg.locator('.side').bounding_box())['width']==350
        await pg.click('#fold')
        assert (await pg.locator('.side').bounding_box())['width']==42
        await pg.click('[data-page=actors]')
        async def act(name,action,value=None):
            await pg.locator('.ad-row .person').filter(has_text=name).first.click(button='right')
            await pg.locator('.ad-popup').get_by_text(action,exact=True).click()
            if value:
                await pg.fill('.ad-dialog input',value)
                await pg.click('.ad-dialog button:last-child')
                assert not await pg.locator('.ad-dialog [role=alert]').count(),await pg.inner_text('.ad-dialog')
        await act('Grunk','Duplicate','Test "A"')
        assert await pg.evaluate("GCC.getCampaign('A').characters[1].partyMember===false")
        await act('Test "A"','Rename','Beta')
        await act('Beta','Archive on this device')
        assert await pg.locator('.ad-row').count()==1
        await pg.click('[data-dir=archive]')
        await act('Beta','Restore')
        await pg.click('[data-dir=archive]')
        await act('Beta','Delete actor','Beta')
        assert await pg.evaluate('allChars().length')==1
        assert await pg.evaluate("GCC.getCampaign('A').characters.length") == 1
        await pg.locator('.ad-row .person').first.click(button='right')
        await pg.locator('.ad-popup').get_by_text('Delete actor',exact=True).click()
        await pg.fill('.ad-dialog input','Grunk')
        await pg.click('.ad-dialog button:last-child')
        assert 'Switch' in await pg.inner_text('.ad-dialog [role=alert]')
        await pg.keyboard.press('Escape')
        for op,name in [('new','Parent'),('sub','Child')]:
            await pg.click('[data-dir='+op+']')
            await pg.fill('.ad-dialog input[name=name]',name)
            await pg.click('.ad-dialog button:last-child')
        assert await pg.locator('.ad-folder .ad-folder').count()==1
        await pg.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        box=await pg.locator('#travel-panel').bounding_box()
        assert box['width']==350 and box['y']+box['height']==950,box
        assert not errs,errs
        print('Sidebar, actor actions, folders and wilderness layout passed')
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:
        await check(p)

if __name__=='__main__': asyncio.run(main())
