"""Check the actual sheet totals against combat and a world henchman."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Kris'))
  try:
   q.set_default_timeout(6000)
   await q.evaluate(SETUP,dict(pc=3,w=0))
   values=await q.evaluate("""()=>{
     Object.assign(CUR,{str:18,strPct:0,dex:17,race:'Human',proficiencies:['Dagger'],proficienciesSet:true,specWeapon:'Dagger',specDouble:false,
       items:[{name:'Dagger +2',_id:'blade',notes:'weapon',qty:1}],weapons:[{name:'Dagger +2',itemId:'blade'},{name:'Long Sword'}]});
     addFx(ME0,'bless',10,'test');
     CB.zones=[{k:'prayer',x:tok.x,y:tok.y,r:10,to:99}];
     const w=curWeapon(0),shot={...w,hurl:true,ranged:true,range:w.thrown.inc,thrownBase:'dagger'};
     const a=pcToHit(F0,w),b=pcToHit(F0,shot);
     charWin('sheet');
     return [a.profile.hit,a.profile.damage,b.profile.hit,b.profile.damage];
   }""")
   assert values==[6,7,8,7],values
   buttons=q.locator('[data-weapon-math]')
   assert '+6' in await buttons.first.inner_text()
   before=await q.evaluate("JSON.stringify(CUR.items)")
   await buttons.first.click()
   panel=buttons.first.locator('xpath=ancestor::tr/following-sibling::tr[1]')
   text=await panel.inner_text()
   for label in ['Hurled','Melee','bless','prayer','+8','+7','Dex','magic','specialised']:
    assert label in text,text
   await buttons.first.click()
   assert not await panel.is_visible()
   assert before==await q.evaluate("JSON.stringify(CUR.items)")
   await q.evaluate("""()=>{
     const ch={_id:'hal',characterName:'Hal',characterClass:'Fighter',level:'3',hpCurrent:12,hpMax:12,str:16,dex:14,
       proficiencies:['Dagger'],proficienciesSet:true,weapons:[{name:'Long Sword'}],items:[]};
     RET.members.push({id:'hal',name:'Hal',kind:'henchman',classes:['fighter'],ch});
     saveRet();saveChar(CUR);ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68');
   }""")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','hal','sheet')")
   await buttons.first.click()
   text=await panel.inner_text()
   assert 'not proficient' in text and '−2' in text and 'Long Sword' in text,text
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
