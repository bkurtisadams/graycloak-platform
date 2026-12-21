from lib import fresh,FIGHTER,async_playwright
import asyncio
async def main():
 async with async_playwright() as p:
    b,pg,errs=await fresh(p,dict(FIGHTER,name='Kris'))
    try:
        pg.set_default_timeout(4500)
        await pg.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');
          const ch={_id:'mel',characterName:'Melos',characterClass:'Fighter',level:'4',race:'human',
            str:10,dex:11,int:11,wis:9,con:10,cha:11,hpMax:36,hpCurrent:31,ac:0,savePPD:8,
            weapons:[{name:'Dagger'},{name:'Short Bow'}],items:[{name:'Arrows',weight:1,qty:9}],
            xpFighter:9000,levelLog:[]};
          RET.members.push({id:'mel',name:'Melos',kind:'henchman',classes:['fighter'],ch});
          saveRet();saveChar(CUR);window.pcBefore=JSON.stringify(CUR);
        }""")
        await pg.click('[data-page=actors]')
        row=pg.locator('.ad-row:has([data-member=mel])')
        assert await row.evaluate("e=>e.hasAttribute('data-follower')&&e.previousElementSibling.innerText.includes('Kris')")
        await pg.click('[data-dir=new]')
        await pg.fill('.ad-dialog input','Greyhawk')
        await pg.click('.ad-dialog button:last-child')
        await pg.click('[data-dir=move]')
        await pg.select_option('.ad-dialog select',index=1)
        await pg.click('.ad-dialog button:last-child')
        assert await pg.locator('.ad-folder .person').count()==2
        await pg.click('[data-dir=fold]')
        await pg.fill('.ad-list input','Melos')
        assert await pg.locator('.ad-row:visible').count()==2
        await row.locator('.person').click()
        detached=pg.locator('[data-actor-window$="/mel"]')
        await detached.locator('[data-hench-sheet]').wait_for()
        assert 'Melos' in await detached.locator('.win-h').inner_text()
        await detached.locator('[data-cwtab=inv]').click()
        await detached.locator('#gr-sheet').click()
        await detached.locator('[data-hench-sheet]').wait_for()
        await pg.locator('.ad-row .person[data-member=""]').first.click()
        for frame in [detached,pg.locator('#win.actor-frame')]:
            if frame is not detached:await detached.locator(".win-x").click()
            await frame.evaluate("el=>{el.style.width='737px';el.style.height='573px'}")
            for tab in ['inv','level','fx','mounts','sheet']:
                await frame.locator('[data-cwtab='+tab+']').click()
                assert await frame.evaluate("el=>el.offsetWidth===737&&el.offsetHeight===573"),tab
        assert not errs,errs
        print('PASS actor grouping, search, Gear shortcut and sheet sizing')
    finally:await b.close()
asyncio.run(main())
