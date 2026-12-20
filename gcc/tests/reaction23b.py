"""Offline road encounter tests. Run with Playwright from gcc/tests."""
import asyncio
from lib import fresh, FIGHTER, async_playwright

async def main():
    async with async_playwright() as p:
        b,page,errors=await fresh(p,dict(FIGHTER,name='Elin'))
        page.set_default_timeout(6000)
        try:
            async def meet(name,roll,seen=True):
                return await page.evaluate("""async ([name,roll,seen])=>{
                  const P={encounterId:name,stagedAt:12345,monster:name,osricId:name,
                    terrain:'plains',hasRoad:true,number:4,distance:{yards:20,close:true,roll:2},
                    surprise:{partyRoll:seen?1:6,monsterRoll:seen?6:1,partySurprised:seen,monsterSurprised:!seen}};
                  GHSave.setItem(ADNDRoad.KEY,JSON.stringify(P));
                  const old=Math.random;
                  try{Math.random=()=>(roll-.5)/100;await ADNDRoad.begin(CUR._id,true)}
                  finally{Math.random=old}
                  return ROAD.P.reaction;
                }""",[name,roll,seen])
            r=await meet('pilgrim',1)
            assert r['peaceful'] and r['roll']==1 and r['score']==46,r
            assert await page.evaluate("!CB && ROAD.P.sur.pc===1")
            await page.evaluate("ADNDRoad.begin(CUR._id,true)")
            assert await page.evaluate("ROAD.P.reaction")==r
            await page.click('[data-rc=pass]')
            assert await page.evaluate("!CB && ADNDRoad.pending().done==='parleyed'")
            print('PASS surprised pilgrims, saved reaction and safe passage')
            r=await meet('merchant',1)
            await page.click('[data-rc=parley]')
            assert await page.evaluate("!CB && ROAD.P.done==='parleyed'")
            print('PASS peaceful parley when outnumbered')
            r=await meet('orc',35)
            assert not r['peaceful'] and not r['hostile'] and await page.evaluate('!CB'),r
            await page.evaluate('CUR.cha=16')
            await page.click('[data-rc=parley]')
            assert await page.evaluate("ROAD.P.done==='parleyed' && !CB")
            print('PASS Charisma improves wary reaction')
            r=await meet('skeleton',98,False)
            assert r['hostile'] and not r['talk'] and await page.evaluate('!CB')
            await page.click('[data-rc=slip]')
            assert await page.evaluate("ROAD.P.done==='evaded'")
            r=await meet('bandit',31)
            assert r['hostile'] and await page.evaluate('!!CB'),r
            print('PASS unseen escape and hostile ambush')
            assert not errors,errors
        finally:
            await b.close()

asyncio.run(main())
