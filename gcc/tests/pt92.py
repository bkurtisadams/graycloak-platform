"""Run with the PT9.1 emulator setup on a fresh demo-rd2 instance."""
from pathlib import Path
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
sdk=Path(os.environ['RD2_SDK'])
def serve(r):
 u=urlparse(r.request.url)
 if u.hostname=='127.0.0.1':return r.continue_()
 path=root/u.path.lstrip('/')
 if u.hostname=='localhost' and path.is_file():return r.fulfill(path=path)
 r.abort()
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
 p=b.new_page(viewport={'width':1440,'height':960})
 p.set_default_timeout(30000)
 errors=[]
 p.on('pageerror',lambda e:(errors.append(e.stack),print(e.stack[:320])))
 p.route('**/*',serve)
 p.add_init_script("localStorage.setItem('gh-is-gm','1');")
 ev=p.evaluate
 click=p.click
 def load():
  p.goto('http://localhost/greyhawk-map.html?campaign=camp',wait_until='domcontentloaded')
  for f in ['app','firestore']:p.add_script_tag(path=str(sdk/(f+'.js')))
  ev("""()=>{
    firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
    window.db=firebase.firestore();db.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'owner'}});
    ADNDParty.useDb(db,'owner');
    window.site='site-old%20mine';
  }""")
 def choose(x,y):
  p.mouse.click(x,y)
  p.wait_for_selector('#md-editor[open]')
 def saved():
  p.wait_for_selector('#md-notice:not(:empty)')
 def point(x,y):
  return ev("([x,y])=>{const m=screenToMap(x,y);return DungeonEntrances.cell(GCCSubhexData.svgToAxial(m.x,m.y))}",[x,y])
 load()
 ev("db.doc('campaigns/camp').set({ownerUid:'owner'})")
 click('#btn-gm-menu')
 click('[data-gm=campaign-dungeons]')
 click('#md-new')
 p.fill('#md-name','Old Mine')
 p.select_option('#md-size','crypt')
 p.select_option('#md-kind','mine')
 p.fill('#md-depth','2')
 p.fill('#md-rooms','10')
 p.fill('#md-notes','Iron door')
 assert not p.is_checked('#md-share')
 p.check('#md-share')
 click('#md-choose')
 p.keyboard.press('Escape')
 assert p.input_value('#md-name')=='Old Mine'
 click('#md-choose')
 a=point(560,520)
 choose(560,520)
 click('#md-save')
 saved()
 d=ev('DungeonEntrances.get(site)')
 assert d['cell']==a and d['details']['kind']=='mine',d
 assert ev("!state.journey")
 assert ev("db.doc('campaigns/camp/dungeonMarkers/'+site).get().then(d=>d.data().label==='Old Mine')")
 print('PASS created at',a)
 click('#md-close')
 p.wait_for_selector('.md-pin',state='attached')
 load()
 ev("document.body.classList.remove('gh-gm');MapDungeons.sync()")
 click('#md-owner')
 p.wait_for_selector('#md-list button')
 click('#md-close')
 click('#scale-switch [data-scale=local]')
 p.wait_for_function('subhexShown')
 p.mouse.click(655,560,button='right')
 click('.md-context')
 click('#md-list button')
 assert p.input_value('#md-notes')=='Iron door'
 assert p.is_checked('#md-share')
 p.fill('#md-label','West Shaft')
 click('#md-here')
 new=point(655,560)
 click('#md-save')
 saved()
 d=ev('DungeonEntrances.get(site)')
 assert d['cell']==new and new!=a and d['details']['label']=='West Shaft',d
 print('PASS reload and move from context menu')
 click('#md-list button')
 p.once('dialog',lambda d:d.accept())
 click('#md-clear')
 saved()
 assert ev("DungeonEntrances.get(site).then(d=>!d.cell)")
 assert ev("db.doc('campaigns/camp/dungeonMarkers/'+site).get().then(d=>!d.exists)")
 click('#md-list button')
 click('#md-choose')
 choose(600,430)
 click('#md-save')
 saved()
 assert ev("DungeonEntrances.get(site).then(d=>d.revision===4&&d.details.notes==='Iron door')")
 assert ev("db.doc('campaigns/camp/randomDungeons/'+site).get().then(d=>d.data().revision===0)")
 print('PASS clear, re-place and preserve original recipe')
 click('#md-close')
 # Reproduce the original collision and exercise both GM decisions.
 ev("MapDungeons.open(DungeonEntrances.cell({Q:-159,R:69}))")
 click('#md-new')
 assert 'Moathouse' in p.inner_text('#md-overlap')
 p.fill('#md-name','The Copper Vault')
 p.check('#md-share')
 p.once('dialog',lambda d:d.dismiss())
 click('#md-save')
 assert p.is_visible('#md-form') and ev("db.collection('campaigns/camp/randomDungeons').get().then(s=>s.size)") == 1
 p.once('dialog',lambda d:d.accept())
 click('#md-save')
 saved()
 vault=p.locator('#md-list section').filter(has_text='Copper Vault')
 assert 'Shares hex with the Moathouse' in vault.inner_text()
 click('#md-close')
 ev("MapDungeons.open(DungeonEntrances.cell({Q:-159,R:70}))")
 vault.locator('button').click()
 assert p.is_visible('#md-overlap')
 click('#md-here')
 assert not p.is_visible('#md-overlap')
 click('#md-save')
 saved()
 assert 'Shares hex' not in vault.inner_text()
 assert ev("""async()=>{
   const doc=await db.doc('campaigns/camp/dungeonMarkers/site-the%20copper%20vault').get();
   return doc.exists&&doc.data().cell.Q===-159&&doc.data().cell.R===70&&
     siteAtCell(-159,69)?.scene==='moathouse'&&!siteAtCell(-159,70);
 }""")
 print('PASS warning, cancel, intentional overlap and correction of saved Vault entrance')
 click('#md-close')
 ev("ADNDParty.useDb(db,'other');MapDungeons.sync()")
 assert not p.is_visible('#md-owner') and not p.locator('.md-pin').count()
 assert not errors,errors
 b.close()
