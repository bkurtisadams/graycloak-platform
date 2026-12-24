"""Start a marked fight through the existing wilderness reaction card."""
import asyncio
from lib import fresh, FIGHTER, async_playwright

async def check(p, camp):
    b,q,errors=await fresh(p,dict(FIGHTER,weapons=['Long Bow'],profs=['Long Bow']))
    try:
        result=await q.evaluate("""async camp=>{
          sj(clockKey(CUR),{...getClock(CUR),min:720});
          ADNDWhere.setWorld(CUR._id,54,49,'N4-96',undefined,'-158,68');
          GHSave.setItem(ADNDRoad.KEY,JSON.stringify({
            monster:'Orc',osricId:'orc',number:2,numberSource:'table',stagedAt:123456,
            terrain:'plains',place:'Road',encounterId:'fight',inCamp:camp,
            surprise:{partyRoll:5,monsterRoll:5},distance:{roll:2,yards:20,close:false}}));
          await ADNDRoad.begin(CUR._id,true);
          const f=FOES.findLast(t=>personalSight(t)&&!openingBlock(t,curWeapon()));
          if(!f)throw Error('No visible enemy');
          ROAD.P.reaction.peaceful=true;
          inspectFoe(f);
          const before=[f.x,f.y,ammoCount(curWeapon().ammo)];
          document.querySelector('#sighting [data-do=shoot]').click();
          if(CB)throw Error('Skipped peaceful confirmation');
          document.querySelector('[data-rc=attack-now]').click();
          return [CB.target===f,CB.sur.pc,CB.sur.foe,before,[f.x,f.y,ammoCount(curWeapon().ammo)]];
        }""",camp)
        assert result[:3]==[True,0,0] and result[3]==result[4],result
        assert not errors,errors
        print('PASS camp' if camp else 'PASS road',result)
    finally:
        await b.close()

async def main():
    async with async_playwright() as p:
        for camp in (False,True):
            await check(p,camp)

if __name__=='__main__':
    asyncio.run(main())
