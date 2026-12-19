"""Offline round trip of sheets, token selection, reload and roster changes."""
import asyncio
from lib import open_game,async_playwright,MK,FIGHTER

async def run(p):
    b,pg,errors=await open_game(p)
    try:
        pg.set_default_timeout(60000)
        await pg.evaluate(MK,dict(FIGHTER,name='Val'))
        await pg.evaluate("""async()=>{
          const c=allChars().find(x=>x.characterName==='Val');
          const ch={...c,_id:'nikki',characterName:'Nikki'};
          sj(retKey(c),{members:[{id:'hen',kind:'henchman',name:'Nikki',ch,hp:50,hpMax:50}],
             mounts:[{id:'pony',type:'palfrey',name:'Star',hp:18,hpMax:18}]});
          await enterWorld(c._id);
          setSel('hen');
          openTravelActor(c._id,'','inv');
          openTravelActor(c._id,'pony','sheet');
        }""")
        mount='[data-actor-window="add_test_f/pony"]'
        pc='[data-actor-window="add_test_f/"]'
        await pg.click(mount+' .actor-min')
        await pg.evaluate("localStorage.setItem('gcc-local-pilot','0');toWorldMap('hommlet','Leaving')")
        await pg.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await pg.wait_for_selector(pc+' [data-cwtab=inv].on')
        assert await pg.locator(mount+'[hidden]').count()==1
        await pg.evaluate("""()=>{
          GHSave.setItem(ADNDWhere.scoped('gcc-road-encounter'),JSON.stringify({
            monster:'Orc',osricId:'orc',number:1,numberSource:'table',stagedAt:123456,
            terrain:'plains',place:'Road',encounterId:'layout',done:'won',returnUrl:location.href,
            surprise:{partyRoll:5,monsterRoll:5},distance:{roll:6,yards:60,close:false}}));
          GCCSidebar.handoff('road');
          location.href=ADNDWhere.link('adnd-game.html?enter=1&road=1');
        }""")
        await pg.wait_for_url('**/adnd-game.html*',wait_until='domcontentloaded')
        await pg.wait_for_function("window.ROAD?.P?.encounterId==='layout'")
        assert not await pg.locator('[data-cwtab]').count()
        await pg.evaluate("ADNDRoad.leave('won','go')")
        await pg.wait_for_url('**/greyhawk-map.html*',wait_until='domcontentloaded')
        await pg.wait_for_selector(pc+' [data-cwtab=inv].on')
        assert await pg.locator(mount+'[hidden]').count()==1
        await pg.reload(wait_until='domcontentloaded')
        await pg.wait_for_selector(pc+' [data-cwtab=inv].on')
        assert await pg.locator(mount+'[hidden]').count()==1
        await pg.evaluate("""()=>{
          const k='gcc-retinue-add_test_f',ret=JSON.parse(localStorage.getItem(k));
          ret.mounts=[];localStorage.setItem(k,JSON.stringify(ret));
          if(!ADNDWhere.arrive('add_test_f','hommlet'))throw Error('arrival failed');
          location.href=ADNDWhere.link('adnd-game.html?enter=1');
        }""")
        await pg.wait_for_url('**/adnd-game.html*',wait_until='domcontentloaded')
        await pg.wait_for_selector('#win [data-cwtab=inv].on')
        assert await pg.evaluate('SELID')=='hen'
        assert await pg.locator(mount).count()==0
        assert not errors,errors
        print('PASS Gear, minimized mount, reload, removed mount and selected henchman')
    finally:await b.close()

async def main():
    async with async_playwright() as p:await run(p)
if __name__=='__main__':asyncio.run(main())
