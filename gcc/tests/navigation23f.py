"""Hommlet quest directions, scaled label clicks and walking through closed doors."""
import asyncio
from lib import FIGHTER, fresh, async_playwright

async def run(p):
    b,q,errors=await fresh(p,FIGHTER)
    q.set_default_timeout(35000)
    try:
        await q.evaluate("""()=>{
          const inn=PLACES.find(p=>p.id==='wench');
          tok.x=cc(ci(inn.x));tok.y=cc(ci(inn.y));lastBldg=bldgAt(tok.x,tok.y);
          S.doors.forEach(d=>doorState[d.id]=true);buildSegs();
          ADNDQuests.accept('grove-word');openWin('quests')
        }""")
        await q.click('[data-qmap="grove-word"]')
        assert 'Druid' in await q.inner_text('#win .win-h')
        assert await q.evaluate("placeAt(tok.x,tok.y)?.id==='wench'")
        await q.evaluate("$('bigmap').style.width='310px'")
        await q.locator('#bigmap').click(position={'x':166,'y':211})
        await q.wait_for_function("openPlace?.id==='druid'")
        assert await q.evaluate("townGoals()[0].place==='wench'")
        print('PASS scaled label, inn to druid, return objective')
        await q.evaluate("closeWin()")
        await q.click('[data-page=journal]')
        await q.click('[data-town-goal="grove-word"]',timeout=6000)
        assert 'Welcome Wench' in await q.inner_text('#win .win-h')
        await q.click('[data-walk-goal="0"]')
        await q.wait_for_function("openPlace?.id==='wench'")
        await q.evaluate("""()=>{
          ADNDQuests.accept('moat-frogs');ADNDQuests.accept('barn-rats');
          openWin('quests')
        }""")
        await q.click('[data-qmap="barn-rats"]')
        assert 'barn' in await q.inner_text('#win .win-h')
        assert 'Moathouse' in await q.inner_text('#win')
        await q.get_by_role('button',name='Rats in the barn',exact=False).click()
        await q.wait_for_function("CB?.group?.id==='barn-rats'")
        assert await q.evaluate("!openPlace")
        print('PASS return trip, Moathouse directions and barn encounter')
        await q.evaluate('''()=>{
          CB.foes.forEach(f=>{f.hp=0;f.dead=true});endCheck();
          openWin('quests')
        }''')
        await q.click('[data-qmap="barn-rats"]')
        assert 'establishment' in await q.inner_text('#win .win-h')
        await q.evaluate("ADNDQuests.abandon('barn-rats');openWin('map')")
        assert 'Rats in the barn' not in await q.inner_text('#win')
        print('PASS barn hand-in redirects to trader and abandoned quest disappears')
        assert not errors,errors
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:await run(p)
asyncio.run(main())
