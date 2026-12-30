"""Local four-PC combat with fixture accounts, controlled positions and captured movement."""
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
    page.evaluate("""()=>{
      ADNDQuests.accept('barn-rats',false);
      const g=grp('barn-rats'),rat=FOES.find(f=>f.gid===g.id);
      tok.x=rat.x-2/3;tok.y=rat.y;visCache=null;placeParty();savePos();
      g._resume=true;startCombat(g,rat);
    }""")
    page.wait_for_selector('#decl-go')
    page.evaluate("""()=>{
      if(CB.declL.length!==4||CB.declL.some(w=>declK(w)==='charge'))throw Error('Opening defaults');
      window.pt6rat=CB.foes[0];
      window.pt6reset=()=>{
        CB.decl={};CB.declL=declarers();CB.declL.forEach(declDefault);declWin();
      };
      CB.foes=[pt6rat];CB.target=pt6rat;
      // Move the encounter into the open so all four PCs have a clear approach.
      pt6rat.x=36.5;pt6rat.y=53.5;
      tok.x=pt6rat.x+4*G;tok.y=pt6rat.y;visCache=null;placeParty();pt6reset();
      window.pt6ally=CB.allies[0];
      if(!canSee(pt6rat.x,pt6rat.y)||CB.declL.some(w=>declK(w)!=='close'))throw Error('Expected Close');
    }""")
    page.locator('[data-dk="0"]').select_option('charge')
    page.locator('[data-dk="1"]').select_option('charge')
    page.evaluate("""()=>{
      const a=pt6ally,f=pt6rat,check=(ok,msg)=>{if(!ok)throw Error(msg)};
      for(const w of [ME0,a])check(declK(w)==='charge'&&!chargeAdvice(w,f),'explicit charge');
      CB.round=2;
      CB.lastDecl=Object.fromEntries(CB.declL.map(w=>[fk(w),{k:'charge',tgt:f}]));
      CB.lastCharge=1;a.lastCharge=1;
      pt6reset();
      for(const w of [ME0,a])check(declK(w)==='close'&&declNo(w,'charge').includes('11'),'cooldown');
      $('decl-rep').click();
      check(declK(ME0)==='close'&&declK(a)==='close','invalid repeat');
      CB.round=11;pt6reset();
      check(CB.declL.every(w=>declK(w)==='close'),'no automatic charge');
      $('decl-rep').click();
      check(declK(ME0)==='charge'&&declK(a)==='charge','explicit repeat');
      CB.lastDecl={};pt6reset();
      CB.phase='pc';
      check(attackMode(f)==='charge'&&attackGate(ME0,f).force==='close'&&commitInfo().mode==='close','leader close');
      renderTarget();check(!$('tgt').textContent.includes('Charge'),'preview');
      CB.phase='hench';CB.hturn={a,moved:0,surprise:false};
      check(henchMode(a,f)==='charge'&&attackGate(a,f).force==='close'&&commitInfo().mode==='close','companion close');
      const leaderMove=animateTo,allyMove=animateAlly,hp=f.hp;
      try{
        let pcSteps=0,allySteps=0;
        animateAlly=(who,path)=>{allySteps=path.length;};
        henchAttack(f);
        CB.hturn=null;CB.phase='pc';
        animateTo=path=>{pcSteps=path.length;};
        pcAttack(f);
        check(pcSteps>0&&allySteps>0&&CB.lastCharge===1&&a.lastCharge===1&&hp===f.hp,'ordinary movement');
      }finally{
        animateTo=leaderMove;animateAlly=allyMove;CB.moved=0;CB.hturn=null;CB.phase='declare';
      }
      const q=curWeapon,see=canSee;
      try{
        curWeapon=()=>({ranged:true,ammo:'arrow',rof:1});
        CUR.items.push({name:'Arrows',qty:3,notes:'ammo'});
        pt6reset();check(declK(ME0)==='missile','ready bow');
        CUR.items.pop();pt6reset();check(declK(ME0)==='move','empty bow');
        curWeapon=q;canSee=()=>false;pt6reset();
        check(CB.declL.every(w=>declK(w)==='move'),'unseen foe');
      }finally{canSee=see;curWeapon=q;}
      const next={...f,x:tok.x-G,y:tok.y,id:'near'};
      f.x=tok.x-9*G;visCache=null;CB.foes.push(next);CB.lastDecl[fk(ME0)]={k:'attack',tgt:f};pt6reset();
      check(declK(ME0)==='attack'&&!declOf(ME0).tgt,'contact');
      CB.phase='pc';declOf(ME0).tgt=f;
      check(!boundTgt(ME0)&&!attackGate(ME0,next).no,'lost target releases attack');
      declOf(ME0).tgt=next;check(boundTgt(ME0)===next,'reachable target remains locked');
    }""")
    assert not errors,errors
    print('PASS four-PC defaults, cooldown, repeat, close previews, ammunition, visibility and target release')
    browser.close()
