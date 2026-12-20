from lib import *
import asyncio
async def check():
 async with async_playwright() as p:
  b,q,e=await fresh(p,FIGHTER)
  await q.evaluate("""()=>{tok.x=38.5;tok.y=13.5;visCache=null;ADNDQuests.accept('barn-rats');let g=ENC.groups.find(g=>g.id==='barn-rats');g._resume=true;startCombat(g);draw()}""")
  await q.wait_for_timeout(500)
  await q.evaluate("""()=>{
    const old=Math.random;
    try{
      Math.random=()=>.01;
      strikeOnce(CB.foes[0],curWeapon(),{});
      foeAttack(CB.foes[0],{});
      Math.random=()=>.99;
      strikeOnce(CB.foes[1],curWeapon(),{});
      foeAttack(CB.foes[2],{});
    }finally{Math.random=old}
  }""")
  await q.wait_for_timeout(400)
  rolls=q.locator('[data-pane=chat] .feed-list .attack-roll')
  assert await rolls.count()==4
  rows=await rolls.all_inner_texts()
  assert all("d20" not in row for row in rows),rows
  assert all(word in row for word,row in zip(["MISS","miss","9 damage","3 damage"],rows)),rows
  await rolls.first.locator('summary').click()
  await q.evaluate("logl('New activity')")
  assert 'd20' in await rolls.first.inner_text()
  assert not e,e
  await b.close()
asyncio.run(check())
