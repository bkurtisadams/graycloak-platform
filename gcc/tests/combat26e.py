"""Offline GM edit -> persisted copy -> actual attack rolls."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(10000)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items=[{_id:'blade',name:'Long Sword',qty:1,notes:'weapon',weight:70},
     {_id:'other',name:'Long Sword',qty:1,notes:'weapon',weight:70},
     {_id:'coat',name:'Plate Mail',qty:1,notes:'armor',worn:true,weight:450}];
    CUR.armorWorn='Plate Mail';CUR.wieldIdx=0;CUR.acShieldAdj=0;CUR.acDexAdj=0;
    gearSetup(CUR);deriveGear(CUR);savePos();itemWin(CUR.items[0])
   }""")
   await q.fill('#iw-damage','0d0')
   await q.click('#iw-save')
   assert await q.is_visible('#iw-save')
   for k,v in dict(damage='2d6+1',large='3d4',speed='2',bonus='3',charges='1',maximum='5').items():
    await q.fill('#iw-'+k,v)
   await q.check('#iw-auto')
   await q.click('#iw-save')
   await q.evaluate("itemWin(rowById(CUR,'coat'))")
   for k,v in dict(ac='4',move='90',bonus='2').items():await q.fill('#iw-'+k,v)
   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    const w=curWeapon(0),other=curWeapon(1);
    if(w.dmg!=='2d6+1'||w.dmgL!=='3d4'||w.magic!==3||sfOf(ME0)!==2||other.magic||other.dmg!=='1d8')throw Error(JSON.stringify([w,other,sfOf(ME0)]));
    if(+CUR.ac!==2||armourProfile(CUR).cap!==12)throw Error(JSON.stringify([CUR.ac,armourProfile(CUR)]));
    const ally={ch:CUR};
    if(hWeapon(ally,0).dmg!==w.dmg)throw Error('henchman damage');
    if(rowById(CUR,'blade').itemRules.combat.charges!==1)throw Error('preview spent charge');
   }""")
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""()=>{
    const w=curWeapon(),item=rowById(CUR,'blade'),old=Math.random;
    try{
      Math.random=()=>.98;
      const hp=F0.hp;
      strikeOnce(F0,w,{});
      if(F0.hp>=hp||item.itemRules.combat.charges!==0||curWeapon().magic!==0)throw Error(JSON.stringify([hp,F0.hp,item,curWeapon()]));
      const mid=F0.hp;
      strikeOnce(F0,w,{});
      if(hp-mid!==mid-F0.hp+3||item.itemRules.combat.charges!==0)throw Error(JSON.stringify([hp,mid,F0.hp]));
      const knife={_id:'knife',name:'Dagger',qty:1,notes:'weapon',itemRules:{version:1,type:'weapon',combat:{bonus:2,charges:1,perAttack:true}}};
      CUR.items.push(knife);deriveGear(CUR);CUR.wieldIdx=CUR.weapons.findIndex(w=>w.itemId==='knife');
      const shot=takeThrown(CUR,'Dagger');
      if(shot.magic!==2||rowById(CUR,'knife'))throw Error(JSON.stringify([shot,CUR.weapons,rowById(CUR,'knife')]));
      gatherThrown();
      if(rowById(CUR,'knife').itemRules.combat.charges!==0)throw Error('recovery');
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS dice validation, same-name copies, AC, move, speed, henchman and charged attack rolls')
  finally:
   await b.close()
asyncio.run(main())
