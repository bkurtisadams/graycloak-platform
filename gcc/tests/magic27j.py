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
   for group,bonus,name in [('Shields','3','Medium Shield +3'),('Magic items','','Bracers of Defense (AC 4)'),('Magic weapons','','Dragonbane Long Sword')]:
    await q.select_option('[aria-label="Item category"]',group)
    if bonus:await q.select_option('[aria-label="Magic bonus"]',bonus)
    await q.click('[title="Give '+name+' to the active PC"]')
    await q.wait_for_function("n=>CUR.items.some(r=>r.name===n)",arg=name)
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    const get=n=>CUR.items.find(i=>i.name===n);
    const shield=get('Medium Shield +3'),brace=get('Bracers of Defense (AC 4)');
    const c={items:[{...shield,worn:true},{...brace,worn:true}]};
    const p=ADNDProtection.profile(c,()=>0);
    if(p.shieldBonus!==3||p.bracers!==6||get('Dragonbane Long Sword').itemRules.combat.abilities[0].target!=='dragon')throw Error(JSON.stringify(p));
   }""")
   assert not errors,errors
   print('PASS grant and reload three categories')
  finally:await b.close()
asyncio.run(main())
