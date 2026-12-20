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
   for i in range(2):
    await q.click('#iw-add-ability')
    group=q.locator('.iw-ability').nth(i)
    await group.locator('[data-ability=name]').fill('Giant strike' if i else 'Dwarven Thrower')
    await group.locator('[data-ability=race]').select_option('dwarf')
    await group.locator('[data-ability=cls]').select_option('fighter')
    await group.locator('[data-ability=thrownFactor]').select_option('3' if i else '2')
    if i:
     await group.locator('[data-ability=target]').select_option('giant')
    else:
     await group.locator('[data-ability=bonus]').fill('3')
     await group.locator('[data-ability=returning]').select_option('yes')
   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    Object.assign(CUR,{race:'Dwarf',characterClass:'Cleric/Fighter'});
    gearInfo(CUR,rowById(CUR,'hammer'));
   }""")
   info=await q.text_content('.gear-inspect')
   assert 'Dwarven Thrower' in info and 'Thrown ×3' in info and 'Returns on hit or miss' in info,info
   await q.keyboard.press('Escape')
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
    const old=Math.random;
    try{
      Math.random=()=>.98;
      const w=curWeapon(),a={kind:'henchman',ch:CUR,classes:['cleric','fighter'],id:'test'};
      const item=rowById(CUR,'hammer'),original=CUR.weapons[0];
      if(w.magic!==3||ADNDItemRules.throwFactor(w,F0)!==1)throw Error('melee');
      function hit(name,ally=false){
        F0.M={...F0.M,name};F0.hp=99;
        const shot=takeThrown(CUR,w.name,ally?a:null);
        if(ally)allyStrike1(a,F0,{ranged:true,hurl:true,w:shot});
        else strikeOnce(F0,shot,{});
        if(rowById(CUR,'hammer')!==item||CUR.weapons[0]!==original||gatherThrown())throw Error('lost or duplicated');
        return 99-F0.hp;
      }
      for(const ally of [false,true]){
        const normal=hit('Giant rat',ally),giant=hit('Ogre',ally);
        if(!normal||giant-normal!==maxDice(F0.M.size==='L'?w.dmgL:w.dmg))throw Error(JSON.stringify({normal,giant,ally}));
      }
      Math.random=()=>0;
      if(hit('Troll'))throw Error('expected miss');
      CUR.race='human';
      const shot=takeThrown(CUR,w.name);
      if(shot.magic!==2||rowById(CUR,'hammer')||gatherThrown()!==1||!rowById(CUR,'hammer'))throw Error('ordinary throw');
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS returning weapon, GM editing, reload, PC and ally damage, miss and recovery')
  finally:await b.close()
asyncio.run(main())
