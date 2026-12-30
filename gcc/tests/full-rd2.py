"""Local Chromium integration test. Only authentication and campaign reads are fixtures."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
origin = 'http://localhost'
def serve(route):
    url = urlparse(route.request.url)
    if url.hostname=='127.0.0.1':return route.continue_()
    path = root / url.path.lstrip('/')
    if url.hostname != 'localhost' or not path.is_file():
        route.abort()
        return
    mocks = {
        'gcc-auth.js': "GCCAuth.getUser=()=>({uid:'u'});",
        'gcc-invite.js': "GCCInvite.getPlayers=async()=>[{uid:'u',charId:'a'}];GCCInvite.isOwner=async()=>true;",
        'adnd-party.js': "ADNDParty.isCampaignGM=async()=>true;ADNDParty.seatOf=async()=>null;",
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
    page.on('pageerror', lambda e: print(e.stack))
    page.on('console',lambda m:print('ERR',m.text[:295]) if m.type=='warning' else None)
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

    for f in ['app','firestore']:page.add_script_tag(path=str(Path(os.environ["RD2_SDK"])/(f+'.js')))
    page.evaluate("""async()=>{
      firebase.initializeApp({projectId:'demo-rd2',apiKey:'demo',appId:'demo'});
      const db=firebase.firestore();db.useEmulator('127.0.0.1',8133,{mockUserToken:{sub:'u'}});
      ADNDParty.useDb(db,'u');await db.doc('campaigns/town').set({ownerUid:'u'});
      localStorage.setItem(GM_KEY,'1');leaveTown(PLACES.find(p=>p.kind==='exit'));
    }""")
    assert 'no usable torch' in page.inner_text('#dg-light')
    # Persistence cases start at different rooms. Position the fixture on
    # the real surface marker before requesting departure on level one.
    page.evaluate('''()=>{
      window.leaveFixture=()=>{
        const p=PLACES.find(p=>p.kind==='exit');
        if(!p||LV!=='L1')throw Error('No surface exit on '+LV);
        tok.x=cc(ci(p.x));tok.y=cc(ci(p.y));placeParty();
        return leaveTown(p);
      };
    }''')
    page.fill('#dg-seed','keep1')
    page.select_option('#dg-size','crypt')
    page.fill('#dg-rooms','15')
    page.fill('#dg-depth','2')
    page.fill('input[placeholder="The Old Burial Mounds"]','Crypt of Ash')
    page.locator('button.buy').filter(has_text='Create').last.click()
    page.locator('#campaign-dungeons button').filter(has_text='Enter').click()
    page.wait_for_function("SC==='dungeon' && !win.classList.contains('on')")
    print(page.evaluate("[SC,LV,FOES.length,LOOT.length,party().length,ADNDWhere.get('b'),ADNDWhere.get('a')]"))
    assert page.evaluate("['a','b','c','d'].every(k=>ADNDWhere.get(k).site===ADNDDungeon.on.site)")
    page.evaluate("""async()=>{
      FOES[0].dead=true; FOES[0].hp=0;saveFoes();
      window.deadId=FOES[0].gid;
      await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===2));
      if(LV!=='L2'||leaveTown()!==false||exitLabel()!=='Find stairs up')throw Error('Remote exit from level two');
      for(const f of FOES){f.dead=true;f.hp=0;f.xpPaid=true;}
      saveFoes();
      await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===1));
      leaveFixture();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("leaveTown(PLACES.find(p=>p.kind==='exit'))")
    page.locator('#campaign-dungeons button').filter(has_text='Enter').click()
    page.wait_for_function("SC==='dungeon' && !win.classList.contains('on')")
    assert page.evaluate("FOES.find(f=>f.gid===deadId).dead")
    # Clear all but one group. Keep the survivor wounded. Empty one original hoard.
    page.evaluate("""()=>{
      window.protectedGroup=FOES[0].gid;
      for(const f of FOES){
        if(f.gid!==protectedGroup){f.dead=true;f.hp=0;f.xpPaid=true;}
        else if(!f.dead)f.hp=1;
      }
      window.before=FOES.filter(f=>f.gid===protectedGroup).map(f=>[f.hp,f.dead]);
      const t=LOOT.find(c=>c.kind==='hoard');window.original=t.id;
      t.coins={};t.items=[];saveLoot();saveFoes();leaveFixture();
    }""")
    def revisit(minutes):
        page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
        page.evaluate("""m=>{
          addMinutes(CUR,m);
          leaveTown(PLACES.find(p=>p.kind==='exit'));
        }""",minutes)
        page.locator('#campaign-dungeons button').filter(has_text='Enter').click()
        page.wait_for_function("SC==='dungeon' && !win.classList.contains('on')")
    revisit(5*1440)
    assert page.evaluate("!FOES.some(f=>f.gid.includes('-v'))")
    page.evaluate("leaveFixture()")
    revisit(30*7*1440)
    page.evaluate("gmWin('world')")
    assert page.locator('#dg-factions svg polygon').count()==15
    assert page.locator('#dg-auto').inner_text()=='Off'
    assert page.evaluate("!FOES.some(f=>f.gid.includes('-v'))")
    page.click('#dg-stock')
    page.wait_for_function("FOES.some(f=>f.gid.includes('-vgm'))")
    page.wait_for_function("!document.querySelector('#dg-stock')?.disabled")
    page.once('dialog',lambda d:d.accept())
    page.click('#dg-all')
    page.wait_for_function("CampaignDungeons.active.renewal.L2.manual===true && !document.querySelector('#dg-all').disabled")
    page.evaluate("""async()=>{
      closeWin();
      await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===2));
      if(!FOES.some(f=>f.gid.includes('-vgm'))||CampaignDungeons.active.renewal.L2.manual)throw Error('Deferred order failed');
      for(const f of FOES){f.dead=true;f.hp=0;f.xpPaid=true;}
      saveFoes();
      await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===1));
      const r=CampaignDungeons.active.renewal.L2;
      const before=r.orders;
      await DungeonPopulation.order('all');
      if(!(CampaignDungeons.active.renewal.L2.orders>before))throw Error('Loaded floor skipped');
      gmWin('world');
    }""")
    print('PASS RD5.2 cleared rooms on deferred and loaded second floor')
    page.click('#dg-auto')
    page.wait_for_function("document.querySelector('#dg-auto')?.innerText==='On'")
    assert 'Population history' in page.locator('#dg-factions').inner_text()
    assert '30 weeks checked' in page.evaluate('win.innerText')
    assert not page.locator('#gm-respawn').count()
    page.evaluate('closeWin()')
    assert page.evaluate("""()=>{
      const arrivals=FOES.filter(f=>f.gid.includes('-v'));
      return arrivals.length>0 && arrivals.every(f=>f.hp>0&&!f.xpPaid) &&
        JSON.stringify(before)===JSON.stringify(FOES.filter(f=>f.gid===protectedGroup).map(f=>[f.hp,f.dead])) &&
        isEmptyLoot(LOOT.find(c=>c.id===original)) && !LOOT.some(c=>c.id.startsWith('cache-'));
    }""")
    page.evaluate("""()=>{
      window.wave=FOES.find(f=>f.gid.includes('-v')).gid;
      for(const f of FOES.filter(f=>f.gid===wave)){f.hp=0;f.dead=true;f.xpPaid=true;}
      saveFoes();ensureLoot();ensureLoot();
      const caches=LOOT.filter(c=>c.id==='cache-'+wave);
      if(caches.length!==1||!caches[0].coins.gp)throw Error('Missing or duplicate cache');
      caches[0].coins={};caches[0].items=[];saveLoot();leaveFixture();
    }""")
    revisit(0)
    assert page.evaluate("FOES.some(f=>f.gid===wave&&f.dead)&&isEmptyLoot(LOOT.find(c=>c.id==='cache-'+wave))")
    page.evaluate("leaveFixture()")
    revisit(52*7*1440)
    assert page.evaluate("""()=>{
      const prefix=wave.split('-v')[0]+'-v';
      return FOES.some(f=>f.gid!==wave&&f.gid.startsWith(prefix)&&!f.dead)&&
        isEmptyLoot(LOOT.find(c=>c.id===original))&&isEmptyLoot(LOOT.find(c=>c.id==='cache-'+wave));
    }""")
    page.evaluate("gmWin('world')")
    assert page.locator('#dg-auto').inner_text()=='On'
    page.click('#dg-auto')
    page.wait_for_function("document.querySelector('#dg-auto')?.innerText==='Off'")
    page.evaluate('closeWin()')
    print('PASS RD3 four-PC restocking, survivors, repeat visits, second generation and renewable cache')
    # Stage a fully cleared, open level. Force a wandering check at the next
    # half hour, keeping the game's placement, surprise and combat code.
    page.evaluate("""()=>{
      for(const f of FOES){f.hp=0;f.dead=true;f.xpPaid=true;}
      saveFoes();
      for(const door of S.doors)doorState[door.id]=false;
      sj(doorKey(),doorState);buildSegs();
      const random=Math.random, start=nowAbs();
      try{
        let first=true;
        Math.random=()=>{if(first){first=false;return 0;}return .49;};
        const ok=DungeonRest.check(60,[{name:'Bren'}]);
        if(!ok||!CB?.group.wandering)throw Error('No wandering encounter');
        if(nowAbs()-start<30-start%30)throw Error('Camp interruption not charged');
      }finally{Math.random=random}
      window.wgid=CB.group.id;
      if(CB.allies.length!==3)throw Error('Lost a party member');
    }""")
    page.wait_for_selector('#decl-go')
    assert page.locator('select[data-dk]').count()==4
    page.evaluate("""()=>{
      endCombat();const f=FOES.find(f=>f.gid===wgid);f.hp=1;saveFoes();
      leaveFixture();
    }""")
    revisit(0)
    assert page.evaluate("FOES.find(f=>f.gid===wgid).hp===1 && ENC.groups.filter(g=>g.wandering).length===1")
    print('PASS RD4 wandering encounter interrupts camp, four declarations, Firestore return with wounds')
    page.evaluate('leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      window.clanSite=await CampaignDungeons.create('Goblin outpost','clan1','crypt',15,2);
      await ADNDDungeon.enterSite(clanSite);
      if(FOES.some(f=>f.gid==='L1-r6'&&f.leads))throw Error('Unassigned leader');
      gmWin('world');
    }""")
    page.select_option('#dg-command','L1-r6|lair')
    page.click('#dg-install')
    page.wait_for_function("!Array.from(document.querySelectorAll('#dg-command option')).some(o=>o.value==='L1-r6|lair')")
    page.evaluate("""()=>{
      closeWin();
      const command=grp('L1-r6').faction.command;
      if(command.start!==9||command.roles.length<3||command.roles.length>9)throw Error('Wrong retinue');
      window.guardCount=command.roles.length;
      const chief=FOES.find(f=>f.gid==='L1-r6'&&f.leads);
      if(chief.i!==9||chief.hp!==12||chief.M.ac!==4||chief.M.attacks[0].dmg!=='2d4')throw Error('Bad chief');
      for(const f of FOES){
        if(f.gid!=='L1-r6'||f.i===0){f.dead=true;f.hp=0;f.xpPaid=true;}
        else f.hp=1;
      }
      saveFoes();gmWin('world');
    }""")
    page.select_option('#dg-source','L1-r6')
    page.select_option('#dg-dest','L1-r5')
    page.fill('#dg-count','2')
    page.click('#dg-move')
    page.wait_for_function("FOES.filter(f=>f.reassigned).length===2")
    page.wait_for_function("!document.querySelector('#dg-move')?.disabled")
    page.evaluate("""async()=>{
      closeWin();
      const branch=ENC.groups.find(g=>g.id.startsWith('L1-r5-v'));
      if(branch.cacheSeed||branch.members.length!==2)throw Error('Bad transfer');
      await DungeonPopulation.order(branch.id,'L1-r6',1);
      if(FOES.filter(f=>f.gid===branch.id&&f.hp===1).length!==3)throw Error('Lost wounds');
      if(FOES.filter(f=>f.reassigned).length!==3)throw Error('Duplicate reinforcements');
      leaveFixture();
    }""")
    for weeks in [52,0]:
        page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
        page.evaluate("async w=>{addMinutes(CUR,w*7*1440);await ADNDDungeon.enterSite(clanSite)}",weeks)
        snapshot=page.evaluate("""()=>{
          const home=grp('L1-r6'),branch=ENC.groups.find(g=>g.id.startsWith('L1-r5-v'));
          if(!DungeonFactions.allied(home,branch))throw Error('No goblin outpost');
          const members=FOES.filter(f=>f.gid===home.id);
          if(!members[0].dead||!members[0].xpPaid||members[1].leads||!members[9].leads||members[9].hpMax!==12||members[9].hp!==1||members.length!==9+guardCount||members.filter(f=>f.reassigned).length!==3)
            throw Error('Bad command or transfer');
          return [home.faction,branch.faction,FOES.map(f=>[f.gid,f.i,f.hp])];
        }""")
        if weeks:
            original_snapshot=snapshot
            page.evaluate('leaveFixture()')
        else:
            assert original_snapshot==snapshot
    page.evaluate("""()=>{
      const f=FOES.find(f=>f.gid==='L1-r6'&&f.leads);
      f.hp=0;f.dead=true;f.xpPaid=true;saveFoes();leaveFixture();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("async()=>{addMinutes(CUR,52*7*1440);await ADNDDungeon.enterSite(clanSite)}")
    assert page.evaluate("""()=>{
      const dead=FOES.find(f=>f.gid==='L1-r6'&&f.i===9);
      return dead.dead&&dead.xpPaid&&!FOES.some(f=>f.gid==='L1-r6'&&!f.dead&&f.leads);
    }""")
    page.evaluate("gmWin('world')")
    page.once('dialog',lambda d:d.accept())
    page.click('#dg-all')
    page.wait_for_function("FOES.some(f=>f.gid.startsWith('L1-r11-v'))")
    page.wait_for_function("!document.querySelector('#dg-all')?.disabled")
    assert page.evaluate("FOES.find(f=>f.gid==='L1-r6'&&f.i===9).dead && FOES.filter(f=>f.gid.startsWith('L1-r5-v')&&f.hp===1).length===3")
    page.evaluate('closeWin()')
    print('PASS RD5.2 transfers, reinforcements, dungeon restock, Firestore reload and no automatic succession')
    page.evaluate('leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      window.battleSite=await CampaignDungeons.create('Border War','war0','crypt',15,2);
      await ADNDDungeon.enterSite(battleSite);
      if(DungeonFactions.allied(grp('L1-r10'),grp('L1-r12')))throw Error('Species alliance');
      gmWin('world');
    }""")
    assert page.locator('#dg-war-auto').inner_text()=='Off'
    page.click('#dg-meeting summary')
    page.select_option('#dg-side-a','L1-r10')
    page.select_option('#dg-side-b','L1-r12')
    page.click('[data-conflict="control"]')
    page.wait_for_function("document.querySelector('#dg-meetings')?.innerText.includes('Under common control')")
    page.evaluate("""async()=>{
      closeWin();
      const census=()=>FOES.map(f=>[f.gid,f.i,f.hp,f.dead,f.fled]);
      window.peaceSnapshot=census();
      saveFoes();leaveFixture();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      addMinutes(CUR,52*7*1440);await ADNDDungeon.enterSite(battleSite);
      if(JSON.stringify(peaceSnapshot)!==JSON.stringify(FOES.map(f=>[f.gid,f.i,f.hp,f.dead,f.fled])))throw Error('Unordered losses');
      if(CampaignDungeons.active.renewal.L1.factions.wars.length)throw Error('Automatic fighting');
      gmWin('world');
    }""")
    page.click('#dg-war-auto')
    page.wait_for_function("document.querySelector('#dg-war-auto')?.innerText==='On'")
    page.evaluate("""async()=>{
      closeWin();
      await DungeonCommand.install('L1-r10','lair');
      const retinue=FOES.filter(f=>f.gid==='L1-r10'&&f.i>=11);
      if(retinue.length<6||retinue.length>31||retinue.some(f=>f.hpMax!==15||f.M.ac!==4||f.M.hd.hitDice!==3||f.M.attacks[0].dmg!=='2d4'))throw Error('Bad orc command');
      if(grp('L1-r12').faction.command)throw Error('Unrelated tribe affected');
      await DungeonCommand.install('L1-r4','lair');
      const raid=grp('L1-r4'),target=grp('L1-r3');
      if(raid.faction.kind!=='kobold'||target.faction.kind!=='bandit-brigand-footman')throw Error('Unexpected factions');
      for(const f of FOES){
        if(f.gid===raid.id)f.hp=1;
        else if(f.gid===target.id){if(f.i){f.dead=true;f.hp=0;f.xpPaid=true;}}
        else f.surrendered=true;
      }
      saveFoes();leaveFixture();
    }""")
    for weeks in [52,0]:
        page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
        page.evaluate("async w=>{addMinutes(CUR,w*7*1440);await ADNDDungeon.enterSite(battleSite)}",weeks)
        page.evaluate("gmWin('world')")
        assert page.locator('#dg-wars').count()==1
        assert 'captured the room' in page.locator('#dg-factions').inner_text()
        page.evaluate('closeWin()')
        record=page.evaluate("""()=>{
          const wars=CampaignDungeons.active.renewal.L1.factions.wars;
          const g=ENC.groups.find(g=>g.id.startsWith('L1-r3-v'));
          if(!g||g.cacheSeed||!DungeonFactions.allied(grp('L1-r4'),g))throw Error('Invalid capture');
          const guards=FOES.filter(f=>f.gid===g.id);
          if(guards.length!==1||guards[0].hp!==1||guards[0].xpPaid)throw Error('Garrison not transferred');
          if(FOES.some(f=>f.gid==='L1-r3'||(f.fled&&!f.xpPaid)))throw Error('Unpaid or duplicate residents');
          const moved=wars.reduce((n,w)=>n+w.moved,0);
          if(FOES.filter(f=>f.reassigned).length!==moved)throw Error('Lost transfer receipt');
          const clan=DungeonFactions.census(ENC.groups,FOES,LV).rows.find(r=>r.name===grp('L1-r4').faction.key);
          if(clan.lost!==FOES.filter(f=>f.gid==='L1-r4'&&f.fled&&!f.reassigned).length)throw Error('Incorrect losses');
          return [wars,FOES.map(f=>[f.gid,f.i,f.hp,f.fled,f.xpPaid])];
        }""")
        if weeks:
            first_record=record
            page.evaluate('leaveFixture()')
        else:
            assert first_record==record
    print('PASS RD6 four-PC border war, wounded garrison, GM reports and Firestore reload')
    page.evaluate('leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      window.gmSite=await CampaignDungeons.create('GM Battle','war0','crypt',15,2);
      await ADNDDungeon.enterSite(gmSite);
      const attack='L1-r4',defend='L1-r3';
      const saved=ADNDParty.isCampaignGM;
      ADNDParty.isCampaignGM=async()=>false;
      try{
        await DungeonConflict.resolve('toggle');throw Error('Unexpected access');
      }catch(e){if(!e.message.includes('GM access'))throw e;}finally{ADNDParty.isCampaignGM=saved;}
      await DungeonConflict.resolve('hostile',attack,defend);
      const enemies=FOES.filter(f=>f.gid===defend);
      window.priorXp=xpTotal(CUR);
      await DungeonConflict.resolve('battle',attack,defend,enemies.map((f,i)=>({
        id:defend,index:f.i,before:f.hp,hp:i?0:f.hp,fled:!i
      })),'Defenders driven out');
      if(!enemies.some(f=>f.warCleared))throw Error('Missing NPC clearance receipt');
      const partial=FOES.find(f=>f.gid==='L1-r10');
      await DungeonConflict.resolve('battle','L1-r10','L1-r12',[
        {id:partial.gid,index:partial.i,before:partial.hp,hp:0,fled:false}
      ]);
      if(!partial.warLoss||partial.warCleared)throw Error('Partial loss marked as clearance');
      const sample={...grp(partial.gid),cacheSeed:'fixture',id:'fixture'};
      const original=LOOT.slice();
      ADNDDungeon.spoils([sample],enemies.map(f=>({...f,gid:'fixture'})));
      if(LOOT.length!==original.length)throw Error('NPC battle created a cache');
      ADNDDungeon.spoils([sample],[{...partial,gid:'fixture'},{gid:'fixture',dead:true}]);
      if(!LOOT.some(c=>c.id==='cache-fixture'))throw Error('Later PC victory lost its cache');
      LOOT=original;saveLoot();
      if(grp(defend).faction.kind!=='bandit-brigand-footman')throw Error('Automatic capture');
      ensureLoot();
      if(LOOT.some(c=>c.id?.startsWith('body-'+defend)))throw Error('NPC loot');
      leaveFixture();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      await ADNDDungeon.enterSite(gmSite);
      const losses=FOES.filter(f=>f.gid==='L1-r3');
      if(losses.length!==4||losses.some(f=>!f.warLoss||!f.xpPaid)||!losses[0].fled||!losses[1].dead)throw Error('Losses not saved');
      if(xpTotal(CUR)!==priorXp||LOOT.some(c=>c.id?.startsWith('body-L1-r3')))throw Error('NPC rewards');
      await DungeonPopulation.order('L1-r3','L1-r4',1);
      if(!ENC.groups.some(g=>g.id.startsWith('L1-r3-v')&&DungeonFactions.allied(g,grp('L1-r4'))))throw Error('Occupation failed');
      leaveFixture();
    }""")
    print('PASS RD6.1 GM access, 52 peaceful weeks, casualties, no XP or body loot, reload and occupation')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      window.treatySite=await CampaignDungeons.create('Treaty Hall','war0','crypt',15,2);
      await ADNDDungeon.enterSite(treatySite);
      window.envoy=()=>FOES.find(f=>f.gid==='L1-r4');
      window.greet=()=>{const f=envoy();f.x=tok.x;f.y=tok.y;inspectFoe(f);};
      window.keyOf=id=>grp('L1-r'+id).faction.key;
      window.legacy={players:[{uid:'u',rep:{[keyOf(4)]:6},sponsor:keyOf(4),until:null,
        mission:{type:'survey',deadline:6,seen:[1],id:'old'}}],pacts:[{a:keyOf(4),b:keyOf(3),kind:'truce',until:3}],history:[]};
      CampaignDungeons.active.renewal.L1.factions.diplomacy=structuredClone(legacy);
      CampaignDungeons.savePolitics();leaveFixture();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      addMinutes(CUR,52*7*1440);await ADNDDungeon.enterSite(treatySite);
      const r=CampaignDungeons.active.renewal.L1;
      if(r.factions.diplomacy||JSON.stringify(r.factions.diplomacyArchive[0].ledger)!==JSON.stringify(legacy)||
        DungeonFactions.player().safe(keyOf(4))||DungeonFactions.treaty(r,keyOf(4),keyOf(3)))throw Error('Archive migration failed');
      gmWin('world');
    }""")
    page.evaluate("document.getElementById('dg-sign').closest('details').open=true")
    page.select_option('#dg-tribe-a',page.evaluate('keyOf(4)'))
    page.select_option('#dg-tribe-b',page.evaluate('keyOf(3)'))
    page.select_option('#dg-pact','alliance')
    page.click('#dg-sign')
    page.wait_for_function("DungeonFactions.allied(grp('L1-r4'),grp('L1-r3')) && !document.querySelector('#dg-sign').closest('details').open")
    page.evaluate('closeWin();greet()')
    page.click('#sighting [data-do="parley"]')
    assert page.locator('#dg-speaker option').count()==4
    assert not page.locator('#dg-accept,[data-mission],#dg-pay').count()
    page.select_option('#dg-speaker','1')
    page.fill('#dg-adjust','5')
    page.click('#dg-roll')
    page.wait_for_function("win.innerText.includes('d100') && !document.getElementById('dg-roll')")
    assert page.evaluate("win.innerText.includes('GM +5')&&!DungeonFactions.peaceful(grp('L1-r4'))")
    page.fill('#dg-proposal','Passage to the lower stairs')
    page.click('#dg-propose')
    page.wait_for_function("win.innerText.includes('Proposal')")
    page.fill('#dg-ruling','Keep weapons sheathed')
    page.click('#dg-grant')
    page.wait_for_function("document.getElementById('dg-grant')?.innerText==='Revoke passage'")
    assert page.evaluate("DungeonFactions.peaceful(grp('L1-r4'))&&!DungeonFactions.peaceful(grp('L1-r3'))")
    page.evaluate('closeWin();leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      addMinutes(CUR,52*7*1440);await ADNDDungeon.enterSite(treatySite);
      const r=CampaignDungeons.active.renewal.L1;
      if(!DungeonFactions.peaceful(grp('L1-r4'))||!DungeonFactions.allied(grp('L1-r4'),grp('L1-r3'))||
         JSON.stringify(r.factions.diplomacyArchive[0].ledger)!==JSON.stringify(legacy))throw Error('Saved terms or archive lost');
      greet();
    }""")
    page.click('#sighting [data-do="parley"]')
    assert 'Keep weapons sheathed' in page.evaluate('win.innerText')
    assert not page.locator('#dg-roll').count()
    page.evaluate("closeWin();startCombat(grp(envoy().gid),null,true)")
    assert page.evaluate('!CB')
    page.once('dialog',lambda d:d.accept())
    page.evaluate("startCombat(grp(envoy().gid),envoy())")
    assert page.evaluate("!!CB&&!DungeonFactions.peaceful(grp(envoy().gid))")
    page.evaluate('endCombat();leaveFixture()')
    print('PASS RD7.1 speaker, modifier, offer, passage, tribal alliance, breach and paused RD8 ledger across Firestore reload')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      const id=await CampaignDungeons.create('Parley','war0','crypt',15,2);
      await ADNDDungeon.enterSite(id);
      const f=envoy();f.x=tok.x;f.y=tok.y;
      const random=Math.random;
      try{Math.random=()=>.75;startCombat(grp(f.gid),null,true);}finally{Math.random=random;}
    }""")
    page.click('#dg-talk',timeout=4000)
    page.click('#dg-roll')
    page.wait_for_function("win.innerText.includes('d100')")
    assert page.evaluate('!!CB')
    page.click('#dg-grant')
    page.wait_for_function('!CB')
    assert page.evaluate("DungeonFactions.player().safe(keyOf(4)) && party().length===3")
    print('PASS RD7.1 four-PC first-round parley waits for GM agreement')
    page.evaluate("""()=>{
      closeWin();greet();
      window.jobSite=ADNDDungeon.on.site;
      window.wealth=()=>[purse(CUR).gp,xpTotal(CUR),...personalMembers.map(m=>xpTotal(m.ch))];
      window.job=()=>DungeonCouncil.record(CampaignDungeons.active.renewal.L1).contacts.find(e=>e.key===keyOf(4)).jobs?.[0];
      window.realGM=ADNDParty.isCampaignGM;
      ADNDParty.isCampaignGM=async()=>false;
    }""")
    page.click('#sighting [data-do="parley"]',timeout=4000)
    def mission(action,fields={}):
        page.evaluate("""([a,fields])=>{
          const b=win.querySelector('[data-job="'+a+'"]');
          if(!b)throw Error('Missing '+a+' '+win.innerText);
          for(const [k,v] of Object.entries(fields))b.closest('[data-index]').querySelector('[data-field="'+k+'"]').value=v;
          b.click();
        }""",[action,fields])
    def wait_job(a):
        page.wait_for_selector('[data-job="'+a+'"]',state='attached',timeout=6000)
    before=page.evaluate('wealth()')
    mission('issue',dict(task='Return the seal <proof>',terms='Map of the ford',gp=13))
    page.wait_for_selector('[data-index] [role=status]',state='attached',timeout=4000)
    assert not page.evaluate('!!job()')
    page.evaluate('ADNDParty.isCampaignGM=realGM')
    mission('issue')
    wait_job('accept')
    assert '&lt;proof&gt;' in page.evaluate('DungeonMissions.journal()')
    mission('accept')
    wait_job('report')
    mission('report',dict(report='Seal returned'))
    wait_job('return')
    page.evaluate("closeWin();gmWin('world');document.getElementById('dg-sign').closest('details').open=true")
    mission('return',dict(note='Identify the bearer'))
    page.wait_for_function("job().status==='accepted'&&!win.querySelector('[data-job=return]')",timeout=5000)
    page.evaluate('closeWin();greet()')
    page.click('#sighting [data-do="parley"]')
    mission('report',dict(report='Orrin'))
    wait_job('return')
    mission('approve',dict(xp=40,note='Map delivered'))
    wait_job('collect')
    assert before==page.evaluate('wealth()')
    page.evaluate('window.realPay=SceneEconomy.run;SceneEconomy.run=()=>false')
    mission('collect')
    page.wait_for_function("win.innerText.includes('Payment pending')",timeout=5000)
    assert before==page.evaluate('wealth()')
    page.evaluate('SceneEconomy.run=realPay;closeWin();leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate('async()=>{await ADNDDungeon.enterSite(jobSite);greet()}')
    page.click('#sighting [data-do="parley"]')
    assert page.evaluate("!!job().claim&&job().status==='approved'")
    page.evaluate("const payButton=win.querySelector('[data-job=collect]');payButton.click();payButton.click()")
    page.wait_for_function("job().status==='paid'&&!win.querySelector('[data-job=collect]')",timeout=6000)
    after=page.evaluate('wealth()')
    print('RD8.1 payment',before,after)
    assert [a-b for a,b in zip(after,before)]==[13,10,10,10,10]
    page.evaluate('closeWin();leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate('ADNDDungeon.enterSite(jobSite)')
    assert page.evaluate("job().status==='paid'&&DungeonMissions.journal().includes('Map delivered')&&!!CUR.dungeonReceipts['rd81:'+job().id]")
    page.evaluate('greet()')
    page.click('#sighting [data-do="parley"]')
    baseline=page.evaluate('wealth()')
    mission('issue',dict(task='Identify the courier',terms='Directions'))
    wait_job('accept')
    mission('accept')
    wait_job('report')
    mission('approve',dict(note='Directions given'))
    page.wait_for_function("win.innerText.includes('completed')",timeout=5000)
    assert baseline==page.evaluate('wealth()')
    assert not page.locator('[data-job=collect]').count()
    print('PASS RD8.1 GM verification, terms, report, revision, discretionary XP, failed payment, retry, double click and persistence')
    page.evaluate("""()=>{
      window.deals=()=>DungeonCouncil.record(CampaignDungeons.active.renewal.L1).contacts.find(e=>e.key===keyOf(4)).deals;
      window.checkParty=()=>JSON.stringify([wealth(),[CUR,...personalMembers.map(m=>m.ch)].map(c=>[c.hp,purse(c),c._items]),job()]);
      closeWin();localStorage.setItem(GM_KEY,'0');greet();
    }""")
    page.click('#sighting [data-do="parley"]')
    unchanged=page.evaluate('checkParty()')
    def bargain(action,fields={}):
        button=page.locator('[data-bargain="'+action+'"]').first
        button.evaluate("b=>{for(let p=b.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
        box=button.locator('xpath=ancestor::section[1]')
        for k,v in fields.items():
            box.locator('[data-term="'+k+'"]').fill(v,timeout=3000)
        button.click(timeout=3000)
    def wait_trade(action):
        page.wait_for_selector('[data-bargain="'+action+'"]',state='attached',timeout=5000)
    assert not page.locator('[data-bargain=offer]').count()
    bargain('request',dict(request='Guide us to <ford> for one rope'))
    wait_trade('withdraw')
    assert not page.locator('ford').count()
    page.evaluate("closeWin();localStorage.setItem(GM_KEY,'1');gmWin('world');ADNDParty.isCampaignGM=async()=>false")
    bargain('quote',dict(npc='Orrin',gives='Directions to the ford',wants='One rope'))
    page.wait_for_function("win.innerText.includes('Campaign GM access')",timeout=4000)
    assert page.evaluate("deals()[0].status==='requested'")
    page.evaluate('ADNDParty.isCampaignGM=realGM')
    bargain('quote')
    wait_trade('cancel')
    page.evaluate("closeWin();localStorage.setItem(GM_KEY,'0');greet()")
    page.click('#sighting [data-do="parley"]')
    bargain('accept')
    page.wait_for_function("win.innerText.includes('agreed')&&!win.querySelector('[data-bargain=accept]')",timeout=5000)
    assert not page.locator('[data-bargain=settle]').count()
    page.evaluate("closeWin();localStorage.setItem(GM_KEY,'1');greet()")
    page.click('#sighting [data-do="parley"]')
    bargain('settle',dict(result='Directions given and rope delivered by hand'))
    page.wait_for_function("win.innerText.includes('rope delivered by hand')",timeout=5000)
    bargain('offer',dict(npc='Orrin',gives='Carry a message',wants='One silver piece'))
    wait_trade('decline')
    bargain('decline')
    page.wait_for_function("win.innerText.includes('declined')",timeout=5000)
    assert unchanged==page.evaluate('checkParty()')
    page.evaluate('closeWin();leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate('ADNDDungeon.enterSite(jobSite)')
    assert page.evaluate("deals().length===2&&deals()[0].status==='settled'&&deals()[0].npc==='Orrin'&&deals()[1].status==='declined'")
    print('PASS RD9.1 four PCs, player request, denied GM control, GM terms, manual settlement, no sheet or mission changes, decline and Firestore reload')
    page.evaluate('closeWin();leaveFixture()')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    assert page.evaluate("""async()=>{
      const id=await CampaignDungeons.create('Stonevault','grey-912','crypt',15,2);
      await ADNDDungeon.enterSite(id);
      const rats=FOES.filter(f=>f.gid==='L1-r14');
      return rats.length===14&&rats.every(({M,hp})=>M.name==='Giant rat (Sumatran)'&&
        M.ac===7&&M.hp==='1d4'&&hp>=1&&hp<=4&&M.attacks.length===1&&M.attacks[0].dmg==='1d3');
    }""")
    print('PASS PT1 Stonevault room 14, 14 Sumatran rats and four PCs')
    assert page.evaluate("SC==='dungeon'&&!surfaceHere()&&leaveTown()===false")
    page.get_by_role('button',name='Walk to exit',exact=True).click()
    page.wait_for_function("!!surfaceHere()&&!dungeonStep&&SC==='dungeon'")
    assert page.inner_text('#leave-btn')=='Climb out'
    print('PASS PT7 Stonevault walk stops at the surface exit')
    # Exercise the Flee command on a generated map without advancing the
    # encounter. Capture its animation route and count expensive searches.
    flight=page.evaluate("""()=>{
      const rats=FOES.filter(f=>f.gid==='L1-r14');
      const prev=CB,search=findPath,animate=animateTo,bar=barState,blocks=ADNDTraps.combatBlocks;
      const start=[ci(tok.x),ci(tok.y)];
      let searches=0,plans=0,route;
      try{
        CB={foes:rats,allies:party(),phase:'pc',moved:0,cap:36};
        findPath=(...args)=>{searches++;return search(...args);};
        ADNDTraps.combatBlocks=()=>{plans++;return blocks();};
        animateTo=p=>{route=p;};barState=()=>{};
        const t=performance.now();
        pcFlee();
        const ms=performance.now()-t;
        if(searches||plans!==1||!CB.fleeing||!route?.length||route.length>36)
          throw Error(JSON.stringify({searches,plans,route}));
        const blocked=pathBlocker(false);
        let [x,y]=start;
        for(const [nx,ny] of route){
          if(Math.max(Math.abs(nx-x),Math.abs(ny-y))!==1||blocked(x,y,nx,ny)||occupiedByFoe(nx,ny))
            throw Error('Illegal flight step');
          x=nx;y=ny;
        }
        if(search(...start,x,y,false,occupiedByFoe)?.length!==route.length)throw Error('Not shortest');
        return {ms,steps:route.length,end:[x,y]};
      }finally{
        CB=prev;findPath=search;animateTo=animate;barState=bar;ADNDTraps.combatBlocks=blocks;
      }
    }""")
    print('PASS PT3 four PCs, one bounded search, Stonevault',flight)
    # Small deterministic combat-grid cases use the real collision checks.
    page.evaluate("""()=>{
      const old={CB,NC,NR,segCache,blocks:ADNDTraps.combatBlocks};
      try{
        CB={};NC=7;NR=5;segCache={grid:new Map()};
        let pit=null;
        ADNDTraps.combatBlocks=()=> (x,y)=>!!pit&&ci(x)===pit[0]&&ci(y)===pit[1];
        const enemy=[{x:cc(0),y:cc(2)}];
        const run=(n,occupied=()=>false)=>flightRoute(2,2,n,enemy,occupied,true);
        const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error(JSON.stringify([a,b]));};
        eq(run(0),null);
        eq(run(1).at(-1),[3,1]); // equal score to the south, prefer the top row
        eq(run(3,()=>true),null);
        eq(run(2,(x,y)=>x===3).at(-1),[2,0]);
        pit=[3,2];
        eq(run(1).at(-1),[2,1]); // cannot cut either corner of a known pit
        pit=null;
        segCache.grid=bucket([[3*G,0,3*G,5*G]]);
        eq(run(4).at(-1),[2,0]); // sealed wall
        segCache.grid=bucket([[3*G,G,3*G,5*G]]);
        eq(run(2).at(-1),[2,0]); // a gap exists, beyond the available move
        eq(run(4).at(-1),[4,0]);
        const threats=[{x:cc(0),y:cc(2)},{x:cc(4),y:cc(2)}];
        eq(flightRoute(2,2,1,threats,()=>false,true),[[2,1]]);
      }finally{
        CB=old.CB;NC=old.NC;NR=old.NR;segCache=old.segCache;ADNDTraps.combatBlocks=old.blocks;
      }
    }""")
    print('PASS PT3 walls, diagonal hazards, occupied cells, movement limits, multiple foes and ties')
    page.evaluate("""()=>{
      const rats=FOES.filter(f=>f.gid==='L1-r14');
      window.ptSite=ADNDDungeon.on.site;
      rats[0].dead=true;rats[0].hp=0;
      rats[1].hp=1;
      window.ptMax=rats.map(f=>f.hpMax);
      saveFoes();leaveFixture();
    }""")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("ADNDDungeon.enterSite(ptSite)")
    assert page.evaluate("""()=>{
      const rats=FOES.filter(f=>f.gid==='L1-r14');
      return rats[0].dead&&rats[0].hp===0&&rats[1].hp===1&&rats.every((f,i)=>f.hpMax===ptMax[i]);
    }""")
    print('PASS PT1 Stonevault persistence after casualty and wound')
    page.evaluate("leaveFixture()")
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("""async()=>{
      window.dogSite=await CampaignDungeons.create('Gehenna','RD1-0','mega',50,10);
      window.descend=async()=>{
        await ADNDDungeon.enterSite(dogSite);
        for(let i=2;i<=7;i++)await ADNDDungeon.takeStairs(RAW.dungeon.stairs.find(t=>t.to===i));
      };
      await descend();
      window.dog=()=>FOES.find(f=>f.gid==='L7-r9'&&f.M.barghest);
      if(!dog()) throw Error('Missing Barghest in room 9 on '+LV);
      gmWin('world');
    }""")
    page.evaluate("window.previousGM=ADNDParty.isCampaignGM;ADNDParty.isCampaignGM=async()=>false")
    page.evaluate("document.querySelector('[data-whelp] [data-use]').onclick()")
    assert not page.evaluate('dog().M.canine')
    page.evaluate("ADNDParty.isCampaignGM=previousGM")
    page.locator('[data-whelp] [data-use]').first.click()
    page.wait_for_function('dog().M.canine')
    assert page.evaluate('dog().M.canine&&dog().M.move===300&&dog().M.surprise===3')
    page.locator('[data-whelp] [data-power]').first.select_option('6')
    page.locator('[data-whelp] [data-use]').first.click()
    page.wait_for_function("!!dog().whelp.daily")
    page.evaluate('''async()=>{
      closeWin();
      for(let level=7;level>1;level--){
        const up=S.stairs.find(t=>t.to===level-1&&ordinaryStair(t));
        if(!up)throw Error('Missing return stairs at '+LV);
        await ADNDDungeon.takeStairs(up);
      }
      await leaveFixture();
    }''')
    page.wait_for_function("SC==='hommlet' && !CampaignDungeons.active")
    page.evaluate("descend()")
    assert page.evaluate('dog().M.canine&&dog().whelp.daily&&dog().M.move===300')
    assert page.evaluate("""()=>{
      const f=dog(),hp=f.hp,rand=Math.random;
      try{
        Math.random=()=>.99;
        strikeOnce(f,{...curWeapon(),magic:0,versus:null,ranged:false},{});
        if(f.hp!==hp)return false;
        strikeOnce(f,{...curWeapon(),magic:1,versus:null,ranged:false},{});
        if(f.hp>=hp)return false;
        const left=f.hp;
        if(Barghest.resists(f,11)||!Barghest.fire(f)||f.fled)return false;
        Math.random=()=>0;
        return Barghest.resists(f,11)&&Barghest.fire(f)&&f.hp===left&&f.fled&&f.whelp.banished;
      }finally{Math.random=rand}
    }""")
    print('PASS PT1.1 four PCs, level 7, GM form and daily power, persistence, weapon immunity, magic resistance and fire saves')
    page.evaluate('CampaignDungeons.close()')
    print('PASS 4 PCs in actual game')
    browser.close()
