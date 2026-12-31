"""Local Chromium integration test. Controlled rescue fixture in a generated dungeon."""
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
    ev=page.evaluate
    click=page.click
    ev("localStorage.setItem(GM_KEY,'1');leaveTown()")
    page.click('#road-local summary')
    page.fill('#dg-seed','grey-912')
    page.select_option('#dg-size','crypt')
    page.fill('#dg-rooms','15')
    page.fill('#dg-depth','2')
    page.click('#go-dg')
    page.wait_for_function("SC==='dungeon'&&!!S&&LV==='L1'&&!!ADNDDungeon.on")
    page.wait_for_selector('#leave-btn')
    def rescue():
        click('#scene-party')
        click('#party-rescue')
    def manage():
        rescue()
        click('[data-rescue="0"]')
    ev("""()=>{
      const [a,c,m]=party();
      CUR.str=12;a.ch.str=16;c.ch.str=12;
      m.ch.weight=160;
      m.ch.items.push({_id:'rope',name:'Heavy rope',weight:300,qty:1});
      setAHp(m,-3);m.bound=false;m.x=tok.x;m.y=tok.y;fallenCheck();
      saveRet();saveChar(CUR);savePos();
    }""")
    manage()
    click('#fl-bind')
    assert ev("party()[2].bound&&aHp(party()[2])===-3")
    manage()
    assert page.is_disabled('#fl-carry1')
    click('#fl-gear')
    assert page.input_value('#loot-from')=='3'
    page.select_option('#loot-carrier','2')
    page.locator('label.row').filter(has_text='Heavy rope').locator('input').check()
    click('#loot-take')
    assert ev("party()[1].ch.items.some(i=>i._id==='rope')&&!party()[2].ch.items.some(i=>i._id==='rope')")
    click('#loot-rescue')
    click('[data-rescue="0"]')
    assert page.is_disabled('#fl-carry')
    click('#fl-carry1')
    carried="""party()[2].carried&&party()[2].carrierId==='a'&&carriedW()===0&&
        carriedW(party()[0].ch)===1600+carriedCoins(party()[2].ch,false)&&
        PartyLoot.pace()===PartyLoot.load(party()[0].ch).move"""
    assert ev(carried)
    print('PASS bind, redistribute, companion pickup and pace')
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='dungeon'&&party().length===3&&!!S")
    assert ev(carried)
    assert ev("party()[1].ch.items.filter(i=>i._id==='rope').length===1")
    # Transferring an item to the same carrier must not count it twice.
    before=ev("PartyLoot.load(party()[0].ch).w")
    manage()
    click('#fl-gear')
    page.select_option('#loot-carrier','1')
    page.locator('label.row').filter(has_text='Long Sword').locator('input').check()
    click('#loot-take')
    assert ev("PartyLoot.load(party()[0].ch).w")==before
    assert ev("party()[2].ch.weapons.length===0&&party()[0].ch.weapons.length===2")
    click('#loot-rescue')
    click('[data-rescue="0"]')
    click('#fl-down')
    assert ev("fallenHere().length===1&&carriedW(party()[0].ch)===0")
    click('[data-rescue="0"]')
    click('#fl-carry1')
    page.wait_for_function("party()[2].carried")
    ev("()=>{const a=party()[0];setAHp(a,-1);fallenCheck()}")
    assert ev("fallenHere().length===2&&!party()[2].carried&&party()[2].x===party()[0].x&&party()[2].y===party()[0].y")
    print('PASS persisted carrier, set down and interrupted rescue')
    ev("()=>{setAHp(party()[0],9);fallenCheck();party()[1].ch.str=18;saveRet()}")
    manage()
    click('#fl-carry1')
    page.wait_for_function("party()[2].carried")
    manage()
    click('#fl-carry2')
    assert ev("party()[2].carrierId==='c'&&carriedW(party()[0].ch)===0")
    # Exercise a second floor from a controlled stair position, then restore the entry.
    ev("""async()=>{
      window.start84={x:tok.x,y:tok.y};
      const t=S.stairs.find(t=>!t.drop&&!t.blocked&&t.to===2);
      tok.x=t.x+t.w/2;tok.y=t.y+t.h/2;placeParty();
      await takeStairs(t)
    }""")
    assert ev("LV==='L2'&&party()[2].carrierId==='c'&&!!nearbyStair()")
    rescue()
    click('#rescue-route')
    page.wait_for_function("LV==='L1'&&!stairBusy")
    assert ev("party()[2].carrierId==='c'&&ADNDWhere.get('d').level==='L1'")
    print('PASS companion carried upstairs')
    ev("()=>{Object.assign(tok,start84);placeParty();savePos();hud();draw()}")
    rescue()
    click('#rescue-route')
    page.wait_for_function("!dungeonStep&&!!surfaceHere()")
    rescue()
    click('#rescue-route')
    page.wait_for_function("SC==='hommlet'&&!exitingDungeon")
    assert ev("ADNDWhere.get('d').scene==='hommlet'&&party()[2].carrierId==='c'&&aHp(party()[2])===-3&&party()[2].bound")
    assert not errors,errors
    print('PASS handoff, evacuation and no free healing')
    browser.close()
