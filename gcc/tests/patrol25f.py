"""Run from gcc/tests. Force patrol dice without changing production probabilities."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(30000)
   result=await q.evaluate("""async()=>{
     await loadScene('moathouse');
     const f=FOES[0],x=30*G,y=cc(30);
     FOES=[f];tok.x=cc(29);tok.y=y;Object.assign(f,{x:cc(31),y,hp:5,dead:false});
     const door={id:1,x1:x,y1:y-1,x2:x,y2:y+1,kind:'door',closed:true};
     S={...S,doors:[door],walls:[[x,-1,x,y-1],[x,y+1,x,S.rows+1]]};
     doorState[1]=true;buildSegs();const shut=!!DungeonRest.heard(30);
     doorState[1]=false;buildSegs();const open=!!DungeonRest.heard(30);
     return [shut,open];
   }""")
   assert result==[False,True],result
   print('PASS sound blocked by closed door')
   result=await q.evaluate("""()=>{
     const rnd=Math.random,old=standable;let rolls=0;
     try{
       standable=()=>false;Math.random=()=>{rolls++;return 0};
       const interrupted=DungeonRest.check(90,[]);
       return [interrupted,rolls];
     }finally{Math.random=rnd;standable=old}
   }""")
   assert result==[False,3],result
   print('PASS no approach still checks all three boundaries')
   result=await q.evaluate("""async()=>{
     await loadScene('hommlet');await ADNDDungeon.begin({seed:'different25'});
     FOES.forEach(f=>f.dead=true);saveFoes();savePos();
     window.offset25=n=>addMinutes(CUR,(n+30-nowAbs()%30)%30);
     offset25(15);
     window.rand25=Math.random;Math.random=()=>0;
     const t=nowAbs();doSearch();const safe=!CB;doSearch();Math.random=rand25;
     return [safe,!!CB,nowAbs()-t-CB.round,ENC.groups.filter(g=>g.placed).length];
   }""")
   assert result==[True,True,20,1],result
   print('PASS two searches, one crossing, one encounter')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("!!window.GraycloakOSRIC3&&!!CB?.group?.placed")
   await q.evaluate("""()=>{
      FOES.forEach(f=>f.dead=true);endCombat();saveFoes();
      window.clockAt25=n=>addMinutes(CUR,(n+30-nowAbs()%30)%30);
      clockAt25(29);
      const k=getClock(CUR);k.walkFraction=.99;sj(clockKey(CUR),k);
      window.sx25=ci(tok.x);window.r25=Math.random;Math.random=()=>0;
      walkTo(cc(sx25-13),cc(ci(tok.y)-1));
   }""")
   await q.wait_for_function('!!CB')
   result=await q.evaluate("()=>{Math.random=r25;return [sx25-ci(tok.x),path.length,!!dungeonStep]}")
   assert result==[1,0,False],result
   print('PASS reload and movement interrupted on first paid square')
   result=await q.evaluate("""()=>{
     FOES.forEach(f=>f.dead=true);endCombat();clockAt25(0);
     const key=ADNDWhere.scoped('gh-field-book',CUR._id);
     GHSave.setItem(key,JSON.stringify({food:3,water:3,track:true,campMinutes:1410,notes:'keep'}));
     Math.random=()=>0;try{DungeonRest.camp(240)}finally{Math.random=r25}
     return JSON.parse(GHSave.getItem(key));
   }""")
   assert result==dict(food=2,water=2,track=True,campMinutes=0,notes='keep'),result
   print('PASS interrupted supplies')
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
