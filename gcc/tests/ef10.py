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
