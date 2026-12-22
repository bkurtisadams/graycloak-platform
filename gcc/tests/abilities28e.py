"""Ability details, exceptional bands and checks from both sheet hosts."""
import asyncio
from lib import fresh, FIGHTER, async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Kris'))
  try:
   q.set_default_timeout(6000)
   await q.evaluate("""()=>{
     Object.assign(CUR,{str:18,strPct:100,con:19,cha:19,int:16,dex:17,wis:18});
     const ch={_id:'hal',characterName:'Hal',characterClass:'Cleric',level:'4',str:12,con:19,wis:18,hpMax:14,hpCurrent:14,items:[],weapons:[]};
     RET.members.push({id:'hal',name:'Hal',kind:'henchman',classes:['cleric'],ch});
     saveRet();saveChar(CUR);charWin('sheet');
   }""")
   assert await q.evaluate('[0,1,50,51,75,76,90,91,99,100].map(p=>ADNDAbilities.strength(18,p).bars)')==[16,20,20,25,25,30,30,35,35,40]
   assert await q.evaluate('ADNDAbilities.strength(19).extra')==2
   assert '18/00' in await q.inner_text('[data-ability=str]')
   for key in ('int','wis','dex','cha','con','str'):
    await q.click('[data-ability='+key+']')
    assert await q.locator('[data-breakdown]:visible').count()==1
    assert 'undefined' not in await q.inner_text('[data-breakdown='+key+']')
   assert '+5' in await q.text_content('[data-breakdown=con]')
   await q.click('[data-breakdown=str] [data-die="6"]')
   assert 'Kris' in await q.inner_text('[data-breakdown=str] .ability-actions + output')
   await q.evaluate("ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68')")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','hal','sheet')")
   await q.click('[data-ability=str]')
   assert '+2' in await q.text_content('[data-breakdown=con]')
   await q.click('[data-breakdown=str] [data-die="100"]')
   msg=await q.inner_text('[data-breakdown=str] .ability-actions + output')
   assert 'Hal' in msg and '≤ 4)' in msg,msg
   assert not errors,errors
  finally:
   await b.close()

asyncio.run(main())
