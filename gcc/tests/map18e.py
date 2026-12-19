"""Map controls and save recovery. Run with Playwright from gcc/tests."""
import asyncio
from lib import open_game,async_playwright

async def check(p):
    browser,page,errors=await open_game(p)
    try:
        page.set_default_timeout(45000)
        await page.evaluate("localStorage.setItem('gh-is-gm','1')")
        await page.evaluate("localStorage.setItem('gcc-add1e-chars',JSON.stringify([{_id:'one',characterName:'Val',hpCurrent:48,hpMax:48,characterClass:'Magic User/Thief',level:10,_system:'add1e'}]))")
        await page.goto('http://game.local/greyhawk-map.html?campaign=A&pc=one',wait_until='domcontentloaded')
        await page.evaluate('GHKnowledge.ready')
        assert not await page.is_visible('#legend')
        await page.click('#btn-view-menu')
        await page.click('[data-view=legend]')
        assert await page.is_visible('#legend')
        await page.click('[data-view=legend]')
        await page.click('[data-view=region]')
        assert await page.evaluate("GHMapHost.scale()==='region'")
        await page.click('#party-tools')
        assert await page.is_visible('#gcc-active-badge')
        await page.keyboard.press('Escape')
        assert not await page.is_visible('#gcc-active-badge')
        await page.evaluate("""()=>{
          GHMapHost.setParty(54,49,'-158,68');GHMapHost.setScale('local',true);
          localStorage.setItem(ADNDWhere.clockKey('one'),JSON.stringify({year:570,doy:30,min:480}));
          scheduleTick=()=>{};
          startSubJourney(-159,69,{abs:(570*364+30)*1440+480,move:12,continuous:true});
        }""")
        assert 'Val' in await page.inner_text('#trek strong')
        await page.evaluate("""()=>{
          Object.assign(state.journey,{status:'paused',pauseReason:'clock',saveBlocked:true,clockError:'Save unconfirmed. Check travel backup in Settings.'});
          GHTravelBackup.safe=async()=>false;
          renderTrek();
        }""")
        await page.click('#trek-action')
        await page.wait_for_function('!retryingSaves.has(state.journey)')
        assert await page.inner_text('#trek-action')=='Retry save'
        await page.evaluate('GHTravelBackup.safe=async()=>true')
        await page.click('#trek-action')
        await page.wait_for_function("document.querySelector('#trek-action').textContent==='Resume'")
        assert await page.evaluate("state.journey.status==='paused'")
        await page.click('#trek-action')
        assert await page.evaluate("state.journey.status==='active'")
        assert await page.evaluate("document.querySelector('#trek').getBoundingClientRect().right<=document.querySelector('#travel-panel').getBoundingClientRect().left")
        await page.evaluate('state.journey=null;renderTrek()')
        await page.evaluate("localStorage.setItem('gh-is-gm','1');syncGmBar()")
        await page.click('#btn-gm-menu')
        await page.click('[data-gm=btn-hex-edit]')
        await page.wait_for_selector('body.he-editing')
        await page.evaluate('GCCHexEdit.exit()')
        assert not errors,errors
    finally:
        await browser.close()

async def main():
    async with async_playwright() as p:
        await check(p)
        print('PASS map controls, save recovery and sidebar clearance')
if __name__=='__main__':
    asyncio.run(main())
