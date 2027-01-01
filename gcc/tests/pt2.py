"""Local Chromium integration test. Only authentication and campaign reads are fixtures."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
origin = 'http://localhost'
def serve(route):
    url = urlparse(route.request.url)
    if url.hostname=='127.0.0.1':return route.continue_()
    path = root / url.path.lstrip('/')
    if url.hostname != 'localhost' or not path.is_file():
        route.abort()
        return
    mocks = {
        'gcc-auth.js': "GCCAuth.getUser=()=>({uid:'u'});",
        'gcc-invite.js': "GCCInvite.getPlayers=async()=>[{uid:'u',charId:'a'}];GCCInvite.isOwner=async()=>true;",
        'adnd-party.js': "ADNDParty.isCampaignGM=async()=>true;ADNDParty.seatOf=async()=>null;",
    }
    if path.name in mocks:
        route.fulfill(body=path.read_text()+'\n'+mocks[path.name], content_type='text/javascript')
    else:
        route.fulfill(path=path)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
    page = browser.new_page(viewport={'width':1400,'height':950})
    page.set_default_timeout(15000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console',lambda m:print('ERR',m.text[:295]) if m.type=='warning' else None)
    page.on('requestfailed', lambda r: errors.append('Failed script: '+str(r.failure)+' '+r.frame.url+' '+r.url)
            if r.resource_type=='script' and r.url.startswith(origin+'/') else None)
    page.route('**/*', serve)
    page.goto(origin+'/gcc-data.js')
    page.evaluate("""()=>{
      const sheets=['Alda','Bran','Cal','Dena','Reserve'].map((name,i)=>({
        _id:'abcdr'[i],_system:'add1e',ownerUid:'u',_born:{camp:'town'},
        characterName:name,characterClass:'Fighter',level:'1',race:'human',alignment:'Neutral',
        hpMax:9,hpCurrent:9,ac:5,str:15,int:10,wis:10,dex:12,con:10,cha:10,
        proficiencies:['Long Sword'],items:[],weapons:[{name:'Long Sword'}],wealthGP:10
      }));
      localStorage.setItem('gcc-add1e-chars',JSON.stringify(sheets));
      localStorage.setItem('gcc-campaigns',JSON.stringify([{id:'town',system:'add1e',name:'Hommlet',
        characters:sheets.map(c=>({_id:c._id,name:c.characterName,role:'pc',reserve:c._id==='r'})),sessions:[]}]));
    }""")
    overview=origin+'/campaign-detail.html?id=town'
    page.wait_for_load_state('networkidle')
    page.goto(overview)
    page.get_by_role('button',name='Assemble party').click()
    panel=page.locator('#personal-party')
    assert panel.get_by_role('checkbox').count()==4
    for box in panel.get_by_role('checkbox').all():
        box.check()
    panel.get_by_label('Party leader').select_option('b')
    panel.get_by_role('button',name='Save party').click()
    panel.get_by_role('button',name='Resume party').click()
    page.wait_for_function("typeof CUR!=='undefined' && CUR?._id==='b' && party().length===3 && FOES.some(f=>f.gid==='barn-rats' && fighting(f))")

    for f in ['app','firestore']:page.add_script_tag(path=str(Path(os.environ["RD2_SDK"])/(f+'.js')))
    page.evaluate("""async()=>{
      firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
      const db=firebase.firestore();db.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'u'}});
      ADNDParty.useDb(db,'u');await db.doc('campaigns/town').set({ownerUid:'u'});
      localStorage.setItem(GM_KEY,'1');leaveTown(PLACES.find(p=>p.kind==='exit'));
    }""")
    assert page.locator('#campaign-dungeons').count()==0
    site=page.evaluate("CampaignDungeons.create('The Hollow Barrow','birch-728','crypt',15,2)")
    assert page.evaluate("id=>{closeWin();return ADNDDungeon.enterSite(id)}",site)
    page.wait_for_function("SC==='dungeon' && !win.classList.contains('on')")
    # Local GM mode alone does not turn on a shared house rule.
    page.evaluate("gmWin('powers')")
    rule=page.locator('#gm-rescue input')
    rule.wait_for()
    assert not rule.is_checked()
    page.evaluate("closeWin()")
    page.evaluate("""()=>{
      const [a,c,d]=party();
      setAHp(a,-3);setAHp(c,-6);setAHp(d,0);
      for(const m of party())m.fallen=fallenLocation();
      window.beforeRescue=nowAbs();
      setHp(-1);saveRet();pcDown('trap');
    }""")
    page.wait_for_selector('#rescue-check')
    assert 'Automatic rescue is off' in page.inner_text('#rescue-review')
    assert page.evaluate("[SC,nowAbs()-beforeRescue,curHp(),...party().map(aHp)]")==['dungeon',0,-1,-3,-6,0]
    assert page.evaluate("!CUR.bound&&!CUR.recoverUntil&&party().every(m=>!m.bound)&&!!CUR.pendingRescue")
    assert page.evaluate("['a','b','c','d'].every(id=>GHEffects.list(id,{type:'health_bleed'}).length===1)")
    before=page.evaluate("beforeRescue")
    def reload_db(route):
        sdk=';\n'.join((Path(os.environ['RD2_SDK'])/(f+'.js')).read_text() for f in ['app','firestore'])
        init=""";firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
          const testDB=firebase.firestore();testDB.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'u'}});
          ADNDParty.useDb(testDB,'u');ADNDParty.seatOf=async()=>null;"""
        route.fulfill(body=(root/'adnd-party.js').read_text()+'\n'+sdk+'\n'+init,content_type='text/javascript')
    page.route('**/adnd-party.js*',reload_db)
    resume_url=page.url
    page.click("#rescue-lobby")
    page.wait_for_function("!CampaignDungeons.active")
    page.goto(resume_url)
    page.wait_for_selector('#rescue-check')
    assert page.evaluate("[SC,nowAbs(),curHp(),...party().map(aHp)]")==['dungeon',before,-1,-3,-6,0]
    page.evaluate("""async()=>{
      await CampaignDungeons.flush(true);
      await testDB.doc('campaigns/town/players/p').set({uid:'p'});
      window.beforeRescue=nowAbs();
    }""")
    page.click('#rescue-check')
    page.locator('#rescue-review input').check()
    page.wait_for_function("document.querySelector('#rescue-review small')?.textContent==='Saved · On'")
    assert page.evaluate("""async()=>{
      const player=firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'},'player').firestore();
      player.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'p'}});
      const ref=player.doc('campaigns/town/osricRules/rescue');
      if(!(await ref.get()).data().enabled)return false;
      try{await ref.set({enabled:false});return false;}catch(e){return e.code==='permission-denied';}
    }""")
    page.evaluate("""()=>{
      localStorage.removeItem(GM_KEY);
      const depart=CampaignDungeons.prepareDeparture;
      CampaignDungeons.prepareDeparture=async()=>{
        CampaignDungeons.prepareDeparture=depart;
        throw Error('Simulated dungeon save failure');
      };
    }""")
    page.click('#rescue-check')
    page.wait_for_selector('#rescue-retry')
    assert page.evaluate("[SC,nowAbs()-beforeRescue,curHp(),...party().map(aHp)]")==['dungeon',0,-1,-3,-6,0]
    page.click('#rescue-retry')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active && placeAt(tok.x,tok.y)?.kind==='inn' && !!recovering()")
    assert page.evaluate("""()=>party().every(m=>locOf(m.ch).scene==='hommlet'&&
      !m.carried&&!bleeding(m)&&(!m.fallen||fallenHere().includes(m)))""")
    assert page.evaluate("""()=>{
      const has=(id,k)=>GHEffects.list(id,{type:'health_'+k}).length===1;
      return has('b','recovery')&&party().filter(m=>aHp(m)<=0).every(m=>
        has(m.id,'out')&&has(m.id,'bound')&&!has(m.id,'bleed'));
    }""")
    assert page.evaluate("t=>['a','b','c','d'].every(id=>GHEffects.list(id,{type:'health_bleed',history:true}).some(e=>e.endedAt===t*10))",before)
    assert 2890 <= page.evaluate("nowAbs()-beforeRescue") <= 2940
    assert page.evaluate("party().map(aHp)")==[-1,-4,2]
    page.click('#combat-result button')
    assert all(name in page.inner_text('#win') for name in ['Alda','Cal','Dena'])
    page.click('#outcome-rest')
    assert page.locator('#rest-fit').count()
    page.evaluate("""()=>{
      setPurse(CUR,{gp:0,pp:0,sp:2,ep:0,cp:0});CUR.innNights=0;saveChar(CUR);
      window.startPT=nowAbs();
    }""")
    page.click('#rest-fit')
    assert page.evaluate("[nowAbs()-startPT,...party().map(aHp)]")==[2880,1,-2,4]
    assert page.evaluate("partyRecovering()&&party()[1].bound&&!party()[0].fallen")
    # Reproduce an old, contradictory record, then reopen the party in town.
    page.evaluate("""()=>{
      party()[1].fallen={sc:'dungeon',lv:'L1'};
      saveRet();
    }""")
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='hommlet'&&party().length===3&&placeAt(tok.x,tok.y)?.kind==='inn'")
    assert page.evaluate("fallenHere().includes(party()[1])&&aHp(party()[1])===-2")
    page.evaluate("CUR.wealthGP=12;saveChar(CUR);openWin('rest')")
    page.click('#rest-week')
    assert page.evaluate("!recovering()&&partyRecovering()&&!fitToFight(party()[1])")
    page.evaluate("leaveTown()")
    page.click('#rest-fit')
    assert page.evaluate("""()=>!partyRecovering()&&party().every(m=>fitToFight(m)&&!m.fallen&&!m.carried&&
      !m.bound&&absMin(getClock(m.ch))===nowAbs()&&locOf(m.ch).scene==='hommlet')""")
    page.evaluate("openWin('rest')")
    page.click('#rest-full')
    assert page.evaluate("party().every(m=>aHp(m)===aMax(m))&&curHp()===+CUR.hpMax")
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='hommlet'&&party().length===3")
    assert page.evaluate("party().every(m=>fitToFight(m)&&!m.fallen&&aHp(m)===aMax(m))")
    assert page.evaluate("['a','b','c','d'].every(id=>!GHEffects.list(id).some(e=>e.category==='health'))")
    page.evaluate("localStorage.setItem(GM_KEY,'1');gmWin('powers')")
    rule.wait_for()
    assert rule.is_checked()
    rule.uncheck()
    page.wait_for_function("document.querySelector('#gm-rescue small')?.textContent==='Saved · Off'")
    assert page.evaluate("async()=>!(await rescueEnabled())")
    page.wait_for_load_state("load")
    page.unroute_all(behavior="wait")
    assert not errors,errors
    print('PASS PT2.1 default off, GM toggle, player write rejected, four PCs, individual recovery, partial funds, old save repair, travel gate, full healing and reload')
    browser.close()
