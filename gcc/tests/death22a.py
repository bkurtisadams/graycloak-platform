"""Offline regression checks for dead PC bookmarks, restoration and switching."""
import asyncio
from lib import async_playwright, open_game, MK, FIGHTER

async def check(p):
    b,pg,errors=await open_game(p)
    try:
        pg.set_default_timeout(30000)
        await pg.evaluate(MK,FIGHTER)
        await pg.evaluate(MK,dict(FIGHTER,tag='v',name='Val'))
        await pg.evaluate("""()=>{
          const c=allChars().find(x=>x._id==='add_test_f');
          c.hpCurrent='-10';saveChar(c);
          localStorage.removeItem(GM_KEY);
          localStorage.setItem(ACTIVE_KEY,c._id);
        }""")
        for path in ['adnd-game.html?enter=1','adnd-game.html?road=1','greyhawk-map.html?enter=1']:
            await pg.goto('http://game.local/'+path+'&pc=add_test_f',wait_until='commit')
            await pg.wait_for_url(lambda url: '/adnd-game.html' in url and 'enter=' not in url and 'road=' not in url,wait_until='domcontentloaded')
            await pg.locator('#lb-mid').get_by_text('This character died',exact=False).wait_for()
            assert not await pg.locator('#lb-enter,#lb-raise,#world.on').count()
            assert await pg.evaluate("()=>playable().map(c=>c._id)")==['add_test_v']
            print('PASS',path)
        await pg.evaluate("""()=>{localStorage.setItem(GM_KEY,'1');renderLobby()}""")
        await pg.locator('#lb-raise').wait_for()
        await pg.evaluate("""()=>{const c=allChars().find(x=>x._id==='add_test_f');c.xpTotal=721;saveChar(c)}""")
        await pg.click('#lb-raise')
        assert await pg.evaluate("()=>{const c=allChars().find(x=>x._id==='add_test_f');return [c.hpCurrent,c.xpTotal]}")==[200,721]
        await pg.click('#lb-enter')
        await pg.wait_for_selector('#world.on')
        assert await pg.evaluate("()=>{CUR.hpCurrent=-11;return [restDays(28),CUR.hpCurrent]}")==[0,-11]
        await pg.goto('http://game.local/adnd-game.html?campaign=A&gm=1',wait_until='domcontentloaded')
        assert await pg.evaluate("""()=>{
          CAMP_GM=null;const unknown=canRaise();
          CAMP_GM=true;CAMP_GM_FOR='B';const wrong=canRaise();
          CAMP_GM_FOR='A';return [unknown,wrong,canRaise()];
        }""")==[False,False,True]
        assert not errors,errors
        print('PASS GM restoration, re-entry and rest guard')
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:
        await check(p)

if __name__=='__main__':asyncio.run(main())
