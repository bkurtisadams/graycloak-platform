"""Local Chromium integration test. Road East player and GM controls."""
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
    page.set_default_timeout(35000)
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
    ev=page.evaluate
    click=page.click
    for gm in (False,True):
        ev("gm=>{localStorage.setItem(GM_KEY,gm?'1':'0');leaveTown()}",gm)
        assert page.is_visible('#go-map') and page.is_visible('#dg-light')
        assert page.locator('#campaign-dungeons,#road-east [data-list]').count()==0
        assert page.locator('#road-local').count()==int(gm)
        assert not page.is_visible('#dg-seed')
        assert '3-mile map' in page.inner_text('#road-east')
        if gm:
            click('#road-local summary')
            page.fill('#dg-seed','audit95')
            page.select_option('#dg-size','crypt')
            page.fill('#dg-rooms','15')
            page.fill('#dg-depth','2')
            assert page.is_enabled('#go-dg')
            page.set_viewport_size({'width':390,'height':844})
            assert ev("(()=>{const b=document.getElementById('go-map'),r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()")
            assert ev("win.getBoundingClientRect().right<=innerWidth&&win.querySelector('.win-b').scrollWidth<=win.querySelector('.win-b').clientWidth+1")
            page.set_viewport_size({'width':1400,'height':950})
        click('#win [data-close]')
        assert ev("SC==='hommlet'&&!win.classList.contains('on')")
    print('PASS four PCs, player and GM controls, phone layout and Stay in Hommlet')
    ev("localStorage.setItem(GM_KEY,'0');localStorage.setItem('gcc-local-pilot','0');leaveTown()")
    click('#go-map')
    page.wait_for_url('**/greyhawk-map.html?**')
    assert ev("[...'abcd'].every(id=>ADNDWhere.get(id)?.kind==='world')")
    assert not errors,errors
    print('PASS four PCs leave for the world map')
