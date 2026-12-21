"""A legacy follower with two same-name weapons edits only the second."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  try:
   q.set_default_timeout(5000)
   await q.evaluate("""()=>{
     localStorage.setItem(GM_KEY,'1');
     const ch={characterName:'Hal',characterClass:'Fighter',level:'2',hpCurrent:11,hpMax:12,ac:6,str:12,
       weapons:[{name:'Dagger',dmg:'1d4'},{name:'Dagger',dmg:'1d4+1'}],wieldIdx:1,
       items:[1,2].map(()=>({name:'Dagger',qty:1,notes:'weapon',weight:10}))};
     RET.members.push({kind:'henchman',id:'hal',name:'Hal',classes:['fighter'],ch,x:tok.x,y:tok.y});
     saveRet();GEAR.who='hal';charWin('inv');
     window.originalPC=JSON.stringify(CUR.items);
   }""")
   assert 'Wielded' not in await q.inner_text('[data-h-item="0"]')
   assert 'Wielded' in await q.inner_text('[data-h-item="1"]')
   await q.click('[data-h-menu="1"]')
   await q.get_by_text('Edit',exact=True).last.click()
   await q.locator('dialog[open] input').first.fill('Silver Dagger')
   await q.locator('dialog[open] button',has_text='Save').click()
   assert await q.evaluate("""()=>{
     const ch=JSON.parse(localStorage.getItem(retKey(CUR))).members.find(m=>m.id==='hal').ch;
     return JSON.stringify(CUR.items)===originalPC&&ch.weapons[0].name==='Dagger'&&
       ch.weapons[1].name==='Silver Dagger'&&ch.weapons[1].dmg==='1d4+1'&&
       ch.items.every((r,i)=>r._id&&r._id===ch.weapons[i].itemId);
   }""")
   assert not errors,errors
   print('PASS editing the second dagger keeps the first and PC intact')
  finally:
   await b.close()
asyncio.run(main())
