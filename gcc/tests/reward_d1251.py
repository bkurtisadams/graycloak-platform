"""Mutual melee targeting must survive checkpoints without breaking XP saves."""
import asyncio
from lib import fresh, FIGHTER, SETUP, async_playwright

async def run():
    async with async_playwright() as p:
        browser,q,errors=await fresh(p,FIGHTER)
        try:
            await q.evaluate(SETUP,dict(pc=3,w=0,ally=1))
            await q.evaluate("""()=>{
              RET.members.push(AL);
              F0.foeTgt=AL;
              allyStrike1(AL,F0,{});
              if(F0.foeTgt!==AL)throw Error('Missing reciprocal target');
              CB.phase="declare";CombatSave.save();
              if(!CombatSave.restore()||CB.lastStruck.get(AL)?.foeTgt!==AL)throw Error("Lost melee target");
              closeWin();
              CB.foes.forEach(f=>{f.hp=0;f.dead=true});
              window.beforeXP=xpTotal(CUR);
              endCheck();
            }""")
            if await q.locator('#retry-xp').count():
                print('Encounter stuck',await q.inner_text('#toast'))
                raise AssertionError('Reward blocked')
            assert 'Victory' in await q.inner_text('#combat-result')
            xp=await q.evaluate('xpTotal(CUR)')
            assert await q.evaluate("""()=>xpTotal(CUR)>beforeXP&&
                xpTotal(allChars().find(c=>c._id===CUR._id))===xpTotal(CUR)&&
                !('lastStruck' in lj(retKey(CUR)).members.find(a=>a.id===AL.id))""")
            await q.click('#combat-result button')
            assert await q.evaluate('!CB&&!$("combat-result")&&xpTotal(CUR)')==xp
            assert not errors,errors
            print('PASS mutual melee, victory, persisted XP and Continue',xp)
        finally:
            await browser.close()

if __name__=='__main__':
    asyncio.run(run())
