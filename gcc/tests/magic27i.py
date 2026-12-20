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
   for name in ['Hammer of the Dwarfs','Giantbane','Axe of Hurling','Dragonbane Long Sword (OSRIC · Red)']:
    await q.click('[title="Give '+name+' to the active PC"]')
    await q.wait_for_function("n=>CUR.items.some(r=>r.name===n)",arg=name)
   await q.evaluate("""()=>{
     const r=CUR.items.find(x=>x.name==='Hammer of the Dwarfs');
     if(weaponMagic(CUR,{name:r.name,itemId:r._id})!==2)throw Error('unknown command');
     gearInfo(CUR,r);
   }""")
   await q.click('[data-command=teach]')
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
      const hammer=equip('Hammer of the Dwarfs');
      if(hammer.magic!==3||!hammer.thrown)throw Error(JSON.stringify(hammer));
      const rat=hit('Giant rat',true),troll=hit('Troll',true);
      if(!rat||troll-rat!==maxDice(hammer.dmgL)||gatherThrown())throw Error(JSON.stringify({rat,troll}));
      const blade=equip('Giantbane');
      const plain=hit('Giant rat'),ogre=hit('Ogre'),giant=hit('Giant, hill');
      if(!plain||ogre!==plain+1||giant-ogre!==maxDice(blade.dmgL))throw Error(JSON.stringify({plain,ogre,giant}));
      CUR.str=12;
      const ally={kind:'henchman',ch:CUR,classes:['cleric','fighter'],id:'test'};
      function fixed(name,w,isAlly,expected){
        F0.M={...F0.M,name,size:'L'};F0.hp=99;
        const test={...w,dmgL:'1d5',spec:0};
        if(isAlly)allyStrike1(ally,F0,{w:test});else strikeOnce(F0,test,{});
        if(99-F0.hp!==expected)throw Error(JSON.stringify({name,isAlly,expected,actual:99-F0.hp}));
      }
      const red=equip('Dragonbane Long Sword (OSRIC · Red)');
      for(const isAlly of [false,true]){
        fixed('Giant, hill',blade,isAlly,13);
        fixed('Ogre',blade,isAlly,8);
        fixed('Dragon, red',red,isAlly,19);
        fixed('White dragon',red,isAlly,9);
        fixed('Dragon turtle',red,isAlly,7);
      }
      const axe=equip('Axe of Hurling');
      if(axe.magic!==2||axe.thrown.inc*5!==60)throw Error(JSON.stringify(axe));
      if(!hit('Ogre',true)||gatherThrown()!==1)throw Error('axe recovery');
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS Give, teach, reload, hammer throws, Giantbane damage and axe recovery')
  finally:await b.close()
asyncio.run(main())
