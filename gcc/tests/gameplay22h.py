"""One browser, one save. Use the local fixtures and real host pages."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(60000)
        await q.evaluate("""()=>{
          localStorage.setItem('gcc-local-pilot','1');
          CUR.spells=[{name:'Sleep',level:1,qty:1,cast:1,memorized:true}];
          ADNDQuests.accept('barn-rats',false);
          const g=grp('barn-rats'),rats=FOES.filter(f=>f.gid===g.id);
          // Start at the final rat. Suppress surprise and use a predictable attack roll.
          rats.slice(1).forEach(f=>Object.assign(f,{dead:true,hp:0,xpPaid:true}));
          tok.x=rats[0].x-2/3;tok.y=rats[0].y;visCache=null;
          savePos();saveFoes();saveChar(CUR);
          g._resume=true;startCombat(g,rats[0]);
        }""")
        await q.wait_for_selector('#decl-go')
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_selector('#decl-go')
        assert await q.evaluate("CB.group.id==='barn-rats' && !!CUR.questLog.active['barn-rats']")
        await q.evaluate("()=>{window.realRandom=Math.random;Math.random=()=>.9}")
        await q.click('#decl-go')
        await q.wait_for_function("CB?.phase==='pc'")
        assert 'Heroic Assault' in await q.inner_text('[data-cact=attack]')
        await q.click('[data-cact=attack]:enabled')
        await q.click('#combat-result button',timeout=12000)
        await q.evaluate("""()=>{
          Math.random=realRandom;
          openPlaceWin(PLACES.find(p=>p.id==='trader'),'work');
        }""")
        await q.click('[data-qh=barn-rats][data-qc="0"]')
        print('PASS combat reload, victory and trader hand-in')
        snapshot="""()=>[CUR._id,CUR.xpTotal,gpText(CUR),CUR.items.map(i=>[i.name,i.qty]),CUR.questLog.done['barn-rats']]"""
        earned=await q.evaluate(snapshot)
        assert earned[1]>=25 and float(earned[2])==105 and earned[4] is not None,earned
        await q.evaluate("""()=>{
          closeWin();sj(clockKey(CUR),{...getClock(CUR),min:1200});
          toWorldMap(null,'Leave town');
        }""")
        await q.wait_for_function('GCCLocalPilot.outside')
        frame=q.frames[1]
        await frame.evaluate("""()=>{
          scheduleTick=()=>{};
          const m=siteCell(GH_SITES.find(s=>s.scene==='moathouse'));
          if(!startSubJourney(m.Q,m.R,{abs:pcClockAbs(),move:12,continuous:true}))throw Error('No route');
        }""")
        await q.reload(wait_until='commit')
        await q.wait_for_function('window.GCCLocalPilot?.outside')
        frame=q.frames[1]
        await frame.evaluate("()=>{scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false})}")
        await frame.click('#trek-action')
        result=await frame.evaluate("""()=>{
          const j=state.journey;
          for(let n=0;n<30&&j.status==='active';n++)tickJourney();
          return [j.status,j.log.filter(e=>e.message?.includes('spells restored')).length,
            entryPlaces().some(s=>s.scene==='moathouse')];
        }""")
        assert result==['arrived',1,True],result
        print('PASS map reload, Resume, overnight spell recovery and arrival')
        await frame.evaluate("()=>{setTimeout(()=>enterHere('moathouse'),20)}")
        await q.wait_for_function("SC==='moathouse'&&!GCCLocalPilot.active")
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_function("window.GraycloakOSRIC3&&SC==='moathouse'&&CUR")
        assert await q.evaluate("CUR.spells[0].cast===0&&!ADNDQuests.handIn('barn-rats',0)")
        after=await q.evaluate(snapshot)
        assert after==earned,(earned,after)
        assert not errors,errors
        print('PASS site reload, same actor, XP, coins, items and single quest payout')
    except Exception:
        print(errors)
        print(await q.evaluate("()=>[location.pathname,typeof SC==='string'&&SC,typeof CB==='object'&&CB?.phase,document.querySelector('#toast')?.textContent]"))
        raise
    finally:await b.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
