"""Four-PC dungeon departure and return with controlled injury and loot fixtures."""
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
      localStorage.setItem(GM_KEY,'1');
    }""")
    ev=page.evaluate
    wait=lambda expr:page.wait_for_function(expr,timeout=30000)
    site=ev("CampaignDungeons.create('The Copper Vault','PT8-95','crypt',15,2)")
    assert ev('id=>ADNDDungeon.enterSite(id)',site)
    wait("SC==='dungeon'&&!win.classList.contains('on')")
    page.click('#leave-btn')
    wait("!!surfaceHere()&&!dungeonStep")
    point=ev("""()=>{
      const m=party()[2];m.ch.weight=95;shareXP(112);
      setPurse(m.ch,{...purse(m.ch),gp:18});m.ch.pendingCoins={gp:8};
      setAHp(m,-3);m.bound=true;fallenCheck();
      setPurse(CUR,{...purse(CUR),gp:22});CUR.pendingCoins={gp:12};
      saveChar(CUR);savePos();return [m.x,m.y];
    }""")
    assert ev('fallenHere()[0].fallen.site')==site
    messages=[]
    def answer(accept):
        def respond(dialog):
            messages.append(dialog.message)
            if accept: dialog.accept()
            else: dialog.dismiss()
        page.once('dialog',respond)
    answer(False)
    page.click('#leave-btn')
    assert messages and 'Dena' in messages[-1] and 'L1' in messages[-1]
    assert ev("SC==='dungeon'&&!exitingDungeon&&pendingValue()===12")
    answer(True)
    page.click('#leave-btn')
    wait("SC==='hommlet'&&!exitingDungeon&&!CampaignDungeons.active")
    def check():
        loc=ev("ADNDWhere.get('d')")
        assert loc['scene']=='dungeon' and loc['site']==site and loc['level']=='L1',loc
        assert all(abs(loc[k]*100-v)<1e-6 for k,v in zip(['fx','fy'],point))
        assert ev("!fallenHere().length&&!ADNDWhere.company('b').includes('d')")
    check()
    assert ev("companyRoster().map(m=>purse(m.ch).gp)")==[14,14,18]
    assert ev("xpTotal(companyRoster()[2].ch)") == 28
    print("PASS cancel, leave, shares and retained combat XP")
    def reload_db(route):
        sdk=';\n'.join((Path(os.environ['RD2_SDK'])/(f+'.js')).read_text() for f in ['app','firestore'])
        init=""";firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
          const testDB=firebase.firestore();testDB.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'u'}});
          ADNDParty.useDb(testDB,'u');ADNDParty.seatOf=async()=>null;"""
        route.fulfill(body=(root/'adnd-party.js').read_text()+'\n'+sdk+'\n'+init,content_type='text/javascript')
    page.route('**/adnd-party.js*',reload_db)
    page.reload()
    wait("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='hommlet'&&companyRoster().length===3&&!!S")
    check()
    second=ev("CampaignDungeons.create('Other Test Crypt','keep1','crypt',15,2)")
    assert ev("id=>ADNDDungeon.enterSite(id)",second)
    ev("savePos()")
    check()
    print('PASS reload and unrelated dungeon')
    assert ev("travelTo('hommlet',{x:95.5,y:50.5},'Return')")
    wait('!CampaignDungeons.active')
    assert ev("id=>ADNDDungeon.enterSite(id)",site)
    assert ev("fallenHere().map(m=>[m.name,m.x,m.y,m.bound,aHp(m)])")==[['Dena',*point,True,-3]]
    assert ev("!fallenMatches(fallenHere()[0].fallen,'dungeon','L2')")
    page.click('#leave-btn')
    wait("!!surfaceHere()&&!dungeonStep")
    ev("fallenWin(fallenHere()[0])")
    page.click('#fl-carry')
    wait("party()[2].carried&&!dungeonStep")
    assert ev("!!surfaceHere()")
    page.click('#leave-btn')
    wait("SC==='hommlet'&&!exitingDungeon")
    assert ev("ADNDWhere.get('d').scene==='hommlet'&&party()[2].carried")
    assert ev("pendingValue()===0&&xpTotal(party()[2].ch)===30&&purse(party()[2].ch).gp===12")
    print('PASS treasure left with Dena settled only after carried return')
    assert not errors,errors
    print('PASS original location, floor isolation and carried return')
    browser.close()
