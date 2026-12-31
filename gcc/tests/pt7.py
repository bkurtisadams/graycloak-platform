"""Local Chromium integration test. Only authentication and campaign reads are fixtures."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
origin = 'http://game.local'
def serve(route):
    url = urlparse(route.request.url)
    path = root / url.path.lstrip('/')
    if url.hostname != 'game.local' or not path.is_file():
        route.abort()
        return
    mocks = {
        'gcc-auth.js': "GCCAuth.getUser=()=>({uid:'u'});",
        'gcc-invite.js': "GCCInvite.getPlayers=async()=>[{uid:'u',charId:'a'}];GCCInvite.isOwner=async()=>true;",
        'adnd-party.js': "ADNDParty.isCampaignGM=async()=>false;ADNDParty.seatOf=async()=>null;",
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
    page.on('requestfailed', lambda r: errors.append('Failed script: '+r.url)
            if r.resource_type=='script' and r.url.startswith(origin+'/') else None)
    page.route('**/*', serve)
    page.goto(origin+'/gcc-data.js')
    page.evaluate("""()=>{
      const sheets=['Alden','Bren','Corin','Dena','Reserve'].map((name,i)=>({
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
    page.evaluate("""()=>{
      const c=CUR,a=party()[0].ch;
      const check=(fragment)=>{
        const before=JSON.stringify([c.items,a.items]),msg=ADNDDungeon.lightNotice();
        if(!msg.includes(fragment)||JSON.stringify([c.items,a.items])!==before)throw Error(fragment+' / '+msg);
      };
      c.items=[];check('no usable');
      c.items=[{name:'Torch',qty:0},{name:'Torch',away:{sc:'hommlet'}},
        {name:'Torch',st:{burn:0}},{name:'Gold lantern',treasure:true}];
      check('no usable');
      c.items=[{name:'Lantern',st:{fuel:0}}];check('needs oil');
      c.items.push({name:'Oil (lamp)',qty:1});check('Press 5');
      c.items=[{name:'Lantern',st:{fuel:35}}];check('Press 5');
      c.items=[{name:'Torch',qty:3}];check('Press 5');
      c.items=[{name:'Torch',st:{burn:1}}];check('Press 5');
      c.items=[];a.items.push({name:'Torch'});check('Transfer a light');
      a.items.pop();localStorage.setItem(GM_KEY,'1');leaveTown();
    }""")
    assert 'no usable' in page.inner_text('#dg-light')
    print('PASS four-PC departure warning, companion equipment, empty and fueled lamps, spare oil and torch stacks')
    page.click('#road-local summary')
    page.fill('#dg-seed','grey-912')
    page.select_option('#dg-size','crypt')
    page.fill('#dg-rooms','15')
    page.fill('#dg-depth','2')
    page.click('#go-dg')
    page.wait_for_function("SC==='dungeon'&&!!S&&LV==='L1'&&!!ADNDDungeon.on")
    page.wait_for_selector('#leave-btn')
    assert page.evaluate("!surfaceHere()&&leaveTown()===false")
    assert page.inner_text('#leave-btn')=='Walk to exit'
    page.click('#leave-btn')
    page.wait_for_function("!dungeonStep&&!!surfaceHere()")
    assert page.evaluate("SC==='dungeon'&&party().length===3")
    assert page.inner_text('#leave-btn')=='Climb out'
    page.click('#leave-btn')
    page.wait_for_function("SC==='hommlet'&& !exitingDungeon")
    assert not errors,errors
    print('PASS actual surface walk, explicit climb and return to Hommlet')
    browser.close()
