"""Exercise the GM item editor, reload, wielded and worn fire defenses."""
import asyncio
from lib import fresh,FIGHTER,SETUP,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,FIGHTER)
  q.set_default_timeout(7000)
  try:
   await q.evaluate("()=>{localStorage.setItem(GM_KEY,'1');saveChar(CUR);savePos()}")
   await q.click('[data-page=items]')
   for category,name in [('Magic weapons','Frost Brand'),('Magic items','Ring of Fire Resistance')]:
    await q.select_option('[aria-label="Item category"]',category)
    await q.click('[title="Give '+name+' to the active PC"]')
    await q.wait_for_function("n=>CUR.items.some(r=>r.name===n)",arg=name)
   await q.evaluate("()=>{charWin('inv');itemWin(CUR.items.find(r=>r.name==='Ring of Fire Resistance'))}")
   assert await q.input_value('#iw-effect')=='fire'
   await q.click('#iw-save')
   await q.wait_for_selector('#iw-save',state='hidden')
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate(SETUP,dict(pc=3,w=0))
   await q.evaluate("""async()=>{
    const old=Math.random;
    try{
      sj(gmKey(),{invuln:false});Math.random=()=>.99;
      CUR.saveSpell=20; CUR.dex=10;
      const ring=CUR.items.find(r=>r.name==='Ring of Fire Resistance');
      const sword=weaponList().findIndex(w=>w.name==='Frost Brand');
      if(sword<0||ring.itemRules.effects.kind!=='fire')throw Error('missing effects');
      function test(expected,kind='fire',dice=6){
        const before=curHp();blastParty(ME0,30,kind,'Test',dice);
        if(before-curHp()!==expected)throw Error(kind+' expected '+expected+' got '+(before-curHp()));
      }
      CUR.wieldIdx=sword;ring.worn=false;test(9);
      ring.worn=true;test(9);test(15,'lightning');
      CUR.wieldIdx=weaponList().findIndex(w=>w.name!=='Frost Brand');test(9);
      ring.worn=false;test(15);
      ring.worn=true;Math.random=()=>.78;test(9);
      Math.random=()=>.99;
      const before=curHp();
      await ADNDTraps.spring({id:'fire-test',name:'flame jets',l:3});
      if(curHp()!==before-1)throw Error('flame jet damage');
      const ally={kind:'henchman',id:'fire-ally',name:'Hal',classes:['fighter'],ch:{
        characterName:'Hal',characterClass:'Fighter',race:'human',level:'4',weapons:[],
        hpCurrent:36,hpMax:36,items:[structuredClone(ring)],saveSpell:16}};
      RET.members.push(ally);
      blastParty(ally,30,'fire','Test',6);
      if(aHp(ally)!==27)throw Error('henchman protection');
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS editor, reload, fireball saves, no stacking and lightning')
  finally:await b.close()
asyncio.run(main())
