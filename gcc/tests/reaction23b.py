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
            await page.click('[data-rc=speak]')
            await page.click('[data-rc=parley]')
            assert await page.evaluate("!CB && ROAD.P.done==='parleyed'")
            print('PASS peaceful parley when outnumbered')
            r=await meet('orc',35)
            assert not r['peaceful'] and not r['hostile'] and await page.evaluate('!CB'),r
            await page.evaluate('CUR.cha=16')
            await page.click('[data-rc=speak]')
            await page.click('[data-rc=parley]')
            assert await page.evaluate("ROAD.P.done==='parleyed' && !CB")
            print('PASS Charisma improves wary reaction')
            r=await meet('pilgrim',66,False)
            await page.click('[data-rc=observe]')
            await page.click('[data-rc=back-meet]')
            assert await page.is_visible('[data-rc=slip]')
            await page.click('[data-rc=speak]')
            await page.evaluate("ADNDRoad.begin(CUR._id,true)")
            assert await page.evaluate("ROAD.P.contact && !ROAD.P.sur.foe && !CB")
            await page.click('[data-rc=options]')
            assert not await page.is_visible('[data-rc=slip]')
            await page.evaluate('startCombat(ENC.groups[0],FOES[0])')
            assert await page.evaluate('!CB')
            await page.click('[data-rc=fight]')
            assert await page.is_visible('[data-rc=attack-now]')
            await page.click('[data-rc=back-meet]')
            await page.click('[data-rc=speak]')
            await page.click('[data-rc=news]')
            assert await page.evaluate("ROAD.P.done==='parleyed' && !CB")
            print('PASS observation, speaking, reconnect, friendly attack guard and advice')
            await page.evaluate('CUR.cha=10')
            r=await meet('orc',43)
            before=await page.evaluate('GCCSession.minute()')
            await page.click('[data-rc=speak]')
            await page.click('[data-rc=yield]')
            assert await page.evaluate("ROAD.P.done==='parleyed' && ADNDRoad.pending().spent===30 && !CB")
            assert await page.evaluate('GCCSession.minute()')==before+30
            print('PASS negotiation applies 30 minutes once')
            r=await meet('skeleton',98,False)
            assert r['hostile'] and not r['talk'] and await page.evaluate('!CB')
            await page.click('[data-rc=slip]')
            assert await page.evaluate("ROAD.P.done==='evaded'")
            r=await meet('bandit',31)
            assert r['hostile'] and await page.evaluate('!!CB'),r
            print('PASS unseen escape and hostile ambush')
            await b.close()
            b,page,errors2=await fresh(p,dict(FIGHTER,name='Elin'))
            page.set_default_timeout(6000)
            await meet('orc',26)
            await page.click('[data-rc=speak]')
            await page.click('[data-rc=yield]')
            assert await page.evaluate('!!CB && (ROAD.P.spent||0)<30 && !ROAD.P.sur.pc')
            print('PASS refused offer starts combat without waiting')
            assert not errors2,errors2
            assert not errors,errors
        finally:
            await b.close()

asyncio.run(main())
