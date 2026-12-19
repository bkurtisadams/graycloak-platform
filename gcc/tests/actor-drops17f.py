"""Offline Chromium drag tests for the Actors directory."""
import asyncio
from lib import fresh,FIGHTER,async_playwright,TOAST

async def check(p):
    b,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    page.set_default_timeout(6000)
    try:
        await page.evaluate("""()=>{
          localStorage.setItem(GM_KEY,'1');path=[];
          saveChar({...CUR,_id:'ous',characterName:'Ousseawin',actorType:'npc'});
          saveChar({...CUR,_id:'kris',characterName:'Kris',actorType:'pc'});
          GCCCreatures.write(['A','B'].map(id=>({id,name:'Storm '+id,type:'hippogriff',bookId:'hippogriff',hp:13,hpMax:15})));
          GCCSidebar.select('actors');
        }""")
        def row(key):
            return page.locator('[data-actor-id="'+key+'"]')
        async def spot():
            return await page.evaluate("""()=>{
              const r=cv.getBoundingClientRect();
              for(let j of [0,1,-1,2,-2])for(let i of [2,3,4,5,6,-2,-3,-4,-5,-6]){
                const a=ci(tok.x)+i,b=ci(tok.y)+j,[x,y]=w2s(cc(a),cc(b));
                if(standable(a,b)&&document.elementFromPoint(r.left+x*r.width/cv.width,r.top+y*r.height/cv.height)===cv)
                  return [{x:x*r.width/cv.width,y:y*r.height/cv.height},[cc(a),cc(b)]];
              }
            }""")
        pos,coords=await spot()
        await row('actor:kris').drag_to(page.locator('#cv'),target_position=pos)
        assert await page.evaluate('[tok.x,tok.y]')!=coords
        await row('actor:add_test_f').drag_to(page.locator('#cv'),target_position=pos)
        assert await page.evaluate('[tok.x,tok.y]')==coords,await page.evaluate(TOAST)
        await page.evaluate("()=>charWin('sheet')")
        await row('creature:B').drag_to(page.locator('[data-cwtab=mounts]'))
        assert await page.input_value('[data-mount-editor] select')=='@pool:B'
        await page.evaluate("localStorage.setItem(GM_KEY,'0')")
        await page.click('[data-mount-editor] button[type=submit]')
        assert 'GM access' in await page.inner_text('[data-mount-editor] [role=alert]')
        await page.evaluate("localStorage.setItem(GM_KEY,'1')")
        await page.click('[data-mount-editor] button[type=button]')
        assert await page.evaluate('!RET.mounts.length&&GCCCreatures.list().length===2')
        await row('creature:B').drag_to(page.locator('[data-company=mounts]'))
        await page.click('[data-mount-editor] button[type=submit]')
        assert await page.evaluate("RET.mounts[0].id==='B'&&RET.mounts[0].hp===13&&GCCCreatures.list().length===1")
        await row('actor:ous').drag_to(page.locator('[data-cwtab=henchmen]'))
        assert await page.input_value('[aria-label=Actor]')=='ous'
        assert await page.input_value('[aria-label=Serves]')=='add_test_f'
        async with page.expect_navigation(wait_until='domcontentloaded'):
            await page.click('dialog button:text-is("Assign")')
        await page.evaluate("()=>enterWorld('add_test_f')")
        await page.wait_for_timeout(1400)
        await page.evaluate("()=>{closeWin();path=[];GCCSidebar.select('actors')}")
        pos,coords=await spot()
        await row('actor:ous').drag_to(page.locator('#cv'),target_position=pos)
        assert await page.evaluate("()=>{const m=party().find(x=>x.id==='ous');return [m.x,m.y,m.stay?.k]}")==coords+['placed']
        await page.evaluate("()=>openTravelActor(CUR._id,'ous','mounts')")
        await row('creature:B').drag_to(page.locator('[data-company=mounts]').last)
        await page.click('[data-mount-editor] button[type=submit]')
        assert await page.evaluate("lj(retKey(CUR)).mounts[0].ownerId==='ous'")
        await page.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        page.set_default_timeout(20000)
        await page.click('[data-page=actors]')
        await row('actor:add_test_f').click()
        await row('creature:A').drag_to(page.locator('[data-cwtab=mounts]').last)
        assert await page.input_value('[data-mount-editor] select')=='@pool:A'
        await page.click('[data-mount-editor] button[type=submit]')
        assert await page.evaluate("JSON.parse(localStorage.getItem('gcc-retinue-add_test_f')).mounts.some(m=>m.id==='A'&&m.ownerId==='add_test_f')")
        assert not errors,errors
        print('PASS active PC, inactive PC rejection, mount selection and cancellation, service, stay and ownership')
    except Exception:
        print(errors,await page.evaluate("document.querySelector('#toast')?.textContent"))
        raise
    finally:await b.close()

async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
