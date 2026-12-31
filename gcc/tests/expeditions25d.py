"""Run from gcc/tests with Playwright."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   cid=await q.evaluate('CUR._id')
   await q.evaluate("""async()=>{
     localStorage.setItem('gcc-dungeon-'+CUR._id,JSON.stringify({seed:'audit25',start:'random',maxLevel:1}));
     localStorage.setItem('gcc-doors-dungeon-L1-'+CUR._id,'{"1":false}');
     await ADNDDungeon.begin({seed:'audit25'});
   }""")
   assert await q.evaluate("SC==='dungeon'&&!doorState[1]&&LV==='L1'")
   await q.evaluate("""()=>{
     sj(doorKey()+'-unlocked',{1:1});sj(foundKey(),{'L1:1':1});
     sj(metKey(),{probe:1});sj(explKey(),{probe:1});
     sj(foesKey(CUR,SC),{probe:1});
     LOOT.push({id:'probe',level:'L1',x:tok.x,y:tok.y,items:[]});saveLoot();
     ADNDTraps.trapDoor({own:1,x:5,y:7});
   }""")
   switch="async seed=>{await loadScene('hommlet');return await ADNDDungeon.begin({seed})}"
   check="""()=>[!doorState[1],!!lj(doorKey()+'-unlocked')?.[1],!!found['L1:1'],!!lj(metKey())?.probe,!!EXPL.probe,!!lj(foesKey(CUR,SC))?.probe,LOOT.some(x=>x.id==='probe'),ADNDTraps.known({own:1,x:5,y:7})]"""
   await q.evaluate(switch,'different25')
   v=await q.evaluate(check); print('B',v);assert not any(v)
   await q.evaluate("async()=>{await loadScene('hommlet');localStorage.setItem(GM_KEY,'1');leaveTown()}")
   await q.click('#road-local summary')
   await q.select_option('#dg-saved','audit25',timeout=4000)
   assert await q.is_disabled('#dg-start')
   await q.click('#go-dg')
   await q.wait_for_function("SC==='dungeon'&&ADNDDungeon.on.seed==='audit25'")
   await q.wait_for_timeout(500)
   v=await q.evaluate(check); print('A',v);assert all(v)
   await q.evaluate("""async()=>{
     await loadScene('hommlet');
     const set=Storage.prototype.setItem;
     Storage.prototype.setItem=function(k,v){
       if(this===localStorage&&k.startsWith('gcc-expedition:'))throw new DOMException('Full','QuotaExceededError');
       return set.call(this,k,v);
     };
     await ADNDDungeon.begin({seed:'different25'});
   }""")
   assert await q.evaluate("SC==='hommlet'&&ADNDDungeon.on.seed==='audit25'&&ADNDDungeon.cfgOf(CUR).seed==='audit25'")
   await q.evaluate("""async()=>{await loadScene('dungeon','L1');ADNDTraps.trapDoor({own:1,x:9,y:8});savePos()}""")
   assert await q.evaluate("Object.keys(sessionStorage).some(k=>k.includes('gcc-traps-dungeon'))")
   await q.reload(wait_until='domcontentloaded');await q.wait_for_timeout(2500)
   await q.evaluate('id=>enterWorld(id)',cid)
   assert await q.evaluate("SC==='dungeon'&&ADNDDungeon.on.seed==='audit25'&&ADNDTraps.known({own:1,x:9,y:8})")
   await q.evaluate("async()=>{await takeStairs(S.stairs.find(t=>t.to===2&&!t.drop&&!t.blocked))}")
   assert await q.evaluate("LV==='L2'&&ADNDDungeon.cfgOf(CUR).maxLevel===2&&doorState[1]&&!lj(doorKey()+'-unlocked')?.[1]")
   print('PASS second floor')
   assert not errors,errors
   print('PASS quota, rollback and reload')
  finally:await b.close()
asyncio.run(main())
