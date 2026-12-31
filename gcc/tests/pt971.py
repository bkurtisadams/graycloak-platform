"""Local Chromium integration test. Four PCs, fixed departure times and controlled encounters."""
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
    page.set_default_timeout(45000)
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
    ev=page.evaluate
    ev("""()=>{
      GHMapHost.setScale('local',true);
      scheduleTick=()=>{};
      GCCEncounters.check=()=>({occurred:false});
      const weather=GHLandWeather.getForDay;
      GHLandWeather.getForDay=(...args)=>({...weather(...args),active:null,intervals:[]});
      window.checks=[];
      for(const [obj,method] of [[GHCamp,'finish'],[GHCamp,'interrupt'],[GHWild,'camp']]){
        const fn=obj[method];obj[method]=(...args)=>{checks.push(method);return fn(...args)};
      }
      window.routeAt=min=>{
        GHMapHost.setParty(54,49,'-159,69');
        for(const id of 'abcd')GHSave.setItem(ADNDWhere.clockKey(id),JSON.stringify({year:570,doy:346+Math.floor(min/1440),min:min%1440}));
        if(!openDestAt(0,0,false,{Q:-160,R:70}))throw Error('No route');
      };
      window.finishTrip=()=>{
        const j=state.journey;
        for(let n=0;n<30&&j.status==='active';n++)tickJourney();
        if(j.status!=='arrived')throw Error(j.clockError||j.status);
        return [pcClockAbs()%1440,checks.splice(0),j.log.filter(x=>x.slot).map(x=>x.slot)];
      };
      routeAt(1122);
    }""")
    card=page.locator('#reach-card')
    assert not card.locator('[data-auto-camp]').is_checked()
    assert '8:12 PM' in card.inner_text()
    card.locator('[data-auto-camp]').check()
    assert '9:30 AM' in card.inner_text()
    card.locator('[data-auto-camp]').uncheck()
    card.locator('.rc-go').click()
    assert ev('finishTrip()')[:2]==[1212,[]]
    assert ev("[...'abcd'].every(k=>ADNDWhere.get(k).sub==='-160,70')")
    print('PASS 6:42 PM to 8:12 PM with four PCs and optional stop preview')
    for start,end in [(1350,0),(450,540),(1170,1260)]:
        ev('m=>routeAt(m)',start)
        card.locator('.rc-go').click()
        result=ev('finishTrip()')
        print(start,result)
        assert result[:2]==[end,[]]
        if start==1350:assert 'night' in result[2]
    ev('routeAt(1122)')
    card.locator('[data-route-camp]').click()
    page.wait_for_selector('#gh-field[data-camp]')
    page.click('#gh-field button[type=button]')
    ev('routeAt(1122)')
    card.locator('[data-auto-camp]').check()
    card.locator('.rc-go').click()
    result=ev('finishTrip()')
    print('Opt in',result)
    assert result[:2]==[570,['camp','finish']]
    # Start a new night with a staged encounter. Stop at the handoff to
    # examine the saved journey, then resume after a 40-minute delay.
    ev("""()=>{
      saveTravelPref('gh-auto-camp',false);
      routeAt(1440+1350);
      GCCEncounters.check=()=>({occurred:true,monster:'Wolf',mmStats:{},encounterId:'night-test'});
      openJourneyEncounter=()=>true;
    }""")
    card.locator('.rc-go').click()
    result=ev("""()=>{
      tickJourney();
      const j=loadActiveJourney();
      if(!j || j.pauseReason!=='encounter'||j.pendingEncounter.watch!==undefined
        ||j.sub.autoCamp!==false||checks.length)throw Error('Expected a marching encounter');
      const row=GHClock.read(j.clockConfig.key).at(-1);
      state.journey=j;
      GHClock.delay(j,40);
      j.pendingEncounter=null;
      continueJourney();
      return [row.activity,...finishTrip()];
    }""")
    print('Interrupted overnight march',result)
    assert result==['march',40,[],['night']]
    assert not errors,errors
    browser.close()
