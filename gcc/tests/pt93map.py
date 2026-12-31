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
 p.add_init_script("localStorage.setItem('gh-is-gm','0');")
 ev=p.evaluate
 click=p.click
 def load():
  p.goto('http://localhost/greyhawk-map.html?campaign=camp',wait_until='domcontentloaded')
  for f in ['app','firestore']:p.add_script_tag(path=str(sdk/(f+'.js')))
  ev("""()=>{
    firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
    window.db=firebase.firestore();db.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'player'}});
    ADNDParty.useDb(db,'player');
    window.site='site-old%20mine';
  }""")
 load()
 ev("""async()=>{
   const app=firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'gm'},'referee');
   const gm=app.firestore();gm.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'gm'}});
   const root=gm.doc('campaigns/camp');
   await root.set({ownerUid:'gm'});await root.collection('players').doc('player').set({charId:'pc'});
   const stamp=firebase.firestore.FieldValue.serverTimestamp;
   window.put=async(id,label,revision,spot)=>{
     const site=root.collection('randomDungeons').doc(id);
     const entry=root.collection('dungeonEntrances').doc(id);
     const mark=root.collection('dungeonMarkers').doc(id);
     const tx=gm.batch();
     if(revision===1)tx.set(site,{name:label,seed:'secretseed',size:'crypt',rooms:9,depth:2,rolledDepth:false,version:1,revision:0,holder:'',token:'',touched:stamp()});
     const cell=spot?DungeonEntrances.cell(spot):null;
     tx.set(entry,{version:1,cell,shared:!!cell,revision,updatedBy:'gm',updatedAt:stamp(),details:{label,kind:'mine',notes:'Private notes'}});
     if(cell)tx.set(mark,{cell,label,kind:'mine'});else tx.delete(mark);
     await tx.commit();
   };
   GHMapHost.setParty(54,49,'-158,68');GHMapHost.setScale('local',true);
   window.goal={Q:-159,R:69};
   await put('site-alpha','Old Mine',1,goal);
   await put('site-beta','Crypt',1,goal);
   await MapDungeons.sync();
 }""")
 p.wait_for_selector('[data-dungeon-cell="-159,69"]',state='attached')
 assert not p.is_visible('#md-owner')
 assert ev("!document.body.innerText.includes('Private notes')")
 def pin():
  p.locator('.md-pin g[data-dungeon-cell]').first.click(force=True)
  p.wait_for_selector('#md-visit')
 pin()
 assert p.locator('#md-sites section').count()==2
 assert 'Private notes' not in p.inner_text('#md-editor') and 'secretseed' not in p.inner_text('#md-editor')
 print('PASS two entrances, no private fields')
 click('#md-route')
 assert ev("subhexDest?.Q===goal.Q&&subhexDest.R===goal.R&&!state.journey"),ev('[partySub(),subhexDest?.Q,subhexDest?.R]')
 assert 'Old Mine' in p.inner_text('#reach-card')
 print('PASS exact route preview without travel')
 ev('clearSubhexDest()')
 pin()
 ev("put('site-beta','Crypt',2,null)")
 p.wait_for_selector('#md-editor',state='hidden')
 ev("GHMapHost.setParty(54,49,'-159,69')")
 pin()
 assert 'at this entrance' in p.inner_text('#md-status')
 click('#md-route')
 assert 'Old Mine' in p.inner_text('#reach-card')
 assert 'Crypt' not in p.inner_text('#reach-card')
 ev("put('site-alpha','Old Mine',2,null)")
 p.wait_for_selector('.md-pin',state='detached')
 assert 'Old Mine' not in p.inner_text('#reach-card')
 print('PASS live withdrawal, closed stale card, party at entrance')
 assert not errors,errors
 b.close()
