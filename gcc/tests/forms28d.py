"""Shared gear menus, persisted forms, grip rules and attack identity after release."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(7000)
  try:
   await q.evaluate("""()=>{
     localStorage.setItem(GM_KEY,'1');
     Object.assign(CUR,{str:16,proficiencies:['Battle Axe','Bastard Sword'],proficienciesSet:true,specWeapon:'Battle Axe'});
     for(const [id,name] of [['axe','Axe of the Dwarvish Lords'],['bast','Bastard Sword'],['sp','Spear']])
       CUR.items.push({_id:id,name,weight:70,qty:1,notes:'weapon'});
     gearSetup(CUR);saveChar(CUR);savePos();charWin('inv');itemWin(rowById(CUR,'axe'));
   }""")
   await q.select_option('#iw-base-weapon','battle_axe')
   await q.select_option('#iw-alternate','heavy_warhammer')
   await q.fill('#iw-alt-plus','3')
   await q.check('#iw-keen')
   await q.click('#iw-save')
   await q.wait_for_selector('[data-menu=axe]')
   async def change(key,text):
    await q.click('[data-menu='+key+']')
    await q.locator('.cw-menu').get_by_text(text).click()
   async def read(key):
    return await q.evaluate("""key=>{
      const i=weaponList().findIndex(w=>w.itemId===key),w=curWeapon(i);
      return [w.dmg,w.magic,w.spec,nonProf(CUR,w),w.twoHand,w.thrown?.inc||0];
    }""",key)
   a=await read('axe')
   assert a[:4]==['1d8',1,1,0],a
   await change('axe','Switch to Heavy Warhammer')
   h=await read('axe')
   assert h[:3]==['1d6+1',3,0] and h[3]<0 and not h[5],h
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   assert await read('axe')==h
   await q.evaluate("charWin('inv')")
   await change('axe','Switch to Battle Axe')
   assert await read('axe')==a
   assert await q.evaluate("CUR.items.filter(r=>r._id==='axe').length===1&&rowById(CUR,'axe').itemRules.combat.keen")
   await q.evaluate('''()=>{
     CUR.items.push({_id:'shield28',name:'Small Shield',notes:'shield',worn:false,qty:1,weight:20});
     torchLit=false;CUR.shieldSlung=false;CUR.wieldIdx=weaponList().findIndex(w=>w.itemId==='bast');
     gearSetup(CUR);saveChar(CUR);charWin('inv');
   }''')
   await q.click('[data-state=shield28]')
   await q.locator('.cw-menu [data-mi]').filter(has_text='○ Equipped').click()
   assert await q.evaluate('shieldUp()'),await q.evaluate('[offHand(),CUR.str,CUR.acShieldAdj,curWeapon()]')
   await change('bast','Use two hands')
   assert not await q.evaluate('shieldUp()')
   assert (await read('bast'))[4]
   await q.evaluate("()=>{CUR.str=14;saveChar(CUR);charWin('inv')}")
   await change('bast','Use one hand')
   assert await q.evaluate('shieldUp()'),await q.evaluate('[offHand(),CUR.str,CUR.acShieldAdj,curWeapon()]')
   s=await read('bast')
   assert s[3]<0 and not s[4] and s[0]=='2d4',s
   await change('sp','Use two hands')
   assert (await read('sp'))[4:]==[True,15]
   assert await q.evaluate("""()=>{
     const old=CB;CB={thrown:[]};
     try{
       for(const [id,name] of [['dagger','Dagger'],['hand_axe','Hand Axe'],['light_warhammer','Light Warhammer'],['spear','Spear']]){
         const r={_id:id,name:'Relic',notes:'weapon',qty:1,itemRules:{baseWeapon:id,type:'weapon'}};
         const c={...CUR,items:[r],weapons:[{name:r.name,itemId:id}],wieldIdx:0,proficiencies:[name],specWeapon:''};
         const m={kind:'henchman',ch:c},w=hWeapon(m);
         if(!w.thrown||w.ranged||nonProf(c,w))return false;
         const shot=takeThrown(c,w.name,m);
         if(!shot.hurl||c.items.length||nonProf(c,shot)||ADNDItemRules.weapon(c,shot).id!==id)return false;
       }
       return true;
     }finally{CB=old;}
   }""")
   assert not errors,errors
   print('PASS forms, grip, proficiency, thrown weapons and reload')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
