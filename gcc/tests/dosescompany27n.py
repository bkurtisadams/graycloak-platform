from lib import fresh,FIGHTER,async_playwright
import asyncio
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6500)
  try:
   await q.evaluate("""()=>{
     const bottle={_id:'halheal',qty:1,name:'Potion of Healing',notes:'supply',weight:10};
     const m={kind:'henchman',id:'hal',name:'Hal',classes:['fighter'],ch:{characterName:'Hal',characterClass:'Fighter',level:'2',hpCurrent:11,hpMax:12,ac:6,str:12,weapons:[],items:[bottle]},x:tok.x,y:tok.y};
     RET.members.push(m);saveRet();GEAR.who='hal';charWin('inv');
   }""")
   await q.click('[data-h-info="0"]')
   await q.click('.gear-inspect button:has-text("Drink")')
   assert await q.evaluate("""()=>{
    const h=lj(retKey(CUR)).members.find(m=>m.id==='hal').ch;
    return !h.items.length&&h.hpCurrent===12&&curHp()===200
   }""")
   await q.evaluate("""()=>{
     GEAR.who='';CUR.hpCurrent=10;
     const r={_id:'dose',name:'Potion of Healing',notes:'supply',qty:1};
     CUR.items.push(r);gearSetup(CUR);saveChar(CUR);gearInfo(CUR,r);
     const orig=Storage.prototype.setItem;
     Storage.prototype.setItem=function(k,v){if(k===CHARS_KEY)throw Error('Quota test');return orig.call(this,k,v)};
     try{document.querySelector('.gear-inspect button').click()}finally{Storage.prototype.setItem=orig}
   }""")
   assert await q.evaluate("curHp()===10&&!!rowById(CUR,'dose')")
   assert not errors,errors
   print('PASS henchman HP and bottle saved together, PC unchanged, quota rollback')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
