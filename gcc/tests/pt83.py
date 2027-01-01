"""Four PCs in Chromium with Firestore emulator, controlled rolls and position."""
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
        characterName:name,characterClass:i===2?'Thief':'Fighter',level:'1',race:'human',alignment:'Neutral',
        hpMax:9,hpCurrent:9,savePPD:i===2?13:15,ac:5,str:15,int:10,wis:10,dex:i===2?17:12,con:10,cha:10,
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
      localStorage.setItem(GM_KEY,'1');
    }""")
    ev=page.evaluate
    wait=lambda expr:page.wait_for_function(expr,timeout=30000)
    site=ev("CampaignDungeons.create('The Copper Vault','PT8-95','crypt',15,2)")
    assert ev('id=>ADNDDungeon.enterSite(id)',site)
    wait("SC==='dungeon'&&!win.classList.contains('on')")
    click=page.click
    ev("""()=>{
      window.testChest=LOOT.find(c=>/Gas released/.test(c.guard));
      tok.x=testChest.x;tok.y=testChest.y;placeParty();savePos();
      DungeonRest.explore=(n,tag)=>{if(n!==1||tag!=='Search')throw Error('time');return false};
      window.tryRoll=(button,n)=>{
        const rng=Math.random;
        try{Math.random=()=>(n-.5)/100;$(button).click()}finally{Math.random=rng}
      };
      window.fixture=(guard,key)=>{
        // No campaign default. Supply explicit GM fixture effects for ambiguous D-10 entries.
        const ward=/^(Contact poison|Poisoned needles)/i.test(guard)?{effect:{mode:'poison',text:'weakness for one turn'}}:
          /^(Gas released|Symbol|Poisonous)/i.test(guard)?{effect:{mode:'manual',text:'Stunned for one round'}}:{};
        closeWin();
        window.c83={ward,id:key,kind:'hoard',name:'Coffer',x:tok.x,y:tok.y,level:LV,items:[],
          coins:{gp:2,cp:0,ep:0,pp:0,sp:0},guard};
        LOOT.push(c83);openLoot(c83);
      };
    }""")
    assert ev('testChest.hidden&&!testChest.found')
    note=ev("ADNDDungeon.search(CUR,(x,y)=>x===testChest.x&&y===testChest.y)")
    assert 'gas' not in note.lower() and 'guard' not in note.lower(),note
    ev("openLoot(testChest)")
    assert ev("!$('ward-find')&&!$('ward-open')")
    click('#ward-gm')
    page.fill('#ward-effect','Caustic gas burns exposed skin')
    click('#ward-define')
    wait("!!testChest.ward?.effect")
    ev("openLoot(testChest)")
    print('Check panel',page.inner_text('#win')[:250],ev("searchers().map(m=>m?.name)"))
    assert not page.locator('#loot-take').count()
    assert '25%' in page.inner_text('#win')
    start=ev('nowAbs()')
    ev("tryRoll('ward-find',25)")
    assert ev("!!$('ward-remove')&&!testChest.ward.pending&&nowAbs()")==start+1
    ev("tryRoll('ward-remove',26)")
    assert ev("testChest.ward.pending.name==='Cal'&&nowAbs()")==start+2
    assert not page.locator('#loot-take').count()
    assert 'Gas escapes' in page.inner_text('#win') and 'Caustic gas' in page.inner_text('#win')
    print('PASS gas container, secret guard, separate checks and activation')
    click('#win [data-close]')
    ev("localStorage.removeItem(GM_KEY);openLoot(testChest)")
    assert not page.locator('#ward-gm').count() and not page.locator('#ward-open').count()
    ev("closeWin();localStorage.setItem(GM_KEY,'1');openLoot(testChest)")
    click('#ward-gm')
    page.wait_for_selector('#ward-note')
    page.fill('#ward-harm','2')
    page.fill('#ward-note','Gas causes 2 HP damage to Cal')
    page.select_option('#ward-result','clear')
    ev("window.realGM=ADNDParty.isCampaignGM;ADNDParty.isCampaignGM=async()=>false")
    click('#ward-save')
    wait("!$('ward-save').disabled")
    assert ev('!!testChest.ward.pending&&aHp(party()[1])===9')
    ev("ADNDParty.isCampaignGM=realGM")
    click('#ward-save')
    wait("!!testChest.ward.cleared")
    ev("CampaignDungeons.flush()")
    ev("openLoot(testChest)")
    assert page.locator('#loot-take').count()==1
    click('#win [data-close]')
    assert ev("curHp()===9&&aHp(party()[1])===7")
    print('PASS GM role recheck and 2 damage applied only to thief')
    ev("fixture('Poisoned needles in lock','needles');tryRoll('ward-find',1);tryRoll('ward-remove',1)")
    click('#ward-open')
    assert ev("c83.ward.cleared==='disarmed'&&!!$('loot-take')")
    click('#loot-take')
    ev("fixture('Spring darts firing from top of container','darts');tryRoll('ward-find',100)")
    assert ev("!c83.ward.pending&&!$('ward-find')&&!$('ward-remove')")
    ev("closeWin();openLoot(c83)")
    assert ev("!$('ward-find')")
    click('#ward-open')
    assert ev('!!c83.ward.pending&&c83.coins.gp===2')
    ev("fixture('Explosive runes','magic');tryRoll('ward-find',1)")
    assert ev("!$('ward-remove')&&!c83.ward.pending")
    ev("fixture('Contact poison on treasure','touch')")
    click('#ward-open')
    click('#loot-split')
    for i,n in enumerate([1,0,0,1]):
        page.fill('[data-haul="'+str(i)+'"]',str(n))
    page.select_option('#haul-first','3')
    click('#haul-save')
    assert ev("c83.coins.gp===2&&c83.ward.pending.name==='Dena'&&pendingValue()===2")
    print('PASS disarm, failed find, no reroll, opening, magic and touch')
    ev("CampaignDungeons.flush()")
    assert ev("""async()=>{
      const doc=await CampaignDungeons.active.ref.collection('floors').doc('L1').get({source:'server'});
      const find=id=>JSON.parse(doc.data().payload).loot.find(c=>c.id===id)?.ward;
      return find(testChest.id).cleared==='gm'&&find('touch').pending.name==='Dena'&&find('needles').cleared==='disarmed';
    }""")
    print('PASS persisted GM, pending and disarmed states')
    ev("closeWin();gmWin('world')")
    page.locator('[data-ward-review]').last.click()
    page.wait_for_selector('#ward-note')
    page.fill('#ward-note','Contact poison remains')
    page.select_option('#ward-result','armed')
    click('#ward-save')
    wait("!c83.ward.pending")
    ev("openLoot(c83)")
    assert ev("!!$('ward-open')&&!$('loot-take')&&!c83.ward.cleared")
    print('PASS GM World review and still armed ruling')
    ev("fixture('Poisoned needles in lock','badneedle');tryRoll('ward-find',1);tryRoll('ward-remove',50)")
    assert ev("c83.ward.pending.name==='Cal'&&c83.ward.pending.save.need===13&&c83.ward.pending.save.ok===false")
    ev("fixture('Poisoned needles in handles','goodneedle');tryRoll('ward-find',1);tryRoll('ward-remove',98)")
    assert ev("c83.ward.pending.save.ok===true")
    assert ev("""['badneedle','goodneedle'].every((key,i)=>{
      const records=GHEffects.list('c',{type:'health_poison',history:true}).filter(e=>e.sourceId==='treasure:'+key);
      return records.length===1&&records[0].data.result===(i?'saved':'failed save')&&records[0].targetId==='c';
    })""")
    print('PASS failed removal uses the acting thief poison save, pass and fail')
    ev("fixture('Blade scything across inside','blade')")
    click('#ward-gm')
    page.select_option('#ward-mode','damage')
    page.fill('#ward-effect','Slashing wound')
    page.fill('#ward-dice','1d4')
    click('#ward-define')
    wait("c83.ward?.effect?.dice==='1d4'")
    ev("openLoot(c83);tryRoll('ward-find',1);tryRoll('ward-remove',50)")
    assert ev("c83.ward.pending.damage===2&&c83.ward.pending.name==='Cal'")
    click('#ward-gm')
    assert page.input_value('#ward-harm')=='2'
    page.fill('#ward-note','Blade strikes Cal')
    page.select_option('#ward-result','clear')
    click('#ward-save')
    wait("!!c83.ward.cleared")
    assert ev("aHp(party()[1])===5&&curHp()===9")
    print('PASS GM-defined dice, activation and damage to acting thief')
    count=ev('''()=>{
      let count=0;
      for(const row of DMG_DUNGEON.TABLE_V_I){
        fixture(row.desc,'guard-'+(++count));
        if($('loot-take'))throw Error('Premature access '+row.desc);
        $('ward-open').click();
        if($('loot-take'))$('loot-take').click();
        if(!c83.ward.pending||c83.coins.gp!==2)throw Error('Guard bypassed '+row.desc);
        const first=JSON.stringify(c83.ward.pending);
        closeWin();openLoot(c83);
        if($('ward-open')||$('loot-take')||JSON.stringify(c83.ward.pending)!==first)throw Error('Duplicate activation');
      }
      fixture('','safe');$('ward-open').click();
      if(!$('loot-take'))throw Error('Empty guard blocked');
      return count;
    }''')
    assert count==16,count
    print('PASS all D-10 entries gated, no repeat activation and ordinary hoard')
    ev("CampaignDungeons.flush()")
    ev("closeWin()")
    assert ev("travelTo('hommlet',{x:95.5,y:50.5},'Return')")
    wait("!CampaignDungeons.active")
    assert ev("id=>ADNDDungeon.enterSite(id)",site)
    assert ev("""()=>{
      const ward=id=>LOOT.find(c=>c.id===id)?.ward;
      return ward('needles').cleared==='disarmed'&&ward('darts').pending&&
        ward('touch').ruling.result==='armed'&&!ward('touch').pending&&
        ward(testChest.id).cleared==='gm';
    }""")
    print('PASS re-entry after releasing the site')
    assert not errors,errors
    browser.close()
