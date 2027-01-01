"""Reproduce an interrupted dawn checkpoint in the embedded Local map."""
import asyncio
from pathlib import Path
from lib import fresh,FIGHTER,async_playwright

async def check(p,legacy):
    b,q,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        q.set_default_timeout(80000)
        if legacy:
            # Inject the old exception after spell persistence, before the dawn checkpoint.
            source=(Path(__file__).resolve().parents[1]/'gcc-camp.js').read_text()
            source=source.replace('try{window.GCCSidebar?.campUpdate?.(changes)}',
                "throw TypeError('window.GCCSidebar?.campUpdate is not a function');try{window.GCCSidebar?.campUpdate?.(changes)}")
            await q.route('**/gcc-camp.js*',lambda route:route.fulfill(body=source,content_type='text/javascript'))
        await q.evaluate("""()=>{
          localStorage.setItem('gcc-local-pilot','1');
          CUR.spells=[{name:'Sleep',level:1,qty:1,cast:1,memorized:true}];CUR.canPrepare=false;
          sj(clockKey(CUR),{year:570,doy:27,min:1200});saveChar(CUR);
          toWorldMap(null,'Leave town');
        }""")
        await q.wait_for_function('GCCLocalPilot.outside')
        frame=q.frames[1]
        r=await frame.evaluate("""()=>{
          scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false});
          GHMapHost.setParty(54,49,'-160,70');
          startSubJourney(-159,70,{abs:pcClockAbs(),move:12,continuous:true,autoCamp:true});
          const j=state.journey;
          for(let n=0;n<30&&j.status==='active';n++)tickJourney();
          return [j.status,j.clockError,j.log.filter(x=>x.message?.includes('spells restored')).length];
        }""")
        if legacy:
            assert r[0]=='paused' and 'campUpdate' in r[1],r
            before=await frame.evaluate("state.journey.log.filter(e=>e.rolled).map(e=>e.abs)")
            await q.unroute('**/gcc-camp.js*')
            await q.reload(wait_until='commit')
            await q.wait_for_function('window.GCCLocalPilot?.outside')
            frame=q.frames[1]
            await frame.evaluate("()=>{scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false})}")
            await frame.click('#trek-action')
            r=await frame.evaluate("""()=>{
              const j=state.journey;
              for(let n=0;n<30&&j.status==='active';n++)tickJourney();
              window.checks=j.log.filter(e=>e.rolled).map(e=>e.abs);
              return [j.status,j.clockError,j.log.filter(x=>x.message?.startsWith('Camp · Val rested')).length];
            }""")
            checks=await frame.evaluate('checks')
            assert before and checks[:len(before)]==before and len(set(checks))==len(checks),checks
        print('Reload and resume' if legacy else 'Uninterrupted camp',r)
        assert r==['arrived',None,1],r
        assert await q.evaluate("CUR.spells[0].cast===0&&CUR.canPrepare")
        assert not errors,errors
    finally:await b.close()
async def main():
    async with async_playwright() as p:
        await check(p,True)
        await check(p,False)
if __name__=='__main__':asyncio.run(main())
