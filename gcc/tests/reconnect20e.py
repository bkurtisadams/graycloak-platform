"""Exercise page history and a cold reconnect without a campaign server."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    b,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(80000)
        await page.evaluate("""()=>{
          localStorage.setItem('gcc-local-pilot','1');
          window.before=GCCSession.minute();
          toWorldMap(null,'Leave town');
        }""")
        await page.wait_for_function('GCCLocalPilot.outside')
        await page.evaluate("history.back()")
        await page.wait_for_timeout(350)
        assert await page.evaluate("GCCLocalPilot.outside&&location.pathname.endsWith('greyhawk-map.html')&&GCCSession.minute()===before")
        await page.evaluate("history.forward()")
        await page.wait_for_timeout(350)
        assert await page.evaluate("GCCLocalPilot.outside&&ADNDWhere.get(CUR._id).kind==='world'&&GCCSession.minute()===before")
        print('PASS browser history')
        stamp=await page.evaluate("GCCSession.minute()")
        url=await page.evaluate("ADNDWhere.link('adnd-game.html?enter=1',CUR._id)")
        await page.goto('http://game.local'+url,wait_until='domcontentloaded')
        await page.wait_for_function("window.GCCLocalPilot?.outside")
        await page.frames[1].click('#trek-action')
        await page.wait_for_function("!GCCLocalPilot.active&&S&&IMG&&SC==='hommlet'")
        assert await page.evaluate("GCCSession.minute()")==stamp
        print('PASS outdoor reconnect and return')
        await page.evaluate("ADNDDungeon.begin({seed:'20e',start:'random'})")
        await page.wait_for_function("SC==='dungeon'&&LV==='L1'")
        saved=await page.evaluate("[GCCSession.minute(),tok.x,tok.y,LV]")
        await page.reload(wait_until='domcontentloaded')
        await page.wait_for_function("window.GCCSession&&SC==='dungeon'&&LV==='L1'&&IMG")
        assert await page.evaluate("[GCCSession.minute(),tok.x,tok.y,LV]")==saved
        assert not errors,errors
        print('PASS dungeon reconnect')
    finally:await b.close()
async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
