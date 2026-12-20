"""Road flight at range and round-end pursuit. Run with Playwright."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
    async with async_playwright() as p:
        b,page,errors=await fresh(p,dict(FIGHTER,name='Elin'))
        try:
            await page.evaluate("""async()=>{
              const P={encounterId:'flight',stagedAt:12345,monster:'orc',osricId:'orc',
                terrain:'plains',hasRoad:true,number:1,distance:{yards:20,close:true,roll:2},
                surprise:{partyRoll:6,monsterRoll:6}};
              GHSave.setItem(ADNDRoad.KEY,JSON.stringify(P));
              await ADNDRoad.begin(CUR._id,true);
            }""")
            await page.evaluate('''async()=>{
              const P=ADNDRoad.pending();
              P.reaction={roll:35,mod:0,score:35,label:'Unfavourable',peaceful:false,talk:true};
              GHSave.setItem(ADNDRoad.KEY,JSON.stringify(P));
              await ADNDRoad.begin(CUR._id,true);
              const old=Math.random;
              try{
                Math.random=()=>0;
                document.querySelector('[data-rc=flee]').click();
                if(ROAD.P.done!=='evaded'||CB)throw Error('pre-combat evasion');
              }finally{Math.random=old}
              GHSave.setItem(ADNDRoad.KEY,JSON.stringify(P));
              await ADNDRoad.begin(CUR._id,true);
            }''')
            print('PASS pre-combat pursuit and evasion')
            await page.wait_for_selector('[data-rc=fight]',timeout=6000)
            await page.click('[data-rc=fight]')
            await page.wait_for_selector('[data-dk="0"]',timeout=8000)
            await page.select_option('[data-dk="0"]','flee')
            assert 'Break sight' in await page.inner_text('#decl')
            await page.evaluate("""()=>{
              CB.phase='pc';CB.moved=0;CB.order=[];CB.seg=10;CB.oi=0;CB.after=null;
              CB.decl[fk(ME0)]={k:'move'};barState();
            }""")
            await page.click('[data-cact=flee]',timeout=4000)
            await page.wait_for_function('CB.fleeing && CB.phase!=="moving"',timeout=10000)
            print('PASS ranged declaration and Move auto-retreat')
            result=await page.evaluate("""()=>{
              const orig=Math.random,old=CB,clock=GCCSession.minute();
              try{
                const rolls=[0,.999];
                Math.random=()=>rolls.shift()??.999;
                ROAD.M.int='average';
                const failed=!ADNDRoad.boundaryEscape();
                const kept=old===CB&&clock===GCCSession.minute()&&!ROAD.P.done;
                const once=!ADNDRoad.boundaryEscape();
                CB.round++;
                const clear=ADNDRoad.boundaryEscape();
                return {failed,kept,once,clear};
              }finally{Math.random=orig}
            }""")
            assert all(result.values()),result
            print('PASS failed pursuit keeps combat and clock, non-pursuit clears')
            await page.evaluate("""()=>{
              CB.foes[0].x=cc(1);CB.foes[0].y=cc(1);
              tok.x=cc(NC-3);tok.y=cc(NR-3);CB.order=[];CB.fleeing=true;
              endRound();
            }""")
            await page.wait_for_function("!CB && ROAD.P.done==='evaded'",timeout=5000)
            assert await page.evaluate("ADNDRoad.pending().done==='evaded'")
            assert not errors,errors
            print('PASS separation ends battle and saves evasion')
        finally:
            await b.close()
asyncio.run(main())
