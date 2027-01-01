"""Local Chromium integration test. Controlled loot fixture in a generated dungeon."""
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
    assert page.evaluate("!surfaceHere()&&leaveTown()===false")
    assert page.inner_text('#leave-btn')=='Walk to exit'
    page.click('#leave-btn')
    page.wait_for_function("!dungeonStep&&!!surfaceHere()")
    ev("""()=>{
      const c={id:'test82',level:LV,x:tok.x,y:tok.y,kind:'chest',name:'Vault',
        coins:{cp:1900,sp:1700,ep:0,gp:0,pp:0},items:[{kind:'gem',name:'Quartz',grade:'Small',value:11}]};
      LOOT.push(c);saveLoot();openLoot(c)
    }""")
    # PT9.9.6 — validate without mutating, then force a failed group save.
    click('#loot-split')
    assert page.locator('[data-load]').count()==4
    field='[data-haul="0"][data-kind="sp"]'
    page.fill(field,'1701')
    assert page.is_disabled('#haul-save')
    page.fill(field,'-1')
    assert page.is_disabled('#haul-save')
    page.fill(field,'0')
    assert 'sp' in page.inner_text('#haul-left')
    page.select_option('[data-owner="0"]','-1')
    assert 'Quartz' in page.inner_text('#haul-left')
    click('#haul-back')
    assert ev("!pendingValue()")
    click('#loot-split')
    assert ev('''()=>{
      const put=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===CHARS_KEY)throw Error('Quota test');return put.call(this,k,v)};
      try{$('haul-save').click()}finally{Storage.prototype.setItem=put}
      const c=LOOT.find(x=>x.id==='test82');
      return c.coins.sp===1700&&c.coins.cp===1900&&c.items.length===1&&!pendingValue()&&
        [CUR,...party().map(m=>m.ch)].every(c=>!purse(c).cp&&!purse(c).sp&&!c.items.some(r=>r.name.startsWith('Quartz')));
    }'''),errors
    print('PASS multi-carrier validation, cancellation and failed-save rollback')
    def recipient(n):page.select_option('#loot-carrier',str(n))
    def amount(k,n):page.fill('[data-coin='+k+']',str(n))
    # A failed commit must leave both the companion sheet and chest intact.
    recipient(1)
    amount('sp',100)
    amount('cp',0)
    assert ev('''()=>{
      const put=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===CHARS_KEY)throw Error('Quota test');return put.call(this,k,v)};
      try{$('loot-take').click()}finally{Storage.prototype.setItem=put}
      const c=LOOT.find(x=>x.id==='test82');
      return c.coins.sp===1700&&c.items.length===1&&!pendingValue()&&!purse(party()[0].ch).sp;
    }''')
    print('PASS simulated storage failure and rollback')
    recipient(1)
    assert 'Overloaded' in page.inner_text('#loot-load')
    page.once('dialog',lambda d:d.dismiss())
    click('#loot-take')
    assert ev("!pendingValue()&&purse(party()[0].ch).cp===0")
    click('#loot-fit')
    assert int(page.input_value('[data-coin=cp]'))<1900
    amount('sp',1300)
    amount('cp',0)
    click('#loot-take')
    assert ev("purse(party()[0].ch).sp===1300&&pendingValue()===141&&PartyLoot.pace()<moveRate()")
    recipient(2)
    amount('cp',900)
    click('#loot-take')
    recipient(3)
    click('#loot-take')
    assert ev("pendingValue()===200&&purse(party()[2].ch).cp===1000")
    print('PASS partial pickup, weight preview, fit, split and pace')
    click('#scene-party')
    click('#party-loads')
    page.select_option('#loot-from','1')
    recipient(0)
    amount('sp',300)
    click('[data-it="0"]')
    click('#loot-take')
    assert ev("CUR.pendingCoins.sp===300&&CUR.items.some(i=>i.pendingXP)&&pendingValue()===200")
    amount('sp',200)
    click('#loot-drop')
    assert ev("pendingValue()===180")
    click('#win [data-close]')
    ev("openLoot(lootHere().find(x=>x.kind==='pile'&&x.coins.sp===200))")
    recipient(2)
    click('#loot-take')
    assert ev("pendingValue()===200&&party()[1].ch.pendingCoins.sp===600")
    print('PASS coin and gem transfer, drop and recovery')
    # Overload the second companion with a transfer, then reverse it.
    click('#scene-party')
    click('#party-loads')
    page.select_option('#loot-from','3')
    recipient(2)
    amount('cp',1000)
    page.once('dialog',lambda d:d.accept())
    click('#loot-take')
    assert ev("PartyLoot.blocked()&&walkTo(tok.x,tok.y)===false&&leaveTown()===false")
    page.select_option('#loot-from','2')
    recipient(2)
    amount('cp',1000)
    click('#loot-take')
    assert ev("!PartyLoot.blocked()&&pendingValue()===200")
    click('#win [data-close]')
    print('PASS companion overload blocks walking and exit until rebalanced')
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='dungeon'&&!!surfaceHere()&&party().length===3")
    assert ev("pendingValue()===200&&party()[1].ch.pendingCoins.sp===600")
    click('#leave-btn')
    page.wait_for_function("SC==='hommlet'&&!exitingDungeon")
    state="[CUR,...party().map(m=>m.ch)].map(c=>[ADNDPurse.toGP(purse(c)),xpTotal(c)])"
    result=ev(state)
    print('Settlement',result)
    assert ev("pendingValue()===0") and sum(x[0] for x in result)==229 and all(x[1]==50 for x in result)
    page.reload()
    page.wait_for_function("typeof CUR!=='undefined'&&CUR?._id==='b'&&SC==='hommlet'&&party().length===3&&!!S")
    assert ev(state)==result and ev('pendingValue()===0')
    click('#scene-party')
    click('#party-loads')
    page.select_option('#loot-from','0')
    click('[data-it="0"]')
    amount('gp',1)
    click('#loot-drop')
    click('#win [data-close]')
    ev("openLoot(lootHere().find(c=>c.kind==='pile'&&c.items.length))")
    click('#loot-split')
    page.select_option('[data-owner="0"]','1')
    click('#haul-save')
    assert ev("pendingValue()===0&&party()[0].ch.items.some(i=>i.treasure==='gem'&&!i.pendingXP)")
    print('PASS settled coin and gem recovery earns no second award')
    ev("""()=>{
      window.pile996={id:'mixed',x:tok.x,y:tok.y,kind:'chest',name:'Cache',
        coins:{...ADNDPurse.empty(),cp:20000,ep:10},items:[{kind:'gem',grade:'Small',name:'Opal',value:20}]};
      LOOT.push(pile996);saveLoot();openLoot(pile996);
    }""")
    click('#loot-split')
    assert 'cp' in page.inner_text('#haul-left') and 'Cannot move' not in page.inner_text('#haul-pace')
    click('#haul-back')
    amount('cp',20)
    amount('ep',4)
    recipient(2)
    click('#loot-split')
    click('#haul-back')
    assert page.input_value('[data-coin=cp]')=='20' and page.input_value('#loot-carrier')=='2'
    click('#loot-split')
    page.select_option('[data-owner="0"]','3')
    click('#haul-save')
    assert ev("""pile996.coins.cp===19980&&pile996.coins.ep===6&&!pile996.items.length&&
      party()[2].ch.items.some(i=>i.name.startsWith('Opal')&&i.pendingXP)&&pendingValue()===22.2""")
    click('#loot-split')
    ev("pile996.coins.cp--")
    click('#haul-save')
    assert ev("pile996.coins.cp===19979&&pendingValue()===22.2&&!win.classList.contains('on')")
    print('PASS capacity limit, back, partial pickup, item assignment and stale pile')
    assert not errors,errors
    print('PASS pooled one-time settlement and reload')
    browser.close()
