"""Give stock weapons from the live catalogue and resolve deterministic attacks."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(10000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    Object.assign(CUR,{race:'Dwarf',characterClass:'Cleric/Fighter'});
    saveChar(CUR);savePos()
   }""")
   await q.click('[data-page=items]')
   await q.select_option('[aria-label="Item category"]','Magic weapons')
   for name in ['Frost Brand','Trollbane','Dagger of Venom','Nine Lives Stealer']:
    await q.click('[title="Give '+name+' to the active PC"]')
    await q.wait_for_function("n=>CUR.items.some(r=>r.name===n)",arg=name)
   await q.evaluate("()=>{charWin('inv');itemWin(CUR.items.find(r=>r.name==='Nine Lives Stealer'))}")
   assert await q.input_value('#iw-on20')=='steal'
   await q.click('#iw-save')
   await q.wait_for_selector('#iw-save',state='hidden')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
    const old=Math.random;
    try{
      Math.random=()=>.98;
      function equip(name){
        CUR.wieldIdx=weaponList().findIndex(w=>w.name===name);
        const w=curWeapon();
        if(w.name!==name)throw Error('missing '+name);
        return w;
      }
      function hit(name,hurled=false){
        F0.M={...F0.M,name,size:'L'};F0.hp=99;
        const w=curWeapon();
        strikeOnce(F0,hurled?takeThrown(CUR,w.name):w,{});
        return 99-F0.hp;
      }
      for(const [weapon,target,delta] of [['Frost Brand','Fire elemental',3],['Trollbane','Troll',2]]){
        equip(weapon);
        if(hit(target)-hit('Rat')!==delta)throw Error(weapon);
      }
      const blade=equip('Nine Lives Stealer'),charges=w=>ADNDItemRules.owned(CUR,w).itemRules.combat.charges;
      if(hit('Rat')>=99||charges(blade)!==9)throw Error('save should preserve charges');
      const knife=equip('Dagger of Venom');
      hit('Rat',true);
      if(gatherThrown()!==1||charges(knife)!==5)throw Error('venom recovery');
      const empty=ADNDItemRules.owned(CUR,knife);
      empty.itemRules.combat.charges=0;
      equip('Dagger of Venom');
      if(hit('Rat')>=99||charges(knife)!==0||curWeapon().magic!==1)throw Error('empty dagger');
      equip('Nine Lives Stealer');
      let calls=0;
      Math.random=()=>calls++===0?.98:0;
      F0.hp=99;
      allyStrike1({kind:'henchman',ch:CUR,classes:['fighter'],id:'test'},F0,{w:blade});
      if(!F0.dead||charges(blade)!==8)throw Error('failed save '+F0.hp+' '+charges(blade));
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS special weapons')
  finally:await b.close()
asyncio.run(main())
