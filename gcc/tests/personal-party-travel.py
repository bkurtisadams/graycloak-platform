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

    page.evaluate("localStorage.setItem('gcc-local-pilot','0')")
    page.evaluate("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.locator('#go-map').click()
    page.wait_for_url('**/greyhawk-map.html?**')
    page.wait_for_function("typeof GHTravel!=='undefined' && window.GCC_ACTIVE_PC && window.GraycloakOSRIC3")
    assert page.evaluate("ADNDWhere.company('b').length===3")
    assert page.evaluate("['a','b','c','d'].every(id=>ADNDWhere.get(id)?.kind==='world')")
    page.wait_for_load_state('networkidle')
    page.goto(overview)
    page.wait_for_load_state('networkidle')
    page.get_by_role('button',name='Resume party').click()
    page.wait_for_url('**/greyhawk-map.html?**')
    page.wait_for_function("typeof GHTravel!=='undefined' && window.GCC_ACTIVE_PC && window.GraycloakOSRIC3")
    page.wait_for_load_state('networkidle')
    page.evaluate("""()=>{
      scheduleTick=()=>{};GCCEncounters.check=()=>({occurred:false});
      const dest=siteCell(GH_SITES.find(s=>s.scene==='moathouse'));
      if(!startSubJourney(dest.Q,dest.R,{abs:pcClockAbs(),move:partyMoveRate(),continuous:true}))throw Error('No route');
      for(let i=0;i<30&&state.journey?.status==='active';i++)tickJourney();
      if(!entryPlaces().some(s=>s.scene==='moathouse'))throw Error('Party did not reach the Moathouse');
      const leader=ADNDWhere.get('b');
      for(const id of ['a','c','d'])if(ADNDWhere.get(id).sub!==leader.sub)throw Error('Member left behind');
      enterHere('moathouse');
    }""")
    page.wait_for_function("typeof CUR!=='undefined' && CUR?._id==='b' && SC==='moathouse' && FOES.length && party().length===3")
    assert page.evaluate("party().every(m=>commanded(m))")
    page.wait_for_load_state('networkidle')
    # Stage a reproducible road meeting after leaving the dungeon.
    page.evaluate("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.wait_for_url('**/greyhawk-map.html?**')
    page.wait_for_load_state('networkidle')
    page.evaluate("""()=>{
      const encounter={monster:'Wolf',number:2,numberSource:'table',stagedAt:1200,
        terrain:'plains',place:'The road',encounterId:'four-test',hex:{col:54,row:49},
        surprise:{partyRoll:4,monsterRoll:4},distance:{roll:1,close:true,yards:10}};
      GHSave.setItem(ADNDWhere.scoped('gcc-road-encounter'),JSON.stringify(encounter));
      location.href=ADNDWhere.link('adnd-game.html?enter=1&road=1');
    }""")
    page.wait_for_function("window.ROAD && SC==='road' && party().length===3")
    page.evaluate("()=>{const g=ENC.groups[0];g._resume=true;startCombat(g,FOES[0],true)}")
    page.wait_for_selector('#decl-go')
    assert page.locator('select[data-dk]').count()==4
    page.reload()
    page.wait_for_selector('#decl-go')
    assert page.locator('select[data-dk]').count()==4
    assert not errors,errors
    browser.close()
    print('PASS four PCs depart, resume outdoors, arrive at Moathouse with individual commands')
