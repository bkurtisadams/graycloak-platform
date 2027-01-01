"""PT9.8.3 Copper Vault settlement. Run with the PT9.1 emulator setup."""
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
        page.click('#reach-card .rc-go')
        assert ev("""()=>{
          const j=state.journey;
          for(let i=0;i<30&&j.status==='active';i++)tickJourney();
          return j.status;
        }""")=='arrived'
    assert ev("dateText(getClock(CUR))")== 'Fireseek 1, 570 CY'
    clocks('Hommlet',start)
    # EF1/2 inert probes expire on the road, in the dungeon, and during camp.
    # Read raw receipts so a lazy query cannot hide a missing clock hook.
    probes=ev("""()=>{
      const E=GHEffects;
      E.define('probe',{category:'test',name:'Clock probe'});
      return [...'abcd'].map((owner,i)=>E.create(owner,{
        type:'probe',sourceId:'test',duration:[501,1112,1803,null][i]
      }));
    }""")
    def check_effects(count):
        rows=ev("""[...'abcd'].map(id=>JSON.parse(GHSave.getItem(
            ADNDWhere.scoped('gh-effects',id))).records[0])""")
        for i,row in enumerate(rows):
            assert row['id']==probes[i]['id'] and row['startedAt']==start*10
            assert row['status']==('expired' if i<count else 'active'),row
            assert row['endedAt']==(probes[i]['expiresAt'] if i<count else None),row
    check_effects(0)
    ev("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.click('#go-map')
    on_map()
    clocks('Road East',start)
    assert ev('pcClockAbs()')==start
    assert ev("siteAtCell(-159,69)?.scene==='moathouse'&&!siteAtCell(-159,70)")
    travel(-159,70)
    assert ev("partySub().Q===-159&&partySub().R===70")
    print('PASS distinct Moathouse and Copper Vault subhexes')
    at=clocks('Copper Vault entrance')
    check_effects(1)
    assert at>start
    ev("openPartyCard()")
    assert not page.locator('[data-rc=enter][data-v=moathouse]').count()
    page.click('[data-rc=dungeons]')
    page.click('#md-sites button')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&ADNDWhere.get('b')?.site")
    clocks('Dungeon',at)
    ev('()=>{addMinutes(CUR,17);savePos()}')
    clocks('Exploration',at+17)
    check_effects(2)
    if not ev('!!surfaceHere()'):
        page.click('#leave-btn')
        wait("!!surfaceHere()&&!dungeonStep")
    # PT9.9.6 — collect both lots from one controlled pile in a single save.
    ev("""()=>{
      window.haul={id:'pt996',name:'Copper Vault',kind:'hoard',ward:{opened:true},
        level:LV,x:tok.x,y:tok.y,items:[],coins:{...ADNDPurse.empty(),cp:3100}};
      LOOT.push(haul);saveLoot();openLoot(haul);
    }""")
    page.click('#loot-split')
    assert page.locator('[data-haul]').count()==4
    assert ev("[...win.querySelectorAll('[data-haul]')].every(i=>i.value==='775')")
    assert 'Nothing' in page.inner_text('#haul-left')
    print('Suggested',page.inner_text('#haul-pace'))
    for i,n in enumerate([600,950,950,600]):
        page.fill('[data-haul="'+str(i)+'"]',str(n))
    assert ev('!pendingValue()&&haul.coins.cp===3100')
    page.click('#haul-save')
    assert ev("isEmptyLoot(haul)&&!win.classList.contains('on')")
    print('PASS preview and pickup for four PCs')
    state="[CUR,...party().map(m=>m.ch)].map(c=>[purse(c).cp,purse(c).gp,carriedCoins(c),xpTotal(c)])"
    print('Vault',ev(state))
    assert ev('pendingValue()===31')
    assert ev("ADNDTreasure.gpValue({coins:{cp:950}})===9.5")
    assert ev("PartyLoot.value([party()[0].ch])===9.5")
    exit_time=clocks('At stairs')
    page.click('#leave-btn')
    on_map()
    clocks('Back on map',exit_time)
    assert ev("[...'abcd'].every(id=>ADNDWhere.get(id).sub==='-159,70')")
    ev("campHere()")
    page.select_option('[name=until]','480')
    page.click('#gh-field[data-camp] button:last-child')
    clocks('Overnight camp',exit_time+480)
    check_effects(3)
    travel(-160,70)
    home=clocks('Village')
    assert home>exit_time+480
    ev('openPartyCard()')
    page.click('[data-rc=enter][data-v=hommlet]')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&CUR&&SC==='hommlet'&&party().length===3")
    clocks('Home',home)
    wait('pendingValue()===0')
    assert ev(state)==[[775,10,855,n] for n in [8,8,8,7]]
    assert ev("[CUR,...party().map(m=>m.ch)].every(c=>gpText(c)==='17.75')")
    assert page.inner_text('#w-gp')=='17.75'
    turns="[CUR,...party().map(m=>m.ch)].map(c=>c.treasureXpTurn||0)"
    assert ev(turns)==[1,2,3,0]
    assert ev("FEED.log.some(t=>t.includes('Base treasure XP · 31'))")
    print('Settlement',ev(state))
    assert ev("dateText(getClock(CUR))")=='Fireseek 2, 570 CY'
    page.reload(wait_until='commit')
    wait("typeof CUR!=='undefined'&&CUR&&SC==='hommlet'&&party().length===3")
    clocks('Reload',home)
    check_effects(3)
    assert ev(state)==[[775,10,855,n] for n in [8,8,8,7]]
    assert page.inner_text('#w-gp')=='17.75'
    print('PASS EF1/2 exact timed and indefinite records across map, dungeon, camp and reload')
    print('Reload',ev(state))
    print('PASS 775 cp per PC, 77.5 lb each plus starting gear, no double award')
    ev("""()=>{
      SceneEconomy.run(()=>{
        const c=party()[1].ch,lot={cp:5,sp:6,ep:4,gp:4,pp:4};
        setPurse(c,ADNDPurse.addMixed(purse(c),lot));bankPending(lot,[],null,c);
        saveRet();saveChar(CUR);return true;
      });
      bankTreasure();
    }""")
    dialog=page.locator('#loot-remainder')
    assert dialog.locator('select').count()==3
    page.reload(wait_until='commit')
    dialog.wait_for()
    assert ev("pendingValue()===26.65")
    for i,target in enumerate(['1','2','3']):
        dialog.locator('select').nth(i).select_option(target)
    # Simulate a failed save. No XP, lost coins or partial writes.
    assert ev(turns)==[1,2,3,0]
    before=ev(state)
    ev("""()=>{
      const put=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===CHARS_KEY)throw Error('Quota test');return put.call(this,k,v)};
      try{document.querySelector('#loot-remainder button').click()}finally{Storage.prototype.setItem=put}
    }""")
    assert ev(state)==before and ev('pendingValue()===26.65') and ev(turns)==[1,2,3,0]
    dialog.locator('button').click()
    dialog.wait_for(state='detached')
    check="[CUR,...party().map(m=>m.ch)].map(c=>[...ADNDPurse.COIN_TYPES.map(k=>purse(c)[k]),xpTotal(c)])"
    expected=[[776,1,1,11,1,15],[776,2,1,11,1,14],[776,2,1,11,1,14],[777,1,1,11,1,14]]
    print('Mixed settlement',ev(check))
    assert ev(check)==expected
    ev('bankTreasure()')
    assert ev(check)==expected and ev('pendingValue()===0') and ev(turns)==[5,2,3,4]
    print('PASS mixed denominations, pending reload, failed save, player choices and repeat settlement')
    assert not errors,errors
    browser.close()
