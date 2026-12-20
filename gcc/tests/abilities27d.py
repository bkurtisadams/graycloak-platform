"""Offline GM edit, persisted conditional weapon and real combat roll."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(9000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items=[{_id:'hammer',name:'Light Warhammer',qty:1,notes:'weapon',weight:50}];
    CUR.wieldIdx=0;
    gearSetup(CUR);deriveGear(CUR);savePos();itemWin(CUR.items[0])
   }""")
   await q.fill('#iw-bonus','2')
   await q.click('#iw-add-ability')
   await q.fill('[data-ability=name]','Dwarven Thrower')
   await q.fill('[data-ability=bonus]','3')
   await q.click('#iw-save')
   assert await q.is_visible('#iw-save')
   await q.select_option('[data-ability=race]','dwarf')
   await q.select_option('[data-ability=cls]','fighter')
   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    Object.assign(CUR,{race:'Dwarf',characterClass:'Cleric/Fighter'});
    gearInfo(CUR,rowById(CUR,'hammer'));
   }""")
   info=await q.text_content('.gear-inspect')
   assert 'Dwarven Thrower' in info and 'Active' in info,info
   await q.keyboard.press('Escape')
   assert await q.evaluate("""()=>[curWeapon(0).magic,hWeapon({ch:CUR},0).magic,
    hWeapon({ch:{...CUR,race:'human'}},0).magic,hWeapon({ch:{...CUR,characterClass:'Cleric'}},0).magic]""")==[3,3,2,2]
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
    const old=Math.random;
    try{
      Math.random=()=>.98;
      const start=F0.hp;
      strikeOnce(F0,curWeapon(),{});
      const middle=F0.hp;
      CUR.race='human';
      strikeOnce(F0,curWeapon(),{});
      if(start-middle!==middle-F0.hp+1)throw Error(JSON.stringify([start,middle,F0.hp]));
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS GM validation, reload, inspector, multiclass, henchman, combat damage')
  finally:await b.close()
asyncio.run(main())
