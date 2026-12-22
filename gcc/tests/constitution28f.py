"""Training, manual Constitution checks and historical HP."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Kris',lvl=1))
  try:
   q.set_default_timeout(4500)
   result=await q.evaluate("""()=>{
     Object.assign(CUR,{con:19,hpCurrent:8,hpMax:10,levelLog:[{label:'Fighter 1',hp:10,roll:'Created'}]});
     const original=Math.random;
     try{
       Math.random=()=>0;
       applyTraining({cls:'fighter',from:1,cost:0},CUR);
       charWin('sheet');
       return [CUR.hpCurrent,CUR.hpMax,CUR.levelLog.map(x=>x.hp),CUR.levelLog[1].roll];
     } finally {Math.random=original}
   }""")
   assert result[:3]==[15,17,[10,7]],result
   await q.click('[data-ability=con]')
   before=await q.evaluate('JSON.stringify(CUR)')
   for i,target in enumerate([99,100]):
    await q.locator('[data-breakdown=con] button').nth(i).click()
    msg=await q.inner_text('[data-breakdown=con] output')
    assert 'Kris' in msg and '≤ '+str(target)+')' in msg,msg
   assert before==await q.evaluate('JSON.stringify(CUR)')
   assert await q.evaluate("""()=>{
     const a=ADNDAbilities;
     return a.hitDie(1,18)===1 && a.hitDie(2,19)===2 && a.constitution(RULES,18).fighterHitPointAdjustment===4 &&
       a.constitution(RULES,19).hitPointAdjustment===2;
   }""")
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
