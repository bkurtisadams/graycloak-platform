"""Offline checks for the shared scene layout. Run from gcc/tests."""
import asyncio
from lib import open_game,async_playwright,MK,FIGHTER

async def check(p):
    browser,page,errors=await open_game(p)
    try:
        page.set_default_timeout(60000)
        await page.set_viewport_size(dict(width=1600,height=900))
        await page.evaluate(MK,dict(FIGHTER,name='Val'))
        await page.evaluate("""async()=>{
          const c=allChars().find(x=>x.characterName==='Val');
          const ch={...c,_id:'ous',characterName:'Ousseawin'};
          sj(retKey(c),{members:[{id:'hen',kind:'henchman',name:'Ousseawin',ch,hp:40,hpMax:40}],mounts:[]});
          await enterWorld(c._id);
        }""")
        async def layout(bar):
            await page.wait_for_selector('#travel-dock nav')
            assert await page.evaluate("""bar=>{
              const box=q=>document.querySelector(q).getBoundingClientRect();
              return Math.abs(box(bar).bottom-box('#travel-dock nav').top)<3 &&
                Math.abs(innerHeight-box('.gcc-layout').bottom)<3;
            }""",bar)
        await page.wait_for_selector('#gh-sky')
        await layout('#world .scene-strip')
        assert 'Ousseawin' in await page.inner_text('#party-summary')
        assert not await page.is_visible('#march-body')
        await page.click('#scene-party')
        await page.click('[data-fid=hen]')
        assert await page.evaluate("SELID==='hen'")
        await page.drag_and_drop('[data-fid=hen]','[data-cell="0,2"]')
        assert await page.is_visible('[data-cell="0,2"] [data-fid=hen]')
        await page.keyboard.press('Escape')
        await page.evaluate("travelTo('moathouse',SCENES.moathouse.start,'Enter the Moathouse',{here:true})")
        await page.wait_for_function("document.querySelector('#gh-sky').hidden")
        assert 'building' not in await page.inner_text('#hint')
        await layout('#world .scene-strip')
        await page.evaluate("localStorage.setItem('gcc-local-pilot','0');toWorldMap('moathouse','Leave')")
        await page.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await page.evaluate('GHKnowledge.ready')
        await page.wait_for_selector('#map-game')
        await page.evaluate("setBarScale('world')")
        await layout('#topbar')
        assert not await page.is_visible('#gcc-bar')
        assert not await page.is_visible('#gcc-version-badge')
        await page.click('#map-game')
        assert await page.is_visible('#gcc-bar')
        await page.keyboard.press('Escape')
        assert not await page.is_visible('#gcc-bar')
        await page.click('[data-page=settings]')
        assert '1.953.00' in await page.inner_text('[data-pane=settings]')
        assert not errors,errors
        print('PASS layout, marching order, dungeon hints, account menu and version')
    finally:await browser.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
