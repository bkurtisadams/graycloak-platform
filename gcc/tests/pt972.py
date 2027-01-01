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
      GCCEncounters.check=()=>({occurred:false});
      const key=GCC.KEYS.add1eChars,list=GCC.load(key);
      for(const c of list){
        c.characterClass='Magic-User';
        c.spells=[{name:'Sleep',level:1,cast:1,qty:1,memorized:true}];
        c.canPrepare=false;
        GHSave.setItem(ADNDWhere.clockKey(c._id),JSON.stringify({year:570,doy:363,min:1200}));
      }
      GCC.save(key,list);
      window.readRest=id=>GHWild.read(ADNDWhere.scoped('gh-field-book',id)).lastRest?.pc;
      window.readClock=id=>JSON.parse(GHSave.getItem(ADNDWhere.clockKey(id)));
      window.casts=()=>GCC.load(key).map(c=>c.spells[0].cast);
      campHere();
    }""")
    def watch(i,who):
        page.select_option('[data-watch="%d"]'%i,who)
    def confirm():
        page.click('#gh-field[data-camp] button:last-child')
    assert ev("Array.from(document.querySelector('[data-watch]').options,o=>o.value).sort()")==['','pc','pc:a','pc:c','pc:d']
    watch(0,'pc:a')
    watch(1,'pc:c')
    watch(2,'pc:d')
    print(page.inner_text('[data-forecast]'))
    assert 'Corin · 8h rest · 4h watch · No recovery' in page.inner_text('[data-forecast]')
    confirm()
    assert ev('casts()')==[0,0,1,0,1]
    assert ev("[...'abcd'].every(id=>{const k=readClock(id);return k.year===571&&k.doy===0&&k.min===480})")
    assert ev("readClock('r').year===570&&!readRest('r')")
    assert ev("[...'abcd'].map(id=>{const r=readRest(id);return [r.rest,r.watch,r.study]})")==[[465,240,15],[705,0,15],[480,240,0],[465,240,15]]
    assert ev("""()=>{
      const total=(id,type)=>GHEffects.list(id,{type:'rest_'+type,history:true}).reduce((n,e)=>n+e.duration/10,0);
      return [...'abcd'].every(id=>['rest','watch','study'].every(k=>total(id,k)===readRest(id)[k]))&&
        !GHEffects.list('r',{history:true}).length;
    }""")
    print('PASS independent study, watch, rest, reserve exclusion and year rollover')
    ev("""()=>{
      const at=pcClockAbs()+720;
      window.startNight=at;
      GHSave.setItem(ADNDWhere.clockKey('b'),JSON.stringify({year:571,doy:0,min:1200}));
      campChecks=(from,to)=>({abs:from+300,result:{}});
      GHMapHost.stageCamp=hit=>window.campHit=hit;
      campHere();
    }""")
    assert ev("GHCamp.watcher(startNight+239)==='Alden'&&GHCamp.watcher(startNight+240)==='Corin'")
    confirm()
    assert ev("campHit.result.watch==='Corin'&&[...'abcd'].every(id=>readClock(id).min===60&&readRest(id).interrupted)")
    assert ev("readRest('c').watch===60&&readRest('a').watch===240&&readRest('c').rest===240")
    assert ev('casts()')==[0,0,1,0,1]
    print('PASS interrupted camp and boundary watch handoff')
    assert ev("""()=>{
      const at=startNight+1440;
      const j={brokenDawn:at+720,currentDay:0,currentDate:{},log:[]};
      GHCamp.interrupt(at+180,j,at);
      // Simulate a journey interrupted on the previous release.
      for(const row of j.campTotals.rows){row.sleep=row.rest;delete row.rest}
      j.campResumeAt=at+220;
      GHCamp.resumeRest(JSON.parse(JSON.stringify(j)),at+720);
      return [...'abcd'].every(id=>{
        const r=readRest(id);
        return r.interrupted&&!r.ready&&r.rest+r.study+r.watch===680;
      })&&readRest('a').watch===200;
    }""")
    assert ev("""()=>{
      const from=startNight+1440;
      return [...'abcd'].every(id=>GHEffects.list(id,{history:true}).filter(e=>e.category==='rest'&&e.startedAt>=from*10)
        .reduce((n,e)=>n+e.duration/10,0)===680);
    }""")
    print('PASS serialized overnight stop excludes 40 minutes of encounter time')
    ev("""()=>{
      const b=GHWild.read();b.watchIds=['pc:c','pc:c','pc:c'];GHWild.save(b);
      for(let i=1;i<=3;i++)GHCamp.finish(startNight+i*1440,startNight+i*1440+720);
    }""")
    assert ev("GHCamp.watcher(startNight+4*1440)===''&&GHWild.read(ADNDWhere.scoped('gh-field-book','c')).sleepless.pc.count===3&&!GHWild.read().sleepless.pc")
    ev("""()=>{
      const k=GCC.KEYS.add1eChars,l=GCC.load(k);l[2].hpCurrent=0;GCC.save(k,l);
      campHere();
    }""")
    assert page.locator('[data-watch] option[value="pc:c"]').count()==0
    assert not errors,errors
    assert ev("GHEffects.list('c',{type:'rest_missed'})[0].data.count===3")
    print('PASS per-PC sleepless history and unavailable guards')
    page.click('#gh-field[data-camp] button[type=button]')
    ev("""()=>{
      const k=GCC.KEYS.add1eChars,l=GCC.load(k);
      for(const c of l){c.hpCurrent=9;c.spells=[]}
      GCC.save(k,l);
      for(const id of 'abcd'){
        GHSave.setItem(ADNDWhere.clockKey(id),JSON.stringify({year:571,doy:10,min:777}));
      }
      campChecks=()=>null;
      campHere();
    }""")
    watch(0,'pc:a')
    watch(1,'pc:c')
    watch(2,'pc:d')
    page.select_option('[name=until]','1440')
    preview=page.inner_text('[data-forecast]')
    assert preview.count('20h rest')==3 and preview.count('24h rest')==1 and 'sleep' not in preview,preview
    confirm()
    report=ev("GHWild.read().campReport")
    print(report)
    assert 'slept' not in report and report.count('rested 20h')==3 and 'Bren rested 24h' in report
    assert ev("""[...'abcd'].every(id=>{
      const r=readRest(id);
      return !('sleep' in r)&&r.rest+r.study+r.watch===1440&&r.watch===(id==='b'?0:240)
        &&readClock(id).doy===11&&readClock(id).min===777;
    })&&!readRest('r')""")
    assert not errors,errors
    print('PASS full-day preview, log and field books distinguish rest from sleep')
    browser.close()
