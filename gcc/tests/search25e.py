"""Offline Playwright, controlled traps on a generated dungeon route."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(12000)
   await q.evaluate("""async()=>{
     await ADNDDungeon.begin({seed:'different25'});
     FOES.forEach(f=>f.dead=true);
     window.clock25=nowAbs();window.start25=[ci(tok.x),ci(tok.y)];
     window.route25=findPath(...start25,start25[0]-13,start25[1]-1);
     window.walk25=()=>walkTo(...route25[12].map(z=>cc(z)));
     window.loot25=[[-1,0],[1,0],[-6,0]].map(([x,y],i)=>({x:tok.x+x,y:tok.y+y,level:LV,id:'test'+i,name:'Chest',hidden:true,coins:{},items:[]}));
     LOOT.push(...loot25);
   }""")
   assert await q.evaluate("""()=>{
     const old=RET,helper={id:'probe25',name:'Scout',kind:'henchman',x:tok.x,y:tok.y,ch:{hpMax:5,characterClass:'Thief',level:5}};
     try{RET={members:[helper]};if(!searchers().includes(helper))return false;
       helper.x+=20;return !searchers().includes(helper);}
     finally{RET=old;}
   }""")
   await q.click('[data-act=search]')
   await q.click('#search-now >> .. >> [data-close]')
   assert await q.evaluate('nowAbs()===clock25')
   await q.click('[data-act=search]')
   await q.select_option('#search-area','W')
   await q.click('#search-now')
   v=await q.evaluate('[nowAbs()-clock25,...loot25.map(t=>!!t.found)]')
   print('Search',v);assert v==[10,True,False,False]
   await q.evaluate("""()=>{
     const [x,y]=route25[5].map(z=>cc(z)),cx=Math.floor(x/2),cy=Math.floor(y/2);
     window.test25={id:'probe',l:1,level:LV,name:'greased chute',x:cx*2+1,y:cy*2+1,cx,cy};
     ADNDTraps.trapsOn(1).push(test25);ADNDTraps.reveal(test25);walk25();
   }""")
   await q.wait_for_selector('#hazard-go')
   await q.click('#hazard-go >> .. >> [data-close]')
   assert await q.evaluate('!path.length&&!ADNDTraps.hazard(tok.x,tok.y)')
   await q.evaluate('walk25()')
   await q.click('#hazard-go')
   await q.wait_for_function('!dungeonStep')
   assert await q.evaluate('ci(tok.x)===route25[12][0]')
   print('PASS stay and skirt')
   assert await q.evaluate("""()=>{
     const saved=CB;try{CB={};return findPath(...start25,...route25[5])===null;}
     finally{CB=saved;}
   }""")
   print('PASS combat path exclusion')
   await q.evaluate("""()=>{
     ADNDTraps.trapsOn(1).splice(-1);
     const f=FOES[0];f.dead=false;f.hp=f.hpMax||5;f.x=cc(start25[0]);f.y=cc(start25[1]);
     const g=grp(f.gid);g._resume=true;startCombat(g,f,true);
     CB.phase='pc';CB.moved=0;CB.cap=15;CB.after=null;
     ADNDTraps.trapsOn(1).push({...test25,id:'hidden25'});
     combatMoveTo(...route25[2].map(z=>cc(z)));
   }""")
   await q.wait_for_function("ADNDTraps.state.hidden25?.found===1")
   assert await q.evaluate("!!CB&&CB.pcDone&&!ADNDTraps.hazard(tok.x,tok.y)")
   print('PASS hidden chute interrupts combat move')
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
