"""Offline combat roster and nested Act now reload."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
from scenarios import HENCH

async def check():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(14000)
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate(HENCH,dict(lvl=3))
   await q.evaluate("""()=>{
     const g=CB.group;endCombat();
     const add=(id,more={})=>defM({...structuredClone(HN),id,name:id,...more});
     RET.autoHench=false;
     RET.members=[add('Hal'),add('Ben'),add('Away',{away:true}),add('Sick',{recoverUntil:nowAbs()+500}),add('Guard',{stay:{sc:'hommlet'}}),add('Helper',{quest:'other'})];
     saveRet();savePos();g._resume=true;startCombat(g);
   }""")
   names=await q.evaluate('CB.allies.map(a=>a.name)')
   assert names==['Hal','Ben'],names
   print('PASS encounter roster')
   await q.evaluate("""()=>{
     CB.order=[{pc:true,seg:3},{allies:true,list:CB.allies,seg:3}];CB.oi=0;CB.seg=3;
     CB.init={side:3,pc:3,foe:4,pcSeg:3,foeSeg:4};CB.went=new Set();CB.segOf=new Map();
     playerTurn(false);
     if(actAs(RET.members[3])||!actAs(CB.allies[0])||!actAs(CB.allies[1])||actAs(CB.allies[0]))throw Error('bad switch');
     CombatSave.save();
   }""")
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("CB?.phase==='hench'")
   assert await q.evaluate("HT().a.name==='Ben'&&CB.interrupted[0]===ME0")
   await q.evaluate('henchEnd()')
   assert await q.evaluate("HT().a.name==='Hal'")
   await q.evaluate('henchEnd()')
   assert await q.evaluate("CB.phase==='pc'&&CB.went.size===2&&typeof CB.after==='function'")
   print('PASS Ben → Hal → PC after reload')
   await q.evaluate("""()=>{window.leaked=false;combatDelay(()=>window.leaked=true,100);const g=CB.group;endCombat();g._resume=true;startCombat(g)}""")
   await q.wait_for_timeout(250)
   assert await q.evaluate("!window.leaked&&!!CB")
   await q.evaluate("""()=>{
     const [a,b]=CB.allies,c=defM({...structuredClone(a),id:'Cam',name:'Cam'});
     CB.allies.push(c);RET.members.push(c);CB.seg=3;CB.went=new Set();
     window.completed=0;
     henchTurn(a,false,()=>window.completed++);
     if(!actAs(b)||!actAs(c))throw Error('switch from ally');
     henchEnd();henchEnd();henchEnd();
   }""")
   assert await q.evaluate("completed===1&&CB.went.size===3")
   print('PASS nested ally turns')
   assert not errors,errors
   print('PASS replacement fight')
  finally:await b.close()
asyncio.run(check())
