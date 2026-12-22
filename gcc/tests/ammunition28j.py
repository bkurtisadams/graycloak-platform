"""Same carried ammunition for a PC, a henchman and the travel sheet."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Kris'))
  try:
   q.set_default_timeout(6000)
   await q.evaluate("""()=>{
     const items=[
       {_id:'case',name:'Quiver (12 bolts)',qty:1},
       {_id:'inn',name:'Backpack',cap:35,away:{sc:'hommlet'}},
       {name:'Light Crossbow Bolts',qty:12,in:'inn'},
       {name:'Light Crossbow Bolts',qty:0},
       {name:'Heavy Crossbow Bolts',qty:7},
       {name:'Silver quarrels',ref:'light_bolt',qty:4,in:'case'},
       {name:'Quiver (24 arrows)',qty:1},{name:'Arrows',qty:3},
       {name:'Stone of Good Luck',qty:1},{name:'Sling Stones',qty:3},{name:'Sling Bullets',qty:1}
     ];
     const ch={_id:'hal',characterName:'Hal',characterClass:'Fighter',level:'3',hpCurrent:12,hpMax:12,
       weapons:[{name:'Light Crossbow'}],items:structuredClone(items),wieldIdx:0};
     const a={id:'hal',name:'Hal',kind:'henchman',classes:['fighter'],ch};
     RET.members.push(a);
     CUR.items=items;
     if(ammoCount('arrow')!==3||ammoCount('light_bolt')!==4||ammoCount('heavy_bolt')!==7)throw Error('PC count');
     if(aAmmo(a)!==4||!hWeaponLine(a,hWeapon(a)).includes('4 light bolts'))throw Error('Henchman count');
     spendAmmo(a);
     if(aAmmo(a)!==3||ch.items[5].qty!==3||ch.items[0].qty!==1||ammoCount('light_bolt')!==4)throw Error('Stack selection');
     const test=structuredClone(a);
     test.ch.weapons=[{name:'Sling'}];
     if(aAmmo(test)!==4||hWeapon(test).dmg!=='1d4+1')throw Error('Bullet priority');
     spendAmmo(test);
     if(aAmmo(test)!==3||hWeapon(test).dmg!=='1d4')throw Error('Stone fallback');
     for(let i=0;i<4;i++)useAmmo(ammoItem('light_bolt'));
     if(ammoItem('light_bolt')||items[0].qty!==1||items[2].qty!==12)throw Error('Empty case');
     saveRet();saveChar(CUR);
     ADNDWhere.setWorld(CUR._id,54,49,'N4-96','A','-158,68');
   }""")
   await q.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
   await q.wait_for_function("!!window.openTravelActor&&!!window.GraycloakOSRIC3")
   await q.evaluate("openTravelActor('add_test_f','hal','sheet')")
   await q.get_by_text('· 3 light bolts',exact=True).first.wait_for()
   assert not errors,errors
  finally:await b.close()
asyncio.run(main())
