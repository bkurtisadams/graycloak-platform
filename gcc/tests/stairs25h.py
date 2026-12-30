import asyncio
from lib import fresh,FIGHTER,async_playwright
async def run(p,site):
 b,q,errors=await fresh(p,FIGHTER)
 async def snap():
  print(site,await q.evaluate("[SC,LV,tok.x,tok.y,nowAbs(),litRow(CUR)?.st.burn,CB?.phase,document.querySelector('#leave-btn')?.innerText,document.querySelector('#toast').innerText,RET.members.map(h=>h.name)]"))
 try:
  q.set_default_timeout(35000)
  await q.evaluate("""async site=>{
    CUR.items.push({_id:'torch25',name:'Torch',qty:1});CUR.useTorch=true;
    RET.members.push({id:'hal25',name:'Hal',kind:'henchman',x:tok.x,y:tok.y,ch:{characterName:'Hal',characterClass:'Fighter',level:2,hpMax:12,hpCurrent:12,items:[],weapons:[]}});
    saveRet();saveChar(CUR);
    if(site==='dungeon')await ADNDDungeon.begin({seed:'audit25'});
    else await gmJump(site);
    savePos();
  }""",site)
  await snap()
  if not await q.evaluate('torchLit'):await q.click('[data-act=torch]')
  await q.click('[data-act=search]')
  await q.click('#search-now')
  await snap()
  async def stairs(up):
   old=await q.evaluate('LV')
   xy=await q.evaluate("""up=>{
    const t=S.stairs.find(t=>!t.secret&&!t.drop&&!t.blocked&&(SC==='moathouse'?t.levels.includes('dungeon'):t.to===(up?1:2)));
    if(!t)throw Error(JSON.stringify(S.stairs).slice(0,250));
    const x=ci(t.x+t.w/2),y=ci(t.y+t.h/2);
    for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
      if(stairAt(cc(x+i),cc(y+j))||!findPath(x,y,x+i,y+j)?.length||!findPath(x+i,y+j,x,y)?.length||!clearLine({x:cc(x+i),y:cc(y+j)},{x:cc(x),y:cc(y)}))continue;
      gmTeleportTo(cc(x+i),cc(y+j));return w2s(cc(x),cc(y))
    }
    throw Error('no approach')
   }""",up)
   await q.locator('#cv').click(position=dict(zip(('x','y'),xy)))
   try:await q.wait_for_function("old=>LV!==old",arg=old,timeout=8000)
   except:pass
   await q.wait_for_timeout(500)
   await snap()
   assert old!=await q.evaluate('LV')
  await stairs(False)
  check="[SC,LV,tok.x,tok.y,nowAbs(),litRow(CUR)?.st.burn,RET.members.map(h=>h.name)]"
  before=await q.evaluate(check)
  await q.reload(wait_until='domcontentloaded')
  await q.wait_for_function("typeof CUR!=='undefined'&&CUR&&S&&RET&&LV")
  await q.wait_for_timeout(800)
  await snap()
  assert before==await q.evaluate(check)
  assert await q.inner_text('#leave-btn')=='Find stairs up'
  await q.click('#leave-btn')
  await q.wait_for_selector('#bigmap',timeout=4000)
  await q.evaluate('closeWin()')
  if site=='moathouse':
   xy=await q.evaluate('w2s(tok.x,tok.y-2/3)')
   await q.locator('#cv').click(position=dict(zip(('x','y'),xy)))
   await q.wait_for_function('!dungeonStep&&whoAt(24+1/3,10+1/3)?.name==="Hal"',timeout=5000)
  await q.click('#use-stairs',timeout=4500)
  await q.wait_for_function("LV==='L1'||LV==='1st-floor'",timeout=7000)
  await snap()
  assert await q.inner_text('#leave-btn') in ['Walk to exit','Climb out','Leave the moathouse']
  if site=='dungeon':
   assert await q.evaluate('S.stairs.map(t=>ADNDDungeon.connected(t))')==[True,False,True]
   assert await q.evaluate("async()=>{const n=nowAbs();await takeStairs(S.stairs[1]);return LV==='L1'&&nowAbs()===n}")
  await q.click('#use-stairs',timeout=4000)
  await q.wait_for_function("LV==='L2'||LV==='dungeon'",timeout=7000)
  await snap()
  assert await q.evaluate('litRow(CUR).st.burn+nowAbs()')==before[4]+before[5]
  assert not errors,errors
  print('PASS',site)
 finally:await b.close()
async def main():
 async with async_playwright() as p:
  await asyncio.gather(run(p,'moathouse'),run(p,'dungeon'))
asyncio.run(main())
