"""Combat target and weather stay compact while details are accessible."""
import asyncio
from lib import fresh, FIGHTER, async_playwright
from scenarios import HENCH, outdoor_scene_weather

async def run(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(6000)
        await q.wait_for_selector('#gh-sky')
        assert await q.is_visible('#gh-sky small')
        await q.evaluate("""()=>{
          tok.x=38.5;tok.y=15.5;visCache=null;
          ADNDQuests.accept('barn-rats');
          const g=ENC.groups.find(g=>g.id==='barn-rats');
          g._resume=true;startCombat(g);draw()
        }""")
        assert not await q.is_visible('#gh-sky small')
        assert await q.is_visible('#gh-sky b')
        assert await q.is_visible('#tgt .target-title')
        assert 'out of reach' in await q.inner_text('#tgt')
        assert '%' not in await q.inner_text('#tgt')
        await q.click('#tgt .target-title')
        assert 'before modifiers' in await q.inner_text('#tgt')
        await q.evaluate('renderTarget()')
        assert await q.is_visible('#target-extra')
        await q.click('#gh-sky')
        assert 'Visibility' in await q.inner_text('#gh-forecast')
        await q.click('[aria-label="Close weather"]')
        await q.evaluate("""()=>{
          window.F0=CB.foes[0];window.F1=CB.foes[1];
          tok.x=F0.x;tok.y=F0.y+1;visCache=null;markFoe(F0);renderTarget()
        }""")
        assert not await q.is_visible('#target-extra')
        assert '%' in await q.inner_text('#tgt')
        print('PASS reach, modifiers, switching, forecast and compact display')
        await q.evaluate(HENCH,dict(lvl=2))
        await q.evaluate("""()=>{
          CB.phase='hench';CB.hturn={a:HN,moved:0};CB.target=F0;renderTarget()
        }""")
        assert 'Hal' in await q.inner_text('#tgt')
        await q.click('.target-title')
        assert 'ft left' in await q.inner_text('#target-extra')
        await q.evaluate('endCombat()')
        assert await q.is_visible('#gh-sky small')
        assert not errors,errors
        print('PASS henchman and exploration restore')
    finally:await b.close()
    assert not await outdoor_scene_weather(p)
    print('PASS indoor weather hidden')

async def main():
    async with async_playwright() as p:await run(p)
asyncio.run(main())
