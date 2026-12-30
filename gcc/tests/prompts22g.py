"""Exercise the encounter footer on the offline scene host."""
import asyncio
from lib import fresh, FIGHTER, SETUP, async_playwright
from scenarios import HENCH

async def check(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(12000)
        await q.evaluate(SETUP,dict(pc=3,w=0))
        hud=q.locator('#combat-hud')
        assert await hud.is_visible() and 'Round 1' in await hud.inner_text()
        assert 'HP 200 / 200' in await hud.inner_text()
        await q.evaluate('''()=>{
          CB.phase='pc';CB.target=F0;CB.decl[fk(ME0)]={k:'attack'};
          tok.x=stepX(6);CUR.hpCurrent=35;barState()
        }''')
        attack=q.locator('#abar [data-cact=attack]')
        assert await attack.is_visible() and await attack.is_disabled()
        text=await hud.inner_text()
        assert 'HP 35 / 200' in text and 'Out of reach' in text and 'Click a square' in text,text
        await q.evaluate('''()=>{
          tok.x=stepX(2);CUR.hpCurrent=200;barState()
        }''')
        assert await attack.is_enabled() and 'Attack available' in await hud.inner_text()
        preview=q.locator('#combat-squares')
        await q.evaluate("()=>{draw(); CombatPrompt.hover(...w2s(F0.x,F0.y))}")
        await q.wait_for_function("$('combat-squares')?.innerText.includes('%')")
        odds=await preview.inner_text()
        assert '%' in odds and 'Strike' in odds,odds
        route=await q.evaluate("""()=>{
          for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
            const x=cc(ci(tok.x)+i),y=cc(ci(tok.y)+j);
            if(whoAt(x,y)||foeAt(x,y)||!canSee(x,y))continue;
            const path=planMove(ME0,x,y);
            if(path.kind==='shift'&&path.go.length<=3){
              CombatPrompt.hover(...w2s(x,y));return path.ft;
            }
          }
        }""")
        assert route
        await q.wait_for_function("$('combat-squares')?.innerText.includes('Shift ')")
        assert str(route)+' ft' in await preview.inner_text()
        assert await q.evaluate("!CB.moved&&CB.target===F0&&curHp()===200")
        print('PASS hover without spending actions',odds,await preview.inner_text())
        await q.evaluate('CombatPrompt.hover(null)')
        await q.evaluate("()=>{tok.x=stepX(3);CB.phase='declare';barState();declWin()}")
        print('PASS persistent HP, disabled melee, movement advice and legal attack')
        # Observe the real playback path, including the muted case.
        await q.evaluate("""()=>{
          window.clipsPlayed=[];
          const start=AudioBufferSourceNode.prototype.start;
          AudioBufferSourceNode.prototype.start=function(...args){
            const v=start.apply(this,args);clipsPlayed.push(this.buffer.duration);return v;
          };
        }""")
        mute=q.locator('#abar .combat-volume button')
        await mute.click()
        assert await mute.get_attribute('aria-pressed')=='true'
        await q.evaluate('CombatFeedback.solo(ME0,0)')
        await q.wait_for_selector('#vp .combat-impact.miss')
        assert await q.evaluate('clipsPlayed.length===0')
        await mute.click()
        await q.locator('#abar .combat-volume input').press("ArrowRight")
        assert await q.evaluate("JSON.parse(localStorage.getItem('gcc-combat-sound-v1')).level===46")
        await q.wait_for_timeout(600)
        await q.evaluate("""()=>{
          CombatFeedback.solo(F0,3);CombatFeedback.solo(ME0,2);
          CombatFeedback.solo(F0,0);CombatFeedback.solo(ME0,-4);
        }""")
        await q.wait_for_function("clipsPlayed.length===3")
        assert await q.evaluate("new Set(clipsPlayed).size===3")
        assert await q.inner_text('#vp .combat-impact.hit')=='HIT −3'
        assert await q.inner_text('#vp .combat-impact.hurt')=='HIT −2'
        assert await q.inner_text('#vp .combat-impact.heal')=='+4 HP'
        await q.wait_for_function("!document.querySelector('.combat-impact')")
        print('PASS sound controls, persisted volume, three clips, damage, healing and cleanup')
        primary=q.locator('#decl-go:visible, #combat-prompt button:visible')
        assert await primary.count()==1 and 'Commit Actions' in await primary.inner_text()
        await q.evaluate("()=>window.dispatchEvent(new KeyboardEvent('keydown',{key:' ',repeat:true}))")
        assert await q.evaluate("CB.phase==='declare'")
        await q.evaluate("""()=>{
          CB.phase='foes';CB.foeNow=F0;barState();
        }""")
        assert await primary.count()==0
        assert 'Automatic' in await q.inner_text('#combat-prompt')
        await q.evaluate("()=>{CB.foeNow=null;CB.phase='declare';barState();declWin()}")
        print('PASS declaration, held Space and automatic enemy')
        await q.evaluate(HENCH,dict(lvl=2))
        await q.evaluate("""()=>{
          tok.x=F0.x+1;RET.members.push(HN);RET.autoHench=false;saveRet();savePos();
          CB.declL.push(HN);CB.decl.hz={k:'attack'};
          const old=Math.random;Math.random=()=>.01;$('decl-go').click();Math.random=old;
        }""")
        await q.wait_for_function("CB.phase==='pc'")
        assert 'Grunk' in await q.inner_text('#combat-prompt')
        assert 'End Turn' in await primary.inner_text()
        await q.evaluate("()=>{CB.aim={};trackerHud()}")
        assert await primary.count()==0
        await q.keyboard.press('Space')
        assert await q.evaluate("CB.phase==='pc'")
        await q.keyboard.press('Escape')
        await primary.click()
        await q.wait_for_function("CB.phase==='hench'")
        assert 'Hal' in await q.inner_text('#combat-prompt')
        assert 'End Turn' in await primary.inner_text()
        for width in (1440,1024,768):
            await q.set_viewport_size(dict(width=width,height=800))
            assert await primary.evaluate("""el=>{
              const r=el.getBoundingClientRect();
              return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight+1&&el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            }"""),width
        print('PASS PC, spell aim, henchman, footer at three widths')
        await q.evaluate("""()=>{
          CB.foes.forEach(f=>{f.hp=0;f.dead=true});endCheck()
        }""")
        assert 'Victory' in await q.inner_text('#combat-result')
        xp=await q.evaluate('CUR.xpTotal')
        await q.click('#combat-result button')
        assert await q.evaluate("!CB&&!$('combat-result')&&!!$('leave-btn')")
        assert await q.evaluate('CUR.xpTotal')==xp
        print('PASS Continue without repeated XP')
        await q.evaluate("()=>{localStorage.setItem('gcc-osric-standalone-rescue','1');CUR.hpCurrent=-2;saveChar(CUR);pcDown('trap')}")
        await q.click('#combat-result button')
        assert 'Emergency care' in await q.inner_text('#win')
        await q.click('#outcome-rest')
        assert await q.is_visible('#rest-fit')
        print('PASS rescue review and rest options')
        assert not errors,errors
    finally:await b.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
