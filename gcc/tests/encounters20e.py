"""Offline pilot, interrupted journey, camp, and receipt replay tests."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    browser,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(80000)
        # Freeze travel after receipt application so a slow renderer cannot advance the next slot.
        await page.add_init_script("""window.addEventListener("gcc-encounter-applied",()=>{window.scheduleTick=()=>{};});""")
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
        print('PASS same document encounter')
        await page.evaluate("""()=>{
          const P=ROAD.P;
          P.camp={day:[{...P,started:false,encounterId:'camp',stagedAt:P.stagedAt+1,number:1}],night:[],di:0,ni:0,skip:[]};
          delete P.clock;
          const now=GCCSession.minute();
          P.startAbs=now;window.spent=540-now%1440;
          if(spent<=0||!ADNDRoad.campCheck(spent+1))throw Error('camp check');
        }""")
        await page.wait_for_function("window.ROAD?.P.encounterId==='camp'")
        spent=await page.evaluate("spent")
        assert await page.evaluate("ROAD.P.rootId==='first'&&ROAD.P.spent===spent&&FOES.length===1")
        print('PASS camp interruption')
        await page.evaluate("""async()=>{
          ROAD.P.done='evaded';
          GHSave.setItem(ADNDRoad.KEY,JSON.stringify(ROAD.P));
          const set=GHSave.setItem;
          GHSave.setItem=(k,v)=>{if(k===ADNDRoad.RES)throw Error('simulated write failure');set(k,v)};
          await ADNDRoad.leave('evaded','go');
          GHSave.setItem=set;
          if(!ADNDRoad.pending()||!window.ROAD)throw Error('lost encounter');
          GHSave.setItem=(k,v)=>{if(k===ADNDRoad.RES)window.receipt=v;set(k,v)};
          await Promise.all([ADNDRoad.leave('evaded','go'),ADNDRoad.leave('evaded','go')]);
          GHSave.setItem=set;
        }""")
        await page.wait_for_function("GCCLocalPilot.outside")
        frame=page.frames[1]
        await frame.wait_for_function("state.journey?.lastRoadReceipt&&state.journey.status==='active'")
        result=await frame.evaluate("""async()=>{
          clearTimeout(journeyTimer);
          const k=ADNDWhere.scoped('gcc-road-result');
          GHSave.setItem(k,parent.receipt);
          await applyRoadResult();
          const j=state.journey;
          return [j.cursor,j.log.filter(x=>x.type==='road-encounter').length,GHSave.getItem(k)];
        }""")
        assert result==[start+spent,1,None],(result,start,spent)
        print('PASS duplicate leave, storage retry and exactly one delay')
        await frame.evaluate("""()=>{
          abortJourney(true);
          const m=siteCell(GH_SITES.find(s=>s.scene==='moathouse'));
          setPartySub(m.Q,m.R);updatePartyMarker();
          setTimeout(()=>enterHere('moathouse'),10);
        }""")
        await page.wait_for_function("SC==='moathouse'&&!GCCLocalPilot.active")
        assert await page.evaluate("shell===document.getElementById('travel-dock')&&ADNDWhere.get(CUR._id).scene===SC")
        await page.evaluate("toWorldMap('moathouse','Leave site')")
        await page.wait_for_function('GCCLocalPilot.outside')
        assert await page.frames[1].evaluate("entryPlaces().some(s=>s.scene==='moathouse')")
        assert not errors,errors
        print('PASS Moathouse and exact entrance')
    finally:await browser.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
