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
    overview=origin+'/campaign-detail.html?id=town'
    page.goto(overview)
    page.get_by_role('button',name='Assemble party').click()
    panel=page.locator('#personal-party')
    assert panel.get_by_role('checkbox').count()==3
    for box in panel.get_by_role('checkbox').all():
        box.check()
    panel.get_by_label('Party leader').select_option('b')
    panel.get_by_role('button',name='Save party').click()
    panel.get_by_role('button',name='Resume party').click()
    page.wait_for_function("typeof CUR!=='undefined' && CUR?._id==='b' && party().length===2 && FOES.some(f=>f.gid==='barn-rats' && fighting(f))")
    page.evaluate("""()=>{
      ADNDQuests.accept('barn-rats',false);
      const g=grp('barn-rats'),rat=FOES.find(f=>f.gid===g.id);
      tok.x=rat.x-2/3;tok.y=rat.y;visCache=null;placeParty();savePos();
      g._resume=true;startCombat(g,rat);
    }""")
    page.wait_for_selector('#decl-go')
    assert page.evaluate("""()=>{
      const f=CB.foes[0],bite=f.M.attacks[0],a=CB.allies[0],random=Math.random,write=sys;
      if(!f.M.fearFire||f.M.ac!==7||f.M.hp!=='1d4'||bite.dmg!=='1d3')return false;
      try{
        const log={textContent:''},before='';sys=t=>{log.textContent+=t};
        Math.random=()=>.055;
        woundEffect(f,bite,ME0,16,0,0);
        if(log.textContent!==before)return false;
        const seq=[.045,.01,.045,.99];
        Math.random=()=>seq.shift();
        woundEffect(f,bite,ME0,16,0,0);
        woundEffect(f,bite,a,14,0,0);
        const hp=curHp(),ally=aHp(a);
        for(const id of ['rust-monster','carcass-creeper']){
          const M=ADNDRoad.statBlock(id),manual={...f,M,name:M.name};
          if(foePlan(manual).k!=='none')return false;
          foeAct(manual,true);CB.acted.delete(manual);
          if(!log.textContent.includes(M.gmAttack)||curHp()!==hp||aHp(a)!==ally)return false;
        }
        return !seq.length&&log.textContent.includes('serious disease')&&log.textContent.includes('no infection');
      }finally{Math.random=random;sys=write}
    }""")
    print('PASS PT1 rat barn, 6% roll, 5% threshold, failed leader and successful ally saves')
    assert page.locator("select[data-dk]").count() == 3
    for name,order in [("Bren","flee"),("Alden","parry"),("Corin","attack")]:
        page.get_by_label("Action for "+name,exact=True).select_option(order)
    page.evaluate("""()=>{const [a,c]=CB.allies;
      setAHp(a,5);saveRet();CombatSave.save();}""")
    page.reload()
    page.wait_for_selector('#decl-go')
    assert page.evaluate("[CUR._id,CB.group.id,...CB.allies.map(a=>[a.id,aHp(a),declK(a)])]")==['b','barn-rats',['a',5,'parry'],['c',9,'attack']]
    # One wounded rat and slow pursuers make a reproducible escape and payout.
    page.evaluate("""()=>{
      const rat=CB.foes[0];rat.hp=1;
      const random=Math.random;try{Math.random=()=>.96;strikeOnce(rat,curWeapon(),{})}finally{Math.random=random}
      if(!rat.dead)throw Error('Expected to overcome one rat.');
      for(const f of CB.foes.filter(fighting))f.M={...f.M,move:10};
      Math.random=()=>.7;
    }""")
    page.click('#decl-go')
    for attempt in range(160):
        phase=page.evaluate("CB?.phase || 'escaped'")
        if phase=='escaped':
            break
        if phase=='pc':
            page.locator('#abar [data-cact=flee]').click()
            if page.evaluate('CB?.fleeing'):
                # Place the remaining pursuers behind the party, outside pursuit range.
                page.evaluate('()=>{for(const f of CB.foes.filter(fighting)){f.x=f.hx=tok.x-14;f.y=f.hy=tok.y}}')
        elif phase=='hench':
            page.locator('#abar [data-cact=end]').click()
        elif phase=='declare':
            page.click('#decl-go')
        page.wait_for_timeout(150)
    assert page.evaluate("!CB"),page.evaluate("[CB.phase,document.querySelector('#toast').textContent,FEED.log.slice(-16)]")
    earned=page.evaluate("allChars().slice(0,3).map(x=>xpTotal(x))")
    assert min(earned)>0 and len(set(earned))==1,earned
    page.goto(overview)
    page.get_by_role('button',name='Resume party').click()
    page.wait_for_function("typeof CUR!=='undefined' && CUR?._id==='b' && party().length===2 && SC==='hommlet' && FOES.some(f=>f.gid==='barn-rats' && fighting(f))")
    assert page.evaluate("party().map(a=>[a.id,aHp(a)])")==[['a',5],['c',9]]
    assert page.evaluate("['a','b','c'].every(id=>ADNDWhere.get(id)?.scene==='hommlet') && !CB && !(RET.members||[]).length")
    assert page.evaluate('allChars().slice(0,3).map(x=>xpTotal(x))')==earned
    # Return for the remaining rats, then claim the trader's reward exactly once.
    page.evaluate("""()=>{
      const g=grp('barn-rats'),rat=FOES.find(f=>f.gid===g.id&&fighting(f));
      tok.x=rat.x-2/3;tok.y=rat.y;placeParty();visCache=null;g._resume=true;startCombat(g,rat);
      const random=Math.random;try{Math.random=()=>.96;for(const f of CB.foes.filter(fighting)){
        f.hp=1;strikeOnce(f,curWeapon(),{});
      }}finally{Math.random=random}
      endCheck();
    }""")
    before=page.evaluate('allChars().slice(0,3).map(x=>xpTotal(x))')
    assert page.evaluate("ADNDQuests.handIn('barn-rats',1)")
    after=page.evaluate('allChars().slice(0,3).map(x=>xpTotal(x))')
    assert [y-x for x,y in zip(before,after)]==[8,8,8]
    assert not page.evaluate("ADNDQuests.handIn('barn-rats',1)")
    assert not errors, errors
    page.unroute_all(behavior='wait')
    browser.close()
    print('PASS campaign assembly, three declarations, wounded PC, combat reload, escape, resume, equal XP and single quest payout')
