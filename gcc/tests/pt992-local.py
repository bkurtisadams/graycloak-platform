"""Light expiration on an embedded map must survive a later parent save."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
    async with async_playwright() as p:
        b,q,errors=await fresh(p,dict(FIGHTER,name='Val'))
        try:
            q.set_default_timeout(80000)
            await q.evaluate("""()=>{
              localStorage.setItem('gcc-local-pilot','1');
              CUR.items.push({_id:'test-light',name:'Torch',qty:1,weight:10,st:{lit:true,burn:3}});
              torchLit=true;
              sj(clockKey(CUR),{year:570,doy:27,min:1200});saveChar(CUR);
              toWorldMap(null,'Leave town');
            }""")
            await q.wait_for_function('GCCLocalPilot.outside')
            frame=q.frames[1]
            result=await frame.evaluate("""()=>{
              scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false});
              GHMapHost.setParty(54,49,'-160,70');
              startSubJourney(-159,70,{abs:pcClockAbs(),move:12,continuous:true,autoCamp:false});
              const j=state.journey;
              for(let n=0;n<30&&j.status==='active';n++)tickJourney();
              return [j.status,j.clockError,GCC_ACTIVE_PC.items.some(x=>x._id==='test-light')];
            }""")
            print(result)
            assert result==['arrived',None,False]
            assert await q.evaluate("""()=>{
              saveChar(CUR);
              return !torchLit&&!CUR.items.some(x=>x._id==='test-light')&&
                !allChars().find(x=>x._id===CUR._id).items.some(x=>x._id==='test-light');
            }""")
            assert not errors,errors
            print('PASS embedded map, parent character and subsequent save')
        finally:await b.close()
if __name__=='__main__':asyncio.run(main())
