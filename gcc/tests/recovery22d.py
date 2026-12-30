"""Run with the offline Playwright harness from gcc/tests."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def check(p):
    b,q,errors=await fresh(p,FIGHTER)
    try:
        q.set_default_timeout(12000)
        await q.evaluate("""()=>{
          tok.x=cc(ci(34.6));tok.y=cc(ci(49.4));
          CUR.hpCurrent=1;setPurse(CUR,{cp:0,sp:0,ep:0,gp:0,pp:0});
          CUR.recoverUntil=nowAbs()+7*1440;window.start=nowAbs();
          CUR.spells=[{name:'Sleep',level:1,qty:1,cast:1,memorized:true}];
          saveChar(CUR);leaveTown();
        }""")
        assert await q.evaluate("placeAt(tok.x,tok.y)?.kind==='inn'")
        await q.click('#rest-fit')
        assert await q.evaluate('curHp()===1&&nowAbs()===start&&!!recovering()')
        await q.evaluate("()=>{CUR.innNights=1;CUR.wealthSP=2}")
        await q.click('#rest-fit')
        result=await q.evaluate('[curHp(),nowAbs()-start,CUR.innNights,ADNDPurse.toGP(purse(CUR)),CUR.spells[0].cast,!!recovering()]')
        assert result==[4,4335,0,0,0,True],result
        print('PASS emergency recovery, free credit, limited funds and spell time')
        await q.evaluate("""()=>{CUR.wealthSP=4;openWin('rest');}""")
        await q.click('#rest-fit')
        assert await q.evaluate('curHp()===8&&!recovering()&&ADNDPurse.toGP(purse(CUR))===0')
        await q.evaluate("""()=>{CUR.wealthSP=6;openWin('rest');window.start=nowAbs()}""")
        await q.click('#rest-week')
        assert await q.evaluate('start===nowAbs()&&CUR.wealthSP===6')
        print('PASS fit after seven days and no partial weekly charge')
        for minute,spent in [(240,1),(180,0)]:
            await q.evaluate("""m=>{
              sj(clockKey(CUR),{year:570,doy:4,min:m});
              CUR.spells[0].cast=1;openPlaceWin(PLACES.find(x=>x.kind==='inn'),'room');
            }""",minute)
            await q.click('[data-inn="room|0"]')
            assert await q.evaluate('CUR.spells[0].cast')==spent
        print('PASS three and four hour inn stays')
        await q.evaluate("""()=>{localStorage.setItem('gcc-osric-standalone-rescue','1');CUR.hpCurrent=-2;saveChar(CUR);pcDown('trap')}""")
        await q.wait_for_function("curHp()===1&&recovering()&&SC==='hommlet'&&!CB")
        assert await q.evaluate('CUR.recoverUntil-nowAbs()===10080')
        await q.reload(wait_until='domcontentloaded')
        await q.wait_for_selector('#world.on')
        await q.wait_for_function("CUR&&SC==='hommlet'&&placeAt(tok.x,tok.y)?.kind==='inn'")
        await q.wait_for_function("CUR&&SC==='hommlet'&&!!recovering()")
        assert await q.evaluate("""()=>{startCombat({id:'blocked'});return !CB&&trainingBlocked(CUR)&&curHp()===1&&placeAt(tok.x,tok.y)?.kind==='inn'}""")
        print('PASS rescue, reload, combat and training restrictions')
        assert await q.evaluate("""()=>healing(1,99,0,-2,3).hp===2&&healing(1,99,0,2,14).hp===17&&healing(1,99,0,-2,28).hp===99""")
        result=await q.evaluate('''()=>{
          const ch={characterName:'Hal',characterClass:'Fighter',con:10,hpCurrent:3,hpMax:15,spells:[{name:'Sleep',level:1,cast:1,memorized:true,qty:1}]};
          RET.members.push({id:'hal',name:'Hal',kind:'henchman',ch,recoverUntil:nowAbs()+1440});
          const before=trainingBlocked(ch);
          restDays(1);
          return [before,trainingBlocked(ch),ch.hpCurrent,ch.spells[0].cast];
        }''')
        assert result==[True,False,4,0],result
        print('PASS companion healing, spell recovery and training')
        await q.goto('http://game.local/greyhawk-map.html?pc=add_test_f',wait_until='domcontentloaded')
        await q.wait_for_function("window.GCC_ACTIVE_PC?._id==='add_test_f'")
        assert await q.evaluate('''()=>unfitTraveller()&&startSubJourney(-156,60,{})===false&&
          takeOff({Q:-156,R:60},{})===false&&continueJourney()===false''')
        print('PASS recovery blocks map travel and flight')
        assert not errors,errors
    finally:
        await b.close()
async def main():
    async with async_playwright() as p:await check(p)
if __name__=='__main__':asyncio.run(main())
