"""Offline browser checks for both OSRIC chat views. Run from tests with Playwright installed."""
import asyncio
from lib import fresh,FIGHTER,async_playwright

async def run(p):
 b,page,errors=await fresh(p,dict(FIGHTER,name='Val'))
 page.set_default_timeout(8000)
 try:
  await page.click('[data-page=chat]')
  panel=page.locator('[data-pane=chat]')
  await page.evaluate("""()=>{
   const before=absMin(getClock(CUR)),count=FEED.log.length;
   for(let i=0;i<10;i++)finishWalk(36);
   if(absMin(getClock(CUR))<=before||FEED.log.length!==count)throw Error('walk regression');
   FEED.log.push('<div class="sys">Walked 37 ft (0.4 min).</div>');
   FEED.log.push('<div>Legacy entry</div><!--gcc:1700000000000:rolls-->');
   logl('Found a secret door.');
   card('<div><b>Val</b> attacks a bandit</div><div class="d">d20 <b>17</b> · needs 12 vs AC 7 · <b class="hit">HIT</b></div><div class="d">Damage 1d6 + 1 = 5</div>');
   line('Bandit strikes Val: miss. <span class="sys">d20 4 vs 12</span>');
  }""")
  await panel.locator('input').fill('Meet at the inn <map>')
  await panel.locator('input').press('Enter')
  await panel.get_by_text('Meet at the inn <map>',exact=False).first.wait_for()
  async def check(which,yes,no):
   await panel.locator('[data-filter='+which+']').click()
   text=await panel.locator('.feed-list').inner_text()
   for v in yes:assert v in text,text
   for v in no+['Walked 37']:assert v not in text,text
  await check('rolls',['Val','HIT','5 damage','Bandit strikes Val: miss'],['secret door','Meet at','Damage 1d6','Roll details'])
  assert await panel.locator('.attack-roll time[title="Campaign time"]').count()
  assert not await panel.locator('article').filter(has_text='Legacy entry').locator('time').count()
  await panel.locator('summary').first.click()
  assert 'Damage 1d6' in await panel.locator('.feed-list').inner_text()
  await check('activity',['secret door'],['Meet at','d20'])
  await check('talk',['Meet at the inn <map>'],['secret door','d20'])
  await check('all',['Meet at the inn','secret door','HIT'],[])
  assert (await panel.locator('article').filter(has_text='Meet at the inn').locator('time').inner_text()).endswith(' local')
  assert '570 CY' in await panel.locator('article').filter(has_text='secret door').locator('time').inner_text()
  await page.evaluate("""()=>{PTY.pid='demo';PTY.log=[{kind:'chat',abs:GHTime.startAbs,ts:Date.now(),name:'Kris',text:'Meet at the gate'},{kind:'note',abs:GHTime.startAbs,ts:Date.now()+1,text:'Kris joined the party.'}];ptyFeed()}""")
  await check('talk',['Kris:','Meet at the gate','Meet at the inn'],['joined the party'])
  await check('activity',['Kris joined the party.'],['Meet at the gate'])
  await check('all',['Meet at the gate'],[])
  assert (await panel.locator('article').filter(has_text='Meet at the gate').locator('time').inner_text()).endswith(' local')
  assert await panel.locator('article').filter(has_text='joined the party').locator('time').inner_text()=='Fireseek 1, 570 CY · 5:00 PM'
  await panel.locator('select').select_option('party')
  await page.evaluate("void (ADNDParty.say=async(...args)=>{window.delivered=args[4]})")
  await panel.locator('input').fill('Shared only')
  await panel.locator('input').press('Enter')
  assert await page.evaluate("delivered==='Shared only'&&!localStorage['gcc-feed-add_test_f'].includes(delivered)")
  await page.evaluate("void (ADNDParty.say=async()=>{throw Error('Offline')})")
  await panel.locator('input').fill('Unsent draft')
  await panel.locator('input').press('Enter')
  assert await panel.locator('input').input_value()=='Unsent draft'
  await panel.locator('input').fill('')
  await panel.locator('select').select_option('local')
  await check('talk',['Kris:'],['secret door'])
  await page.evaluate("logl('Morale d100 51')")
  await panel.locator('[data-filter=rolls].has-news').wait_for()
  await check('all',['Morale d100'],[])
  await page.evaluate("""()=>{PTY.pid=null;PTY.log=[];ptyFeed();for(let i=0;i<80;i++)logl('Event '+i)}""")
  await panel.locator('.feed-list').evaluate('el=>el.scrollTop=80')
  await page.evaluate("logl('Another event')")
  await panel.locator('.feed-jump').wait_for()
  assert await panel.locator('.feed-list').evaluate('el=>el.scrollTop<120')
  await panel.locator('.feed-jump').click()
  assert await panel.locator('.feed-list').evaluate('el=>el.scrollTop+el.clientHeight>=el.scrollHeight-2')
  print('PASS movement, clock, filters, party, details and scroll')
  await page.evaluate("ADNDWhere.setWorld('add_test_f',54,49,'N4-96','A','-158,68')")
  await page.goto('http://game.local/greyhawk-map.html?campaign=A&pc=add_test_f',wait_until='domcontentloaded')
  await page.click('[data-page=chat]')
  await check('talk',['Meet at the inn <map>'],['Another event','secret door','d20'])
  await panel.locator('input').fill('Take the east road')
  await panel.locator('input').press('Enter')
  await check('all',['Take the east road','Another event'],[])
  await page.click('[data-page=chat]',button='right')
  await check('rolls',['HIT'],['east road'])
  await page.evaluate('''()=>{
    archiveJourney({status:'arrived',destination:{col:54,row:49},route:[],sub:{to:{Q:-158,R:68},toName:'Hommlet',miles:3,departure:GHTime.startAbs,endAbs:GHTime.startAbs+15,T:[0,1],riding:'Comet'},log:[]})
  }''')
  await check('activity',['Arrived at Hommlet','3 mi','15m'],['east road'])
  assert not errors,errors
  assert await panel.locator('article').filter(has_text='Arrived at Hommlet').locator('time').inner_text()=='Fireseek 1, 570 CY · 5:15 PM'
  print('PASS map handoff, local note, detached filters')
 finally:await b.close()

async def main():
 async with async_playwright() as p:await run(p)
if __name__=='__main__':asyncio.run(main())
