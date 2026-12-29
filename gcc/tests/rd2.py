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
 def client(uid):
  page=b.new_page()
  page.on('pageerror',lambda e:print('ERROR',e))
  page.on('console',lambda e:print(e.text[:200]))
  page.route('http://127.0.0.1:8133/test/**',lambda r:r.fulfill(body='<body></body>',content_type='text/html'))
  page.goto('http://127.0.0.1:8133/test/?campaign=camp')
  for file in ['app','firestore']:
   page.add_script_tag(path=str(assets/(file+'.js')))
  page.evaluate('''uid=>{firebase.initializeApp({projectId:"demo-rd2",apiKey:"demo",appId:"demo"});
  const db=firebase.firestore();db.useEmulator("127.0.0.1",8133,{mockUserToken:{sub:uid}});
  window.uid=uid;window.db=db;}''',uid)
  for f in ['adnd-party','adnd-where','vendor/gc-map-tools/foundry-shim','vendor/gc-map-tools/dungeon-data','osric-dungeon-data','vendor/gc-map-tools/dungeon-generator','adnd-bestiary','osric-dungeon','adnd-dungeon-factions','adnd-dungeon-council','adnd-campaign-dungeons','adnd-dungeon']:
   page.add_script_tag(path=f+'.js')
  s=Path('adnd-game.html').read_text()
  page.add_script_tag(content="""ADNDParty.useDb(db,uid); var SC='hommlet',LV='L1',CUR={_id:'test'},SCENES={},RAW={},GCCLifecycle={status:{running:true}},torchLit=true,stairHold=false,follow=false,tok={},ADNDTreasure={gem:()=>1,jewel:()=>1,magicFind:()=>[]};
  const party=()=>[],$=id=>document.getElementById(id),isGM=()=>uid==='gm', partyRecovering=()=>false,inSettlement=()=>false, ESC=String,
  ci=x=>Math.floor(x*1.5+1e-9),cc=i=>(i+.5)/1.5,
  winShell=(a,b,h)=>document.body.innerHTML=h, travelTo=async (sc,at)=>{SC=sc;LV=at.level;loadLoot();return true},loadScene=async(sc,l)=>{LV=l;loadLoot();return true},
  toast=console.log,nar=console.log,bindClose=()=>{},closeWin=()=>{},hud=()=>{},draw=()=>{},sj=ADNDDungeon.write,lj=ADNDDungeon.readRecord,buildSegs=()=>{},savePos=()=>{},placeParty=()=>{},logl=()=>{},addMinutes=()=>{};
  """+s[s.index("const lootKey="):s.index("function lootHere()")]+s[s.index('function leaveTown(p)'):s.index('// Out onto the world map:')])
  return page
 gm=client('gm')
 gm.evaluate("""async()=>{const c=db.doc('campaigns/camp');await c.set({ownerUid:'gm',worldTick:0});await c.collection('players').doc('player').set({charId:'pc'})}""")
 gm.evaluate('leaveTown()')
 gm.fill('#dg-seed','Barrow')
 gm.select_option('#dg-size','crypt')
 gm.fill('#dg-rooms','10')
 gm.fill('#dg-depth','2')
 gm.fill('input[placeholder="The Old Burial Mounds"]','Old Barrow',timeout=8000)
 gm.get_by_text('Create',exact=True).click()
 gm.get_by_text('Enter',exact=True).click(timeout=8000)
 gm.wait_for_function("SC==='dungeon'",timeout=8000)
 assert gm.evaluate("SCENES.dungeon.name")=='Old Barrow'
 gm.evaluate("""()=>{
   const r=CampaignDungeons.active.renewal.L1,p=DungeonFactions.player();
   p.meet('Copper Claw').passage=true;DungeonCouncil.pact(r,'Copper Claw','Red Spear','alliance','Joint defence');
   CampaignDungeons.savePolitics();
 }""")
 faction_state=gm.evaluate('CampaignDungeons.active.renewal.L1.factions')
 print('GM created named site')
 player=client('player')
 outsider=client('outsider')
 def denied(page,expression,expected='permission-denied'):
  result=page.evaluate("async()=>{try{await ("+expression+");return 'allowed'}catch(e){return e.code||e.message}}")
  assert expected in result,result
 denied(outsider,"db.collection('campaigns/camp/randomDungeons').get({source:'server'})")
 denied(player,"CampaignDungeons.create('Test','seed','crypt',8,1)")
 denied(gm,"CampaignDungeons.create('OLD BARROW','seed','crypt',8,1)",'already')
 denied(player,"ADNDDungeon.enterSite('site-old%20barrow')",'Another expedition')
 denied(player,"db.doc('campaigns/camp/randomDungeons/site-old%20barrow/floors/L1').set({payload:'{}',revision:2})")
 denied(player,"db.doc('campaigns/camp/randomDungeons/site-old%20barrow').update({seed:'other'})")
 print('Access, duplicate and concurrency checks passed')
 gm.evaluate("""async()=>{
 const put=(base,value)=>ADNDDungeon.write(ADNDDungeon.recordKey('gcc-'+base+'-test'),value);
 put('foes-dungeon',{'L1-r3':[{dead:true,hp:0,xpPaid:true}]});
 put('doors-dungeon-L1',{'4':false});
 put('traps-dungeon',{'L1-t2':{found:1},'L1-t3':{found:1,sprung:1}});
 put('explored-dungeon',{private:true});
 LOOT.push({level:'L1',id:'hidden',hidden:true,found:true,coins:{},items:[]});saveLoot();
 await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===2));
 put('doors-dungeon-L2',{'7':false});
 ADNDWhere.setScene('test','dungeon',{level:LV,site:ADNDDungeon.on.site,fx:0.2,fy:0.3});
 await CampaignDungeons.close();
 }""")
 player.evaluate("leaveTown()")
 player.get_by_text('Enter',exact=True).click(timeout=5000)
 player.wait_for_function("SC==='dungeon'",timeout=5000)
 assert player.evaluate('CampaignDungeons.active.renewal.L1.factions')==faction_state
 assert player.evaluate("""()=>{
   const r=CampaignDungeons.active.renewal.L1,p=DungeonFactions.player();
   return DungeonFactions.treaty(r,'Copper Claw','Red Spear').kind==='alliance'&&
     !p.safe('Copper Claw')&&!p.known().length;
 }""")
 print('PASS RD7 second account sees treaties without inheriting party passage')
 assert player.evaluate("""()=>{
 const get=base=>ADNDDungeon.readRecord(ADNDDungeon.recordKey('gcc-'+base+'-test'));
 return get('foes-dungeon')['L1-r3'][0].dead && get('doors-dungeon-L1')['4']===false &&
 get('doors-dungeon-L2')['7']===false && !get('explored-dungeon') &&
 !get('traps-dungeon')['L1-t2'] && get('traps-dungeon')['L1-t3'].sprung===1 &&
 get('loot-dungeon').find(c=>c.id==='hidden').found===false;
 }""")
 player.evaluate("CampaignDungeons.close()")
 assert gm.evaluate('ADNDDungeon.restore(CUR)')
 assert gm.evaluate('ADNDDungeon.levels[2].rooms.length')==10
 gm.evaluate("CampaignDungeons.close()")
 gm.evaluate("SC='hommlet'")
 other=gm.evaluate("CampaignDungeons.create('New Barrow','Barrow','crypt',10,2)")
 assert gm.evaluate("site=>ADNDDungeon.enterSite(site)",other)
 assert gm.evaluate("!ADNDDungeon.readRecord(ADNDDungeon.recordKey('gcc-foes-dungeon-test'))['L1-r3']")
 gm.evaluate("""async()=>{
  const groups={};
  for(const {p} of ADNDDungeon.levels[1].rooms)
    if(p.stock.monster?.osricId)groups['L1-r'+p.id]=[{dead:true,hp:0}];
  if(!Object.keys(groups).length)throw Error('Missing test lair');
  ADNDDungeon.write(ADNDDungeon.recordKey('gcc-foes-dungeon-test'),groups);
  await CampaignDungeons.prepareDeparture();await CampaignDungeons.close(true);
 }""")
 print('PASS same seed isolated by name')
 # Emulator fixture only. Advance the server clock, never a player-owned field.
 response=pw.request.new_context().patch(
    'http://127.0.0.1:8133/v1/projects/demo-rd2/databases/(default)/documents/campaigns/camp?updateMask.fieldPaths=worldTick',
    headers={'Authorization':'Bearer owner'},data={'fields':{'worldTick':{'integerValue':str(52*7*14400)}}})
 assert response.ok,response.text()
 player.evaluate("SC='hommlet';LV='L1'")
 assert player.evaluate("site=>ADNDDungeon.enterSite(site)",other)
 result=player.evaluate('ADNDDungeon.levels[1].restock')
 assert result['clock']=='world' and result['weeks']==52 and result['groups']==0,result
 player.evaluate("""async()=>{
  const key=ADNDDungeon.recordKey('gcc-foes-dungeon-test');
  ADNDDungeon.write(key,ADNDDungeon.readRecord(key));
  await CampaignDungeons.prepareDeparture();await CampaignDungeons.close(true);
 }""")
 gm.evaluate("SC='hommlet';LV='L1'")
 assert gm.evaluate("site=>ADNDDungeon.enterSite(site)",other)
 assert gm.evaluate("ADNDDungeon.levels[1].restock.groups===0&&!ADNDDungeon.levels[1].rooms.some(r=>r.p.settlers)")
 gm.evaluate("CampaignDungeons.close()")
 print('PASS world clock handoff, no double roll, two floors, private discoveries, saved site restoration')
 b.close()
