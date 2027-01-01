"""PT9.8.2 exhaustion at midnight. Run with the PT9.1 emulator setup."""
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
    page.set_default_timeout(90000)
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
      localStorage.setItem(GM_KEY,'0');localStorage.setItem("gcc-local-pilot","0");
    }""")
    ev=page.evaluate
    wait=lambda expr:page.wait_for_function(expr,timeout=90000)
    def reload_db(route):
        sdk=';\n'.join((Path(os.environ['RD2_SDK'])/(f+'.js')).read_text() for f in ['app','firestore'])
        init=""";firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
          const testDB=firebase.firestore();testDB.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'u'}});
          ADNDParty.useDb(testDB,'u');"""
        route.fulfill(body=(root/'adnd-party.js').read_text()+'\n'+sdk+'\n'+init,content_type='text/javascript')
    page.route('**/adnd-party.js*',reload_db)
    site=ev("CampaignDungeons.create('The Copper Vault','PT8-95','crypt',15,2,{Q:-159,R:70,shared:true})")
    start=(570*364+7)*1440+1020
    def clocks(label,expected=None):
        values=ev("[...'abcd'].map(id=>GHTime.absolute(GHTime.read(id)))")
        print(label,values)
        assert len(set(values))==1 and values[0] is not None
        if expected is not None:assert values[0]==expected
        assert ev("!GHTime.read('r')")
        return values[0]
    def on_map():
        page.wait_for_url('**/greyhawk-map.html*')
        wait("window.GHMapHost&&window.GCC_ACTIVE_PC&&window.GHMarch&&window.MapDungeons")
        ev("""async()=>{
          GHMapHost.setScale('local',true);await MapDungeons.sync();
          scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false});
          const weather=GHLandWeather.getForDay;
          GHLandWeather.getForDay=(...args)=>({...weather(...args),active:null,intervals:[]});
        }""")
    def travel(Q,R):
        ev('([Q,R])=>openDestAt(0,0,false,{Q,R})',[Q,R])
        page.select_option('[data-pace]','2')
        page.click('#reach-card .rc-go')
        assert ev("""()=>{
          const j=state.journey;
          for(let i=0;i<30&&j.status==='active';i++)tickJourney();
          return j.status;
        }""")=='arrived'
    assert ev("dateText(getClock(CUR))")== 'Fireseek 1, 570 CY'
    clocks('Hommlet',start)
    ev("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.click('#go-map')
    on_map()
    clocks('Road East',start)
    assert ev('pcClockAbs()')==start
    def books():
        return ev("[...'abcd'].map(id=>JSON.parse(GHSave.getItem(ADNDWhere.scoped('gh-field-book',id))||'{}').march)")
    def pending():
        rows=books()
        assert all(r['today']['peak']==2 and not r.get('exhausted') for r in rows),rows
        assert len({r['today']['roll'] for r in rows})==1
        return rows[0]['today']
    effect_ids={}
    def settled(row):
        effects=ev("[...'abcd'].map(id=>GHEffects.list(id,{type:'rest_exhaustion'}))")
        assert all(len(records)==1 and records[0]['startedAt']==(row['day']+1)*14400 for records in effects)
        ids=[records[0]['id'] for records in effects]
        assert len(set(ids))==4 and effect_ids.setdefault(row['day'],ids)==ids
        for b in books():
            assert 'today' not in b and b.get('exhausted'),b
            assert b['last']['roll']==row['roll'] and b['last']['resolvedAt']==(row['day']+1)*1440
        assert ev("!GHSave.getItem(ADNDWhere.scoped('gh-field-book','r'))")
    travel(-159,70)
    first=pending()
    at=clocks('Entrance')
    ev("openPartyCard()")
    page.click('[data-rc=dungeons]')
    page.click('#md-sites button')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&ADNDWhere.get('b')?.site")
    clocks('Dungeon',at)
    assert pending()==first
    # PT9.9.5. A batch of wandering checks must keep each event's own minute.
    ev("""()=>{
      const random=Math.random;
      try {
        Math.random=()=>0.8;
        addMinutes(CUR,60);
        DungeonRest.check(60,[],'Walk');
      } finally { Math.random=random }
    }""")
    page.click('[data-page=chat]')
    checks=page.locator('.feed-list article').filter(has_text='Wandering check · Walk')
    checks.last.wait_for()
    times=checks.locator('time').all_inner_texts()
    print('Wandering checks',times)
    assert times[-2:]==['Fireseek 1, 570 CY · 6:00 PM','Fireseek 1, 570 CY · 6:30 PM'],times
    ev('()=>{addMinutes(CUR,1439-getClock(CUR).min);savePos()}')
    assert pending()==first
    assert 'risk at midnight' in ev('GHMarch.status()')
    ev('()=>{addMinutes(CUR,1);savePos()}')
    settled(first)
    clocks('Midnight', (first['day']+1)*1440)
    assert ev("GHMarch.close(nowAbs()).length===0")
    assert ev("document.body.innerText.includes('Midnight · Forced march')||JSON.stringify(FEED.log).includes('Midnight · Forced march')")
    assert ev("FEED.log.map(GCCChat.journal).some(t=>t.includes('Midnight · Forced march')&&t.includes('Fireseek 2, 570 CY · 12:00 AM'))")
    print('PASS inside dungeon before any map handoff')
    if not ev('!!surfaceHere()'):
        page.click('#leave-btn')
        wait("!!surfaceHere()&&!dungeonStep")
    page.click('#leave-btn')
    on_map()
    settled(first)
    # Walking to the exit can take additional minutes after midnight.
    camp_start=clocks('Camp start')
    ev("campHere()")
    assert page.input_value('[name=until]')=='1440'
    page.click('#gh-field[data-camp] button:last-child')
    assert not ev('GHMarch.exhausted()')
    clocks('End of camp',camp_start+1440)
    assert ev("[...'abcd'].every(id=>!GHEffects.list(id,{type:'rest_exhaustion'}).length&&GHEffects.list(id,{type:'rest_recovery',history:true}).some(e=>e.duration===14400))")
    camp_stamp=ev('at=>ADNDParty.dateText(at)+" · "+GHTime.format(at)',camp_start+1440)
    travel(-160,70)
    second=pending()
    assert second['day']>first['day']
    ev('openPartyCard()')
    page.click('[data-rc=enter][data-v=hommlet]')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&CUR&&SC==='hommlet'&&party().length===3")
    assert pending()==second
    ev('()=>{addMinutes(CUR,1347-getClock(CUR).min);savePos()}')
    assert ev('SceneEconomy.run(()=>{addMinutes(CUR,100);return false})') is False
    assert pending()==second and ev('getClock(CUR).min')==1347
    print('PASS cancelled transaction crossing midnight left the pending check intact')
    page.keyboard.press('6')
    def check_rows(expected):
        rows=page.locator('[data-march-status] ~ .row').all_inner_texts()
        assert len(rows)==4,rows
        for row,condition in zip(rows,expected):
            assert condition in row and not ('Fit' in row and 'Exhausted' in row),row
        print('PASS recovery rows',rows)
    assert 'risk at midnight' in page.inner_text('[data-march-status]')
    check_rows(['Fit']*4)
    page.click('#rest-night')
    settled(second)
    morning=clocks('Morning in Hommlet',(second['day']+1)*1440+420)
    page.keyboard.press('6')
    assert 'Exhausted' in page.inner_text('[data-march-status]')
    check_rows(['Exhausted']*4)
    print('PASS Sleep until morning resolves the group check in Hommlet')
    page.reload(wait_until='commit')
    wait("typeof CUR!=='undefined'&&CUR&&SC==='hommlet'&&party().length===3&&!!S&&FEED.log.length>0")
    clocks('Reload',morning)
    ev("openWin('journal-log')")
    journal=page.locator('.win-b').inner_text()
    assert 'Fireseek 1, 570 CY · 6:30 PM' in journal and camp_stamp+'\nCamp · ' in journal,journal[:650]
    assert 'Fireseek 4, 570 CY · 12:00 AM' in journal
    ev('closeWin()')
    print('PASS campsite, wandering and midnight times after reload')
    settled(second)
    assert ev("GHMarch.close(nowAbs()).length===0")
    page.keyboard.press('6')
    check_rows(['Exhausted']*4)
    page.click('#rest-day')
    assert all(not r.get('exhausted') for r in books())
    page.keyboard.press('6')
    assert 'Recovered' in page.inner_text('[data-march-status]')
    check_rows(['Fit']*4)
    # Simulate a companion joining with a different march history.
    ev("""()=>{
      closeWin();
      const k=ADNDWhere.scoped('gh-field-book','c'), b=JSON.parse(GHSave.getItem(k));
      b.march.exhausted=true;
      GHSave.setItem(k,JSON.stringify(b));
      personalMembers.find(m=>m.id==='c').recoverUntil=nowAbs()+1440;
    }""")
    page.keyboard.press('6')
    assert 'Exhausted (1 of 4)' in page.inner_text('[data-march-status]')
    check_rows(['Fit','Fit','Recovering · 1 d · Exhausted','Fit'])
    print('PASS reload, no duplicate resolution and full-day recovery')
    page.wait_for_load_state('domcontentloaded')
    page.unroute_all(behavior='ignoreErrors')
    assert not errors,errors
    browser.close()
