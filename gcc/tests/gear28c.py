"""Player inn storage and persisted catalogue overrides for both character types."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(6500)
  try:
   await q.evaluate("""()=>{
     localStorage.removeItem(GM_KEY);
     const ch={_id:'th',characterName:'Throvalsa',characterClass:'Fighter',level:'4',hpCurrent:12,hpMax:12,ac:6,str:12,
       weapons:[{name:'Dagger'},{name:'Winter Wind',itemId:'val'}],items:[
       {_id:'pack',name:'Bedroll',weight:50,qty:1},
       {_id:'val',name:'Winter Wind',weight:40,qty:1,notes:'weapon'}]};
     RET.members.push({id:'th',kind:'henchman',name:'Throvalsa',classes:['fighter'],ch,x:tok.x,y:tok.y});
     saveRet();saveChar(CUR);savePos();window.startLoad=gearLb(RET.members[0]);
     openTravelActor(CUR._id,'th','inv');
   }""")
   async def state(index,label):
    await q.click('[data-h-state="'+str(index)+'"]')
    await q.locator('.cw-menu').get_by_text(label).click()
   await state(0,'Not carried')
   assert await q.evaluate("""()=>lj(retKey(CUR)).members[0].ch.items[0].away.sc===SC&&gearLb(RET.members[0])===startLoad-5""")
   await state(0,'take back')
   await state(1,'Not carried')
   assert await q.evaluate("""()=>hWeapons(RET.members[0]).length===1""")
   await state(1,'take back')
   assert await q.evaluate("""()=>hWeapons(RET.members[0]).length===2&&gearLb(RET.members[0])===startLoad""")
   await q.evaluate("""()=>{localStorage.setItem(GM_KEY,'1');openTravelActor(CUR._id,'th','inv')}""")
   await q.click('[data-h-menu="1"]')
   await q.locator('.cw-menu').get_by_text('Edit',exact=True).click()
   await q.select_option('#iw-base-weapon','long_sword')
   await q.click('#iw-save')
   assert await q.evaluate("""()=>{
     const m=RET.members[0],w=hWeapon(m,1);
     return w.name==='Winter Wind'&&w.dmg==='1d8'&&w.dmgL==='1d12'&&
       ADNDChargen.ancestryHit({...m.ch,race:'Elf'},w)===1;
   }""")
   assert await q.evaluate('''()=>{
     const m=structuredClone(RET.members[0]);
     m.ch.weapons=[{name:'Short Bow'}];m.ch.wieldIdx=0;
     m.ch.items=[{name:'Arrows',qty:11,away:{sc:'hommlet'}},{name:'Arrows',qty:3}];
     if(aAmmo(m)!==3)return false;
     spendAmmo(m);
     return aAmmo(m)===2&&m.ch.items[0].qty===11;
   }''')
   await q.click(".actor-frame .win-x")
   await q.evaluate("""()=>{
     CUR.items.push({_id:'hammer',notes:'weapon',name:'Dwarven Thrower',weight:50,qty:1});
     gearSetup(CUR);saveChar(CUR);charWin('inv');itemWin(rowById(CUR,'hammer'));
   }""")
   await q.select_option('#iw-base-weapon','heavy_warhammer')
   await q.click('#iw-save')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   assert await q.evaluate("""()=>{
     const w=curWeapon(weaponList().findIndex(x=>x.itemId==='hammer'));
     const c={...CUR,characterClass:'Fighter',level:'5',proficiencies:['Heavy Warhammer'],specWeapon:'Heavy Warhammer'};
     return w.name==='Dwarven Thrower'&&w.dmg==='1d6+1'&&nonProf({...c,specWeapon:''},w)===0&&
       nonProf({...c,specWeapon:'',proficiencies:['Dagger']},w)<0&&specOf(c,w)===1;
   }""")
   assert not errors,errors
   print('PASS stored gear, restored weapon, named sword and hammer, proficiency, ancestry and specialization')
  finally:
   print(errors)
   await b.close()
asyncio.run(main())
