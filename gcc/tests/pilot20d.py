import asyncio
from lib import fresh,FIGHTER,async_playwright

async def run(p):
    b,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(45000)
        await page.click('[data-page=settings]')
        assert await page.is_checked('[data-pref=gcc-local-pilot]')
        await page.uncheck('[data-pref=gcc-local-pilot]')
        assert not await page.evaluate('GCCLocalPilot.enabled()')
        await page.check('[data-pref=gcc-local-pilot]')
        await page.click('[data-page=chat]')
        await page.fill('#travel-dock .feed-compose input','unsent note')
        await page.evaluate("""()=>{
          const flush=GHSave.flush;
          GHSave.flush=()=>Promise.reject(Error('simulated storage failure'));
          toWorldMap(null,'failed trip');
          GHSave.flush=flush;
        }""")
        await page.wait_for_function('!GCCLocalPilot.active')
        assert await page.evaluate("ADNDWhere.get(CUR._id).scene==='hommlet'")
        await page.route('**/greyhawk-map.jpg', lambda route:route.abort())
        await page.evaluate("toWorldMap(null,'missing artwork')")
        await page.wait_for_function('!GCCLocalPilot.active')
        assert await page.evaluate("ADNDWhere.get(CUR._id).scene==='hommlet'&&!document.querySelector('iframe#local-renderer')")
        await page.unroute('**/greyhawk-map.jpg')
        await page.evaluate("""()=>{
          openTravelActor(CUR._id,'','inv');
          window.sheet=document.querySelector('#win [data-cwtab=inv].on');
          window.dock=document.getElementById('travel-dock');
          window.before=GCCSession.minute();
          window.draft=document.querySelector('.feed-compose input');
          toWorldMap(null,'Leave Hommlet');toWorldMap(null,'Leave Hommlet');
        }""")
        await page.wait_for_function("document.querySelector('#world.local-pilot')||!GCCLocalPilot.active")
        assert await page.locator('#local-renderer').count()==1
        frame=page.frames[1]
        assert await page.evaluate("sheet&&sheet===document.querySelector('#win [data-cwtab=inv].on')")
        assert await frame.evaluate("GHMapHost.scale()==='local'&&GHSave===parent.GHSave&&!document.querySelector('#travel-dock')")
        assert await page.evaluate("GCCSession.mode()==='world'&&location.pathname.endsWith('greyhawk-map.html')")
        await page.click('#win .actor-min')
        await frame.click('#trek-log')
        await page.wait_for_selector('[data-pane=journal]')
        await page.click('[data-page=chat]')
        assert await page.evaluate("draft===document.querySelector('.feed-compose input')&&draft.value==='unsent note'&&before===GCCSession.minute()")
        await frame.evaluate("enterHere('moathouse')")
        assert await page.evaluate("GCCLocalPilot.outside")
        await page.evaluate('window.savedWrite=ADNDWhere.setScene; ADNDWhere.setScene=()=>null')
        await frame.click('#trek-action')
        await page.wait_for_function("!document.getElementById('local-renderer').inert")
        assert await page.evaluate("ADNDWhere.get(CUR._id).kind==='world'")
        await page.evaluate('ADNDWhere.setScene=window.savedWrite')
        await frame.click('#trek-action')
        await page.wait_for_function('!GCCLocalPilot.active')
        assert await page.evaluate("dock===document.getElementById('travel-dock')&&draft.value==='unsent note'&&before===GCCSession.minute()&&ADNDWhere.get(CUR._id).scene==='hommlet'")
        assert await page.evaluate("location.pathname.endsWith('adnd-game.html')&&GCCSession.mode()==='scene'&&FEED.local.filter(x=>x.includes('Leave Hommlet')).length===1")
        await page.evaluate("toWorldMap(null,'Second departure')")
        await page.wait_for_function("GCCLocalPilot.outside")
        frame=page.frames[1]
        assert await frame.evaluate("entryPlaces().some(p=>p.scene==='hommlet')")
        await frame.evaluate("""()=>{
          GHSave.setItem(ADNDWhere.scoped('gcc-road-encounter'),JSON.stringify({
            stagedAt:12345,monster:'Orc',numberSource:'table',number:2,place:'Kron Hills',terrain:'plains'
          }));
          setTimeout(()=>GCCMapOwner.full(true),10);
        }""")
        await page.wait_for_url('**/adnd-game.html?enter=1&road=1*',wait_until='domcontentloaded')
        await page.wait_for_function("window.ROAD&&SC==='road'&&FOES.length===2")
        assert not errors,errors
        print('PASS round trip')
    finally:await b.close()
async def main():
    async with async_playwright() as p:await run(p)
if __name__=='__main__':asyncio.run(main())
