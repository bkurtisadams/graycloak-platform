"""Contextual action slots, stable number keys, and visible combat conditions."""
import asyncio
from lib import FIGHTER, SETUP, fresh, async_playwright
from scenarios import LEARN, caster

async def check(p):
    for magic in (False, True):
        b,q,errors=await fresh(p,caster('controls','Magic-User',5) if magic else FIGHTER)
        try:
            q.set_default_timeout(10000)
            if magic:
                await q.wait_for_function('!!SPB')
                await q.evaluate(LEARN,[['Fireball',3,'magic-user']])
            await q.evaluate(SETUP,dict(pc=6,w=0))
            visible=q.locator('#abar .slot[data-cact]:visible')
            assert await visible.count()==0
            await q.evaluate("""()=>{
              CB.phase='pc';CB.target=F0;CB.moved=0;CB.inSurprise=true;
              CB.decl={};barState();
            }""")
            assert await q.is_visible('[data-cact=cast]')==magic
            if magic:
                await q.evaluate("""()=>{
                  const e=memList(CUR)[0], I=spellInfo(CUR,e);
                  CB.inSurprise=false;CB.decl[fk(ME0)]={k:'cast',e,I};
                  barState();
                }""")
                assert await q.is_visible('[data-cact=cast]')
                await q.keyboard.press('2')
                assert await q.evaluate('!!CB.aim')
                assert await visible.count()==0
                await q.keyboard.press('Escape')
                assert await q.is_visible('[data-cact=cast]')
                print('PASS prepared caster, spell target and cancellation')
            else:
                assert await q.is_visible('[data-cact=close]')
                await q.keyboard.press('2')
                assert await q.evaluate("!$('spick').classList.contains('on')&&CB.phase==='pc'")
                await q.keyboard.press('4')
                assert await q.evaluate("$('wpick').classList.contains('on')")
                await q.evaluate("""()=>{
                  toggleWpick(false);CB.inSurprise=false;
                  CB.decl[fk(ME0)]={k:'move'};CB.order=[{pc:true,seg:1}];CB.oi=0;barState()
                }""")
                assert await visible.count()==0
                assert await q.is_visible('[data-cact=end]')
                print('PASS fighter, Close in, stable keys and Move')
                labels=await q.evaluate("""()=>{
                  CB.phase='foes';CB.acted.add(F0);F0.did='Wait';
                  const read=()=>{trackerHud();return [...$('ct-body').querySelectorAll('div.trk')].find(e=>e.querySelector('b').textContent===F0.name).querySelector('small').textContent};
                  F0.routing=true;const fleeing=read();F0.routing=false;
                  F0.charging={};const charge=read();F0.charging=null;
                  CB.pending=[{w:F0,done:5,round:CB.round}];const casting=read();CB.pending=[];
                  F0.surrendered=true;return [fleeing,charge,casting,read()]
                }""")
                assert all(a.startswith(b) for a,b in zip(labels,['Fleeing','Charging','Casting','Surrendered'])),labels
                print('PASS actual conditions override prior action',labels)
            assert not errors,errors
        finally:await b.close()

async def main():
    async with async_playwright() as p:await check(p)
asyncio.run(main())
