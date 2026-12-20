"""Offline browser regression for dungeon movement and light. Run from gcc/tests."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(40000)
   data=await q.evaluate("""async()=>{
     await ADNDDungeon.begin({seed:'different25'});
     FOES.forEach(f=>f.dead=true);saveFoes();
     CUR.items.push({name:'Torch',qty:2,_id:'t25'});CUR.useTorch=true;toggleTorch();
     CUR.restStreak=3;
     window.base25=nowAbs();
     const steps=findPath(ci(tok.x),ci(tok.y),ci(tok.x)-13,ci(tok.y)-1);
     if(!steps||steps.length!==13||steps.some(([x,y])=>stairAt(cc(x),cc(y))||ADNDTraps.at(cc(x),cc(y))))throw Error('route changed');
     const walk=([x,y])=>walkTo(cc(x),cc(y));
     walk(steps[12]);
     return await new Promise(resolve=>{
       function watch(){
         if(path.length>7)return requestAnimationFrame(watch);
         walk(steps[5]);
         resolve([moveRate(),nowAbs()-base25,litRow(CUR).st.burn,CUR.restStreak,tok.x,tok.y,base25]);
       }
       requestAnimationFrame(watch);
     })
   }""")
   assert data[:4]==[12,1,59,0],data
   await q.wait_for_function('!dungeonStep')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&SC==='dungeon'&&torchLit")
   result=await q.evaluate("""base=>{
     const pos=[tok.x,tok.y];
     const snap=()=>[nowAbs()-base,litRow(CUR).st.burn,getClock(CUR).walkFraction];
     const before=snap();
     for(let i=0;i<6;i++)finishWalk(1);
     const after=snap();
     finishWalk(24);
     const total=snap();
     doSearch();return [pos,before,after,total,snap()];
   }""",data[6])
   pos,before,after,total,search=result
   assert all(abs(x-y)<1e-6 for x,y in zip(pos,data[4:6])),result
   assert before[:2]==[1,59] and abs(before[2]-2/3)<1e-7,result
   assert after[:2]==[3,57] and abs(after[2]-1/3)<1e-7,result
   assert total[:2]==[10,50] and search[:2]==[20,40],result
   print('PASS redirect, rest reset, position, reload, fractional minutes, search and fuel')
   result=await q.evaluate("""()=>{
     lightOut(true);
     const lamp={name:'Lantern, hooded',_id:'lamp25',st:{lit:true,fuel:5}};
     CUR.items.push(lamp,{name:'Oil (lamp), pint',_id:'oil25',qty:3});
     torchLit=true;addMinutes(CUR,500);
     const before=[lamp.st.fuel,oilLeft(CUR),torchLit];
     addMinutes(CUR,226);
     return [before,[lamp.st.fuel,oilLeft(CUR),torchLit]];
   }""")
   assert result==[[225,0,True],[0,0,False]],result
   print('PASS multiple lantern refills and exhaustion')
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
