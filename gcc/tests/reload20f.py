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
        url=page.url
        saved=await page.evaluate("ADNDWhere.get(CUR._id)")
        await page.reload(wait_until="commit")
        await page.wait_for_function("window.GCCLocalPilot?.outside")
        assert page.url==url and await page.evaluate("ADNDWhere.get(CUR._id)")==saved
        assert await page.evaluate("GCCSession.minute()")==stamp
        assert len(page.frames)==2
        print("PASS shell reload at saved position")
        await page.evaluate("localStorage.setItem('gcc-local-pilot','0')")
        await page.reload(wait_until="domcontentloaded")
        await page.wait_for_function("window.GCCSession?.mode()==='world'")
        assert page.url==url and len(page.frames)==1
        await page.evaluate("localStorage.setItem('gcc-local-pilot','1')")
        await page.goto(url,wait_until="domcontentloaded")
        await page.wait_for_function("window.GCCSession?.mode()==='world'")
        assert len(page.frames)==1 and page.url==url
        assert not errors,errors
        print("PASS opt-out and direct standalone map")
    finally:await b.close()
async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
