"""PT9.9.1 reload and single-writer regression. Run with the PT9.1 emulator setup."""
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
    page = browser.new_context().new_page()
    page.set_viewport_size({'width':1400,'height':950})
    page.set_default_timeout(45000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack) or print(e.stack[:300]))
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
      const db=firebase.firestore();db.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'gm'}});
      ADNDParty.useDb(db,'gm');await db.doc('campaigns/town').set({ownerUid:'gm'});
      await db.doc('campaigns/town/players/u').set({charId:'a'});
      localStorage.setItem(GM_KEY,'0');
    }""")
    ev=page.evaluate
    wait=lambda expr:page.wait_for_function(expr,timeout=65000)
    def reload_db(route):
        sdk=';\n'.join((Path(os.environ['RD2_SDK'])/(f+'.js')).read_text() for f in ['app','firestore'])
        init=""";firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
          const testDB=firebase.firestore();testDB.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'u'}});
          ADNDParty.useDb(testDB,'u');"""
        route.fulfill(body=(root/'adnd-party.js').read_text()+'\n'+sdk+'\n'+init,content_type='text/javascript')
    page.route('**/adnd-party.js*',reload_db)
    site=ev("CampaignDungeons.create('The Copper Vault','PT8-95','crypt',15,2,{Q:-159,R:70,shared:true})")
    private=ev("CampaignDungeons.create('Private Vault','PT8-95','crypt',15,2,{Q:-159,R:70,shared:false})")
    url=ev("""()=>{
      refreshTravelParty();ADNDWhere.setWorld('b',54,49,'N4-96',undefined,'-159,70');
      return ADNDWhere.link('greyhawk-map.html','b');
    }""")
    print('Map',url,site)
    page.goto(origin+url)
    ev("async()=>{GHMapHost.setScale('local',true);await MapDungeons.sync()}")
    print(ev("[activePcId(),partySub(),ADNDWhere.get('b')]"))
    page.wait_for_selector('[data-dungeon-cell="-159,70"]',state='attached')
    ev("openPartyCard()")
    page.click('[data-rc=dungeons]')
    assert page.locator('#md-sites button').count()==1
    page.click('#md-sites button')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&ADNDWhere.get('b')?.site")
    print('In',ev("ADNDWhere.get('b')"))
    # A new tab inherits the opener's sessionStorage but must not take over.
    other=page.context.new_page()
    other.route('**/*',serve)
    other.goto(origin+'/gcc-data.js')
    other.evaluate("items=>Object.assign(sessionStorage,items)",ev("({...sessionStorage})"))
    for f in ['app','firestore']:
        other.add_script_tag(path=str(Path(os.environ["RD2_SDK"])/(f+'.js')))
    other.add_script_tag(path=str(root/'adnd-campaign-dungeons.js'))
    attempts=other.evaluate("""async site=>{
      const camp='town';
      window.ADNDWhere={camp:()=>camp,get:()=>({site,scene:'dungeon',level:'L1'})};
      window.CUR={_id:'b'};
      const results=[];
      for(const uid of ['u','gm']){
        const db=firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:uid},uid).firestore();
        db.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:uid}});
        window.ADNDParty={me:()=>uid,ready:async()=>true};
        const current=firebase.firestore;
        // Use the authenticated emulator for each attempt.
        const shim=()=>db;
        shim.FieldValue=current.FieldValue;
        const sdk=window.firebase;
        window.firebase={firestore:shim};
        try{await CampaignDungeons.open(site,CUR,true);results.push(false)}
        catch(e){results.push(e.message)}
        finally{window.firebase=sdk}
      }
      return results;
    }""",site)
    print(attempts)
    assert len(attempts)==2 and all(t and "Another expedition" in t for t in attempts)
    other.close()
    print('PASS concurrent tab and separate account blocked')
    # Simulate a browser that drops all asynchronous unload writes. Leave
    # a real floor edit inside the 180 ms debounce window before refreshing.
    before=ev("""async()=>{
      const s=CampaignDungeons.active;
      await CampaignDungeons.flush();

      s.db.runTransaction=()=>new Promise(()=>{});
      const chest=LOOT.find(c=>c.coins.cp===1900);
      chest.coins.cp-=100;
      setPurse(CUR,{...purse(CUR),cp:100});bankPending({cp:100},[],null,CUR);
      saveLoot();saveChar(CUR);savePos();
      return [s.token,s.rev,LV,tok.x,tok.y,getClock(CUR).min,s.dirty.size];
    }""")
    assert before[-1]>0,before
    import time
    started=time.monotonic()
    page.reload(wait_until='commit')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&!!CampaignDungeons.active&&party().length===3")
    after=ev("""()=>{
      const s=CampaignDungeons.active;
      return [s.token,s.rev,LV,tok.x,tok.y,getClock(CUR).min,purse(CUR).cp,pendingValue(),LOOT.some(c=>c.coins.cp===1800)];
    }""")
    assert after[0]==before[0] and after[1]>before[1] and after[2:6]==before[2:6] and after[6:]==[100,1,True],after[1:]
    print('PASS refresh with dropped unload writes, four PCs, position, clock and pending loot',round(time.monotonic()-started,1),'seconds')
    # Ordinary refresh, with the existing release hook enabled.
    page.reload(wait_until='commit')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&!!CampaignDungeons.active&&party().length===3")
    assert ev("purse(CUR).cp===100&&pendingValue()===1&&LOOT.some(c=>c.coins.cp===1800)")
    print('PASS ordinary refresh, no second payout')
    assert ev("s=>[...'abcd'].every(k=>ADNDWhere.get(k).entrance.site===s)",site)
    ev("""async s=>{
      await CampaignDungeons.flush();
      const gm=firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'gm'},'gm').firestore();
      gm.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'gm'}});
      const root=gm.doc('campaigns/town'),cell=DungeonEntrances.cell({Q:0,R:0}),batch=gm.batch();
      batch.update(root.collection('dungeonEntrances').doc(s),{cell,revision:2,
        updatedBy:'gm',updatedAt:firebase.firestore.FieldValue.serverTimestamp()});
      batch.update(root.collection('dungeonMarkers').doc(s),{cell});
      await batch.commit();
      await CampaignDungeons.close();
    }""",site)
    page.reload(wait_until="commit")
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&!!CampaignDungeons.active")
    assert ev("party().length===3")
    print('Resumed')
    if not ev('!!surfaceHere()'):
        page.click('#leave-btn')
        wait("!!surfaceHere()&&!dungeonStep")
    page.click('#leave-btn')
    page.wait_for_url('**/greyhawk-map.html*')
    wait("typeof partySub==='function'&&partySub()?.Q===-159")
    assert ev("[...'abcd'].every(k=>{const p=ADNDWhere.get(k);return p.kind==='world'&&p.sub==='-159,70'&&p.col===54&&p.row===49})")
    assert ev("partySub().R===70")
    for target in (site,private):
      assert ev("""async s=>{
      const origin=ADNDWhere.get('b');
      try{await CampaignDungeons.open(s,{_id:'b'},false,origin);return false}
      catch(e){
        const doc=await firebase.firestore().doc('campaigns/town/randomDungeons/'+s).get();
        return /no longer/.test(e.message)&&!doc.data().holder&&ADNDWhere.saved('b',origin);
      }
    }""",target)
    print('PASS private and stale request rejected, location unchanged, lease released')
    assert not errors,errors
    print('PASS four PCs, moved marker, resume, surface exit and exact subhex')
