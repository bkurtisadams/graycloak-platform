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
    def clear():
        page.wait_for_function('encounterView?.area && !encounterView.pending')
        page.evaluate("""()=>{
          const box=cv.getBoundingClientRect(),decl=$('decl').getBoundingClientRect();
          if(!CB||CB.allies.length!==3)throw Error('Party');
          const panels=[$('decl'),$('here'),$('tgt'),$('initbar')].map(el=>el.getBoundingClientRect());
          for(const token of battleTokens(PX*cam.z)){
            const x=box.left+token.x,y=box.top+token.y,r=token.r;
            if(x-r<box.left||x+r>box.right||y-r<box.top||y+r>box.bottom||
               panels.some(p=>p.width&&x+r>p.left&&x-r<p.right&&y+r>p.top&&y-r<p.bottom))
              throw Error('Obscured '+JSON.stringify({x,y,r,panels}));
          }
          const go=$('decl-go'),p=go.getBoundingClientRect();
          if(!go.contains(document.elementFromPoint(p.x+p.width/2,p.y+p.height/2)))throw Error('Commit blocked');
        }""")
    for w,h in [(1400,950),(1280,720),(1024,768),(900,600),(1400,950)]:
        page.set_viewport_size({'width':w,'height':h})
        page.wait_for_timeout(220)
        clear()
        print('PASS four-PC declarations',w,h)
    assert not page.locator('.live-tracker').count()
    page.locator('#ct-switch').click()
    page.wait_for_selector('.live-tracker')
    page.wait_for_timeout(250)
    clear()
    page.locator('#ct-switch').click()
    page.locator('#ct-switch').click()
    page.wait_for_selector('.live-tracker')
    page.evaluate('''()=>{
      const el=document.querySelector('.live-tracker');
      Object.assign(el.style,{left:'400px',top:'380px'});
      syncBattleLayout();
    }''')
    page.wait_for_timeout(220)
    clear()
    if page.locator('.live-tracker').count():
        page.locator('#ct-switch').click()
    page.locator('#btn-zoom-out').click()
    assert page.evaluate('encounterView.manual')
    page.evaluate("""async()=>{
      const before=JSON.stringify(cam),a=CB.allies[0];
      const pos=[a.x,a.y];
      await new Promise(done=>animateAlly(a,[[ci(a.x)+1,ci(a.y)]],done));
      [a.x,a.y]=pos;
      if(JSON.stringify(cam)!==before)throw Error('Manual camera moved');
    }""")
    page.locator('#ct-fit').click()
    assert page.evaluate('!encounterView.manual')
    clear()
    page.evaluate("""()=>{
      const before=JSON.stringify(cam);
      henchTurn(CB.allies[0],false,()=>{});
      if(JSON.stringify(cam)!==before)throw Error('Unexpected turn pan');
      const view=encounterView;
      combatCamera(false);
      if(cam.z!==view.cam.z||follow!==view.follow||encounterView)throw Error('View restore');
    }""")
    assert not errors,errors
    print('PASS pop out, dock, zoom, movement, fit, companion turn and camera restoration')
    browser.close()
