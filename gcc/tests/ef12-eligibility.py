"""EF12. Exercise real action handlers in an isolated four-PC campaign."""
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
    assert ev("""()=>{
      const t=nowAbs(),x=tok.x,y=tok.y;
      const m=party()[0];m.x=x;m.y=y;
      addFx(ME0,'petrified',1,'Basilisk',{monster:true,open:true});
      const slot={qty:1,cast:0};
      const door={id:'audit'}, doors=JSON.stringify(doorState);
      walkTo(x+3,y);toggleDoor(door);doSearch();leaveTown();
      const denied=castOoc(ME0,slot,null,ME0);
      const safe=disabledByMonster(ME0)&&!path.length&&x===tok.x&&y===tok.y&&
        JSON.stringify(doorState)===doors&&nowAbs()===t&&slot.cast===0&&
        denied.includes('petrified')&&!searchers().includes(null)&&searchers().includes(m)&&
        !document.querySelector('#go-map')&&!!actionReason()&&!actionReason(m);
      fxToggle(ME0,'petrified');
      if(actionReason())return false;
      fxToggle(ME0,'petrified');
      if(!disabledByMonster(ME0))return false;
      fxDrop(ME0,'petrified');
      return safe&&!actionReason()
    }""")
    print('PASS petrification, movement, doors, search, companion eligibility, casting, departure and suppression')
    assert ev("""()=>{
      const x=tok.x,y=tok.y;
      walkTo(x+3,y);
      if(!path.length)return false;
      addFx(ME0,'paralysis',2,'Ghoul',{monster:true});
      window.startPos=[x,y];
      return true;
    }""")
    page.wait_for_function("!path.length")
    assert ev("""()=>{
      if(tok.x!==startPos[0]||tok.y!==startPos[1])return false;
      addMinutes(CUR,1);if(!actionReason())return false;
      addMinutes(CUR,1);
      return !actionReason()&&searchers().includes(null)
    }""")
    print('PASS mid-walk interruption and exact paralysis expiry')
    ev("localStorage.setItem(GM_KEY,'1');leaveTown()")
    click('#road-local summary')
    page.fill('#dg-seed','grey-912')
    page.select_option('#dg-size','crypt')
    page.fill('#dg-rooms','15')
    page.fill('#dg-depth','2')
    click('#go-dg')
    page.wait_for_function("SC==='dungeon'&&!!S&&LV==='L1'&&!!ADNDDungeon.on")
    assert ev("""()=>{
      const m=party()[2];m.x=tok.x;m.y=tok.y;m.ch.weight=60;CUR.str=18;
      addFx(m,'paralysis',10,'Ghoul',{monster:true});
      fallenCheck();
      return !walks(m)&&!searchers().includes(m)&&fallenHere().includes(m)&&!bleeding(m)
    }""")
    ev("Rescue.open()")
    click('[data-rescue="0"]')
    click('#fl-carry')
    assert ev("party()[2].carried&&carriedW()>0")
    ev("addMinutes(CUR,10);fallenCheck()")
    assert ev("!party()[2].carried&&walks(party()[2])&&carriedW()===0")
    print('PASS paralyzed companion pickup, carrying weight and release')
    assert ev("""()=>{
      const m=party()[2];m.x=tok.x;m.y=tok.y;
      m.ch.items.push({_id:'stone-rope',name:'Rope',weight:70,qty:1});
      addFx(m,'petrified',1,'Basilisk',{monster:true,open:true});fallenCheck();
      return disabledByMonster(m)&&!walks(m);
    }""")
    ev("Rescue.open()")
    click('[data-rescue="0"]')
    assert 'Petrified' in page.inner_text('#win')
    click('#fl-carry')
    assert ev("""()=>{
      const m=party()[2];
      return m.carried&&disabledByMonster(m)&&carriedW()===600+carriedCoins(m.ch,false)&&carriedW()>=670
    }""")
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='dungeon'&&party().length===3&&!!S")
    assert ev("party()[2].carried&&disabledByMonster(party()[2])&&carriedW()===600+carriedCoins(party()[2].ch,false)")
    print('PASS petrified companion, body plus equipment, carried state and reload')
    assert not errors,errors
    browser.close()
