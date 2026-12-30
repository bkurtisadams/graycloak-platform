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
 original=ev("read(s)")
 assert ev("E.get(site)")==dict(site='site-barrow',revision=0,cell=None)
 assert ev("E.place(site,{Q:-1,R:3})")['revision']==1
 second=client('owner')
 assert second.evaluate("E.get(site)")['cell']==dict(Q=-1,R=3,col=70,row=50)
 assert ev("E.place(site,{Q:5,R:0},1)")['revision']==2
 denied(second,"E.place(site,{Q:0,R:0},1)",'Refresh')
 assert ev("E.clear(site,2)")['cell'] is None
 denied(second,"E.place(site,{Q:0,R:0})",'Refresh')
 assert ev("E.place(site,{Q:0,R:0},3)")['revision']==4
 assert ev("read(s)")==original and ev("read(s.collection('floors').doc('L1'))")['payload']=='saved'
 print('PASS legacy, cross-client persistence, move, clear, stale edit, active lease and floor preservation')
 other=ev("CampaignDungeons.create('Vault','Other','crypt',10,2,{Q:0,R:0})")
 assert len(ev("E.list()"))==2 and ev("id=>E.get(id)",other)['cell']==ev("E.get(site)")['cell']
 denied(gm,"CampaignDungeons.create('Bad','Seed','crypt',10,2,{Q:9999,R:0})",'outside')
 assert ev("s.parent.doc('site-bad').get().then(d=>!d.exists)")
 print('PASS atomic creation, same subhex, rollback')
 for uid in ['player','outsider']:
  p=client(uid)
  denied(p,'E.list()')
  denied(p,'E.get(site)')
  denied(p,"e.update({updatedBy:uid,updatedAt:stamp(),revision:5,cell:null})")
  if uid=='player':
   assert 'cell' not in p.evaluate('read(s)')
  p.close()
 denied(gm,"e.delete()")
 denied(gm,"e.parent.doc('site-ghost').set({version:1,revision:1,updatedBy:uid,updatedAt:stamp(),cell:E.cell({Q:0,R:0})})")
 denied(gm,"db.doc('campaigns/else/dungeonEntrances/site-barrow').get()")
 for patch in ["revision:7","updatedBy:'someone'","name:'unexpected'","cell:{Q:0,R:0,row:1,col:70}",
               "cell:{Q:0.5,R:0,row:50,col:70}","cell:{Q:5,R:0,col:71,row:50}","cell:{Q:760,R:0,col:146,row:88}"]:
  denied(gm,"e.update({updatedAt:stamp(),revision:5,"+patch+"})")
 assert ev("E.get(site)")['revision']==4
 print('PASS owner access, member and outsider restrictions, campaign isolation, malformed and orphan writes')
 referee=client('referee')
 assert referee.evaluate("E.place(site,{Q:-700,R:-150},4)")['cell']==dict(Q=-700,R=-150,col=0,row=0)
 assert ev("E.get(site)")['revision']==5
 ev("""async()=>{
   const other=db.doc('campaigns/other');
   await other.set({ownerUid:uid});
   await other.collection('randomDungeons').doc(site).set({
    ...await read(s),revision:0,holder:'',token:'',touched:stamp()});
 }""")
 second=client('owner','other')
 assert second.evaluate("DungeonEntrances.get('site-barrow')")['revision']==0
 assert second.evaluate("DungeonEntrances.place('site-barrow',{Q:750,R:90})")['revision']==1
 assert ev("E.get(site)")['revision']==5
 print('PASS platform GM, opposite map corners and matching dungeon IDs in two campaigns')
 b.close()
