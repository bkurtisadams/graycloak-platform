"""Default, compatibility, account and party checks using offline test doubles."""
import asyncio
from lib import fresh, FIGHTER, MK, async_playwright

async def run(p):
    b,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
    try:
        page.set_default_timeout(90000)
        assert await page.evaluate("GCCLocalPilot.enabled()&&localStorage.getItem('gcc-local-pilot')===null")
        await page.evaluate("""()=>{
          window.counters={seat:0,write:0,subscriptions:0};
          ADNDParty.me=()=>'user';
          ADNDParty.ready=async()=>true;
          ADNDParty.campaignOf=async()=>'A';
          ADNDParty.seatOf=async()=>{counters.seat++;return null};
          ADNDParty.setCard=async()=>counters.write++;
          ADNDParty.watch=ADNDParty.watchLog=()=>{counters.subscriptions++;return ()=>{}};
          toWorldMap(null,'First trip');toWorldMap(null,'Duplicate');
        }""")
        await page.wait_for_function('GCCLocalPilot.outside')
        assert await page.evaluate('counters')==dict(seat=1,write=0,subscriptions=0)
        await page.click('[data-page=journal]')
        await page.wait_for_selector('[data-cmd=history]')
        await page.wait_for_selector('[data-cmd=wild]')
        await page.click('[data-page=settings]')
        await page.wait_for_selector('[data-cmd=switch-pc]')
        await page.wait_for_selector('[data-cmd=display]')
        await page.check('[data-pref=gh-legend-off]')
        await page.uncheck('[data-pref=gh-show-weather]')
        frame=page.frames[1]
        assert await frame.is_visible('#legend') and not await frame.is_visible('#gh-sky')
        await frame.evaluate("""()=>{const stop=GHKnowledge.disconnect;
          GHKnowledge.disconnect=()=>{parent.journalClosed=true;stop()};
          setTimeout(()=>enterHere('hommlet'),30)}""")
        await page.wait_for_function('!GCCLocalPilot.active')
        assert await page.evaluate("window.journalClosed&&SC==='hommlet'")
        print('PASS solo lookup, settings, journal cleanup')
        await page.evaluate("""()=>{
          ADNDParty.seatOf=async()=>{throw Error('offline')};
          window.calls=0;window.normal=separateMap;separateMap=()=>calls++;
          toWorldMap(null,'offline');
        }""")
        await page.wait_for_function("calls===1")
        await page.evaluate("""()=>{
          ADNDParty.seatOf=async()=>'party';
          toWorldMap(null,'Party trip')
        }""")
        await page.wait_for_function('calls===2')
        assert await page.evaluate("!GCCLocalPilot.active&&ADNDWhere.get(CUR._id).kind==='scene'")
        print('PASS unknown and multiplayer seats choose separate pages')
        await page.evaluate("""()=>{
          ADNDParty.seatOf=()=>new Promise(resolve=>window.finishSeat=resolve);
          toWorldMap(null,'Sign out');
        }""")
        await page.wait_for_function('!!window.finishSeat')
        await page.evaluate("()=>{ADNDParty.me=()=>null;finishSeat(null)}")
        await page.wait_for_function('!GCCLocalPilot.active')
        assert await page.evaluate("calls===2&&ADNDWhere.get(CUR._id).kind==='scene'")
        await page.evaluate(MK,dict(FIGHTER,name='Kris',tag='kris'))
        await page.evaluate("enterWorld('add_test_kris')")
        assert await page.evaluate("GCCSession.active()==='add_test_kris'&&!GCCLocalPilot.active")
        assert not errors,errors
        print('PASS logout during lookup and character switch')
        await page.evaluate("separateMap=normal;toWorldMap(null,'Second PC')")
        await page.wait_for_function('GCCLocalPilot.outside')
        await page.click('[data-page=settings]')
        await page.click('[data-cmd=switch-pc]')
        await page.wait_for_selector('#lobby.on')
        assert await page.evaluate("ADNDWhere.get('add_test_kris').kind==='world'&&ADNDWhere.get('add_test_f').kind==='scene'")
        assert not errors,errors
        print('PASS return to character select keeps separate locations')
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:await run(p)
if __name__=='__main__':asyncio.run(main())
