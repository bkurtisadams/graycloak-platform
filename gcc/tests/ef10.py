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
    page.set_default_timeout(45000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('requestfailed', lambda r: errors.append('Failed script: '+r.url)
            if r.resource_type=='script' and r.url.startswith(origin+'/') else None)
    page.route('**/*', serve)
    page.goto(origin+'/gcc-data.js')
    page.evaluate("""()=>{
      const sheets=['Alden','Bren','Corin','Foreign','Reserve'].map((name,i)=>({
        _id:'abcdr'[i],_system:'add1e',ownerUid:i===3?'other':'u',_born:{camp:'town'},
        characterName:name,characterClass:'Fighter',level:'1',race:'human',alignment:'Neutral',
        hpMax:9,hpCurrent:9,ac:5,str:15,int:10,wis:10,dex:12,con:10,cha:10,
        proficiencies:['Long Sword'],items:[],weapons:[{name:'Long Sword'}],wealthGP:10
      }));
      localStorage.setItem('gcc-add1e-chars',JSON.stringify(sheets));
      localStorage.setItem('gcc-campaigns',JSON.stringify([{id:'town',system:'add1e',name:'Hommlet',
        characters:sheets.map(c=>({_id:c._id,name:c.characterName,role:'pc',reserve:c._id==='r'})),sessions:[]}]));
    }""")
    page.goto(origin+'/adnd-game.html?campaign=town')
    page.click('#lb-list [data-id=b]')
    # Simulate a local clock behind a restored character and a string-valued legacy clock.
    wound=page.evaluate("""()=>{
      const k='gcc-add1e-chars',list=JSON.parse(localStorage[k]),b=list[1];
      b.hpCurrent=5;GHHealth.prepare(b,b,GHTime.startAbs+90);
      localStorage[k]=JSON.stringify(list);
      localStorage[clockKey(b)]=JSON.stringify({year:'570',doy:'7',min:'1020'});
      return b.healthFx[0].id;
    }""")
    page.click('#lb-enter')
    page.wait_for_function("CUR?._id==='b'&&!!S&&FOES.length>0")
    assert page.evaluate("id=>nowAbs()===GHTime.startAbs+90&&CUR.healthFx[0].id===id&&curHp()===5",wound)
    print('PASS restored solo character via Enter World')
    page.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('fx')}")
    def btn(a):return page.locator('[data-fx='+a+']').first
    btn('add').click()
    page.select_option('#fx-new','manual')
    page.fill('#fx-name','Guard duty')
    page.fill('#fx-detail','<b>West gate</b>')
    page.fill('#fx-newmin','')
    btn('addgo').click()
    page.wait_for_selector('[data-record] strong:text("Guard duty")')
    assert '<b>West gate</b>' in page.inner_text('.ef-panel')
    ident=page.evaluate("GHEffects.list('b',{type:'gm_condition'})[0].id")
    btn('toggle').click()
    page.click('[data-fx=fold][data-id=off]')
    btn('toggle').click()
    btn('edit').click()
    page.fill('#fx-min','12')
    btn('save').click()
    assert page.evaluate("id=>GHEffects.list('b').some(e=>e.id===id&&e.duration===120)",ident)
    btn('add').click()
    page.select_option('#fx-new','bless')
    btn('addgo').click()
    spell=page.evaluate("""()=>{
      const id=fxOn(ME0,'bless').spellFx.id;
      const key='gcc-add1e-chars',sheets=JSON.parse(localStorage[key]);
      const b=sheets.find(c=>c._id==='b');
      delete b.fx;
      localStorage[key]=JSON.stringify(sheets);
      localStorage[clockKey(b)]=JSON.stringify(GHTime.start);
      return id;
    }""")
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&!!S&&FOES.length>0")
    assert page.evaluate("id=>nowAbs()===GHTime.startAbs+90&&fxOn(ME0,'bless')?.spellFx.id===id",spell)
    print('PASS EF15 reload rebuilds missing Bless with original ID and restores clock')
    page.evaluate("()=>{localStorage.removeItem(GM_KEY);charWin('fx')}")
    assert not btn('toggle').count()
    assert 'Guard duty' in page.inner_text('.ef-panel')
    page.evaluate("()=>{addMinutes(CUR,12);charWin('fx')}")
    assert page.evaluate("id=>GHEffects.list('b',{history:true}).some(e=>e.id===id&&e.status==='expired')",ident)
    assert 'Guard duty' in page.text_content('.ef-history')
    print('PASS GM add, suppress, resume, retime, spell, reload, player view and expiry')
    page.evaluate("""()=>{
      for(let i=0;i<45;i++){
        const f=GHEffects.create('b',{type:'gm_condition',sourceId:'gm',name:'History '+i,
          visibility:i===0?'gm':'owner',data:{scope:'gm-conditions:b',detail:'Fixture'}});
        GHEffects.remove('b',f.id,'Resolved');
      }
      charWin('fx');
    }""")
    def check_history(selector):
        panel=page.locator(selector+' .ef-history')
        panel.locator('summary').click()
        panel.locator('[data-id=older]').click()
        panel.locator('[data-id=older]').click()
        assert 'History 1' in panel.inner_text(),panel.inner_text()
        assert 'History 0' not in panel.inner_text()
        assert not panel.locator('[data-id=older]').count()
        panel.locator('[data-id=newer]').click()
        assert panel.locator('[data-id=older]').count()
    check_history('#win')
    page.evaluate("""()=>{
      closeWin();
      const holder=document.createElement('div');
      holder.id='travel-test';document.body.prepend(holder);
      holder.style='position:fixed;inset:0;z-index:999999;overflow:auto;background:black;';
      const root=holder.attachShadow({mode:'open'});
      const win=document.createElement('div');win.id='win';root.append(win);
      const runtime=GCCSheetRuntime(root,win,{changed(){},close(){},groundKey:()=> 'test-ground',canDrop:()=>false});
      runtime.open(structuredClone(CUR),null,'',null,'fx');
    }""")
    check_history('#travel-test')
    page.evaluate("document.querySelector('#travel-test').remove()")
    print('PASS archived history paging and hidden GM rows in scene and travel sheets')
    page.goto(origin+'/adnd-game.html?campaign=town')
    page.click('#lb-list [data-id=a]')
    page.evaluate("localStorage[clockKey({_id:'a'})]=JSON.stringify({year:570,doy:99,min:1700})")
    page.click('#lb-enter')
    page.wait_for_function("document.querySelector('#lb-status').innerText.includes('Invalid saved character clock')")
    assert page.is_visible('#lb-status')
    assert page.evaluate("JSON.parse(localStorage[clockKey({_id:'a'})]).min===1700")
    print('PASS invalid save displays a lobby error and preserves the record')
    # A rejected party URL should not force the next solo selection through assembly.
    page.goto(origin+'/adnd-game.html?campaign=town&enter=1&personal=1&pc=b')
    page.wait_for_selector('#lb-enter')
    page.click('#lb-list [data-id=c]')
    page.click('#lb-enter')
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='c'&&!!S&&!personalMode()")
    assert not errors,errors
    print('PASS solo selection after stale party link')
    browser.close()
