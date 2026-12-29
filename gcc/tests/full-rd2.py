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
    page.on('pageerror', lambda e: print(e.stack))
    page.on('requestfailed', lambda r: errors.append('Failed script: '+str(r.failure)+' '+r.frame.url+' '+r.url)
            if r.resource_type=='script' and r.url.startswith(origin+'/') else None)
    page.route('**/*', serve)
    page.goto(origin+'/gcc-data.js')
    page.evaluate("""()=>{
      const sheets=['Alden','Bren','Corin','Dara','Reserve'].map((name,i)=>({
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
    page.fill('#dg-seed','keep1')
    page.select_option('#dg-size','crypt')
    page.fill('#dg-rooms','15')
    page.fill('#dg-depth','2')
    page.fill('input[placeholder="The Old Burial Mounds"]','Crypt of Ash')
    page.locator('button.buy').filter(has_text='Create').last.click()
    page.locator('#campaign-dungeons button').filter(has_text='Enter').click()
    page.wait_for_function("SC==='dungeon' && !win.classList.contains('on')")
    print(page.evaluate("[SC,LV,FOES.length,LOOT.length,party().length,ADNDWhere.get('b'),ADNDWhere.get('a')]"))
    assert page.evaluate("['a','b','c','d'].every(k=>ADNDWhere.get(k).site===ADNDDungeon.on.site)")
    page.evaluate("""async()=>{
      FOES[0].dead=true; FOES[0].hp=0;saveFoes();
      window.deadId=FOES[0].gid;
      await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===2));
      await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===1));
      leaveTown();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.locator('#campaign-dungeons button').filter(has_text='Enter').click()
    page.wait_for_function("SC==='dungeon' && !win.classList.contains('on')")
    assert page.evaluate("FOES.find(f=>f.gid===deadId).dead")
    page.evaluate('CampaignDungeons.close()')
    print('PASS 4 PCs in actual game')
    browser.close()
