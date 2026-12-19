"""Offline Chromium test of the GM workflow. No remote requests."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
def serve(route):
    url=urlparse(route.request.url)
    f=root/url.path.lstrip('/')
    if url.hostname=='game.local' and f.is_file(): route.fulfill(path=f)
    else: route.abort()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-gpu'])
    pg=b.new_page()
    pg.route('**/*',serve)
    pg.set_default_timeout(4000)
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.goto('http://game.local/index.html')
    pg.evaluate("""()=>{
      const rows=[{_id:'k',name:'Kris',role:'pc'},{_id:'m',name:'Melos',role:'pc',henchman:true}];
      localStorage.setItem('gcc-campaigns',JSON.stringify([{id:'A',name:'Greyhawk',system:'add1e',characters:rows,sessions:[]}]));
      localStorage.setItem('gcc-retinue-k',JSON.stringify({members:[{campaignId:'A',id:'m',kind:'henchman',linked:true}]}));
    }""")
    pg.goto('http://game.local/campaign-detail.html?id=A')
    pg.click('[data-tab=party]')
    pg.evaluate("""()=>{
      window.authOK=true;window.revision=1;
      GCCAuth.getUser=()=>({uid:'gm'}); ADNDParty.ready=async()=>true;ADNDParty.isCampaignGM=async()=>authOK;
      GCCInvite.getPlayers=async()=>[{charId:'k',displayName:'MasH',uid:'p'}];
      GCCInvite.getPlayerCharacterWithFallback=async()=>({_id:'k',characterName:'Kris'});
      ADNDHenchmen.all=async()=>[{id:'m',of:'k',uid:'p',rev:revision}];
      window.melos=()=>GCC.getCampaign('A').characters.find(r=>r._id==='m');
    }""")
    pg.click('#check-actors')
    check=pg.locator('dialog [data-findings] input')
    assert not check.is_checked()
    assert pg.evaluate('!melos().henchmanOf')
    check.check()
    pg.evaluate('revision++')
    pg.click('dialog button:text-is("Apply selected")')
    pg.wait_for_selector('dialog :text("Records changed")')
    assert pg.evaluate('!melos().henchmanOf')
    pg.click('dialog button:text-is("Rescan")')
    check.check()
    pg.click('dialog button:text-is("Apply selected")')
    pg.wait_for_selector('dialog :text("Saved 1")')
    assert pg.evaluate("melos().henchmanOf==='k'&&melos().role==='npc'")
    pg.click('dialog button:text-is("Close")')
    pg.wait_for_selector('[data-service-label]:text("Serves Kris · via MasH")')
    pg.evaluate('authOK=false')
    pg.click('#check-actors')
    pg.wait_for_selector('dialog :text("Scan unavailable")')
    assert not check.count()
    assert not errors,errors
    print('GM preview, stale revision refusal, apply, delegation and non-GM refusal passed')
    b.close()
