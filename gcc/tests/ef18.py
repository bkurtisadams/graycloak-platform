"""Chromium regression for damaged timelines and embedded character data."""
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
      const id='b',key=ADNDWhere.scoped('gh-effects',id);
      const f=GHEffects.instance(id,{type:'spell_bless',sourceId:'a',duration:100,
        data:{key:'bless',scope:'character-spells:b'}},nowAbs()*10);
      const bad=JSON.stringify({version:1,owner:id,through:f.startedAt,records:[null,f]});
      localStorage.setItem(key,bad);
      sessionStorage.setItem('original',bad);
      const pcs=JSON.parse(localStorage.getItem('gcc-add1e-chars'));
      pcs.find(c=>c._id==='a').fx=[null,{k:'light',until:'broken'}];
      localStorage.setItem('gcc-add1e-chars',JSON.stringify(pcs));
    }""")
    prompts=[]
    def approve(dialog):
        prompts.append(dialog.message)
        dialog.accept()
    page.on('dialog',approve)
    for turn in range(2):
        page.reload()
        page.wait_for_function("typeof CUR!=='undefined' && CUR?._id==='b' && CUR.fx?.some(e=>e.k==='bless') && party().length===2")
        assert page.evaluate("""()=>{
          const original=sessionStorage.getItem('original');
          const keys=Object.keys(localStorage).filter(k=>k.startsWith('gh-recovery:town:'));
          const pcs=JSON.parse(localStorage.getItem('gcc-add1e-chars'));
          return keys.length===2 && keys.some(k=>localStorage.getItem(k)===original)
            && pcs.find(c=>c._id==='a').fx.length===0 && CUR.hpCurrent===9
            && CUR.fx.filter(e=>e.k==='bless')[0].spellFx.id===JSON.parse(original).records[1].id;
        }"""),prompts
    assert len(prompts)==2,prompts
    assert not errors,errors
    print('PASS personal party recovery, original backup, valid spell identity and clean second entry')
    page.unroute_all(behavior="wait")
    browser.close()
