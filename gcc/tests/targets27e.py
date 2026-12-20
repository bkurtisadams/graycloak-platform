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
   await q.select_option('[data-ability=target]','giant')

   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    Object.assign(CUR,{race:'Dwarf',characterClass:'Cleric/Fighter'});
    gearInfo(CUR,rowById(CUR,'hammer'));
   }""")
   info=await q.text_content('.gear-inspect')
   assert 'Dwarven Thrower' in info and 'On matching target' in info,info
   await q.keyboard.press('Escape')
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
    const old=Math.random;
    try{
      Math.random=()=>.98;
      const w=curWeapon(),a={kind:'henchman',ch:CUR,classes:['cleric','fighter'],id:'test'};
      const st=aStat(a);
      F0.M={...F0.M,name:'Ogre'};
      if(w.magic!==2||!pcToHit(F0,w).parts.some(([v,k])=>v===3&&k.includes('Giant')))throw Error('preview');
      if(!allyToHit(a,F0,st,st.melee,{}).mods.some(([v,k])=>v===3&&k.includes('Giant')))throw Error('ally');
      const start=F0.hp;
      strikeOnce(F0,w,{});
      const middle=F0.hp;
      F0.M.name='Giant rat';
      strikeOnce(F0,w,{});
      if(start-middle!==middle-F0.hp+1)throw Error(JSON.stringify([start,middle,F0.hp]));
      const shot=takeThrown(CUR,w.name);
      if(ADNDItemRules.against(shot,{name:'Ettin'}).magic!==3||ADNDItemRules.against(shot,F0).magic!==2)throw Error('throw');
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS target editor, reload, inspector, PC and ally previews, damage and thrown weapon')
  finally:await b.close()
asyncio.run(main())
