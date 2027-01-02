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
      const [a,b]=CB.allies;
      setAHp(a,-2);setAHp(b,0);saveRet();
      const id=(m,k)=>GHEffects.list(m.id,{type:'health_'+k})[0]?.id;
      const before=[id(a,'out'),id(b,'out')];
      CombatSave.save();
      // Simulate a refresh between the roster commit and the next initiative save.
      if(!GHHealth.bind(a.ch,a,nowAbs(),CUR._id,'First aid'))throw Error('Bind');
      saveRet();
      return [...before,id(a,'bound')];
    }""")
    page.reload()
    page.wait_for_selector('#decl-go')
    page.evaluate("""ids=>{
      const [a,b]=CB.allies;
      const id=(m,k)=>GHEffects.list(m.id,{type:'health_'+k})[0]?.id;
      if(!a.bound||id(a,'bound')!==ids[2]||id(a,'out')!==ids[0])throw Error('Binding rolled back');
      CB.round++;bleedRound();bleedRound();
      if(aHp(a)!==-2||aHp(b)!==-1||id(b,'out')!==ids[1])throw Error(JSON.stringify([aHp(a),aHp(b),id(b,"out"),ids[1],CB.round,CB.bleedRound]));
      addMinutes(CUR,1);
      if(aHp(b)!==-1)throw Error('Double clock charge');
      CombatSave.save();
    }""",ids)
    page.reload()
    page.wait_for_selector('#decl-go')
    page.evaluate("""()=>{
      const [a,b]=CB.allies;
      bleedRound();
      if(aHp(b)!==-1||aHp(a)!==-2||!a.bound)throw Error('Resume replayed bleed');
      endCombat();
      addMinutes(CUR,2);
      if(aHp(b)!==-3||aHp(a)!==-2)throw Error('Exploration bleed');
      if(!GHHealth.bind(b.ch,b,nowAbs(),CUR._id))throw Error('Second bind');
      saveRet();addMinutes(CUR,5);
      if(aHp(b)!==-3||aHp(a)!==-2)throw Error('Bound injury changed');
    }""")
    assert not errors,errors
    print('PASS stale checkpoint, two wounded PCs, repeated round, refresh, exploration and stabilization')
    browser.close()
