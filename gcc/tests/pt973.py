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
    sel=card.locator('[data-pace]')
    assert sel.input_value()=='1'
    assert '8:12 PM' in card.inner_text()
    sel.select_option('1.5')
    assert '7:42 PM' in card.inner_text(),card.inner_text()
    sel.select_option('2')
    assert '7:27 PM' in card.inner_text(),card.inner_text()
    assert ev("GHMarch.valid(2.1)===1&&GHMarch.valid(-1)===1")
    print('PASS normal, +50% and +100% forecasts')
    card.locator('.rc-go').click()
    assert ev('finishTrip()')[0]==1167
    assert ev("[...'abcd'].every(k=>ADNDWhere.get(k).sub==='-160,70')")
    print('PASS four PCs at double pace')
    assert ev("GHWild.read().march.today.peak===2")
    ev('routeAt(1350)')
    card.locator('.rc-go').click()
    assert ev('finishTrip()')[0]==0
    assert ev("[...'abcd'].every(id=>{const m=GHWild.read(ADNDWhere.scoped('gh-field-book',id)).march;return m.exhausted&&m.last.roll===GHWild.read().march.last.roll&&m.last.peak===2})")
    assert ev("[...'abcd'].every(id=>{const r=GHEffects.list(id,{type:'rest_exhaustion'});return r.length===1&&r[0].startedAt%14400===0&&r[0].duration===null&&r[0].targetId===id})")
    print('PASS one midnight roll at peak pace')
    ev('routeAt(1440)')
    page.once('dialog',lambda d:d.dismiss())
    card.locator('.rc-go').click()
    assert ev('!journeyBusy()&&GHMarch.exhausted()')
    page.once('dialog',lambda d:d.accept())
    card.locator('.rc-go').click()
    assert ev('finishTrip()')[0]==90
    assert ev('GHWild.read().march.pending.minutes===90')
    print('PASS decline, push on and GM referral')
    ev('campHere()')
    assert page.locator('[name=until]').input_value()=='1440'
    page.click('#gh-field[data-camp] button:last-child')
    assert ev('!GHMarch.exhausted()&&GHWild.read().march.pending.minutes===90')
    assert ev("!GHEffects.list('b',{type:'rest_exhaustion'}).length&&GHEffects.list('b',{type:'rest_review'})[0].data.minutes===90")
    print('PASS full day of rest retains pending GM decision')
    assert not ev('GHMarch.canResolve()')
    ev("document.body.classList.add('gh-gm')")
    page.once('dialog',lambda d:d.accept('GM reviewed the crossing'))
    ev('GHMarch.resolve()')
    assert ev("!GHEffects.list('b',{type:'rest_review'}).length")
    assert ev("GHWild.read().march.ruling.note==='GM reviewed the crossing'&&!GHWild.read().march.pending")
    ev('routeAt(2*1440+1410)')
    sel.select_option('2')
    card.locator('.rc-go').click()
    assert ev('''()=>{
      const j=state.journey;
      for(let i=0;i<10&&j.status==='active';i++)tickJourney();
      return j.pauseReason==='exhausted'&&j.cursor%1440===0&&j.sub.i===0;
    }''')
    page.once('dialog',lambda d:d.accept())
    ev('continueJourney()')
    assert ev('finishTrip()')[0]==15
    assert ev('GHWild.read().march.pending.minutes===15')
    print('PASS GM ruling, midnight stop mid-leg and 15 minutes pushing on')
    ev("enterPlaceFromMap('hommlet',null)")
    page.wait_for_url('**/adnd-game.html?**')
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&party().length===3")
    result=ev('''()=>{
      const ids=[CUR._id,...party().map(m=>m.id)];
      const read=id=>JSON.parse(GHSave.getItem(ADNDWhere.scoped('gh-field-book',id))).march;
      if(!ids.every(id=>read(id).exhausted))throw Error('Missing exhaustion on scene handoff');
      if(!effectsOf(ME0).some(e=>e.name==='Exhausted'))throw Error('Missing exhaustion on sheet');
      restDays(1);
      if(effectsOf(ME0).some(e=>e.name==='Exhausted'))throw Error('Stale exhaustion on sheet');
      return ids.map(id=>!!read(id).exhausted);
    }''')
    assert result==[False]*4,result
    print('PASS full-day scene rest for all four PCs')
    page.wait_for_load_state('networkidle')
    page.unroute_all(behavior='wait')
    assert not errors,errors
    browser.close()
