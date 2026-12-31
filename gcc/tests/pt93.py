"""Run on a fresh demo-rd2 Firestore emulator on 127.0.0.1:8133 with
gcc/firestore.rules. Set RD2_SDK to a directory with Firebase 10.12.2
compat scripts named app.js and firestore.js. Uses mock identities only.
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
os.chdir(Path(__file__).resolve().parents[1])
assets=Path(os.environ['RD2_SDK'])

with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
 def client(uid,campaign='camp'):
  page=b.new_page()
  page.on('pageerror',lambda e:print('ERROR',e))
  page.set_default_timeout(15000)
  page.route('http://127.0.0.1:8133/test/**',lambda r:r.fulfill(body='<body></body>',content_type='text/html'))
  page.goto('http://127.0.0.1:8133/test/?campaign='+campaign)
  for file in ['app','firestore']:
   page.add_script_tag(path=str(assets/(file+'.js')))
  page.evaluate('''uid=>{firebase.initializeApp({projectId:"demo-rd2",apiKey:"demo",appId:"demo"});
  const db=firebase.firestore();db.useEmulator("127.0.0.1",8133,{mockUserToken:{sub:uid}});
  window.uid=uid;window.db=db;}''',uid)
  for f in ['adnd-party','adnd-where','vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-dungeon-factions','adnd-dungeon-council','adnd-dungeon-entrances','adnd-campaign-dungeons','adnd-dungeon']:
   page.add_script_tag(path=f+'.js')
  page.evaluate("""()=>{
    ADNDParty.useDb(db,uid);
    window.E=DungeonEntrances;
    window.c=db.doc('campaigns/camp');
    window.site='site-barrow';
    window.s=c.collection('randomDungeons').doc(site);
    window.e=c.collection('dungeonEntrances').doc(site);
    window.stamp=firebase.firestore.FieldValue.serverTimestamp;
    window.read=async ref=>(await ref.get({source:'server'})).data();
  }""")
  return page
 def denied(p,js,reason='permission-denied'):
  msg=p.evaluate("async()=>{try{await ("+js+");return 'allowed'}catch(e){return e.code||e.message}}")
  assert reason in msg,(msg,js)
 # Seed only the platform GM identity with the emulator's administrative token.
 from urllib.request import Request, urlopen
 url='http://127.0.0.1:8133/v1/projects/demo-rd2/databases/(default)/documents/gms/referee'
 with urlopen(Request(url,data=b'{"fields":{}}',method='PATCH',headers={
     'Authorization':'Bearer owner','Content-Type':'application/json'})) as response:
  assert response.status==200
 gm=client('owner')
 ev=gm.evaluate
 ev("""async()=>{
   await c.set({ownerUid:uid});
   await c.collection('players').doc('player').set({charId:'pc'});
   await CampaignDungeons.create('Barrow','Old','crypt',10,2);
   await s.update({holder:uid,token:'a'.repeat(32),revision:1,touched:stamp()});
   const batch=db.batch();
   batch.update(s,{revision:2,touched:stamp()});
   batch.set(s.collection('floors').doc('L1'),{revision:2,payload:'saved'});
   await batch.commit();
 }""")
 player=client('player')
 outsider=client('outsider')
 for page in [gm,player,outsider]:
  page.evaluate("window.m=c.collection('dungeonMarkers').doc(site)")
 assert player.evaluate('read(m)') is None
 ev("E.place(site,{Q:3,R:4,shared:true,details:{label:'Shaft',kind:'mine',notes:'GM secret'}})")
 pin=player.evaluate('read(m)')
 assert pin==dict(cell=dict(Q=3,R=4,col=70,row=51),label='Shaft',kind='mine'),pin
 denied(player,'read(e)')
 denied(outsider,'read(m)')
 denied(player,'m.delete()')
 denied(player,"m.update({label:'fake'})")
 denied(gm,"m.update({notes:'leak'})")
 denied(gm,"m.update({label:'wrong'})")
 denied(gm,"e.update({revision:2,updatedAt:stamp(),shared:false})")
 ev("E.place(site,{Q:0,R:0},1)")
 assert player.evaluate('read(m)')['cell']['Q']==0
 ev("E.place(site,{Q:0,R:0,shared:false},2)")
 assert player.evaluate('read(m)') is None
 assert ev("E.get(site)")['details']['notes']=='GM secret'
 ev("E.place(site,{Q:0,R:0,shared:true},3)")
 ev("E.clear(site,4)")
 assert player.evaluate('read(m)') is None
 assert not ev("E.place(site,{Q:1,R:1},5)").get('shared')
 ev("CampaignDungeons.create('Vault','New','crypt',10,2,{Q:0,R:0,shared:true})")
 assert player.evaluate("read(m.parent.doc('site-vault'))")['label']=='Vault'
 print('PASS publication, GM privacy, forbidden and stale writes, move, withdraw, clear, private re-placement and atomic create')
 b.close()
