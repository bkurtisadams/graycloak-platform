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
    ids=page.evaluate("""()=>{
      const [f,g]=CB.foes,a=CB.allies[0];
      resolveSpell({w:a,I:{name:'Command',L:1},word:'grovel',tgt:f});
      g.M={...g.M,constrict:'1d1'};grip(g,a);
      BattleEffects.charge(a);
      BattleEffects.charge(ME0);
      const command=fRec(f,'command'),prone=fRec(f,'prone');
      if(!command||!prone||command.casterId!==fxActorId(a)||prone.commandId!==command.foeFx.id)throw Error('Command link');
      const hold=fRec(g,'constrict');
      if(hold.victimId!==fxActorId(a))throw Error('Victim');
      GHEffects.suppress(CUR._id,hold.foeFx.id);
      if(fRec(g,'constrict'))throw Error('Suppression');
      GHEffects.resume(CUR._id,hold.foeFx.id);
      saveFoes();CombatSave.save();
      return [command,prone,hold].map(e=>e.foeFx.id);
    }""")
    page.reload()
    page.wait_for_selector('#decl-go')
    page.evaluate("""ids=>{
      const [f,g]=CB.foes,a=CB.allies[0];
      const check=(ok,msg)=>{if(!ok)throw Error(msg)};
      check([fRec(f,'command'),fRec(f,'prone'),fRec(g,'constrict')].every((e,i)=>e?.foeFx.id===ids[i]),'IDs changed');
      check(BattleEffects.nextCharge(a)===CB.round+10&&BattleEffects.nextCharge(ME0)===CB.round+10,'Charge recovery');
      check(foePlan(f).k==='none','Command declaration');
      foeAct(f,false);
      check(!fRec(f,'command')&&foePlan(f).k==='rise','First action');
      foeAct(f,false);
      check(!fRec(f,'prone'),'Rise');
      const hp=aHp(a),leader=curHp();
      g.M={...g.M,constrict:'1d1'};
      const adjacent=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
      check(adjacent.some(([x,y])=>{a.x=g.x+x;a.y=g.y+y;return canReach(g,a)}),'No clear attack lane');
      check(foePlan(g).tgt===a,'Constrictor changed target');
      foeAct(g,false);
      check(curHp()===leader&&aHp(a)===hp-1,'Damage went to wrong character '+JSON.stringify([leader,curHp(),hp,aHp(a),g.did,invulnCo(),canReach(g,a),g.routing,g.M.constrict]));
      a.x=g.x+8;
      const positions=partyTargets().map(t=>t===ME0?tok:t).map(t=>[t,t.x,t.y]);
      for(const [t] of positions)t.x=g.x+8;
      fAdd(g,'command',{casterId:fxActorId(ME0),word:'halt'});
      foeAct(g,false);
      for(const [t,x,y] of positions){t.x=x;t.y=y}
      check(!fRec(g,'constrict'),'Hold remained out of reach');
      const history=GHEffects.list(CUR._id,{history:true});
      check(ids.every((id,i)=>history.find(e=>e.id===id)?.endReason===['obeyed','stood up','out of reach'][i]),'End receipts');
      for(const word of ['approach','halt','flee','die','dive','grovel']){
        resolveSpell({w:ME0,I:{name:'Command',L:1},word,tgt:f});
        check(fRec(f,'command')?.word===word&&!!fRec(f,'prone')===CMD_PRONE.has(word),word);
        fDrop(f,()=>true,'test cleanup');
      }
      f.cmd='approach';f.cmdBy=a;f.constricting=true;f.constrictOn=a;
      f.lastCharge=CB.round-2;f.reloadTo=CB.round+2;
      CombatSave.save();
    }""",ids)
    print('PASS six Command words, separate rise action, suppression, companion damage and release after reload')
    for attempt in range(2):
        page.reload()
        page.wait_for_selector('#decl-go')
        migrated=page.evaluate("""()=>{
          const f=CB.foes[0],a=CB.allies[0];
          if(f.cmdBy||f.constrictOn||battleActor(fRec(f,'command').casterId)!==a||
            battleActor(fRec(f,'constrict').victimId)!==a)throw Error('Legacy actor reference');
          if(fRec(f,'chargeRest').to!==CB.round+7||fRec(f,'reload').to!==CB.round+1)throw Error('Cooldown');
          return f.fx.map(e=>e.foeFx.id).sort();
        }""")
        if attempt: assert migrated==previous
        previous=migrated
    page.evaluate("""()=>{
      const [f,g]=CB.foes;
      fAdd(g,'routed',{casterId:GHMonsterEffects.id(g),src:'Morale'});
      if(!g.routing)throw Error('Rout');
      fDrop(g,'routed','rallied');
      if(g.routing)throw Error('Rally');
      endCombat();
      if(GHEffects.list(CUR._id).some(e=>encounterOnly.has(e.data.key)||e.category==='combat'))
        throw Error('Leftover conditions');
    }""")
    assert not errors,errors
    print('PASS legacy save conversion, repeated reload, charge recovery, reload, routing and combat end')
    browser.close()
