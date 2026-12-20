"""Offline Playwright test for imported magic case26es and GM edits in both sheet hosts."""
import asyncio
from lib import fresh,FIGHTER,async_playwright
async def main():
 async with async_playwright() as p:
  b,q,errors=await fresh(p,dict(FIGHTER,name='Maxwell'))
  q.set_default_timeout(6500)
  try:
   await q.evaluate("""()=>{
    localStorage.setItem(GM_KEY,'1');
    CUR.items.push({_id:'case26',name:'Box of Holding',magic:true,weight:30,qty:1,gearTop:1},{_id:'testrock',name:'Rock',weight:200,qty:1});
    gearSetup(CUR);saveChar(CUR);savePos();charWin('inv')
   }""")
   async def edit():
    await q.click('[data-menu=case26]')
    await q.locator('.cw-menu').get_by_text('Edit',exact=True).click()
    await q.wait_for_selector("#iw-save")
   await edit()
   await q.click('.iw-compact summary')
   await q.select_option('#iw-material','stone')
   await q.select_option('#iw-protection','intact')
   await q.select_option('#iw-artifact','3')
   await q.click('#iw-save')
   await q.evaluate("""()=>{
    const box=rowById(CUR,'case26'), paper={name:'Scroll',_id:'s',in:'case26',qty:1};
    if(box.itemRules.material!=='stone'||box.itemRules.protection!=='intact')throw Error('editor');
    CUR.items=[paper,box];
    const old=Math.random;
    try{
      Math.random=()=>0;
      const lost=itemSaves(CUR,'magicfire',1);
      if(lost.length||!rowById(CUR,'s')||box.itemRules.until!==nowAbs()+1440)throw Error('artifact or cover');
      if(!sessionStorage.getItem('gcc-item-recovery:'+CUR._id))throw Error('snapshot');
      saveChar(CUR);savePos();
    }finally{Math.random=old}
   }""")
   await q.reload(wait_until='domcontentloaded')
   await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S")
   await q.evaluate("""()=>{
    const box=rowById(CUR,'case26'), R=ADNDItemRules;
    if(!R.inactive(box,nowAbs())||R.inactive(box,nowAbs()+1440))throw Error('expiry');
    box.itemRules.artifact=0;
    const old=Math.random;
    try{
      Math.random=()=>0;
      const lost=itemSaves(CUR,'disintegrate',1);
      if(lost.length!==2)throw Error('failed parent '+lost);
    }finally{Math.random=old}
   }""")
   assert not errors,errors
   print('PASS editor, cover, artifact persistence, recovery and parent destruction')
  finally:
   await b.close()
asyncio.run(main())
