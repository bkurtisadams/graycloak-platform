"""EF4, EF3 and PT9.9.2 illumination and wilderness light consumption. Run with the PT9.1 emulator setup."""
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
        proficiencies:['Long Sword'],items:[{name:'Torch',qty:2,weight:0}],weapons:[{name:'Long Sword'}],wealthGP:10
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
    ev("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.click('#go-map')
    on_map()
    clocks('Road East',start)
    assert ev("""()=>{
      const leader=GCC_ACTIVE_PC,old=leader.fx,t=pcClockAbs();
      try{
        leader.fx=[{k:'paralysis',monster:true,until:t+3}];
        if(!unfitTraveller()||startSubJourney(-159,70,{})!==false||pcClockAbs()!==t)return false;
        leader.fx[0].off=true;
        if(unfitTraveller())return false;
        const list=GCC.load(GCC.KEYS.add1eChars),patient=list.find(c=>c._id==='d');
        const backup=JSON.stringify(list);
        try{
          patient.fx=[{k:'petrified',monster:true,until:Number.MAX_SAFE_INTEGER}];
          GCC.save(GCC.KEYS.add1eChars,list);
          if(!unfitTraveller())return false;
          const runtime=GCCSheetRuntime(null,null,{}),copy=structuredClone(leader);
          runtime.measure(copy,true);
          const before=copy._load;
          patient.weight=60;patient.personalHommlet={carried:true,carrierId:'b'};
          GCC.save(GCC.KEYS.add1eChars,list);
          runtime.measure(copy,true);
          return !unfitTraveller()&&copy._load>=before+600&&!GHTravel.card().followers.some(c=>c.name===patient.characterName);
        }finally{GCC.save(GCC.KEYS.add1eChars,JSON.parse(backup))}
      }finally{leader.fx=old}
    }""")
    print('PASS EF12 map departure, suppression, carried member weight and walking roster')
    assert ev('pcClockAbs()')==start
    assert ev("siteAtCell(-159,69)?.scene==='moathouse'&&!siteAtCell(-159,70)")
    travel(-159,70)
    assert ev("partySub().Q===-159&&partySub().R===70")
    print('PASS distinct Moathouse and Copper Vault subhexes')
    at=clocks('Copper Vault entrance')
    assert at>start
    ev("openPartyCard()")
    assert not page.locator('[data-rc=enter][data-v=moathouse]').count()
    page.click('[data-rc=dungeons]')
    page.click('#md-sites button')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&ADNDWhere.get('b')?.site")
    clocks('Dungeon',at)
    # EF4. Exercise the normal resolution path with controlled durations,
    # keeping the party and existing equipment/settlement assertions intact.
    ward=ev("""()=>{
      castOutside(ME0,{name:'Resist Fire',L:5,dur:60},party()[0]);
      castOutside(party()[0],{name:'Invisibility',L:5},party()[1]);
      return GHEffects.list('a',{type:'spell_resist_fire'})[0];
    }""")
    assert ward['sourceId']=='b' and ward['targetId']=='a' and ward['expiresAt']==10*(at+60)
    hidden=ev("GHEffects.list('c',{type:'spell_invisibility'})[0]")
    assert hidden['sourceId']=='a' and hidden['expiresAt'] is None
    # EF3. Start at 6:45 PM, extinguish, then reuse the partial torch.
    page.keyboard.press('5')
    first=ev("GHEffects.list('b',{type:'torch_light'})[0]")
    assert first['startedAt']==at*10 and first['expiresAt']==(at+60)*10
    ev("""()=>{addFx(ME0,'light',38,firstName(),{lvl:1});addMinutes(CUR,17);savePos()}""")
    assert ev("spellLights().length===1&&lightR()===8&&litRow(CUR).st.burn===43")
    page.keyboard.press('5')
    assert ev("!torchLit&&!GHEffects.list('b',{type:'torch_light'}).length&&spellLights().length===1")
    page.keyboard.press('5')
    # Fixed scene lights now have IDs of their own. Check both sets on reload.
    lights=ev("GHEffects.list('b').filter(e=>['torch_light','spell_light'].includes(e.type))")
    assert sorted(e['type'] for e in lights)==['spell_light','torch_light']
    ids=[e['id'] for e in lights]
    all_ids=ev("GHEffects.list('b').map(e=>e.id)")
    assert ev("GHEffects.list('b',{type:'scene_light'}).length>0")
    assert len(ids)==2 and first['id'] not in ids
    page.reload(wait_until='commit')
    wait("typeof CUR!=='undefined'&&SC==='dungeon'&&!!S&&!!CampaignDungeons.active&&party().length===3")
    assert ev("GHEffects.list('b').map(e=>e.id)")==all_ids
    assert ev("litRow(CUR).st.burn===43&&spellLights().length===1")
    ev("()=>{fxToggle(ME0,'light');if(spellLights().length)throw Error('suppression');fxToggle(ME0,'light')}")
    assert ev("fxOn(party()[0],'rfire').spellFx.id")==ward['id']
    assert ev("fxOn(party()[1],'invis').spellFx.id")==hidden['id']
    print('PASS EF3 torch reuse, spell suppression and dungeon reload')
    clocks('Exploration',at+17)
    if not ev('!!surfaceHere()'):
        page.click('#leave-btn')
        wait("!!surfaceHere()&&!dungeonStep")
    # Advance to 7:29 PM even if the generated stairs required a walk.
    ev("""end=>{
      addMinutes(CUR,end-nowAbs());
      if(spellLights().length||GHEffects.list('b',{type:'spell_light'}).length)throw Error('spell expiry');
      const [a,c,d]=party().map(m=>m.ch);
      a.items.push({_id:'lan',name:'Hooded lantern',weight:0,st:{lit:true,fuel:30}},
                   {_id:'oil',name:'Oil (lamp)',weight:0,qty:3});
      c.items.push({_id:'lamp',name:'Lantern',weight:0,st:{lit:true,fuel:12}});
      d.items.push({_id:'unlit',name:'Lantern',weight:0,st:{lit:false,fuel:99}});
      saveRet();saveChar(CUR);savePos();
    }""",at+44)
    assert ev("litRow(CUR).st.burn===16")
    print('PASS sixteen minutes left at stairs')
    # Replay the two recovered lots just before leaving the vault.
    ev("""()=>SceneEconomy.run(()=>{
      [CUR,...party().map(m=>m.ch)].forEach((c,i)=>{
        const cp=[600,950,950,600][i];
        setPurse(c,{...purse(c),cp});bankPending({cp},[],null,c);
      });
      saveRet();saveChar(CUR);return true;
    })""")
    state="[CUR,...party().map(m=>m.ch)].map(c=>[purse(c).cp,purse(c).gp,carriedCoins(c),xpTotal(c)])"
    print('Vault',ev(state))
    assert ev('pendingValue()===31')
    exit_time=clocks('At stairs')
    page.click('#leave-btn')
    on_map()
    clocks('Back on map',exit_time)
    assert ev("[...'abcd'].every(id=>ADNDWhere.get(id).sub==='-159,70')")
    lights="""()=>GCC.load(GCC.KEYS.add1eChars).map(c=>[c.characterName,
       c.items.filter(r=>r.name==='Torch').reduce((n,r)=>n+(r.qty||1),0),
       c.items.find(r=>r.st?.lit)?.st?.burn??null,
       c.items.find(r=>/lantern/i.test(r.name))?.st?.fuel??null,
       c.items.find(r=>r.name==='Oil (lamp)')?.qty??0])"""
    before=ev(lights)
    print('At exit',before)
    assert before[1][2]==16
    ev("openDestAt(0,0,false,{Q:-160,R:70})")
    assert ev(lights)==before
    page.click('#reach-card .rc-go')
    ev("""()=>{const j=state.journey;
      for(let i=0;i<30&&j.status==='active';i++)tickJourney();
      if(j.status!=='arrived')throw Error(j.status);
    }""")
    home=clocks('Village',exit_time+210)
    messages=ev("""JSON.parse(localStorage.getItem('gcc-feed-b')).log.filter(x=>/burned out|ran out of oil|refilled a lantern/.test(x)).map(GCCChat.journal)""")
    print(messages)
    assert len(messages)==3 and '7:41 PM' in messages[0] and '7:45 PM' in messages[1] and '7:59 PM' in messages[2]
    assert ev("GHEffects.list('b',{history:true,type:'torch_light'}).at(-1).endedAt")==(at+60)*10
    assert ev("GHEffects.list('a',{history:true,type:'spell_resist_fire'})[0].endedAt")==ward['expiresAt']
    assert ev("GHEffects.list('c',{type:'spell_invisibility'})[0].id")==hidden['id']
    after=ev(lights)
    print('After travel',after)
    assert after==[['Alda',2,None,60,2],['Bran',1,None,None,0],['Cal',2,None,0,0],['Dena',2,None,99,0],['Reserve',2,None,None,0]]
    assert ev("!GCC_ACTIVE_PC.items.some(x=>x.st?.lit)")
    ev("pushPcClock(state.journey)")
    assert ev(lights)==after
    print('PASS journey, refilling, dry lantern, unlit and reserve gear, repeat arrival')
    ev("campHere()")
    page.select_option('[name=until]','480')
    page.click('#gh-field[data-camp] button:last-child')
    home=clocks('Overnight camp',home+480)
    assert ev(lights)[0]==['Alda',2,None,60,0]
    records=ev("GHEffects.list('a',{type:'lantern_light',history:true})")
    assert [r['startedAt'] for r in records]==[(exit_time+n)*10 for n in [0,30,270,510]]
    assert [r['status'] for r in records]==['expired']*3+['active']
    print('PASS 8h camp consumes remaining two pints')
    ev('openPartyCard()')
    page.click('[data-rc=enter][data-v=hommlet]')
    page.wait_for_url('**/adnd-game.html*')
    wait("typeof CUR!=='undefined'&&CUR&&SC==='hommlet'&&party().length===3")
    clocks('Home',home)
    wait('pendingValue()===0')
    assert ev("!torchLit&&!litRow(CUR)&&party()[0].ch.items.find(r=>r._id==='lan').st.fuel===60")
    assert ev("GHEffects.list('a',{type:'lantern_light'})[0].id")==records[-1]['id']
    assert ev("spellLights().some(L=>L.r===6)")  # Alda's hooded lantern
    settled=ev(state)
    print('Settlement',settled)
    assert all(r[:2]==[775,10] for r in settled) and [r[3] for r in settled]==[8,8,8,7]
    page.reload(wait_until='commit')
    wait("typeof CUR!=='undefined'&&CUR&&SC==='hommlet'&&party().length===3&&!!S")
    assert ev(state)==settled and ev(lights)[0]==['Alda',2,None,60,0]
    assert ev("!fxOn(party()[0],'rfire')&&!!fxOn(party()[1],'invis')")
    assert ev("fxOn(party()[1],'invis').spellFx.id")==hidden['id']
    print('PASS EF4 caster, target, spell expiry, conditional duration, party saves, travel, camp and reload')
    assert not errors,errors
    print('PASS Hommlet and reload, no relighting or duplicate settlement')
    browser.close()
