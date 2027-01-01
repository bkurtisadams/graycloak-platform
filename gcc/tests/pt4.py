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
    # EF5. The scene save may be older than the combat checkpoint.
    disease=page.evaluate("""()=>{
      const f=CB.foes[0],random=Math.random;
      try{
        Math.random=()=>0;
        woundEffect(f,{name:'bite'},ME0,20,0,0);
        const fx=CUR.healthFx.find(e=>e.type==='health_disease');
        if(fx.sourceId!==f.effectTargetId||fx.expiresAt!==null)throw Error('Bite source or duration');
        return fx.id;
      }finally{Math.random=random}
    }""")
    ids=page.evaluate("""()=>{
      const [first,second]=CB.foes;
      fAdd(first,'held',{to:CB.round+5,src:'Hold',casterId:CUR._id});
      fAdd(second,'held',{to:CB.round+5,src:'Hold',casterId:CUR._id});
      saveFoes();
      fAdd(first,'lit',{to:CB.round+3,src:'Faerie fire',casterId:CUR._id});
      CombatSave.save();
      return [fRec(first,'held'),fRec(second,'held'),fRec(first,'lit')].map(e=>e.foeFx.id);
    }""")
    assert len(set(ids))==3
    areas=page.evaluate("""()=>{
      const cast=(name,tgt)=>resolveSpell({w:ME0,I:{name,L:5,cls:'cleric'},tgt});
      cast('Prayer',ME());
      const first=prayerAt(ME0).areaFx.id;
      cast('Prayer',ME());
      const prayer=prayerAt(ME0);
      if(prayer.areaFx.id===first||prayMod(ME0)!==1)throw Error('Prayer recast');
      const center={x:tok.x+sq5(30),y:tok.y};
      cast('Stinking Cloud',center);
      const cloud=CB.zones.find(z=>z.k==='stink');
      cloud.clear=new Set([CB.foes[0]]);
      const edge={x:tok.x+sq5(11),y:tok.y};
      dispelMagic(ME0,{cls:'magic-user',L:5},edge);
      if(prayMod(ME0)!==1||!inHole(prayer,edge))throw Error('Partial dispel');
      if(!saveLighting({...doorState,'@temperatureF':27}))throw Error('Temperature');
      CombatSave.save();
      return [prayer.areaFx.id,cloud.areaFx.id];
    }""")
    page.reload()
    page.wait_for_selector('#decl-go')
    page.evaluate("""ids=>{
      const [prayer,cloud]=ids.map(id=>CB.zones.find(z=>z.areaFx.id===id));
      if(prayMod(ME0)!==1||!cloud.clear.has(CB.foes[0])||!frostGlow())throw Error('Area reload');
      if(prayerAt({x:tok.x+sq5(11),y:tok.y}))throw Error('Prayer inside hole');
      dispelMagic(ME0,{cls:'cleric',L:5},cloud);
      if(CB.zones.includes(cloud)||GHEffects.list(CUR._id).some(e=>e.id===ids[1]))throw Error('Full dispel');
      if(!GHEffects.list(CUR._id,{type:'scene_temperature'}).some(e=>e.data.value===27))throw Error('Local cold');
      const next={...doorState};delete next['@temperatureF'];saveLighting(next);
      CB.zones=[];GHAreaEffects.publish(CB,areaClock(),'fixture cleanup');
    }""",areas)
    print('PASS EF9 recast, partial and full dispel, cloud escape and local cold on reload')
    assert page.evaluate("""ids=>{
      const [first,second]=CB.foes;
      const records=GHEffects.list(CUR._id).filter(e=>ids.includes(e.id));
      const ok=records.length===3 && first.effectTargetId!==second.effectTargetId &&
        [fRec(first,'held'),fRec(second,'held'),fRec(first,'lit')].every((e,i)=>e?.foeFx.id===ids[i]);
      for(const f of [first,second])fDrop(f,()=>true,'dispelled');
      return ok;
    }""",ids), 'Monster effect checkpoint mismatch'
    page.evaluate("()=>{localStorage.removeItem(GM_KEY);charWin('fx')}")
    assert 'Serious disease' in page.inner_text('#win') and not page.locator('[data-fx=resolve]').count()
    page.evaluate("()=>{localStorage.setItem(GM_KEY,'1');charWin('fx')}")
    assert page.locator('[data-fx=resolve]').get_attribute('data-id')==disease
    page.click('[data-fx=resolve]')
    assert page.evaluate("id=>!GHEffects.list(CUR._id).some(e=>e.id===id)&&!CUR.healthFx.length",disease)
    page.evaluate("()=>{closeWin();localStorage.removeItem(GM_KEY)}")
    print('PASS EF6 disease on reload and GM resolution')
    print('PASS EF5 three-PC barn checkpoint and independent identical foes')
    page.evaluate("""()=>{
      const f=CB.foes[0],a=CB.allies[0],messages=[],old=sys,random=Math.random;
      const stats=id=>ADNDRoad.statBlock(id,()=>0);
      const monster=id=>{f.M=stats(id);f.name=f.M.name;f.hp=f.hpMax=100;f.dead=false;f.fx=null;};
      const check=(ok,msg)=>{if(!ok)throw Error(msg+' '+messages.slice(-3).join(' / '));};
      try{
        sys=s=>messages.push(s);
        Math.random=()=>.96;
        const saved={...stats('skeleton'),ac:-3};delete saved.halfEdged;
        const group={level:LV,bookId:'skeleton',members:[{type:'pt4-restored',stats:saved}]};
        GCCMonsterBook.restore({groups:[]},{_placed:[group,{...group,custom:true,members:[{type:'pt4-private',stats:saved}]}]});
        const restored=ADNDMonsters.get('pt4-restored');
        check(restored.halfEdged&&restored.ac===-3&&!saved.halfEdged&&!ADNDMonsters.get('pt4-private').halfEdged,'restore');
        const sword=curWeapon(),mace={...sword,name:'Heavy Mace',dmg:'1d8',dmgL:'1d8'};
        const hit=(id,w,ally=false)=>{
          monster(id);
          if(ally)allyStrike1(a,f,{w});else strikeOnce(f,w,{});
          return 100-f.hp;
        };
        for(const ally of [false,true]){
          const raw=hit('orc',sword,ally);
          check(raw>0&&hit('skeleton',sword,ally)===Math.floor(raw/2),'sword');
          check(hit('skeleton',mace,ally)===hit('orc',mace,ally),'mace');
          check(hit('wight',sword,ally)===0,'wight immunity');
          const silver={...sword,name:'Silver Long Sword'};
          check(hit('wight',silver,ally)===raw,'silver');
          check(hit('wraith',silver,ally)===Math.floor(raw/2),'half silver');
          check(hit('shadow',silver,ally)===0,'shadow');
          check(hit('shadow',{...sword,magic:1},ally)>0,'enchanted weapon');
          check(hit('mummy',{...sword,magic:1},ally)===Math.floor(hit('orc',{...sword,magic:1},ally)/2),'mummy');
        }
        monster('golem-iron-golem');f.hp=60;
        check(monsterSpellDefense(f,'fireball',6)&&f.hp===66,'iron repair');
        check(monsterSpellDefense(f,'lightning bolt',6)&&slowDiv(f)===2,'iron slow');
        monster('gelatinous-cube');
        check(monsterSpellDefense(f,'lightning bolt',6),'immune cube');
        monster('giant-fire');check(Barghest.fire(f),'immune fire giant');
        monster('skeleton-warrior');check(!Barghest.resists(f,11),'MR penetration');
        Math.random=()=>0;
        check(Barghest.resists(f,11),'MR resistance');
        const wound=(id,t)=>{
          monster(id);woundEffect(f,f.M.attacks[0],t,14,0,0);
        };
        CUR.savePPD=14;CUR.savePP=14;a.ch.savePPD=14;
        a.ch.race='elf';
        wound('ghoul',a);check(!paralysed(a),'elf immunity');
        wound('ghast',a);check(!allyFights(a)&&fxOn(a,'paralysis').until-nowAbs()===30,'ghast');
        const paralysis=fxOn(a,'paralysis').spellFx;
        check(paralysis.sourceId===f.effectTargetId&&paralysis.targetId===a.ch._id,'companion paralysis source');
        wound('gelatinous-cube',ME0);
        check(fxOn(ME0,'paralysis').until-nowAbs()===5&&!declarers().includes(ME0),'cube');
        check(hit('orc',sword)===0,'cannot attack while paralysed');
        addMinutes(CUR,5);check(!paralysed(ME0)&&paralysed(a),'individual duration');
        wound('shadow',ME0);addMinutes(CUR,10);wound('shadow',ME0);
        check(shadowLoss(ME0)===2,'stacking shadow drain');
        check(fxOn(ME0,'shadowDrain').spellFx.data.expiries.length===2,'drain deadlines');
        addMinutes(CUR,50);check(shadowLoss(ME0)===1,'first drain expiry');
        addMinutes(CUR,10);check(!shadowLoss(ME0),'second drain expiry');
        Math.random=()=>.96;
        wound('cockatrice',ME0);check(!disabledByMonster(ME0),'save vs stone');
        Math.random=()=>0;
        wound('cockatrice',ME0);check(disabledByMonster(ME0)&&messages.some(s=>s.includes('turned to stone')),'stone');
        check(fxOn(ME0,'petrified').spellFx.expiresAt===null,'open stone duration');
        fxDrop(ME0,'petrified');check(!disabledByMonster(ME0),'restored');
        const defend=ADNDMonsters.weaponDefense;
        check(defend(stats('skeleton'),{name:'Long Bow',ammo:'arrow'}).half,'arrow');
        check(!defend(stats('wight'),{name:'Long Bow',ammo:'arrow',projectileName:'Silver Arrow'}).blocked,'silver arrow');
        check(defend(stats('skeleton'),{name:'unknown'}).review,'GM damage type');
        Math.random=()=>.58;
        CUR.savePPD=14;const hp=curHp();
        wound('spider-giant-big',ME0);check(curHp()===hp,'+2 poison save');
        Math.random=()=>0;
        wound('snake-giant-adder',ME0);check(curHp()===-10,'deadly venom');
        const poisons=GHEffects.list(CUR._id,{type:'health_poison',history:true});
        check(poisons.length===2&&poisons[0].data.result==='saved'&&poisons[1].data.result==='failed save','poison receipts');
      }finally{sys=old;Math.random=random;}
    }""")
    assert not errors,errors
    print('PASS PT4 leader and companion attacks, weapon thresholds, silver, spell defenses, paralysis, petrification and venom')
    browser.close()
