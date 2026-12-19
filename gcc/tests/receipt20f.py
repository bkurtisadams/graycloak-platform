"""Offline pilot, interrupted journey, camp, and receipt replay tests."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    browser,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(80000)
        await page.evaluate("""()=>{
          localStorage.setItem('gcc-local-pilot','1');
          window.shell=document.getElementById('travel-dock');
          sj(clockKey(CUR),{...getClock(CUR),min:480});
          window.checkClock=GCCSession.minute();
          toWorldMap(null,'Leave town');
        }""")
        await page.wait_for_function("GCCLocalPilot.outside")
        frame=page.frames[1]
        start=await frame.evaluate("""()=>{
          const m=siteCell(GH_SITES.find(s=>s.scene==='moathouse'));
          if(!startSubJourney(m.Q,m.R,{move:12}))throw Error('No route');
          clearTimeout(journeyTimer);
          const j=state.journey;
          j.status='paused';j.pauseReason='encounter';j.cursor=j.sub.departure;
          j.pendingEncounter={encounterId:'first',monster:'Orc',numberRolled:2,
            distance:{yards:60,roll:2},surprise:{partyRoll:6,monsterRoll:6},
            mmStats:{name:'Orc'},osricId:'orc'};
          saveActiveJourney();
          setTimeout(()=>openJourneyEncounter(j),10);
          return j.cursor;
        }""")
        await page.wait_for_function("window.ROAD&&SC==='road'&&!GCCLocalPilot.active")
        assert await page.evaluate("shell===document.getElementById('travel-dock')&&FOES.length===2&&ROAD.P.rootId==='first'")
        await page.evaluate("""async()=>{
          const {rootId,encounterId,stagedAt}=ADNDRoad.pending();
          const result={char:CUR._id,rootId,encounterId,stagedAt,outcome:'evaded',after:'go',minutes:17};
          for(const change of [{char:'other'},{rootId:'other'},{stagedAt:0},{encounterId:'other'}]){
            GHSave.setItem(ADNDRoad.RES,JSON.stringify({...result,...change}));
            if(roadComplete(CUR._id))throw Error('wrong encounter accepted');
          }
          GHSave.setItem(ADNDRoad.RES,JSON.stringify(result));
          await GHSave.flush();
        }""")
        await page.reload(wait_until='domcontentloaded')
        await page.wait_for_function("window.GCCLocalPilot?.outside")
        frame=page.frames[1]
        await frame.wait_for_function("state.journey?.lastRoadReceipt")
        assert await frame.evaluate("""()=>{
          clearTimeout(journeyTimer);
          const j=state.journey;
          return [j.cursor,j.log.filter(x=>x.type==='road-encounter').length];
        }""")==[start+17,1]
        assert await page.evaluate("!ADNDRoad.pending()&&!GHSave.getItem(ADNDRoad.RES)")
        assert not errors,errors
        print('PASS interrupted save, stale results and road reload')
    finally:await browser.close()
async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
